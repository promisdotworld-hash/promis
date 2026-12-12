import crypto from "node:crypto";
import { toFunctionSelector, type Abi, type AbiFunction, type AbiParameter, type Hex } from "viem";
import { Sandbox, ACTORS, type Actor } from "./evm";
import { callTool, type ModelCall } from "./anthropic";
import { store } from "./store";

/**
 * Contract Studio: a contract written for one project by the model, then compiled, checked and exercised in a private EVM before the
 * creator is asked to deploy it. What the checks prove is narrow and is said so everywhere: the code compiles, follows the Studio's
 * rules, and behaves as its scenarios describe. It is AI written and NOT audited. Nothing here deploys anything: the creator's wallet does.
 */
export const COMPILER = "0.8.28", MAX_SOURCE = 40_000, MAX_STUDIO = 6;
const SETTINGS = { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", metadata: { bytecodeHash: "none" } };

// ---------- the rules every Studio contract must follow ----------
export type ArgKind = "owner" | "address" | "token" | "amount" | "number" | "duration" | "timestamp" | "text" | "bool" | "secret"; // secret: a phrase only its keccak256 fingerprint of goes onchain
export interface ArgSpec { name: string; label: string; help: string; kind: ArgKind; decimals?: number; sandbox: string }
export interface SiteRead { fn: string; label: string; format: string; args?: string[] }
export interface SiteAction { fn: string; label: string; help: string; approve?: { tokenFn: string; amountArg: string } }
export interface Step { from?: Actor; call?: string; args?: string[]; value?: string; expect?: "ok" | "revert"; error?: string; warp?: number; send?: string; read?: string; equals?: string; atLeast?: string; atMost?: string; approve?: string; amount?: string; tokenBalance?: string; ethBalance?: string; of?: string }
export interface Scenario { name: string; steps: Step[] }
export interface Authored { name: string; source: string; summary: string; powers: string[]; risks: string[]; args: ArgSpec[]; reads: SiteRead[]; actions: SiteAction[]; scenarios: Scenario[] }
export interface Compiled { abi: Abi; bytecode: Hex; deployedBytecode: Hex; warnings: string[] }
export interface Report { compiled: boolean; rules: string[]; warnings: string[]; scenarios: { name: string; ok: boolean; detail: string }[]; access: { fn: string; stranger: string; owner: string }[]; passed: boolean; repaired: boolean }
export interface SiteFn { name: string; sel: string; inputs: { name: string; type: string }[]; outputs: string[]; mutability: string }
export interface StudioContract {
  id: string; name: string; request: string; createdAt: string; origin?: "ai" | "blueprint"; source: string; sourceSha256: string; compiler: string;
  summary: string; powers: string[]; risks: string[]; args: ArgSpec[]; reads: SiteRead[]; actions: SiteAction[]; scenarios: Scenario[];
  abi: Abi; bytecode: Hex; deployedBytecode: Hex; report: Report;
  deployed?: { address: string; txHash: string; deployedAt: string; deployer: string };
}

const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ").replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
/** Things a Studio contract may not contain. Each one either defeats verification or is a classic way to lose funds. */
export function ruleProblems(source: string, name: string): string[] {
  const out: string[] = [], code = stripComments(source);
  if (source.length > MAX_SOURCE) out.push(`The source is longer than ${MAX_SOURCE} characters.`);
  if (!new RegExp(`pragma\\s+solidity\\s+${COMPILER.replace(/\./g, "\\.")}\\s*;`).test(code)) out.push(`The file must say: pragma solidity ${COMPILER};`);
  if (/\bimport\b/.test(code)) out.push("Imports are not allowed: everything the contract needs must be in this one file.");
  for (const [re, why] of [[/\bselfdestruct\b|\bsuicide\b/, "selfdestruct"], [/\bdelegatecall\b|\bcallcode\b/, "delegatecall"], [/\btx\s*\.\s*origin\b/, "tx.origin"], [/\bassembly\b/, "inline assembly"], [/\bimmutable\b/, "immutable variables (the deployed code must be the same for every set of constructor values)"], [/\bnew\s+[A-Z_]\w*\s*[({]/, "creating other contracts"], [/\bblockhash\b|\bprevrandao\b|\bblock\s*\.\s*difficulty\b/, "block values as randomness"]] as [RegExp, string][]) if (re.test(code)) out.push(`Not allowed in a Studio contract: ${why}.`);
  if (!new RegExp(`\\bcontract\\s+${name}\\b`).test(code)) out.push(`The file has no contract named ${name}.`);
  return out;
}

// ---------- compiling ----------
type SolcOut = { errors?: { severity: string; formattedMessage: string; message: string }[]; contracts?: Record<string, Record<string, { abi: Abi; evm: { bytecode: { object: string }; deployedBytecode: { object: string; immutableReferences?: Record<string, unknown> } } }>> };
type Solc = { compile(input: string): string; version(): string };
let solc: Solc | null = null;
/** Loads the compiler. It is large, so it is loaded only when a contract is about to be compiled, and once. */
export async function ready(): Promise<void> {
  if (solc) return;
  const m = (await import("solc")) as { default?: Solc } & Partial<Solc>;
  solc = (m.default ?? (m as Solc));
}
export function compile(source: string, name: string): { ok: true; out: Compiled } | { ok: false; errors: string[] } {
  if (!solc) return { ok: false, errors: ["The compiler is not loaded."] };
  if (!solc!.version().startsWith(COMPILER)) return { ok: false, errors: [`The compiler on this server is ${solc!.version()}, not ${COMPILER}.`] };
  const input = { language: "Solidity", sources: { "Contract.sol": { content: source } }, settings: { ...SETTINGS, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object", "evm.deployedBytecode.immutableReferences"] } } } };
  let res: SolcOut; try { res = JSON.parse(solc!.compile(JSON.stringify(input))); } catch { return { ok: false, errors: ["The compiler failed to run."] }; }
  const msgs = res.errors ?? [], errors = msgs.filter((e) => e.severity === "error").map((e) => e.formattedMessage.trim().split("\n").slice(0, 6).join("\n").slice(0, 600));
  if (errors.length) return { ok: false, errors: errors.slice(0, 8) };
  const c = res.contracts?.["Contract.sol"]?.[name];
  if (!c || !c.evm.bytecode.object) return { ok: false, errors: [`The compiler produced no deployable contract named ${name}. An abstract contract or an interface cannot be deployed.`] };
  if (Object.keys(c.evm.deployedBytecode.immutableReferences ?? {}).length) return { ok: false, errors: ["The contract uses immutable variables."] };
  const size = c.evm.deployedBytecode.object.length / 2;
  if (size > 24576) return { ok: false, errors: [`The contract is ${size} bytes. The limit for a deployed contract is 24576.`] };
  return { ok: true, out: { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}`, deployedBytecode: `0x${c.evm.deployedBytecode.object}`, warnings: msgs.filter((e) => e.severity === "warning").map((e) => e.message.slice(0, 240)).slice(0, 12) } };
}

// ---------- the private chain: scenarios and who may do what ----------
const MOCK_TOKEN = `// SPDX-License-Identifier: MIT
pragma solidity ${COMPILER};
contract SandboxToken { string public name = "Sandbox"; string public symbol = "SBX"; uint8 public decimals; uint256 public totalSupply; mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
  event Transfer(address indexed from, address indexed to, uint256 value); event Approval(address indexed owner, address indexed spender, uint256 value);
  constructor(uint8 d) { decimals = d; } function mint(address to, uint256 a) external { balanceOf[to] += a; totalSupply += a; emit Transfer(address(0), to, a); }
  function approve(address s, uint256 a) external returns (bool) { allowance[msg.sender][s] = a; emit Approval(msg.sender, s, a); return true; }
  function transfer(address to, uint256 a) external returns (bool) { balanceOf[msg.sender] -= a; balanceOf[to] += a; emit Transfer(msg.sender, to, a); return true; }
  function transferFrom(address f, address to, uint256 a) external returns (bool) { allowance[f][msg.sender] -= a; balanceOf[f] -= a; balanceOf[to] += a; emit Transfer(f, to, a); return true; } }`;
let mock: Compiled | null = null;
const mockToken = () => { if (!mock) { const c = compile(MOCK_TOKEN, "SandboxToken"); if (!c.ok) throw new Error("sandbox token"); mock = c.out; } return mock; };

type World = { box: Sandbox; contract: string; abi: Abi; tokens: Record<string, string> };
const fnOf = (abi: Abi, name: string) => (abi as AbiFunction[]).find((x) => x.type === "function" && x.name === name);
/** Scenario values are written as text. "$alice", "$token", "$contract" and "$now+3600" stand for things that only exist on the private chain. */
function word(w: World, v: string): string {
  const s = String(v).trim();
  if (s in w.tokens) return w.tokens[s];
  if (s === "$contract") return w.contract;
  if (s.startsWith("$") && s.slice(1) in ACTORS) return ACTORS[s.slice(1) as Actor];
  const t = /^\$now(?:([+-])(\d+))?$/.exec(s); if (t) return String(w.box.now + (t[2] ? (t[1] === "-" ? -1 : 1) * Number(t[2]) : 0));
  return s;
}
function coerce(w: World, p: AbiParameter, raw: unknown): unknown {
  if (p.type.endsWith("[]")) { if (!Array.isArray(raw)) throw new Error(`${p.name || p.type} must be a list`); return raw.map((x) => coerce(w, { ...p, type: p.type.slice(0, -2) } as AbiParameter, x)); }
  const s = word(w, String(raw));
  if (/^u?int\d*$/.test(p.type)) { if (!/^-?\d+$/.test(s)) throw new Error(`${p.name || p.type} must be a whole number, got "${s.slice(0, 40)}"`); return BigInt(s); }
  if (p.type === "bool") return s === "true" || s === "1";
  if (p.type === "address") { if (!/^0x[a-fA-F0-9]{40}$/.test(s)) throw new Error(`${p.name || "address"} must be an address, got "${s.slice(0, 40)}"`); return s; }
  return s;
}
const args = (w: World, inputs: readonly AbiParameter[], raw: unknown[] = []) => { if (raw.length !== inputs.length) throw new Error(`expected ${inputs.length} argument(s), got ${raw.length}`); return inputs.map((p, i) => coerce(w, p, raw[i])); };
const show = (v: unknown): string => (typeof v === "bigint" ? v.toString() : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : typeof v === "string" && /^0x[a-fA-F0-9]{40}$/.test(v) ? v.toLowerCase() : String(v));
const zero = (p: AbiParameter): unknown => (p.type.endsWith("[]") ? [] : /^u?int/.test(p.type) ? 0n : p.type === "bool" ? false : p.type === "address" ? "0x0000000000000000000000000000000000000000" : /^bytes\d+$/.test(p.type) ? `0x${"00".repeat(Number(p.type.slice(5)))}` : p.type === "bytes" ? "0x" : p.type === "string" ? "" : p.type === "tuple" ? Object.fromEntries(((p as { components?: AbiParameter[] }).components ?? []).map((c) => [c.name, zero(c)])) : 0n);

async function world(c: Compiled, specs: ArgSpec[]): Promise<{ ok: true; w: World } | { ok: false; error: string }> {
  const box = await Sandbox.create(), m = mockToken(), tokens: Record<string, string> = {};
  for (const [k, d] of [["$token", 18], ["$token2", 18], ["$usd", 6]] as const) {
    const t = await box.deploy(ACTORS.owner, m.abi, m.bytecode, [d]); if (!t.ok || !t.created) return { ok: false, error: "The private chain could not be prepared." };
    tokens[k] = t.created;
    for (const a of Object.values(ACTORS)) await box.send(ACTORS.owner, t.created, m.abi, "mint", [a, 10n ** BigInt(d + 9)]);
  }
  const w: World = { box, contract: "", abi: c.abi, tokens };
  const ctor = (c.abi as unknown as { type: string; inputs?: AbiParameter[] }[]).find((x) => x.type === "constructor")?.inputs ?? [];
  let values: unknown[];
  try { values = args(w, ctor, ctor.map((p) => specs.find((s) => s.name === p.name)?.sandbox ?? "")); } catch (e) { return { ok: false, error: `The values for the private chain do not fit the constructor: ${(e as Error).message}` }; }
  const d = await box.deploy(ACTORS.owner, c.abi, c.bytecode, values);
  if (!d.ok || !d.created) return { ok: false, error: `The contract could not be deployed on the private chain: ${d.error ?? "unknown"}` };
  w.contract = d.created;
  return { ok: true, w };
}
const cmp = (got: string, s: Step): string | null => {
  if (s.equals != null && got.toLowerCase() !== String(s.equals).toLowerCase()) return `expected ${s.equals}, got ${got}`;
  if (s.atLeast != null && !(BigInt(got) >= BigInt(s.atLeast))) return `expected at least ${s.atLeast}, got ${got}`;
  if (s.atMost != null && !(BigInt(got) <= BigInt(s.atMost))) return `expected at most ${s.atMost}, got ${got}`;
  return null;
};
async function runScenario(c: Compiled, specs: ArgSpec[], sc: Scenario): Promise<{ ok: boolean; detail: string }> {
  const made = await world(c, specs); if (!made.ok) return { ok: false, detail: made.error };
  const w = made.w, m = mockToken();
  for (const [i, s] of sc.steps.slice(0, 40).entries()) {
    const at = `Step ${i + 1}`;
    try {
      const fix = (v: string) => { const x = { ...s }; for (const k of ["equals", "atLeast", "atMost"] as const) if (x[k] != null) x[k] = word(w, String(x[k])); return cmp(v, x); };
      if (s.warp != null) { w.box.warp(Number(s.warp)); continue; }
      if (s.send != null) { const r = await w.box.transfer(ACTORS[s.from ?? "alice"], word(w, s.send), BigInt(word(w, s.value ?? "0"))); if ((s.expect ?? "ok") === "ok" && !r.ok) return { ok: false, detail: `${at}: sending ETH to ${s.send} failed: ${r.error}` }; if (s.expect === "revert" && r.ok) return { ok: false, detail: `${at}: sending ETH to ${s.send} should be refused but went through` }; continue; }
      if (s.approve != null) { const r = await w.box.send(ACTORS[s.from ?? "alice"], word(w, s.approve), m.abi, "approve", [w.contract, BigInt(word(w, s.amount ?? "0"))]); if (!r.ok) return { ok: false, detail: `${at}: approve failed` }; continue; }
      if (s.tokenBalance != null) { const r = await w.box.read(word(w, s.tokenBalance), m.abi, "balanceOf", [word(w, s.of ?? "$contract")]); const bad = fix(show(r.result)); if (bad) return { ok: false, detail: `${at}: token balance of ${s.of ?? "$contract"}: ${bad}` }; continue; }
      if (s.ethBalance != null) { const bad = fix((await w.box.balance(word(w, s.ethBalance))).toString()); if (bad) return { ok: false, detail: `${at}: ETH balance of ${s.ethBalance}: ${bad}` }; continue; }
      const name = s.call ?? s.read; if (!name) return { ok: false, detail: `${at}: the step does nothing` };
      const f = fnOf(w.abi, name); if (!f) return { ok: false, detail: `${at}: the contract has no function ${name}` };
      const values = args(w, f.inputs, s.args ?? []);
      if (s.read != null) { const r = await w.box.read(w.contract, w.abi, name, values, ACTORS[s.from ?? "stranger"]); if (!r.ok) return { ok: false, detail: `${at}: reading ${name} failed: ${r.error}` }; const bad = fix(show(r.result)); if (bad) return { ok: false, detail: `${at}: ${name}: ${bad}` }; continue; }
      const r = await w.box.send(ACTORS[s.from ?? "owner"], w.contract, w.abi, name, values, BigInt(word(w, s.value ?? "0")));
      if ((s.expect ?? "ok") === "ok" && !r.ok) return { ok: false, detail: `${at}: ${s.from ?? "owner"} calling ${name} should succeed but failed: ${r.error}` };
      if (s.expect === "revert" && r.ok) return { ok: false, detail: `${at}: ${s.from ?? "owner"} calling ${name} should be refused but went through` };
      if (s.expect === "revert" && s.error && !String(r.error).includes(s.error)) return { ok: false, detail: `${at}: ${name} was refused with "${r.error}", expected "${s.error}"` };
    } catch (e) { return { ok: false, detail: `${at}: ${(e as Error).message.slice(0, 200)}` }; }
  }
  return { ok: true, detail: `${Math.min(sc.steps.length, 40)} steps` };
}
/** For every function that changes state: what happens when a stranger calls it with empty values, and when the deployer does. Indicative, never proof. */
async function accessMap(c: Compiled, specs: ArgSpec[]): Promise<Report["access"]> {
  const made = await world(c, specs); if (!made.ok) return [];
  const w = made.w, out: Report["access"] = [];
  for (const f of (c.abi as AbiFunction[]).filter((x) => x.type === "function" && x.stateMutability !== "view" && x.stateMutability !== "pure").slice(0, 40)) {
    const z = f.inputs.map(zero), say = (r: { ok: boolean; error: string | null }) => (r.ok ? "accepted" : `refused: ${String(r.error).slice(0, 60)}`);
    out.push({ fn: f.name, stranger: say(await w.box.probe(ACTORS.stranger, w.contract, w.abi, f.name, z)), owner: say(await w.box.probe(ACTORS.owner, w.contract, w.abi, f.name, z)) });
  }
  return out;
}
export const MIN_SCENARIOS = 4;
export async function examine(a: Authored): Promise<{ compiled: Compiled | null; report: Report }> {
  await ready();
  const report: Report = { compiled: false, rules: ruleProblems(a.source, a.name), warnings: [], scenarios: [], access: [], passed: false, repaired: false };
  if (report.rules.length) return { compiled: null, report };
  const c = compile(a.source, a.name);
  if (!c.ok) { report.rules = c.errors; return { compiled: null, report }; }
  report.compiled = true; report.warnings = c.out.warnings;
  for (const sc of a.scenarios.slice(0, 16)) report.scenarios.push({ name: String(sc.name).slice(0, 120), ...(await runScenario(c.out, a.args, sc)) });
  report.access = await accessMap(c.out, a.args);
  const refusals = a.scenarios.some((s) => s.steps.some((x) => x.expect === "revert"));
  if (a.scenarios.length < MIN_SCENARIOS) report.rules.push(`A Studio contract needs at least ${MIN_SCENARIOS} scenarios. This one has ${a.scenarios.length}.`);
  if (!refusals) report.rules.push("No scenario shows the contract refusing something. At least one must.");
  report.passed = report.rules.length === 0 && report.scenarios.length >= MIN_SCENARIOS && report.scenarios.every((s) => s.ok);
  return { compiled: c.out, report };
}

// ---------- the author ----------
const AUTHOR_SYSTEM = `You are the Smart Contract capability of Promis. You write ONE Solidity contract for a creator's crypto project on Robinhood Chain (an EVM chain, chain id 4663), plus the facts and scenarios Promis needs to check it. The creator deploys it with their own wallet. Real funds may be at stake, so write the smallest contract that does the job, and write it defensively.

Hard rules. A contract that breaks one is rejected by a machine:
- One file. First line "// SPDX-License-Identifier: MIT", then exactly "pragma solidity ${COMPILER};". No imports: write any interface (for example a minimal IERC20) inside the file. Exactly one deployable contract, with the name you report.
- Compiled for the Paris EVM. Do not use: selfdestruct, delegatecall, tx.origin, inline assembly, immutable variables (use ordinary storage set in the constructor), creating other contracts with new, block values as randomness.
- Deployed size under 24 KB. Source under ${MAX_SOURCE} characters.
- There is no oracle, no randomness beacon, no keeper and no other protocol to call unless the creator gives an address. If the idea needs one, design it so a named role supplies the value, and say so plainly in the risks.
- Prices: when the creator gives the address of a Chainlink compatible price feed, read it through a minimal AggregatorV3Interface written in the file (latestRoundData and decimals), take the feed address as a constructor parameter, and reject an answer that is zero, negative or older than a named MAX_AGE constant. Never use a pool's current price as an oracle: it can be moved inside one transaction. Without a feed address, a named role sets the price and the risks say so.
- Randomness (raffles, lotteries, random rewards): use commit and reveal. The owner's secret is fixed at deployment as commitment_ (bytes32, the keccak256 of a secret phrase; report its arg kind as "secret") and revealed later as a string that must hash to it. Mix it with an entropy value that every participant's action updates. Close entries before the reveal, give the reveal a deadline, and let everyone take their money back if the owner misses it. State in the risks that the owner knows the secret and must not take part, and that lotteries are regulated in many places.

Engineering standard:
- Checks, then effects, then interactions. A reentrancy guard on every function that moves ETH or tokens.
- Token transfers through small internal helpers that check the returned bool and tolerate tokens that return nothing. Measure received amounts by balance change when the contract must stay solvent. Never approve unlimited amounts.
- Send ETH with call and check the result. Prefer pull payments (people withdraw what they are owed) over pushing ETH in loops. No unbounded loops over user controlled lists.
- Custom errors, events for every state change, NatSpec on the contract and every external function.
- Owner powers as few and as narrow as the idea allows. Two step ownership transfer when there is an owner. No function that lets anyone, the owner included, take users' funds, unless that is the stated purpose. No pause that can trap funds: people must always be able to withdraw what is theirs.
- Validate constructor values and every external input. Use sensible bounds as named constants.
- Constructor parameters must have clear names. Take the owner as a parameter named owner_ of kind "owner" instead of using msg.sender, when there is an owner.

What you report with the contract:
- summary: three or four plain sentences for a non programmer: what it does, where funds sit, how they leave.
- powers: every special power of the owner or any role, one sentence each, in plain words. If nobody has special powers, say exactly that in one item.
- risks: honest, specific ways this can go wrong for users or the creator (economic design, trust in a role, edge cases you did not handle). Never claim it is safe or audited.
- args: one entry per constructor parameter, same names and order. kind is one of owner, address, token, amount, number, duration (seconds), timestamp, text, bool, secret (a bytes32 commitment to a phrase; its sandbox value is the keccak256 of the phrase you use in the scenarios, written as 0x and 64 hex characters). For amount give decimals (18 unless it counts a 6 decimal token). label and help are what the creator sees in the deploy form. sandbox is the value Promis uses on its private test chain (see below).
- reads and actions: the functions a website should show and offer to visitors. reads are view functions with a label and a format: "units:18" (token amount with that many decimals), "eth", "number", "date" (a unix time), "duration", "address", "bool" or "text". A read may take args, where "$account" is the visitor's wallet. actions are state changing functions a visitor calls, with a label and a one sentence help. If an action pulls an ERC-20 from the visitor, add approve: { tokenFn: a view function of this contract that returns the token address, amountArg: the name of the argument holding the amount }. Only list functions whose inputs and outputs are address, bool, integers, bytes32 or string. Do not list owner only functions as actions.
- scenarios: at least six short stories that prove the contract does what the summary says, run on a private chain where the contract was deployed by "owner" with your sandbox values. Cover the main flow end to end, every way funds leave, time passing where time matters, and at least two refusals (a stranger trying an owner function, someone taking more than theirs). Each step is one of:
  { "from": "alice", "call": "deposit", "args": ["1000000000000000000"], "value": "0", "expect": "ok" }   (expect "revert" for a refusal, optionally "error": "NotOwner")
  { "from": "alice", "approve": "$token", "amount": "1000000000000000000" }   (lets the contract pull that much of the token from alice)
  { "from": "alice", "send": "$contract", "value": "1000000000000000000" }   (a plain ETH transfer, for contracts that accept ETH directly)
  { "warp": 86400 }   (seconds pass)
  { "read": "balanceOf", "args": ["$alice"], "equals": "1000000000000000000" }   (or "atLeast" / "atMost" for whole numbers)
  { "tokenBalance": "$token", "of": "$alice", "equals": "..." }   and   { "ethBalance": "$contract", "equals": "..." }
  People are owner, alice, bob and stranger; each has plenty of ETH and 1,000,000,000 of every test token. Values are text. Whole numbers are in the smallest unit. Available names: $owner $alice $bob $stranger $contract, test tokens $token and $token2 (18 decimals) and $usd (6 decimals), and $now, $now+3600, $now-60 for times. Addresses compare in lowercase. A read that returns several values compares as [a, b].
  Check exact numbers only where you can compute them with certainty. Each scenario starts from a fresh deployment.

Use the write_contract tool. Do not explain outside it.`;
const str = { type: "string" }, strs = { type: "array", items: str };
const AUTHOR_TOOL = {
  name: "write_contract", description: "Deliver the contract with its facts and scenarios.",
  input_schema: { type: "object", required: ["name", "source", "summary", "powers", "risks", "args", "reads", "actions", "scenarios"], properties: {
    name: { type: "string", description: "The contract's name in the source, CapWords." }, source: str, summary: str, powers: strs, risks: strs,
    args: { type: "array", items: { type: "object", required: ["name", "label", "help", "kind", "sandbox"], properties: { name: str, label: str, help: str, kind: { type: "string", enum: ["owner", "address", "token", "amount", "number", "duration", "timestamp", "text", "bool", "secret"] }, decimals: { type: "number" }, sandbox: str } } },
    reads: { type: "array", items: { type: "object", required: ["fn", "label", "format"], properties: { fn: str, label: str, format: str, args: strs } } },
    actions: { type: "array", items: { type: "object", required: ["fn", "label", "help"], properties: { fn: str, label: str, help: str, approve: { type: "object", required: ["tokenFn", "amountArg"], properties: { tokenFn: str, amountArg: str } } } } },
    scenarios: { type: "array", items: { type: "object", required: ["name", "steps"], properties: { name: str, steps: { type: "array", items: { type: "object", properties: { from: { type: "string", enum: ["owner", "alice", "bob", "stranger"] }, call: str, args: strs, value: str, expect: { type: "string", enum: ["ok", "revert"] }, error: str, warp: { type: "number" }, send: str, read: str, equals: str, atLeast: str, atMost: str, approve: str, amount: str, tokenBalance: str, ethBalance: str, of: str } } } } } },
  } },
};
const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const list = (v: unknown, n: number, each: number) => (Array.isArray(v) ? v.slice(0, n).map((x) => text(x, each)).filter(Boolean) : []);
const KINDS: ArgKind[] = ["owner", "address", "token", "amount", "number", "duration", "timestamp", "text", "bool", "secret"];
/** Nothing the model returns is trusted as it is. */
export function cleanAuthored(raw: unknown): Authored | null {
  const r = (raw ?? {}) as Record<string, unknown>, name = text(r.name, 60);
  if (!/^[A-Z][A-Za-z0-9_]{1,59}$/.test(name) || typeof r.source !== "string" || !r.source.trim()) return null;
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : []);
  const ident = (v: unknown) => (/^[A-Za-z_]\w{0,60}$/.test(String(v)) ? String(v) : "");
  return {
    name, source: r.source.replace(/\r\n/g, "\n").trim() + "\n", summary: text(r.summary, 900), powers: list(r.powers, 12, 400), risks: list(r.risks, 12, 400),
    args: arr(r.args).slice(0, 12).map((a) => ({ name: ident(a.name), label: text(a.label, 60) || ident(a.name), help: text(a.help, 240), kind: KINDS.includes(a.kind as ArgKind) ? (a.kind as ArgKind) : "text", decimals: typeof a.decimals === "number" && a.decimals >= 0 && a.decimals <= 36 ? Math.floor(a.decimals) : undefined, sandbox: text(a.sandbox, 200) })).filter((a) => a.name),
    reads: arr(r.reads).slice(0, 16).map((x) => ({ fn: ident(x.fn), label: text(x.label, 60), format: text(x.format, 20) || "number", args: list(x.args, 4, 60) })).filter((x) => x.fn),
    actions: arr(r.actions).slice(0, 12).map((x) => { const ap = x.approve as Record<string, unknown> | undefined; return { fn: ident(x.fn), label: text(x.label, 60), help: text(x.help, 240), ...(ap && ident(ap.tokenFn) && ident(ap.amountArg) ? { approve: { tokenFn: ident(ap.tokenFn), amountArg: ident(ap.amountArg) } } : {}) }; }).filter((x) => x.fn),
    scenarios: arr(r.scenarios).slice(0, 16).map((s) => ({ name: text(s.name, 120) || "Scenario", steps: arr(s.steps).slice(0, 40) as Step[] })).filter((s) => s.steps.length),
  };
}

const SITE_TYPES = /^(address|bool|u?int\d*|bytes32|string)$/;
/** What a website may use: only functions the kit can encode, and only ones the contract really has. */
export function siteSurface(abi: Abi, reads: SiteRead[], actions: SiteAction[]): { fns: SiteFn[]; reads: SiteRead[]; actions: SiteAction[] } {
  const ok = (name: string, view: boolean) => { const f = fnOf(abi, name); if (!f) return null; const isView = f.stateMutability === "view" || f.stateMutability === "pure"; return isView === view && f.inputs.every((i) => SITE_TYPES.test(i.type)) && f.outputs.every((o) => SITE_TYPES.test(o.type)) ? f : null; };
  const r = reads.filter((x) => ok(x.fn, true)), a = actions.filter((x) => ok(x.fn, false)).map((x) => (x.approve && ok(x.approve.tokenFn, true) && fnOf(abi, x.fn)!.inputs.some((i) => i.name === x.approve!.amountArg) ? x : { fn: x.fn, label: x.label, help: x.help }));
  const names = [...new Set([...r.map((x) => x.fn), ...a.map((x) => x.fn), ...a.flatMap((x) => (x.approve ? [x.approve.tokenFn] : []))])];
  const fns = names.map((n) => fnOf(abi, n)!).map((f) => ({ name: f.name, sel: toFunctionSelector(f), inputs: f.inputs.map((i) => ({ name: i.name ?? "", type: i.type })), outputs: f.outputs.map((o) => o.type), mutability: f.stateMutability }));
  return { fns, reads: r, actions: a };
}

/** Writes a contract for a request, checks it, and gives the model one chance to repair what the checks found. */
export async function author(o: { request: string; project: string; context: string; previous?: StudioContract | null; calls: ModelCall[]; signal?: AbortSignal }): Promise<{ authored: Authored; compiled: Compiled | null; report: Report } | { error: string }> {
  const ask = async (user: string, label: string) => {
    const r = await callTool<unknown>({ system: AUTHOR_SYSTEM, user, tool: AUTHOR_TOOL, maxTokens: 16000, signal: o.signal, meter: { label, sink: o.calls } });
    return cleanAuthored(r.input);
  };
  const base = `Project: ${o.project}\n${o.context}\n\n${o.previous ? `The current contract, to be revised:\n${o.previous.source}\n\nRequested change:\n${o.request}` : `What the creator wants the contract to do:\n${o.request}`}`;
  let a = await ask(base, o.previous ? "Revise the contract" : "Write the contract");
  if (!a) return { error: "The model did not return a usable contract. Try again, or describe it more concretely." };
  let res = await examine(a);
  if (!res.report.passed) {
    const problems = [...res.report.rules, ...res.report.scenarios.filter((s) => !s.ok).map((s) => `Scenario "${s.name}" failed. ${s.detail}`)].slice(0, 14).join("\n- ");
    const fixed = await ask(`${base}\n\nYour previous answer was checked by a machine and did not pass:\n- ${problems}\n\nYour previous source:\n${a.source}\n\nYour previous scenarios:\n${JSON.stringify(a.scenarios)}\n\nFix the contract if it is wrong, or the scenario if the contract is right and the scenario asked for the wrong thing. Never weaken a scenario just to make it pass. Return everything again.`, "Repair the contract");
    if (fixed) { const again = await examine(fixed); if (again.report.passed || !res.compiled) { a = fixed; res = again; res.report.repaired = true; } }
  }
  return { authored: a, compiled: res.compiled, report: res.report };
}

// ---------- storage: one document per contract, kept beside the project ----------
const PID = /^[a-z0-9_]{6,48}$/, CID = /^sc_[a-z0-9]{8,24}$/;
const key = (pid: string, id: string) => { if (!PID.test(pid) || !CID.test(id)) throw new Error("invalid id"); return `studio/${pid}/${id}.json`; };
export const studio = {
  newId: () => `sc_${crypto.randomBytes(8).toString("hex")}`,
  get: (pid: string, id: string) => (CID.test(id) ? store.getDoc<StudioContract>(key(pid, id)) : Promise.resolve(null)),
  put: (pid: string, c: StudioContract) => store.putDoc(key(pid, c.id), c),
  remove: (pid: string, id: string) => store.delDoc(key(pid, id)),
  async list(pid: string): Promise<StudioContract[]> { if (!PID.test(pid)) return []; return (await store.listRows<StudioContract>(`studio/${pid}/`, 20)).filter((c) => c && CID.test(c.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
  make(id: string, request: string, a: Authored, c: Compiled, report: Report): StudioContract {
    const s = siteSurface(c.abi, a.reads, a.actions);
    return { id, name: a.name, request: request.slice(0, 4000), createdAt: new Date().toISOString(), source: a.source, sourceSha256: crypto.createHash("sha256").update(a.source).digest("hex"), compiler: solc?.version() ?? COMPILER,
      summary: a.summary, powers: a.powers, risks: a.risks, args: a.args, reads: s.reads, actions: s.actions, scenarios: a.scenarios, abi: c.abi, bytecode: c.bytecode, deployedBytecode: c.deployedBytecode, report };
  },
};

/** A tiny known contract through the whole machine, without a model: proves that the compiler and the private chain work on this deployment. */
export async function selfTest(): Promise<{ ok: boolean; ms: number; compiler: string; report: Report }> {
  const t0 = Date.now();
  const source = `// SPDX-License-Identifier: MIT\npragma solidity ${COMPILER};\ncontract Counter { address public owner; uint256 public count; error NotOwner(); constructor(address owner_) { owner = owner_; } function bump() external { count += 1; } function reset() external { if (msg.sender != owner) revert NotOwner(); count = 0; } }\n`;
  const steps = (...s: Step[]) => s;
  const { report } = await examine({ name: "Counter", source, summary: "", powers: [], risks: [], args: [{ name: "owner_", label: "Owner", help: "", kind: "owner", sandbox: "$owner" }], reads: [], actions: [],
    scenarios: [{ name: "counts", steps: steps({ from: "alice", call: "bump" }, { from: "bob", call: "bump" }, { read: "count", equals: "2" }) }, { name: "a stranger cannot reset", steps: steps({ from: "stranger", call: "reset", expect: "revert", error: "NotOwner" }) }, { name: "the owner resets", steps: steps({ from: "alice", call: "bump" }, { from: "owner", call: "reset" }, { read: "count", equals: "0" }) }, { name: "the owner is who deployed it", steps: steps({ read: "owner", equals: "$owner" }) }] });
  return { ok: report.passed, ms: Date.now() - t0, compiler: solc?.version() ?? "not loaded", report };
}

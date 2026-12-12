// Contract Studio: the machine checks a model written contract goes through. Real compiler, real EVM, no model.
import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-studio-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
const { Sandbox, ACTORS } = await import("@/lib/evm");
const { compile, ruleProblems, examine, cleanAuthored, siteSurface, studio, ready, selfTest, COMPILER } = await import("@/lib/studio");
await ready();
type Authored = import("@/lib/studio").Authored;
const load = (p: string) => JSON.parse(readFileSync(p, "utf8"));

// A small but real contract, the way the author is asked to write one: a savings jar with a lock time.
const JAR = `// SPDX-License-Identifier: MIT
pragma solidity ${COMPILER};
interface IERC20 { function transfer(address to, uint256 amount) external returns (bool); function transferFrom(address from, address to, uint256 amount) external returns (bool); function balanceOf(address a) external view returns (uint256); }
/// @title SavingsJar
/// @notice People deposit a token and can take it back after a lock time. Nobody else can touch a deposit.
contract SavingsJar {
    address public owner; address public pendingOwner; address public asset; uint256 public lockTime; uint256 public totalDeposits;
    mapping(address => uint256) public balanceOf; mapping(address => uint256) public unlocksAt; uint256 private _entered = 1;
    event Deposited(address indexed user, uint256 amount); event Withdrawn(address indexed user, uint256 amount); event LockTimeChanged(uint256 lockTime);
    error NotOwner(); error ZeroAmount(); error StillLocked(); error TooMuch(); error BadLock(); error Reentrancy(); error TransferFailed();
    uint256 public constant MAX_LOCK = 365 days;
    modifier guard() { if (_entered != 1) revert Reentrancy(); _entered = 2; _; _entered = 1; }
    constructor(address asset_, uint256 lockTime_, address owner_) { if (asset_ == address(0) || owner_ == address(0)) revert ZeroAmount(); if (lockTime_ > MAX_LOCK) revert BadLock(); asset = asset_; lockTime = lockTime_; owner = owner_; }
    function deposit(uint256 amount) external guard { if (amount == 0) revert ZeroAmount(); uint256 before = IERC20(asset).balanceOf(address(this)); _pull(msg.sender, amount); uint256 got = IERC20(asset).balanceOf(address(this)) - before; balanceOf[msg.sender] += got; totalDeposits += got; unlocksAt[msg.sender] = block.timestamp + lockTime; emit Deposited(msg.sender, got); }
    function withdraw(uint256 amount) external guard { if (amount == 0) revert ZeroAmount(); if (block.timestamp < unlocksAt[msg.sender]) revert StillLocked(); if (amount > balanceOf[msg.sender]) revert TooMuch(); balanceOf[msg.sender] -= amount; totalDeposits -= amount; _push(msg.sender, amount); emit Withdrawn(msg.sender, amount); }
    /// @notice The owner can shorten or lengthen the lock for future deposits only.
    function setLockTime(uint256 next) external { if (msg.sender != owner) revert NotOwner(); if (next > MAX_LOCK) revert BadLock(); lockTime = next; emit LockTimeChanged(next); }
    function transferOwnership(address next) external { if (msg.sender != owner) revert NotOwner(); pendingOwner = next; }
    function acceptOwnership() external { if (msg.sender != pendingOwner) revert NotOwner(); owner = msg.sender; pendingOwner = address(0); }
    function _pull(address from, uint256 amount) private { (bool ok, bytes memory d) = asset.call(abi.encodeWithSelector(0x23b872dd, from, address(this), amount)); if (!ok || (d.length != 0 && !abi.decode(d, (bool)))) revert TransferFailed(); }
    function _push(address to, uint256 amount) private { (bool ok, bytes memory d) = asset.call(abi.encodeWithSelector(0xa9059cbb, to, amount)); if (!ok || (d.length != 0 && !abi.decode(d, (bool)))) revert TransferFailed(); }
}
`;
const E18 = "1000000000000000000", H = "100000000000000000000";
const jar = (over: Partial<Authored> = {}): Authored => ({
  name: "SavingsJar", source: JAR, summary: "A jar.", powers: ["The owner can change the lock time for future deposits."], risks: ["The token must be a normal ERC-20."],
  args: [{ name: "asset_", label: "Token", help: "", kind: "token", sandbox: "$token" }, { name: "lockTime_", label: "Lock", help: "", kind: "duration", sandbox: "86400" }, { name: "owner_", label: "Owner", help: "", kind: "owner", sandbox: "$owner" }],
  reads: [{ fn: "totalDeposits", label: "Total", format: "units:18" }, { fn: "balanceOf", label: "Yours", format: "units:18", args: ["$account"] }, { fn: "nope", label: "x", format: "number" }, { fn: "deposit", label: "not a read", format: "number" }],
  actions: [{ fn: "deposit", label: "Deposit", help: "", approve: { tokenFn: "asset", amountArg: "amount" } }, { fn: "withdraw", label: "Withdraw", help: "" }, { fn: "ghost", label: "x", help: "" }],
  scenarios: [
    { name: "deposit then withdraw after the lock", steps: [{ from: "alice", approve: "$token", amount: H }, { from: "alice", call: "deposit", args: [H] }, { read: "balanceOf", args: ["$alice"], equals: H }, { tokenBalance: "$token", of: "$contract", equals: H }, { from: "alice", call: "withdraw", args: [H], expect: "revert", error: "StillLocked" }, { warp: 86400 }, { from: "alice", call: "withdraw", args: [H] }, { read: "totalDeposits", equals: "0" }, { tokenBalance: "$token", of: "$contract", equals: "0" }] },
    { name: "nobody takes more than their own", steps: [{ from: "alice", approve: "$token", amount: H }, { from: "alice", call: "deposit", args: [H] }, { from: "bob", approve: "$token", amount: E18 }, { from: "bob", call: "deposit", args: [E18] }, { warp: 90000 }, { from: "bob", call: "withdraw", args: [H], expect: "revert", error: "TooMuch" }, { from: "bob", call: "withdraw", args: [E18] }, { read: "balanceOf", args: ["$alice"], equals: H }] },
    { name: "only the owner changes the lock", steps: [{ from: "stranger", call: "setLockTime", args: ["0"], expect: "revert", error: "NotOwner" }, { from: "owner", call: "setLockTime", args: ["3600"] }, { read: "lockTime", equals: "3600" }, { read: "owner", equals: "$owner" }] },
    { name: "a deposit without approval is refused", steps: [{ from: "alice", call: "deposit", args: [E18], expect: "revert" }, { from: "alice", call: "deposit", args: ["0"], expect: "revert", error: "ZeroAmount" }] },
  ], ...over });

describe("the private chain", () => {
  it("runs real bytecode: state, payments, custom errors, time and probes that leave no trace", async () => {
    const nft = load("src/contracts/PromisNFT.json"), s = await Sandbox.create();
    const d = await s.deploy(ACTORS.owner, nft.abi, nft.bytecode, ["Frogs", "FROG", "", 10n, 10n ** 16n, 3n, 1n, ACTORS.owner]); const C = d.created!;
    expect(d.ok).toBe(true); expect(await s.codeSize(C)).toBe((nft.deployedBytecode.length - 2) / 2);
    expect((await s.send(ACTORS.alice, C, nft.abi, "mint", [1n], 10n ** 16n)).error).toBe("SaleClosed");
    expect((await s.probe(ACTORS.stranger, C, nft.abi, "setSaleOpen", [true])).error).toBe("NotOwner");
    expect((await s.probe(ACTORS.owner, C, nft.abi, "setSaleOpen", [true])).ok).toBe(true); expect((await s.read(C, nft.abi, "saleOpen")).result).toBe(false); // the probe was undone
    await s.send(ACTORS.owner, C, nft.abi, "setSaleOpen", [true]);
    expect((await s.send(ACTORS.alice, C, nft.abi, "mint", [2n], 2n * 10n ** 16n)).ok).toBe(true); expect(await s.balance(C)).toBe(2n * 10n ** 16n);
    expect((await s.read(C, nft.abi, "ownerOf", [2n])).result?.toString().toLowerCase()).toBe(ACTORS.alice);
    expect((await s.deploy(ACTORS.owner, nft.abi, nft.bytecode, ["x", "X", "", 0n, 0n, 1n, 0n, ACTORS.owner])).error).toBe("BadSupply");
    expect((await s.send(ACTORS.alice, C, nft.abi, "mint", ["not a number"])).ok).toBe(false);
  });
});

describe("rules and compiler", () => {
  it("rejects what a Studio contract may not contain, and is not fooled by comments or strings", () => {
    expect(ruleProblems(JAR, "SavingsJar")).toEqual([]);
    const bad = (line: string) => ruleProblems(JAR.replace("uint256 public constant MAX_LOCK", `${line}\n    uint256 public constant MAX_LOCK`), "SavingsJar").join(" ");
    expect(bad("function kill() external { selfdestruct(payable(msg.sender)); }")).toContain("selfdestruct");
    expect(bad("function x(address t) external { t.delegatecall(\"\"); }")).toContain("delegatecall");
    expect(bad("function y() external view returns (address) { return tx.origin; }")).toContain("tx.origin");
    expect(bad("function z() external { assembly { sstore(0, 1) } }")).toContain("assembly");
    expect(bad("uint256 public immutable cap;")).toContain("immutable"); expect(bad("function r() external view returns (bytes32) { return blockhash(1); }")).toContain("randomness");
    expect(bad('// selfdestruct, delegatecall and tx.origin are forbidden\n    string public note = "no assembly, no import here";')).toBe("");
    expect(ruleProblems(`import "./x.sol";\n${JAR}`, "SavingsJar").join(" ")).toContain("Imports"); expect(ruleProblems(JAR.replace(COMPILER, "^0.8.0"), "SavingsJar").join(" ")).toContain("pragma");
    expect(ruleProblems(JAR, "Other").join(" ")).toContain("no contract named Other");
  });
  it("compiles to the same code every time, and explains a compile error", () => {
    const a = compile(JAR, "SavingsJar"), b = compile(JAR, "SavingsJar"); if (!a.ok || !b.ok) throw new Error("compile");
    expect(a.out.deployedBytecode).toBe(b.out.deployedBytecode); expect(a.out.deployedBytecode.length).toBeGreaterThan(1000);
    const broken = compile(JAR.replace("totalDeposits -= amount;", "totalDeposits -= amountt;"), "SavingsJar");
    expect(broken.ok).toBe(false); if (!broken.ok) expect(broken.errors[0]).toContain("amountt");
    expect(compile(JAR, "IERC20").ok).toBe(false); // an interface cannot be deployed
  });
});

describe("examination", () => {
  it("passes a sound contract and maps who is allowed to do what", async () => {
    const { compiled, report } = await examine(jar());
    expect(report.rules).toEqual([]); expect(report.scenarios.map((s) => [s.name, s.ok, s.ok ? "" : s.detail])).toEqual(jar().scenarios.map((s) => [s.name, true, ""]));
    expect(report.passed).toBe(true); expect(compiled).not.toBeNull();
    const access = Object.fromEntries(report.access.map((a) => [a.fn, a]));
    expect(access.setLockTime).toEqual({ fn: "setLockTime", stranger: "refused: NotOwner", owner: "accepted" });
    expect(access.transferOwnership.stranger).toBe("refused: NotOwner"); expect(access.deposit.stranger).toBe("refused: ZeroAmount");
  });
  it("catches a contract that does not do what its scenarios say", async () => {
    // The same contract with the lock check removed: the scenario that expects a refusal now fails.
    const noLock = await examine(jar({ source: JAR.replace("if (block.timestamp < unlocksAt[msg.sender]) revert StillLocked(); ", "") }));
    expect(noLock.report.passed).toBe(false); expect(noLock.report.scenarios[0]).toMatchObject({ ok: false }); expect(noLock.report.scenarios[0].detail).toContain("should be refused but went through");
    // An owner check removed: both the scenario and the access map show it.
    const open = await examine(jar({ source: JAR.replace("function setLockTime(uint256 next) external { if (msg.sender != owner) revert NotOwner(); ", "function setLockTime(uint256 next) external { ") }));
    expect(open.report.passed).toBe(false); expect(open.report.access.find((a) => a.fn === "setLockTime")!.stranger).toBe("accepted");
    // A wrong number in a scenario is reported with both values.
    const wrong = await examine(jar({ scenarios: [{ name: "wrong", steps: [{ read: "lockTime", equals: "5" }] }, ...jar().scenarios] }));
    expect(wrong.report.scenarios[0]).toEqual({ name: "wrong", ok: false, detail: "Step 1: lockTime: expected 5, got 86400" }); expect(wrong.report.passed).toBe(false);
  });
  it("does not pass thin evidence, a broken rule or sandbox values that cannot deploy", async () => {
    expect((await examine(jar({ scenarios: jar().scenarios.slice(0, 2) }))).report).toMatchObject({ passed: false, compiled: true });
    expect((await examine(jar({ scenarios: jar().scenarios.map((s) => ({ ...s, steps: s.steps.filter((x) => x.expect !== "revert") })) }))).report.rules.join(" ")).toContain("refusing");
    const ruled = await examine(jar({ source: JAR.replace("uint256 private _entered = 1;", "uint256 private _entered = 1; function k() external { selfdestruct(payable(msg.sender)); }") }));
    expect(ruled.compiled).toBeNull(); expect(ruled.report).toMatchObject({ passed: false, compiled: false });
    const undeployable = await examine(jar({ args: jar().args.map((a) => (a.name === "lockTime_" ? { ...a, sandbox: "99999999999" } : a)) }));
    expect(undeployable.report.passed).toBe(false); expect(undeployable.report.scenarios[0].detail).toContain("BadLock");
  });
});

describe("self test", () => {
  it("takes a known contract through the compiler and the private chain", async () => {
    const r = await selfTest();
    expect(r.ok).toBe(true); expect(r.compiler.startsWith(COMPILER)).toBe(true); expect(r.report.scenarios.every((s) => s.ok)).toBe(true);
    expect(r.report.access).toEqual([{ fn: "bump", stranger: "accepted", owner: "accepted" }, { fn: "reset", stranger: "refused: NotOwner", owner: "accepted" }]);
  });
});

describe("the author", () => {
  it("asks the model once more when the first answer fails its checks, with the exact failures, and keeps the better result", async () => {
    const { author } = await import("@/lib/studio");
    process.env.ANTHROPIC_API_KEY = "test"; const real = globalThis.fetch; const asked: string[] = [];
    const answers = [jar({ source: JAR.replace("if (block.timestamp < unlocksAt[msg.sender]) revert StillLocked(); ", "") }), jar()]; // first try forgets the lock
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body); asked.push(b.messages[0].content); return Response.json({ content: [{ type: "tool_use", input: answers[asked.length - 1] }], usage: { input_tokens: 4000, output_tokens: 6000 } }); }) as unknown as typeof fetch;
    try {
      const calls: never[] = [];
      const r = await author({ request: "A savings jar with a lock.", project: "Frog", context: "", calls });
      if ("error" in r) throw new Error(r.error);
      expect(asked).toHaveLength(2); expect(asked[1]).toContain("did not pass"); expect(asked[1]).toContain("should be refused but went through"); expect(asked[1]).toContain("Never weaken a scenario");
      expect(r.report).toMatchObject({ passed: true, repaired: true }); expect(r.authored.source).toContain("StillLocked()"); expect(calls).toHaveLength(2); // both requests are metered
      // A second answer that is no better is not kept, and the result stays "did not pass".
      asked.length = 0; answers[1] = answers[0];
      const still = await author({ request: "A savings jar with a lock.", project: "Frog", context: "", calls: [] }); if ("error" in still) throw new Error(still.error);
      expect(still.report.passed).toBe(false); expect(still.report.repaired).toBe(false); expect(still.compiled).not.toBeNull();
      // An answer that is not a contract at all.
      asked.length = 0; answers[0] = { name: "nope" } as never;
      expect(await author({ request: "x".repeat(20), project: "Frog", context: "", calls: [] })).toHaveProperty("error");
      // A revision shows the model the current source.
      asked.length = 0; answers[0] = jar(); const { compiled, report } = await examine(jar());
      await author({ request: "Make the maximum lock two years.", project: "Frog", context: "", calls: [], previous: studio.make(studio.newId(), "a jar", jar(), compiled!, report) });
      expect(asked[0]).toContain("The current contract, to be revised:"); expect(asked[0]).toContain("contract SavingsJar"); expect(asked[0]).toContain("Make the maximum lock two years.");
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
});

describe("what leaves the Studio", () => {
  it("cleans the model's answer and offers a website only functions that exist and that it can encode", async () => {
    expect(cleanAuthored({ name: "lower", source: "x" })).toBeNull(); expect(cleanAuthored({ name: "Ok" })).toBeNull(); expect(cleanAuthored(null)).toBeNull();
    const a = cleanAuthored({ ...jar(), args: [...jar().args, { name: "bad name!", kind: "weird" }], powers: ["a", 5, "b"], extra: "ignored" })!;
    expect(a.args).toHaveLength(3); expect(a.powers).toEqual(["a", "b"]);
    const c = compile(JAR, "SavingsJar"); if (!c.ok) throw new Error("compile");
    const s = siteSurface(c.out.abi, a.reads, a.actions);
    expect(s.reads.map((r) => r.fn)).toEqual(["totalDeposits", "balanceOf"]); expect(s.actions.map((x) => x.fn)).toEqual(["deposit", "withdraw"]); expect(s.actions[0].approve).toEqual({ tokenFn: "asset", amountArg: "amount" });
    expect(s.fns.map((f) => f.name).sort()).toEqual(["asset", "balanceOf", "deposit", "totalDeposits", "withdraw"]); expect(s.fns.find((f) => f.name === "deposit")).toMatchObject({ sel: "0xb6b55f25", inputs: [{ name: "amount", type: "uint256" }], mutability: "nonpayable" });
    const { compiled, report } = await examine(a); const doc = studio.make(studio.newId(), "a jar", a, compiled!, report);
    await studio.put("prj_studio0000001", doc);
    expect((await studio.get("prj_studio0000001", doc.id))!.deployedBytecode).toBe(c.out.deployedBytecode); expect(await studio.list("prj_studio0000001")).toHaveLength(1);
    expect(await studio.get("prj_studio0000001", "../../etc")).toBeNull();
  });
});

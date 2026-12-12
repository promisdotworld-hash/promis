"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatUnits, isAddress, keccak256, parseEther, parseUnits, toHex, type Abi, type AbiFunction, type AbiParameter, type Address } from "viem";
import { explorerAddress, explorerTx, short } from "@/lib/chain";
import { openAuth, openBuy } from "@/lib/account";
import { publicClient } from "@/lib/wallet";
import type { StudioContract, ArgSpec } from "@/lib/studio";
import { field, Row, msg } from "./Contracts";
import { Shell, Text, DeployFlow, useAccount, useAct } from "./Templates";
import type { Project } from "./types";

type Light = { id: string; name: string; origin?: string; createdAt: string; summary: string; passed: boolean; scenarios: number; failed: number; deployed: { address: string } | null };
const NOT_AUDITED = "This contract was written by AI. It has been compiled and run through its own scenarios on a private chain, which shows that it does what those scenarios describe. It has not been audited, and passing these checks does not mean it is safe. Anyone who uses it can lose funds.";
const BLUEPRINT_NOTE = "This contract is a Promis blueprint: written by Promis ahead of time and run through its scenarios on a private chain, which shows that it does what those scenarios describe. It has not been audited, and passing these checks does not mean it is safe. Anyone who uses it can lose funds.";
const IDEAS = ["A tip jar: anyone sends ETH, and the owner and two partner wallets each withdraw their fixed share.", "A crowdfund in ETH with a goal and a deadline. If the goal is missed, everyone can take their money back.", "A membership: pay a fixed amount of a token for 30 days of access. The site can read whether a wallet is a member.", "Votes weighted by how many of my token a wallet locks while the vote is open."];
const SIMPLE = /^(address|bool|u?int\d*|bytes32|string)$/;
const post = async (url: string, method: string, body?: unknown) => { const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || "Failed"), { code: j.code, problems: j.problems as string[] | undefined }); return j; };
const showValue = (v: unknown): string => (typeof v === "bigint" ? v.toLocaleString("en-US") : Array.isArray(v) ? v.map(showValue).join(", ") : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));
const fmtRead = (v: unknown, how: string): string => { if (typeof v === "bigint") { if (how.startsWith("units:")) return Number(formatUnits(v, Number(how.slice(6)) || 0)).toLocaleString("en-US", { maximumFractionDigits: 4 }); if (how === "eth") return `${Number(formatUnits(v, 18)).toLocaleString("en-US", { maximumFractionDigits: 5 })} ETH`; if (how === "date") return v > 0n ? new Date(Number(v) * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "-"; } return showValue(v); };
/** Text typed by a person, turned into what the contract expects. Throws with a message a person can act on. */
function typed(p: AbiParameter, raw: string): unknown {
  const v = raw.trim();
  if (p.type === "address") { if (!isAddress(v)) throw new Error(`${p.name || "Address"}: enter a wallet or contract address.`); return v; }
  if (p.type === "bool") return v === "true" || v === "on" || v === "1";
  if (/^u?int/.test(p.type)) { if (!/^-?\d+$/.test(v)) throw new Error(`${p.name || "Number"}: enter a whole number.`); return BigInt(v); }
  if (p.type === "bytes32") { if (!/^0x[a-fA-F0-9]{64}$/.test(v)) throw new Error(`${p.name || "Value"}: enter 32 bytes as 0x followed by 64 characters.`); return v; }
  return raw;
}

/** One constructor value, asked in the way its meaning calls for. Returns the text the contract's type needs. */
export function ArgField({ spec, type, value, onChange, me }: { spec: ArgSpec; type: string; value: string; onChange: (v: string) => void; me: string | null }) {
  const help = spec.help || undefined;
  if (spec.kind === "owner") return <div><span className="label">{spec.label}</span><p className="mt-2 break-all font-mono text-xs text-dim">{me ?? "your wallet (connect to see it)"}</p>{help && <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-faint">{help}</span>}</div>;
  if (type === "bool") return <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={value === "true"} onChange={(e) => onChange(e.target.checked ? "true" : "false")} />{spec.label}{help && <span className="text-xs text-faint">{help}</span>}</label>;
  if (spec.kind === "secret") return <Text label={spec.label} value={value} onChange={onChange} hint={`${help ? `${help} ` : ""}Only its fingerprint goes onchain. Anyone who learns the phrase can predict the outcome, so do not reuse it or share it.`} placeholder="a long phrase only you know" />;
  if (spec.kind === "duration") return <Text label={`${spec.label} (days)`} value={value} onChange={onChange} mode="decimal" hint={help} placeholder="30" />;
  if (spec.kind === "timestamp") return <label className="block"><span className="label">{spec.label}</span><input type="datetime-local" className={field} value={value} onChange={(e) => onChange(e.target.value)} />{help && <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-faint">{help}</span>}</label>;
  if (spec.kind === "amount") return <Text label={spec.label} value={value} onChange={onChange} mode="decimal" hint={`${help ? `${help} ` : ""}In whole units (${spec.decimals ?? 18} decimals).`} placeholder="0" />;
  return <Text label={spec.label} value={value} onChange={onChange} hint={help} placeholder={type === "address" ? "0x…" : ""} mode={/^u?int/.test(type) ? "numeric" : undefined} />;
}
/** Form text for one constructor value, converted for deployment. */
export function argValue(spec: ArgSpec | undefined, p: AbiParameter, raw: string, owner: Address): unknown {
  if (spec?.kind === "owner") return owner;
  const v = (raw ?? "").trim(), label = spec?.label || p.name || "Value";
  if (spec?.kind === "secret") { if (v.length < 12) throw new Error(`${label}: use at least 12 characters.`); return keccak256(toHex(v)); }
  if (spec?.kind === "duration") { if (!/^\d*\.?\d+$/.test(v)) throw new Error(`${label}: enter a number of days.`); return BigInt(Math.round(Number(v) * 86400)); }
  if (spec?.kind === "timestamp") { const t = Date.parse(v); if (Number.isNaN(t)) throw new Error(`${label}: choose a date and time.`); return BigInt(Math.floor(t / 1000)); }
  if (spec?.kind === "amount" && /^u?int/.test(p.type)) { if (!/^\d*\.?\d+$/.test(v)) throw new Error(`${label}: enter an amount.`); return parseUnits(v, spec.decimals ?? 18); }
  if (v === "" && p.type !== "string") throw new Error(`${label} is missing.`);
  return typed({ ...p, name: label }, v);
}

/** A deployed contract as a console: every value it exposes and every function it has, from its own ABI. */
function Console({ contract, me }: { contract: StudioContract; me: string | null }) {
  const address = contract.deployed!.address, abi = contract.abi as Abi;
  const fns = useMemo(() => (abi as AbiFunction[]).filter((f) => f.type === "function" && f.inputs.every((i) => SIMPLE.test(i.type))), [abi]);
  const views = fns.filter((f) => (f.stateMutability === "view" || f.stateMutability === "pure") && f.inputs.length === 0 && f.outputs.length > 0), writes = fns.filter((f) => f.stateMutability !== "view" && f.stateMutability !== "pure");
  const [values, setValues] = useState<Record<string, string>>({});
  const read = useCallback(() => { views.forEach((f) => publicClient.readContract({ address: address as Address, abi, functionName: f.name }).then((v) => setValues((x) => ({ ...x, [f.name]: fmtRead(v, contract.reads.find((r) => r.fn === f.name)?.format ?? "number") }))).catch(() => {})); }, [views, address, abi, contract.reads]);
  useEffect(() => { read(); const id = setInterval(read, 20000); return () => clearInterval(id); }, [read]);
  const act = useAct(read); const [inputs, setInputs] = useState<Record<string, string>>({}); const [formError, setFormError] = useState<string | null>(null);
  const run = (f: AbiFunction) => { setFormError(null); try { const args = f.inputs.map((p, i) => typed(p, inputs[`${f.name}.${p.name || i}`] ?? "")); const eth = inputs[`${f.name}.$value`]; const value = f.stateMutability === "payable" && eth ? parseEther(eth) : undefined; act.run(f.name, `${f.name} confirmed.`, act.write(address, abi, f.name, args, value)); } catch (e) { setFormError(msg(e)); } };
  return (
    <div className="mt-8">
      <dl className="border-t border-line">{views.map((f) => <Row key={f.name} k={contract.reads.find((r) => r.fn === f.name)?.label || f.name}>{values[f.name] ?? "-"}</Row>)}</dl>
      <div className="label mt-9">Functions</div>
      <p className="mt-2 text-xs leading-relaxed text-dim">Every function of the contract that changes something. Each call is simulated first: one that would fail never reaches your wallet. {me ? "" : "Connect a wallet to use them."}</p>
      <ul className="mt-4 border-t border-line">{writes.map((f) => (
        <li key={f.name} className="border-b py-4" style={{ borderColor: "var(--line-soft)" }}>
          <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (!act.busy) run(f); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="font-mono text-xs text-ink sm:col-span-2">{f.name}{contract.actions.find((a) => a.fn === f.name) ? <span className="ml-3 font-sans text-[0.6875rem] text-faint">{contract.actions.find((a) => a.fn === f.name)!.help}</span> : null}</div>
              {f.inputs.map((p, i) => <label key={i} className="block"><span className="label">{p.name || `value ${i + 1}`} · {p.type}</span><input className={field} value={inputs[`${f.name}.${p.name || i}`] ?? ""} onChange={(e) => setInputs((x) => ({ ...x, [`${f.name}.${p.name || i}`]: e.target.value }))} spellCheck={false} placeholder={/^u?int/.test(p.type) ? "whole number, smallest unit" : p.type === "address" ? "0x…" : p.type === "bool" ? "true or false" : ""} /></label>)}
              {f.stateMutability === "payable" && <label className="block"><span className="label">ETH to send</span><input className={field} inputMode="decimal" value={inputs[`${f.name}.$value`] ?? ""} onChange={(e) => setInputs((x) => ({ ...x, [`${f.name}.$value`]: e.target.value }))} placeholder="0" /></label>}
            </div>
            <button className="btn h-11" disabled={!!act.busy}>Send</button>
          </form>
        </li>))}</ul>
      {formError && <p role="alert" className="mt-3 text-xs text-ink">{formError}</p>}
      {act.status}
    </div>
  );
}

/** Contract Studio: describe a contract, read what was written and how it was checked, deploy it yourself. */
export function StudioPanel({ project, onChanged, onAddToSite, canBuild }: { project: Project; onChanged: () => void; onAddToSite: (instruction: string) => void; canBuild: boolean }) {
  const { address: me } = useAccount();
  const base = `/api/projects/${project.id}/studio`;
  const [list, setList] = useState<Light[] | null>(null); const [available, setAvailable] = useState(true); const [prints, setPrints] = useState<{ id: string; title: string; pitch: string }[]>([]);
  const [open, setOpen] = useState<StudioContract | null>(null); const [request, setRequest] = useState(""); const [revise, setRevise] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<{ text: string; problems?: string[] } | null>(null);
  const [agree, setAgree] = useState(false); const [values, setValues] = useState<Record<string, string>>({}); const [showSource, setShowSource] = useState(false);
  const load = useCallback(() => fetch(base, { cache: "no-store" }).then((r) => r.json()).then((j) => { setList(j.contracts ?? []); setAvailable(j.available !== false); setPrints(j.blueprints ?? []); }).catch(() => setList([])), [base]);
  useEffect(() => { load(); }, [load]);
  const view = (id: string) => fetch(`${base}?id=${id}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j.contract) { setOpen(j.contract); setAgree(false); setValues({}); setShowSource(false); setRevise(""); setError(null); } });
  const write = async (text: string, reviseId?: string, blueprintId?: string) => {
    setBusy(true); setError(null);
    try { const j = await post(base, "POST", blueprintId ? { blueprint: blueprintId } : { request: text, revise: reviseId }); setOpen(j.contract); setAgree(false); setValues({}); setRequest(""); setRevise(""); load(); }
    catch (e) { const x = e as Error & { code?: string; problems?: string[] }; if (x.code === "auth") openAuth(() => location.reload()); else if (x.code === "credits") openBuy(); setError({ text: x.message, problems: x.problems }); }
    finally { setBusy(false); }
  };
  const working = <div className="mt-8 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-5 py-4" role="status"><div className="label flex items-center gap-2"><span className="live-dot" />Writing, compiling and testing</div><p className="mt-2 text-xs leading-relaxed text-dim">The contract is being written, compiled and run through its scenarios on a private chain. This takes one to three minutes. Keep this tab open.</p></div>;

  if (open) {
    const c = open, r = c.report, ctor = ((c.abi as unknown as { type: string; inputs?: AbiParameter[] }[]).find((x) => x.type === "constructor")?.inputs ?? []);
    const filled = ctor.every((p) => { const s = c.args.find((a) => a.name === p.name); return s?.kind === "owner" || p.type === "bool" || p.type === "string" || (values[p.name ?? ""] ?? "").trim() !== ""; });
    const linked = project.contracts?.custom?.find((x) => x.id === c.id);
    return (
      <Shell>
        <button className="label underline-offset-4 hover:underline" onClick={() => { setOpen(null); load(); }}>← All custom contracts</button>
        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3"><h3 className="display text-[clamp(2rem,4.5vw,3.25rem)]">{c.name}</h3><span className="label label-ink">{c.deployed ? "Deployed" : r.passed ? "Passed its checks" : "Did not pass"}</span></div>
        <p className="mt-4 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-ink">{c.origin === "blueprint" ? BLUEPRINT_NOTE : NOT_AUDITED}</p>
        <p className="mt-6 max-w-xl text-sm leading-relaxed text-dim">{c.summary}</p>

        {c.deployed && <>
          <dl className="mt-8 border-t border-line"><Row k="Contract"><a className="underline-offset-4 hover:underline" href={explorerAddress(c.deployed.address)} target="_blank" rel="noreferrer">{c.deployed.address}</a></Row><Row k="Deployed by">{c.deployed.deployer}</Row><Row k="Deploy transaction"><a className="underline-offset-4 hover:underline" href={explorerTx(c.deployed.txHash)} target="_blank" rel="noreferrer">{short(c.deployed.txHash)}</a></Row></dl>
          <div className="mt-6 flex flex-wrap gap-2"><button className="btn btn-solid" disabled={!canBuild || !linked} onClick={() => onAddToSite(`Add the custom contract "${c.name}" to the site using the kit's contract bindings (contract-live, contract-not-live, contract-read, contract-call): show its values and offer its actions to visitors, on its own page if the home page would get crowded. State next to the actions, in plain words, that the contract ${c.origin === "blueprint" ? "has" : "was written by AI and has"} not been audited. Keep the existing art direction.`)}>Add it to the site</button><a className="btn" href={explorerAddress(c.deployed.address)} target="_blank" rel="noreferrer">View on explorer</a></div>
          <Console contract={c} me={me} />
        </>}

        <div className="label mt-10">Who can do what</div>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-dim">{c.powers.map((p, i) => <li key={i}>{p}</li>)}</ul>
        <div className="label mt-8">What can go wrong</div>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-dim">{c.risks.map((p, i) => <li key={i}>{p}</li>)}</ul>

        <div className="label mt-10">Checks{r.repaired ? " · repaired once after the first run" : ""}</div>
        <dl className="mt-3 border-t border-line">
          <Row k="Compiler">{r.compiled ? `solc ${c.compiler.split("+")[0]}, no errors${r.warnings.length ? `, ${r.warnings.length} warning${r.warnings.length === 1 ? "" : "s"}` : ""}` : "did not compile"}</Row>
          <Row k="Studio rules">{r.rules.length ? r.rules.join(" ") : "followed (no imports, selfdestruct, delegatecall, tx.origin, assembly or immutables)"}</Row>
          <Row k="Scenarios">{r.scenarios.filter((s) => s.ok).length} of {r.scenarios.length} passed on a private chain</Row>
        </dl>
        <ul className="mt-2">{r.scenarios.map((s, i) => <li key={i} className="flex gap-3 border-b py-2.5 text-xs leading-relaxed" style={{ borderColor: "var(--line-soft)" }}><span className={`w-10 shrink-0 font-mono ${s.ok ? "text-dim" : "text-ink"}`}>{s.ok ? "ok" : "FAIL"}</span><span className="min-w-0"><span className={s.ok ? "text-dim" : "text-ink"}>{s.name}</span>{!s.ok && <span className="mt-1 block break-words text-faint">{s.detail}</span>}</span></li>)}</ul>
        {r.warnings.length > 0 && <ul className="mt-3 space-y-1 text-[0.6875rem] leading-relaxed text-faint">{r.warnings.map((w, i) => <li key={i}>Compiler warning: {w}</li>)}</ul>}
        {r.access.length > 0 && <>
          <div className="label mt-8">What happens when each function is called with empty values</div>
          <p className="mt-2 text-[0.6875rem] leading-relaxed text-faint">Tried on the private chain by a stranger and by the deployer. It shows where the contract refuses people. It is a hint, not proof: a call can also be refused because the values were empty.</p>
          <div className="mt-3 overflow-x-auto"><table className="w-full border-collapse font-mono text-[0.6875rem]"><thead><tr className="text-left text-faint"><th className="py-2 pr-4 font-normal">function</th><th className="py-2 pr-4 font-normal">a stranger</th><th className="py-2 font-normal">the deployer</th></tr></thead><tbody>{r.access.map((a) => <tr key={a.fn} className="border-t" style={{ borderColor: "var(--line-soft)" }}><td className="py-2 pr-4 text-ink">{a.fn}</td><td className={`py-2 pr-4 ${a.stranger === "accepted" ? "text-ink" : "text-dim"}`}>{a.stranger}</td><td className="py-2 text-dim">{a.owner}</td></tr>)}</tbody></table></div>
        </>}

        <button className="label mt-8 underline-offset-4 hover:underline" onClick={() => setShowSource((v) => !v)}>{showSource ? "Hide the source" : `Read the source (${c.source.split("\n").length} lines)`}</button>
        {showSource && <pre className="mt-3 max-h-[32rem] overflow-auto rounded-xl border border-[var(--line-soft)] bg-white/[0.03] p-4 font-mono text-[0.6875rem] leading-relaxed text-dim">{c.source}</pre>}

        {!c.deployed && <>
          <form className="mt-10 border-t border-line pt-7" onSubmit={(e) => { e.preventDefault(); if (revise.trim().length >= 12 && !busy) write(revise, c.id); }}>
            <div className="label">Change it</div>
            <textarea className={`${field} h-24 py-3 leading-relaxed`} value={revise} onChange={(e) => setRevise(e.target.value)} placeholder={r.passed ? "For example: add a maximum per wallet, or let people withdraw at any time." : "Say what should be different, or just ask it to fix what failed."} />
            <button className="btn mt-3" disabled={busy || revise.trim().length < 12}>{busy ? "Working" : "Rewrite and test again"}</button>
          </form>
          {busy && working}
          {error && <div role="alert" className="mt-4 text-xs leading-relaxed text-ink">{error.text}{error.problems?.length ? <ul className="mt-2 space-y-1 text-faint">{error.problems.map((p, i) => <li key={i} className="break-words">{p}</li>)}</ul> : null}</div>}
          {r.passed ? (
            <div className="mt-10 border-t border-line pt-7">
              <div className="label">Deploy it yourself</div>
              <DeployFlow project={project} onChanged={() => { onChanged(); view(c.id); load(); }} template={{ name: c.name, abi: c.abi as Abi, bytecode: c.bytecode, compiler: c.compiler }} valid={agree && filled} button="Review deployment"
                args={(owner) => ctor.map((p) => argValue(c.args.find((a) => a.name === p.name), p, values[p.name ?? ""] ?? "", owner))}
                review={[["Contract", `${c.name} (${c.origin === "blueprint" ? "Promis blueprint" : "AI written"}, not audited)`], ...ctor.map((p): [string, React.ReactNode] => { const s = c.args.find((a) => a.name === p.name); return [s?.label || p.name || p.type, s?.kind === "owner" ? "your wallet" : s?.kind === "secret" ? "set (only its fingerprint goes onchain)" : `${values[p.name ?? ""] ?? ""}${s?.kind === "duration" ? " days" : ""}`]; })]}>
                {ctor.map((p) => { const s = c.args.find((a) => a.name === p.name) ?? { name: p.name ?? "", label: p.name ?? p.type, help: "", kind: "text" as const, sandbox: "" }; return <ArgField key={p.name} spec={s} type={p.type} value={values[p.name ?? ""] ?? ""} onChange={(v) => setValues((x) => ({ ...x, [p.name ?? ""]: v }))} me={me} />; })}
                <label className="flex items-start gap-3 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-dim"><input type="checkbox" className="mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>I have read what this contract does, who can do what and what can go wrong. I understand that it {c.origin === "blueprint" ? "is a blueprint" : "was written by AI"}, that it has not been audited, and that I am responsible for deploying it and for what happens to funds sent to it.</span></label>
              </DeployFlow>
            </div>
          ) : <p className="mt-10 border-t border-line pt-7 text-xs leading-relaxed text-dim">This contract cannot be deployed from Promis because it did not pass its checks. Ask for a change above, or start over.</p>}
          <button className="mt-8 font-mono text-[0.6875rem] text-faint underline underline-offset-4 hover:text-ink" onClick={() => { if (window.confirm("Remove this draft?")) post(`${base}?id=${c.id}`, "DELETE").then(() => { setOpen(null); load(); }).catch(() => {}); }}>Remove this draft</button>
        </>}
      </Shell>
    );
  }
  return (
    <Shell>
      <div className="label">Contract Studio · written for this project</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Any contract, <em>written for you.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">Describe what the contract should do. Promis writes it in Solidity, compiles it and runs it through scenarios on a private chain. You read what it does, who can do what and how it was checked, and then you deploy it with your own wallet.</p>
      <p className="mt-5 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-ink">{NOT_AUDITED}</p>
      {list && list.length > 0 && <ul className="mt-8 border-t border-line">{list.map((c) => <li key={c.id} className="border-b" style={{ borderColor: "var(--line-soft)" }}><button className="flex w-full items-baseline justify-between gap-4 py-4 text-left" onClick={() => view(c.id)}><span className="min-w-0"><span className="block text-sm">{c.name}</span><span className="mt-1 block truncate text-xs text-dim">{c.summary}</span></span><span className="label shrink-0">{c.origin === "blueprint" ? "Blueprint · " : ""}{c.deployed ? "Deployed" : c.passed ? `Passed ${c.scenarios} scenarios` : `${c.failed} of ${c.scenarios} failed`}</span></button></li>)}</ul>}
      {prints.length > 0 && <div className="mt-9">
        <div className="label">Ready made, tested ahead of time, free</div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">{prints.map((b) => <button key={b.id} type="button" disabled={busy} onClick={() => write("", undefined, b.id)} className="rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-left transition-colors hover:border-dim disabled:opacity-40"><span className="block text-sm">{b.title}</span><span className="mt-1 block text-xs leading-relaxed text-dim">{b.pitch}</span></button>)}</div>
      </div>}
      <form className="mt-9" onSubmit={(e) => { e.preventDefault(); if (request.trim().length >= 12 && !busy) write(request); }}>
        <span className="label">Or describe your own. What should the contract do?</span>
        <textarea className={`${field} h-36 py-3 leading-relaxed`} value={request} onChange={(e) => setRequest(e.target.value)} maxLength={4000} placeholder="Say it the way you would explain it to a friend: who puts what in, what happens to it, who can take what out and when." />
        <div className="mt-3 flex flex-wrap gap-2">{IDEAS.map((t) => <button key={t} type="button" onClick={() => setRequest(t)} className="rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2 text-left text-[0.6875rem] leading-relaxed text-dim transition-colors hover:border-dim hover:text-ink">{t}</button>)}</div>
        <button className="btn btn-solid mt-5" disabled={busy || !available || request.trim().length < 12}>{busy ? "Working" : "Write and test the contract"}</button>
        {!available && <p className="mt-3 text-xs text-dim">No model provider is connected on this deployment, so the Studio cannot write contracts.</p>}
      </form>
      {busy && working}
      {error && <div role="alert" className="mt-4 text-xs leading-relaxed text-ink">{error.text}{error.problems?.length ? <ul className="mt-2 space-y-1 text-faint">{error.problems.map((p, i) => <li key={i} className="break-words">{p}</li>)}</ul> : null}</div>}
      <ul className="mt-9 space-y-2 border-t border-line pt-5 text-xs leading-relaxed text-dim">
        <li>It cannot use price feeds, randomness or other protocols unless you give it an address. Where an idea needs one, a named role supplies the value and the risks say so.</li>
        <li>A contract that fails any scenario cannot be deployed from here. You can ask for changes as often as you like before deploying. After deployment it can never be changed.</li>
        <li>For anything that will hold serious money, pay for an independent audit first. The source is yours and is included in the zip export.</li>
      </ul>
    </Shell>
  );
}

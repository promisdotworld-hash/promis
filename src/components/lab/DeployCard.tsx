"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { erc20Abi, formatEther, parseEther, type Abi, type AbiParameter, type Address, type Hex } from "viem";
import { explorerAddress, explorerTx, short, PONS } from "@/lib/chain";
import { STAKING, NFT, VESTING, AIRDROP, type TokenRef } from "@/lib/contracts";
import { FIELDS, TITLE, POWERS, EXPLAIN, WALLET_HELP, cardProblems, type DeployCard as Card, type CardKind } from "@/lib/deploy-card";
import { hasWallet, publicClient, walletClient } from "@/lib/wallet";
import { openAuth, openBuy } from "@/lib/account";
import type { StudioContract } from "@/lib/studio";
import type { Go } from "@/lib/store";
import { useDeploy, useAct, type DeployStage } from "./Templates";
import { lookup, fmt } from "./Contracts";
import { ArgField, argValue } from "./Studio";
import { useLaunch } from "./Launch";
import type { Project } from "./types";

const input = "mt-1 w-full rounded-md border border-line bg-void px-2.5 font-mono text-[0.6875rem] outline-none transition-colors duration-200 placeholder:text-faint focus:border-dim";
const ADDR = /^0x[a-fA-F0-9]{40}$/;
const TOKEN_KEYS = ["stakingToken", "rewardsToken", "token"];
type Props = { project: Project; card: Card; messageId: string; onChanged: () => void; onAddToSite: (instruction: string) => void; onOpen: (go: Go) => void; canBuild: boolean };
type Template = { name: string; abi: Abi; bytecode: Hex; compiler: string };

/**
 * Something Promis prepared in the chat: a contract to deploy or the token to launch. Every value can be changed in the card,
 * the fee is shown before anything is signed, the creator's own wallet signs, Promis checks the result onchain and links it,
 * and then adds it to the site. Written for someone who has never used a wallet.
 */
export function DeployCard(p: Props) {
  const [why, setWhy] = useState(false);
  const [wallet, setWallet] = useState(true);
  useEffect(() => { const t = setTimeout(() => setWallet(hasWallet()), 400); return () => clearTimeout(t); }, []);
  const Body = p.card.kind === "token" ? TokenBody : p.card.kind === "airdrop" ? AirdropBody : p.card.kind === "studio" ? StudioBody : TemplateBody;
  return (
    <div data-card={p.card.kind} className="ml-4 mt-3 rounded-xl border border-line p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="label min-w-0 truncate">{p.card.kind === "token" ? "Launch" : "Deploy"} · {TITLE[p.card.kind]}</span>
        <button type="button" className="shrink-0 whitespace-nowrap font-mono text-[0.625rem] text-dim underline-offset-4 hover:text-ink hover:underline" onClick={() => setWhy((v) => !v)}>{why ? "Hide" : "What is this?"}</button>
      </div>
      {why && <p className="mt-2 text-xs leading-relaxed text-silver">{EXPLAIN[p.card.kind]}</p>}
      {!wallet && (
        <div className="mt-3 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5">
          <div className="label">No wallet in this browser yet</div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-dim">{WALLET_HELP.map((h) => <li key={h}>{h}</li>)}</ol>
          <button type="button" className="mt-2 font-mono text-[0.625rem] text-dim underline underline-offset-4 hover:text-ink" onClick={() => setWallet(hasWallet())}>I have one now</button>
        </div>
      )}
      <Body {...p} />
    </div>
  );
}

// ---------- shared pieces ----------
function useTokens(v: Record<string, string>) {
  const [tokens, setTokens] = useState<Record<string, TokenRef | null | undefined>>({});
  const key = TOKEN_KEYS.map((k) => v[k] ?? "").join("|");
  useEffect(() => {
    let on = true;
    for (const k of TOKEN_KEYS) if (k in v) { setTokens((t) => ({ ...t, [k]: undefined })); lookup(v[k] ?? "").then((t) => on && setTokens((o) => ({ ...o, [k]: t }))); }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const reading = TOKEN_KEYS.some((k) => k in v && ADDR.test(v[k] ?? "") && tokens[k] === undefined);
  const bad = TOKEN_KEYS.some((k) => k in v && ADDR.test(v[k] ?? "") && tokens[k] === null);
  return { tokens, reading, bad };
}

function Fields({ kind, v, set, tokens, only }: { kind: CardKind; v: Record<string, string>; set: (k: string, val: string) => void; tokens?: Record<string, TokenRef | null | undefined>; only?: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-2.5 gap-y-2.5">
      {FIELDS[kind].filter((f) => !only || only.includes(f.key)).map((f) => {
        if (f.key === "durationDays" && v.lockKind === "lock") return null;
        const wide = f.address || f.area || f.wide || f.key === "name" || f.key === "label";
        const t = tokens?.[f.key];
        return (
          <label key={f.key} className={`block ${wide ? "col-span-2" : ""}`}>
            <span className="flex items-baseline justify-between gap-2"><span className="label">{f.key === "cliffDays" && v.lockKind === "lock" ? "Locked for (days)" : f.label}</span>{TOKEN_KEYS.includes(f.key) && v[f.key] ? <span className="font-mono text-[0.5625rem] text-dim">{t === undefined ? "Reading" : t ? t.symbol : "Not a token"}</span> : null}</span>
            {f.options ? (
              <span className="mt-1 flex gap-1">{f.options.map((o) => <button type="button" key={o} onClick={() => set(f.key, o)} className={`h-8 flex-1 rounded-md border font-mono text-[0.6875rem] transition-colors ${v[f.key] === o ? "border-dim bg-raised text-ink" : "border-line text-dim hover:text-ink"}`}>{o}</button>)}</span>
            ) : f.area ? (
              <textarea className={`${input} h-24 py-2 leading-relaxed`} value={v[f.key] ?? ""} spellCheck={false} onChange={(e) => set(f.key, e.target.value.slice(0, f.key === "list" ? 2_400_000 : 1500))} placeholder={f.key === "list" ? "0x1234…abcd, 1500" : undefined} />
            ) : (
              <input className={`${input} h-8`} value={v[f.key] ?? ""} inputMode={f.mode} spellCheck={false} placeholder={f.address ? "0x…" : undefined}
                onChange={(e) => set(f.key, f.key === "symbol" ? e.target.value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase() : f.address ? e.target.value.trim() : e.target.value.slice(0, 40))} />
            )}
            {f.hint && <span className="mt-1 block text-[0.625rem] leading-snug text-faint">{f.hint}</span>}
          </label>
        );
      })}
    </div>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-3 text-xs leading-relaxed text-dim">{children}</p>;
const Problems = ({ list }: { list: string[] }) => list.length ? <ul className="mt-2 space-y-0.5 text-xs text-silver">{list.map((x) => <li key={x}>{x}</li>)}</ul> : null;
const Err = ({ text }: { text: string | null }) => text ? <p role="alert" className="mt-2 break-words text-xs leading-relaxed text-ink">{text}</p> : null;
const Pair = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-3"><dt className="text-dim">{k}</dt><dd className="min-w-0 break-all text-right text-ink">{v}</dd></div>;

function Confirm({ rows, note, button, onGo, onBack }: { rows: [string, React.ReactNode][]; note: string; button: string; onGo: () => void; onBack: () => void }) {
  return (
    <div className="mt-3">
      <dl className="space-y-1 font-mono text-[0.6875rem]">{rows.map(([k, v]) => <Pair key={k} k={k} v={v} />)}</dl>
      <Note>{note}</Note>
      <div className="mt-3 flex gap-2"><button className="btn btn-sm btn-solid" onClick={onGo}>{button}</button><button className="btn btn-sm" onClick={onBack}>Back</button></div>
    </div>
  );
}
function Working({ stage, hash }: { stage: DeployStage; hash: string | null }) {
  return (
    <div className="mt-3" role="status">
      <p className="label flex items-center gap-2"><span className="live-dot" />{stage === "wallet" ? "Confirm in your wallet" : stage === "mining" ? "Waiting for Robinhood Chain" : "Checking it onchain"}</p>
      {stage === "wallet" && <p className="mt-2 text-xs leading-relaxed text-dim">Your wallet shows what you sign and the fee. Check it and press confirm there.</p>}
      {hash && <p className="mt-2 font-mono text-[0.6875rem] text-dim"><a className="underline-offset-4 hover:underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">{short(hash)}</a></p>}
      <p className="mt-2 text-[0.625rem] text-faint">Keep this tab open.</p>
    </div>
  );
}
function Live({ address, tx, check, bound, after, canBuild, onAddToSite, setBound, children }: { address: string; tx?: string; check: string; bound: boolean; after: string; canBuild: boolean; onAddToSite: (i: string) => void; setBound: (b: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="mt-3 space-y-2.5">
      <p className="flex items-center gap-2 text-xs text-ink"><span className="live-dot" />Live at <a className="font-mono underline-offset-4 hover:underline" href={explorerAddress(address)} target="_blank" rel="noreferrer">{short(address)}</a></p>
      <p className="text-xs leading-relaxed text-dim">{check}{tx ? <> <a className="underline underline-offset-4" href={explorerTx(tx)} target="_blank" rel="noreferrer">Transaction</a>.</> : null}</p>
      {bound && <p className="text-xs leading-relaxed text-silver">Promis is adding it to the site now.</p>}
      <div className="flex flex-wrap gap-2">
        {!bound && <button className="btn btn-sm btn-solid" disabled={!canBuild} onClick={() => { setBound(true); onAddToSite(after); }}>Add it to the site</button>}
        {children}
      </div>
    </div>
  );
}
/** After a deploy is linked: refresh the project, then add it to the site as one change. */
function useAfter({ onChanged, onAddToSite, canBuild }: Props) {
  const [bound, setBound] = useState(false);
  const done = useCallback((after: string) => { onChanged(); if (canBuild && after) { setBound(true); onAddToSite(after); } }, [onChanged, onAddToSite, canBuild]);
  return { bound, setBound, done };
}

// ---------- staking, NFT collection, token lock ----------
const TEMPLATES = { staking: STAKING, nft: NFT, vesting: VESTING } as const;
const NEXT: Record<"staking" | "nft" | "vesting", [string, Go]> = { staking: ["Fund rewards", "contracts:staking"], nft: ["Open the sale", "contracts:nft"], vesting: ["Send tokens to it", "contracts:vesting"] };

function TemplateBody(p: Props) {
  const { project, card, onOpen, canBuild, onAddToSite } = p;
  const kind = card.kind as "staking" | "nft" | "vesting";
  const [v, setV] = useState<Record<string, string>>(card.v);
  const set = (k: string, val: string) => setV((o) => ({ ...o, [k]: val }));
  const { tokens, reading, bad } = useTokens(v);
  const [home, setHome] = useState<string | null>(kind === "nft" ? null : "");
  useEffect(() => { if (kind === "nft") fetch(`/api/projects/${project.id}/cloud`, { cache: "no-store" }).then((r) => r.json()).then((j) => setHome(j.url ? `${j.url}/api/nft/` : "")).catch(() => setHome("")); }, [kind, project.id, project.site?.slug]);
  const a = useAfter(p);
  const d = useDeploy(project.id, TEMPLATES[kind], () => a.done(card.after));

  const c = project.contracts ?? {}, lock = c.vesting?.find((l) => l.label === card.v.label);
  const linked = kind === "staking" ? c.staking : kind === "nft" ? c.nft : lock;
  const problems = useMemo(() => [...cardProblems({ ...card, v }), ...(bad ? ["One of the addresses is not a token on Robinhood Chain."] : [])], [card, v, bad]);
  const needsToken = TOKEN_KEYS.some((k) => k in v && !v[k]) && !project.token;
  const args = (owner: Address): unknown[] => kind === "staking" ? [v.stakingToken, v.rewardsToken, owner]
    : kind === "nft" ? [v.name.trim(), v.symbol.toUpperCase(), home ?? "", BigInt(v.supply), parseEther(v.price), BigInt(v.perWallet), BigInt(v.reserved), owner]
    : [v.token, v.beneficiary, 0n, BigInt(Number(v.cliffDays) * 86400), v.lockKind === "lock" ? 0n : BigInt(Number(v.durationDays) * 86400)];
  const sym = (k: string) => tokens[k]?.symbol;
  const headline = kind === "staking" ? `Stake ${sym("stakingToken") ?? "the token"}, earn ${sym("rewardsToken") ?? "rewards"}`
    : kind === "nft" ? `${v.name || "Collection"}, ${Number(v.supply || 0).toLocaleString("en-US")} pieces${Number(v.price) > 0 ? ` at ${v.price} ETH` : ", free mint"}`
    : `${v.label || "Locked tokens"}, ${v.lockKind === "lock" ? `locked ${v.cliffDays} days` : `vesting over ${v.durationDays} days`}`;

  return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">{headline}</p>
    {linked ? (
      <Live address={linked.address} tx={linked.txHash} check={`Checked onchain: the code is the tested ${TEMPLATES[kind].name} template, byte for byte.`} bound={a.bound} setBound={a.setBound} after={card.after} canBuild={canBuild} onAddToSite={onAddToSite}>
        <button className="btn btn-sm" onClick={() => onOpen(NEXT[kind][1])}>{NEXT[kind][0]}</button>
      </Live>
    ) : d.stage === "form" || d.stage === "error" ? (
      <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (!problems.length && !reading) d.estimate(args); }}>
        <Fields kind={kind} v={v} set={set} tokens={tokens} />
        {needsToken && <p className="mt-3 text-xs leading-relaxed text-silver">This waits for the token. Launch it first, or paste the address of any ERC-20 on Robinhood Chain. <button type="button" className="underline underline-offset-4" onClick={() => onOpen("token")}>Open the Token tab</button></p>}
        {kind === "nft" && home === "" && <Note>The site is not published yet, so the collection starts without artwork. You can set it later in the Contracts tab.</Note>}
        <Note>{POWERS[kind]}</Note>
        {!needsToken && <Problems list={problems} />}
        <Err text={d.error} />
        <div className="mt-3 flex items-center gap-3"><button className="btn btn-sm btn-solid" disabled={problems.length > 0 || reading || home === null}>Review</button><span className="text-[0.625rem] leading-snug text-faint">Nothing is signed until the next step.</span></div>
      </form>
    ) : d.stage === "confirm" ? (
      <Confirm rows={[["Network", "Robinhood Chain mainnet"], ["Owner", "your wallet"], ["Network fee", d.cost ? `about ${Number(d.cost).toFixed(6)} ETH` : "-"]]}
        note={`A real transaction that cannot be undone. The contract is a tested Promis template. It has not been independently audited.${canBuild ? " Once it is live, Promis adds it to your site as one change." : ""}`}
        button="Deploy with my wallet" onGo={() => d.deploy(args, kind === "vesting" ? v.label.trim() : undefined)} onBack={() => d.setStage("form")} />
    ) : <Working stage={d.stage} hash={d.hash} />}
  </>);
}

// ---------- airdrop ----------
interface Draft { root: string; token: string; symbol: string; decimals: number; total: string; totalText: string; recipients: number }
function AirdropBody(p: Props) {
  const { project, card, canBuild, onAddToSite } = p;
  const [v, setV] = useState<Record<string, string>>(card.v);
  const set = (k: string, val: string) => { setV((o) => ({ ...o, [k]: val })); if (k !== "days") setDraft(null); };
  const { tokens, reading, bad } = useTokens(v);
  const [draft, setDraft] = useState<Draft | null>(null); const [checking, setChecking] = useState(false); const [listError, setListError] = useState<string | null>(null);
  const a = useAfter(p);
  const d = useDeploy(project.id, AIRDROP, () => a.done(card.after));
  const drop = project.contracts?.airdrop;
  const problems = useMemo(() => [...cardProblems({ ...card, v }), ...(bad ? ["The address is not a token on Robinhood Chain."] : [])], [card, v, bad]);
  const check = async () => {
    setChecking(true); setListError(null);
    try { const r = await fetch(`/api/projects/${project.id}/airdrop`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: v.token, list: v.list }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "The list could not be read."); setDraft(j.draft); }
    catch (e) { setListError((e as Error).message); setDraft(null); } finally { setChecking(false); }
  };
  const args = (owner: Address): unknown[] => [v.token, draft!.root, BigInt(Math.floor(Date.now() / 1000) + Number(v.days) * 86400), owner];

  // funding, once it is live: exactly what is still owed, from the creator's wallet
  const [owed, setOwed] = useState<bigint | null>(null);
  const read = useCallback(() => {
    if (!drop) return;
    const address = drop.address as Address;
    Promise.all([publicClient.readContract({ address, abi: AIRDROP.abi, functionName: "totalClaimed" }) as Promise<bigint>, publicClient.readContract({ address: drop.token.address as Address, abi: erc20Abi, functionName: "balanceOf", args: [address] })])
      .then(([claimed, balance]) => { const o = BigInt(drop.total) - claimed - balance; setOwed(o > 0n ? o : 0n); }).catch(() => {});
  }, [drop]);
  useEffect(() => { read(); }, [read]);
  const act = useAct(read);

  return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">{drop ? `${fmt(BigInt(drop.total), drop.token.decimals, 2)} ${drop.token.symbol} to ${drop.recipients.toLocaleString("en-US")} wallets` : draft ? `${draft.totalText} ${draft.symbol} to ${draft.recipients.toLocaleString("en-US")} wallets` : `Tokens to a list of wallets, open ${v.days} days`}</p>
    {drop ? (
      <Live address={drop.address} tx={drop.txHash} check="Checked onchain: the code is the tested PromisAirdrop template, and its list is the one you checked here." bound={a.bound} setBound={a.setBound} after={card.after} canBuild={canBuild} onAddToSite={onAddToSite}>
        {owed !== null && owed > 0n && <button className="btn btn-sm" disabled={!!act.busy} onClick={() => act.run("Send the tokens", "The airdrop is funded. People can claim.", async (me) => {
          const bal = await publicClient.readContract({ address: drop.token.address as Address, abi: erc20Abi, functionName: "balanceOf", args: [me] });
          if (bal < owed) throw new Error(`This wallet holds ${fmt(bal, drop.token.decimals)} ${drop.token.symbol}. The airdrop needs ${fmt(owed, drop.token.decimals)}.`);
          return walletClient(me).writeContract({ address: drop.token.address as Address, abi: erc20Abi, functionName: "transfer", args: [drop.address as Address, owed] });
        })}>Send {fmt(owed, drop.token.decimals)} {drop.token.symbol} to it</button>}
        {owed === 0n && <span className="self-center text-xs text-dim">Funded. People can claim.</span>}
      </Live>
    ) : d.stage === "form" || d.stage === "error" ? (
      <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (draft && !problems.length) d.estimate(args); else if (!problems.length && !reading) check(); }}>
        <Fields kind="airdrop" v={v} set={set} tokens={tokens} />
        {!v.token && !project.token && <Note>This waits for the token, or paste the address of any ERC-20 on Robinhood Chain.</Note>}
        {draft && <dl className="mt-3 space-y-1 font-mono text-[0.6875rem]"><Pair k="Wallets" v={draft.recipients.toLocaleString("en-US")} /><Pair k="Total" v={`${draft.totalText} ${draft.symbol}`} /></dl>}
        <Note>{POWERS.airdrop}{project.site ? "" : " Publish the site before people claim: they get their proof from it."}</Note>
        <Problems list={problems} />
        <Err text={listError ?? d.error} />
        <div className="mt-3 flex items-center gap-3"><button className="btn btn-sm btn-solid" disabled={problems.length > 0 || reading || checking}>{checking ? "Reading the list" : draft ? "Review" : "Check the list"}</button><span className="text-[0.625rem] leading-snug text-faint">Nothing is signed until you deploy.</span></div>
      </form>
    ) : d.stage === "confirm" ? (
      <Confirm rows={[["Network", "Robinhood Chain mainnet"], ["Wallets", draft?.recipients.toLocaleString("en-US") ?? "-"], ["Open for", `${v.days} days`], ["Network fee", d.cost ? `about ${Number(d.cost).toFixed(6)} ETH` : "-"]]}
        note="A real transaction that cannot be undone, and the list can never change. After this you send the tokens to it from this card. It has not been independently audited."
        button="Deploy with my wallet" onGo={() => d.deploy(args)} onBack={() => d.setStage("form")} />
    ) : <Working stage={d.stage} hash={d.hash} />}
  </>);
}

// ---------- custom contract from the Studio ----------
function StudioBody(p: Props) {
  const { project, card, messageId, canBuild, onAddToSite, onOpen } = p;
  const base = `/api/projects/${project.id}/studio`;
  const [request, setRequest] = useState(card.v.request ?? "");
  const [id, setId] = useState<string | undefined>(card.v.id);
  const [c, setC] = useState<StudioContract | null>(null);
  const [writing, setWriting] = useState(false); const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({}); const [agree, setAgree] = useState(false);
  useEffect(() => { if (id && !c) fetch(`${base}?id=${id}`, { cache: "no-store" }).then((r) => r.json()).then((j) => j.contract && setC(j.contract)).catch(() => {}); }, [id, c, base]);
  const write = async () => {
    setWriting(true); setError(null);
    try {
      const r = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(card.v.blueprint ? { blueprint: card.v.blueprint, card: messageId } : { request: request.trim(), card: messageId }) }); const j = await r.json();
      if (!r.ok) { if (j.code === "auth") openAuth(() => location.reload()); else if (j.code === "credits") openBuy(); throw new Error(j.error || "The contract could not be written."); }
      setC(j.contract); setId(j.contract.id);
    } catch (e) { setError((e as Error).message); } finally { setWriting(false); }
  };
  const template: Template = c ? { name: c.name, abi: c.abi as Abi, bytecode: c.bytecode, compiler: c.compiler } : { name: "", abi: [], bytecode: "0x", compiler: "" };
  const ctor = c ? ((c.abi as unknown as { type: string; inputs?: AbiParameter[] }[]).find((x) => x.type === "constructor")?.inputs ?? []) : [];
  const after = c ? `Add the custom contract "${c.name}" to the site using the kit's contract bindings (contract-live, contract-not-live, contract-read, contract-call): show its values and offer its actions to visitors, on its own page if the home page would get crowded. State next to the actions, in plain words, that the contract ${c.origin === "blueprint" ? "has" : "was written by AI and has"} not been audited. Keep the existing art direction.` : card.after;
  const a = useAfter(p);
  const d = useDeploy(project.id, template, () => a.done(after));
  const linked = c ? project.contracts?.custom?.find((x) => x.id === c.id) : undefined;
  const filled = !!c && ctor.every((q) => { const s = c.args.find((x) => x.name === q.name); return s?.kind === "owner" || q.type === "bool" || q.type === "string" || (values[q.name ?? ""] ?? "").trim() !== ""; });
  const args = (owner: Address) => ctor.map((q) => argValue(c!.args.find((x) => x.name === q.name), q, values[q.name ?? ""] ?? "", owner));

  if (!c && card.v.blueprint && !id) return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">A ready made Promis contract, tested ahead of time</p>
    <Note>Promis wrote this contract in advance and it passes all of its scenarios on a private chain. It is free to prepare and nothing is deployed in this step. Tested is not the same as audited.</Note>
    <Err text={error} />
    {writing ? <p className="label mt-3 flex items-center gap-2"><span className="live-dot" />Compiling and running its scenarios</p> : <button type="button" className="btn btn-sm btn-solid mt-3" onClick={write}>Prepare it</button>}
  </>);
  if (!c) return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">{id ? "Loading the contract" : "Written, compiled and tested for this project"}</p>
    {!id && <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (request.trim().length >= 12 && !writing) write(); }}>
      <Fields kind="studio" v={{ request }} set={(_k, val) => setRequest(val)} />
      <Note>Promis writes it in Solidity, compiles it and runs it through scenarios on a private chain. It takes one to three minutes and uses credits like the Contract Studio. Nothing is deployed in this step.</Note>
      <Err text={error} />
      {writing ? <p className="label mt-3 flex items-center gap-2"><span className="live-dot" />Writing, compiling and testing</p> : <button className="btn btn-sm btn-solid mt-3" disabled={request.trim().length < 12}>Write and test it</button>}
    </form>}
  </>);
  const r = c.report, failed = r.scenarios.filter((s) => !s.ok).length;
  return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">{c.name}</p>
    <p className="mt-1 text-xs leading-relaxed text-dim">{c.summary}</p>
    <p className="mt-2 font-mono text-[0.6875rem] text-silver">{r.passed ? `Passed all ${r.scenarios.length} scenarios` : `${failed} of ${r.scenarios.length} scenarios failed`} · <button type="button" className="underline underline-offset-4" onClick={() => onOpen("contracts:studio")}>Read the source and the checks</button></p>
    {linked ? (
      <Live address={linked.address} tx={linked.txHash} check="Checked onchain: the code is exactly what the Studio compiled and tested." bound={a.bound} setBound={a.setBound} after={after} canBuild={canBuild} onAddToSite={onAddToSite} />
    ) : !r.passed ? (
      <Note>It did not pass its checks, so it cannot be deployed. Open it in the Contract Studio and ask for a change, or ask me here what went wrong.</Note>
    ) : d.stage === "form" || d.stage === "error" ? (
      <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (agree && filled) d.estimate(args); }}>
        {ctor.map((q) => { const s = c.args.find((x) => x.name === q.name) ?? { name: q.name ?? "", label: q.name ?? q.type, help: "", kind: "text" as const, sandbox: "" }; return <ArgField key={q.name} spec={s} type={q.type} value={values[q.name ?? ""] ?? ""} onChange={(val) => setValues((x) => ({ ...x, [q.name ?? ""]: val }))} me={null} />; })}
        <Note>{POWERS.studio}</Note>
        <label className="flex items-start gap-2.5 text-xs leading-relaxed text-dim"><input type="checkbox" className="mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>I have read what it does, I understand it was written by AI and not audited, and I am responsible for deploying it and for funds sent to it.</span></label>
        <Err text={d.error} />
        <button className="btn btn-sm btn-solid" disabled={!agree || !filled}>Review</button>
      </form>
    ) : d.stage === "confirm" ? (
      <Confirm rows={[["Network", "Robinhood Chain mainnet"], ["Contract", `${c.name}, not audited`], ["Network fee", d.cost ? `about ${Number(d.cost).toFixed(6)} ETH` : "-"]]}
        note={`A real transaction that cannot be undone. Once deployed, the contract can never be changed.${canBuild ? " Once it is live, Promis adds it to your site as one change." : ""}`}
        button="Deploy with my wallet" onGo={() => d.deploy(args)} onBack={() => d.setStage("form")} />
    ) : <Working stage={d.stage} hash={d.hash} />}
  </>);
}

// ---------- token launch through Pons ----------
function TokenBody(p: Props) {
  const { project, card, canBuild, onAddToSite, onOpen } = p;
  const [v, setV] = useState<Record<string, string>>(card.v);
  const set = (k: string, val: string) => setV((o) => ({ ...o, [k]: val }));
  const [mark, setMark] = useState(true); const [anyway, setAnyway] = useState(false);
  const a = useAfter(p);
  const L = useLaunch(project, () => a.done(card.after));
  const [site, setSite] = useState("");
  useEffect(() => { if (project.site) fetch(`/api/projects/${project.id}/cloud`, { cache: "no-store" }).then((r) => r.json()).then((j) => setSite(j.url ?? "")).catch(() => {}); }, [project.id, project.site]);
  const missing = project.advice?.ready?.missing ?? [];
  const taxOk = !L.chain || Math.round(Number(v.tax || 0) * 100) <= L.chain.maxTax;
  const problems = [...cardProblems({ ...card, v }), ...(taxOk ? [] : [`Pons allows a tax of at most ${(L.chain!.maxTax / 100).toString()}%.`])];
  const go = async () => {
    let logo = "";
    if (mark) { const r = await fetch(`/api/projects/${project.id}/logo`, { method: "POST" }).catch(() => null); const j = r ? await r.json().catch(() => ({})) : {}; if (r?.ok) logo = j.url ?? ""; }
    L.launch({ name: v.name, symbol: v.symbol, description: v.description, logo, website: site, twitter: "", telegram: "", tax: v.tax || "0" });
  };
  const t = project.token;
  if (t) return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">{t.name} ({t.symbol})</p>
    <Live address={t.address} tx={t.txHash} check="Checked onchain: the launch came from the Pons factory and was sent by your wallet." bound={a.bound} setBound={a.setBound} after={card.after} canBuild={canBuild} onAddToSite={onAddToSite}>
      <a className="btn btn-sm" href={PONS.site} target="_blank" rel="noreferrer">Trade on Pons</a>
      <button className="btn btn-sm" onClick={() => onOpen("token")}>Open the Token tab</button>
    </Live>
  </>);
  const working = L.stage === "wallet" || L.stage === "mining" || L.stage === "verifying";
  return (<>
    <p className="mt-2 text-[0.8125rem] text-ink">{v.name || "Your token"} ({v.symbol || "TICKER"}) on Robinhood Chain</p>
    {working ? <Working stage={L.stage} hash={L.hash} /> : L.stage === "confirm" ? (
      <Confirm rows={[["Network", "Robinhood Chain mainnet"], ["Supply", `${PONS.supply}, fixed`], ["Launch fee", L.chain ? `${formatEther(L.chain.fee)} ETH + network fee` : "Reading"], ["Creator tax", `${v.tax || 0}% of trades to your wallet`], ["Logo", mark ? "the project mark" : "none"], ["Website", site || "none yet"]]}
        note="This is public and cannot be undone: name and ticker can never change. Launching a token may have legal and tax consequences where you live, and that responsibility is yours. Pons, not Promis, runs the launch contracts."
        button="Launch with my wallet" onGo={go} onBack={() => L.setStage("form")} />
    ) : (
      <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (!problems.length && (!missing.length || anyway)) L.setStage("confirm"); }}>
        <Fields kind="token" v={v} set={set} />
        <label className="mt-2.5 flex items-center gap-2 text-xs text-dim"><input type="checkbox" checked={mark} onChange={(e) => setMark(e.target.checked)} />Use the project mark as the logo</label>
        <Note>{POWERS.token}</Note>
        {missing.length > 0 && (
          <div className="mt-3 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5">
            <p className="text-xs leading-relaxed text-silver">Still open before launch: {missing.slice(0, 5).join("; ")}. A launch is public and cannot be undone, so finish these first unless you are sure.</p>
            <label className="mt-2 flex items-center gap-2 text-xs text-dim"><input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} />I want to launch now anyway</label>
          </div>
        )}
        <Problems list={problems} />
        <Err text={L.error} />
        <div className="mt-3 flex items-center gap-3"><button className="btn btn-sm btn-solid" disabled={problems.length > 0 || (missing.length > 0 && !anyway) || !L.chain}>Review</button><span className="text-[0.625rem] leading-snug text-faint">Nothing is signed until the next step.</span></div>
      </form>
    )}
  </>);
}

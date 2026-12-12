"use client";
import { useCallback, useEffect, useState } from "react";
import { encodeDeployData, erc20Abi, formatEther, formatUnits, isAddress, parseUnits, type Address } from "viem";
import { explorerAddress, explorerTx, short } from "@/lib/chain";
import { STAKING, type TokenRef } from "@/lib/contracts";
import { connectWallet, publicClient, walletClient, useWallet } from "@/lib/wallet";
import type { Project } from "./types";
import { NftPanel, AirdropPanel, VestingPanel } from "./Templates";
import { StudioPanel } from "./Studio";

type Stage = "form" | "confirm" | "wallet" | "mining" | "verifying" | "error";
export const field = "mt-2 h-11 w-full rounded-xl border border-[var(--line-soft)] bg-white/[0.03] bg-void px-3.5 font-mono text-xs outline-none transition-colors duration-200 placeholder:text-faint focus:border-dim";
export const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex items-baseline justify-between gap-6 border-b py-3" style={{ borderColor: "var(--line-soft)" }}><span className="label">{k}</span><span className="min-w-0 break-all text-right font-mono text-xs text-ink">{children}</span></div>;
export const msg = (e: unknown) => { const m = e as { shortMessage?: string; message?: string }; return m.shortMessage || m.message || "Failed"; };
export const fmt = (v: bigint, d: number, digits = 4) => { const n = Number(formatUnits(v, d)); return n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 0 : digits }); };
export const AUDIT = "Automated tests cover this contract. It has not been independently audited. Deploying and funding it are your decisions and use real funds.";

export async function lookup(a: string): Promise<TokenRef | null> {
  if (!isAddress(a)) return null;
  const address = a as Address;
  const [symbol, decimals] = await Promise.all([publicClient.readContract({ address, abi: erc20Abi, functionName: "symbol" }).catch(() => null), publicClient.readContract({ address, abi: erc20Abi, functionName: "decimals" }).catch(() => null)]);
  return symbol == null || decimals == null ? null : { address, symbol, decimals };
}
export function TokenField({ label, value, onChange, token, hint }: { label: string; value: string; onChange: (v: string) => void; token: TokenRef | null | undefined; hint: string }) {
  return (
    <label className="block"><span className="flex items-baseline justify-between"><span className="label">{label}</span><span className="font-mono text-[0.6875rem] text-dim">{value === "" ? "" : token === undefined ? "Reading chain" : token ? `${token.symbol} · ${token.decimals} decimals` : "Not a token on Robinhood Chain"}</span></span>
      <input className={field} value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="0x…" spellCheck={false} />
      <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-faint">{hint}</span>
    </label>
  );
}

/** Contract templates. The creator's wallet deploys; Promis verifies the deployed bytecode onchain before linking it. */
export function Contracts(props: { project: Project; onChanged: () => void; onAddToSite: (instruction: string) => void; canBuild: boolean; initial?: string }) {
  const c = props.project.contracts ?? {};
  const tabs = [{ id: "staking", label: "Staking", live: !!c.staking }, { id: "nft", label: "NFT collection", live: !!c.nft }, { id: "airdrop", label: "Airdrop", live: !!c.airdrop }, { id: "vesting", label: "Token locks", live: !!c.vesting?.length }, { id: "studio", label: "Custom (AI)", live: !!c.custom?.length }] as const;
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>(tabs.find((t) => t.id === props.initial)?.id ?? "staking");
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-4 py-2 md:px-8" role="tablist" aria-label="Contract templates">
        {tabs.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-[0.8125rem] transition-colors lg:h-auto lg:py-1.5 lg:text-xs ${tab === t.id ? "bg-raised text-ink" : "text-dim hover:text-ink"}`}>{t.label}{t.live && <span className="live-dot" aria-label="deployed" />}</button>)}
      </div>
      <div className="min-h-0 flex-1">{tab === "staking" ? <Staking {...props} /> : tab === "nft" ? <NftPanel {...props} /> : tab === "airdrop" ? <AirdropPanel {...props} /> : tab === "vesting" ? <VestingPanel {...props} /> : <StudioPanel {...props} />}</div>
    </div>
  );
}
function Staking({ project, onChanged, onAddToSite, canBuild }: { project: Project; onChanged: () => void; onAddToSite: (instruction: string) => void; canBuild: boolean }) {
  const session = useWallet();
  const st = project.contracts?.staking;
  const [stk, setStk] = useState(project.token?.address ?? "");
  const [rwd, setRwd] = useState(project.token?.address ?? "");
  const [stkT, setStkT] = useState<TokenRef | null | undefined>(undefined);
  const [rwdT, setRwdT] = useState<TokenRef | null | undefined>(undefined);
  const [stage, setStage] = useState<Stage>("form");
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [cost, setCost] = useState<string | null>(null);
  useEffect(() => { let on = true; setStkT(undefined); lookup(stk).then((t) => on && setStkT(t)); return () => { on = false; }; }, [stk]);
  useEffect(() => { let on = true; setRwdT(undefined); lookup(rwd).then((t) => on && setRwdT(t)); return () => { on = false; }; }, [rwd]);

  // ---- live state of a deployed contract ----
  const [live, setLive] = useState<{ total: bigint; rate: bigint; finish: number; sweepable: bigint; balance: bigint } | null>(null);
  const read = useCallback(() => {
    if (!st) return;
    const address = st.address as Address, c = (functionName: string) => publicClient.readContract({ address, abi: STAKING.abi, functionName }) as Promise<bigint>;
    Promise.all([c("totalStaked"), c("rewardRate"), c("periodFinish"), c("sweepable"), publicClient.readContract({ address: st.rewardsToken.address as Address, abi: erc20Abi, functionName: "balanceOf", args: [address] })])
      .then(([total, rate, finish, sweepable, balance]) => setLive({ total, rate, finish: Number(finish), sweepable, balance })).catch(() => {});
  }, [st]);
  useEffect(() => { read(); const id = setInterval(read, 15000); return () => clearInterval(id); }, [read]);

  const [amount, setAmount] = useState(""); const [days, setDays] = useState("30");
  const [busy, setBusy] = useState<string | null>(null); const [note, setNote] = useState<string | null>(null);

  async function account() {
    const a = (await connectWallet()) as Address;
    if (session.address !== a.toLowerCase()) { const s = await session.connect(); if (!s) throw new Error("Sign in with this wallet to continue."); }
    return a;
  }

  async function estimate() {
    setError(null);
    try {
      const a = await account();
      const data = encodeDeployData({ abi: STAKING.abi, bytecode: STAKING.bytecode, args: [stk as Address, rwd as Address, a] });
      const [gas, price] = await Promise.all([publicClient.estimateGas({ account: a, data }), publicClient.getGasPrice()]);
      setCost(formatEther(gas * price)); setStage("confirm");
    } catch (e) { setError(msg(e)); setStage("error"); }
  }
  async function deploy() {
    setError(null); setStage("wallet");
    try {
      const a = await account();
      const tx = await walletClient(a).deployContract({ abi: STAKING.abi, bytecode: STAKING.bytecode, args: [stk as Address, rwd as Address, a] });
      setHash(tx); setStage("mining");
      const receipt = await publicClient.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction reverted. No contract was created.");
      setStage("verifying");
      const res = await fetch(`/api/projects/${project.id}/contracts`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ txHash: tx }) });
      const j = await res.json();
      if (!res.ok) throw new Error(`Contract deployed, but linking failed: ${j.error}. Transaction ${tx}`);
      onChanged();
    } catch (e) { setError(msg(e)); setStage("error"); }
  }
  async function fund() {
    if (!st) return; setNote(null);
    try {
      const a = await account(); const address = st.address as Address, token = st.rewardsToken.address as Address;
      const wei = parseUnits(amount, st.rewardsToken.decimals), secs = BigInt(Math.round(Number(days) * 86400));
      const [bal, allowance] = await Promise.all([publicClient.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [a] }), publicClient.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [a, address] })]);
      if (bal < wei) throw new Error(`This wallet holds ${fmt(bal, st.rewardsToken.decimals)} ${st.rewardsToken.symbol}. That is less than the amount.`);
      if (allowance < wei) { // exact amount, never unlimited
        setBusy(`Step 1 of 2: approve ${st.rewardsToken.symbol} in your wallet`);
        const h = await walletClient(a).writeContract({ address: token, abi: erc20Abi, functionName: "approve", args: [address, wei] });
        setBusy("Waiting for the approval"); await publicClient.waitForTransactionReceipt({ hash: h });
      }
      setBusy("Confirm the funding in your wallet");
      const { request } = await publicClient.simulateContract({ address, abi: STAKING.abi, functionName: "fund", args: [wei, secs], account: a });
      const h = await walletClient(a).writeContract(request);
      setBusy("Waiting for confirmation"); const r = await publicClient.waitForTransactionReceipt({ hash: h });
      if (r.status !== "success") throw new Error("The transaction reverted.");
      setAmount(""); setNote("Rewards are running."); read();
    } catch (e) { setNote(msg(e)); } finally { setBusy(null); }
  }
  async function sweep() {
    if (!st) return; setNote(null);
    try {
      const a = await account(); setBusy("Confirm in your wallet");
      const { request } = await publicClient.simulateContract({ address: st.address as Address, abi: STAKING.abi, functionName: "sweep", args: [a], account: a });
      const h = await walletClient(a).writeContract(request);
      setBusy("Waiting for confirmation"); await publicClient.waitForTransactionReceipt({ hash: h }); setNote("Undistributed rewards returned to your wallet."); read();
    } catch (e) { setNote(msg(e)); } finally { setBusy(null); }
  }

  if (st) {
    const isOwner = session.address === st.owner, active = !!live && live.finish * 1000 > Date.now();
    const d = Number(days), okFund = /^\d*\.?\d+$/.test(amount) && Number(amount) > 0 && d >= 1 / 24 && d <= 1825;
    const hasKit = Object.keys(project.versions.find((v) => v.n === project.current)?.files ?? {}).some((k) => k.endsWith("promis-chain.js"));
    return (
      <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
        <div className="label">Contracts · live on Robinhood Chain</div>
        <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Stake {st.stakingToken.symbol}, <em>earn {st.rewardsToken.symbol}.</em></h3>
        <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
          <div><dt className="label">Total staked</dt><dd className="mt-1.5 font-mono text-sm">{live ? fmt(live.total, st.stakingToken.decimals, 2) : "-"}</dd></div>
          <div><dt className="label">Rewards per day</dt><dd className="mt-1.5 font-mono text-sm">{live ? (active ? fmt(live.rate * 86400n, st.rewardsToken.decimals, 2) : "0") : "-"}</dd></div>
          <div><dt className="label">Period ends</dt><dd className="mt-1.5 font-mono text-sm">{live ? (active ? new Date(live.finish * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Not running") : "-"}</dd></div>
          <div><dt className="label">Held by contract</dt><dd className="mt-1.5 font-mono text-sm">{live ? fmt(live.balance, st.rewardsToken.decimals, 2) : "-"}</dd></div>
        </dl>

        {isOwner ? (
          <form className="mt-10 border-t border-line pt-7" onSubmit={(e) => { e.preventDefault(); if (okFund && !busy) fund(); }}>
            <div className="label">{active ? "Top up rewards" : "Start a reward period"}</div>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-dim">The amount moves from your wallet into the contract now and is paid out evenly to stakers over the period.{active ? " Rewards still scheduled are rolled into the new period." : ""}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
              <label><span className="label">Amount ({st.rewardsToken.symbol})</span><input className={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></label>
              <label><span className="label">Days</span><input className={field} inputMode="decimal" value={days} onChange={(e) => setDays(e.target.value)} /></label>
              <button className="btn btn-solid h-11" disabled={!okFund || !!busy}>{busy ? "Working" : "Fund"}</button>
            </div>
            {live && live.sweepable > 0n && <p className="mt-5 text-xs leading-relaxed text-dim">{fmt(live.sweepable, st.rewardsToken.decimals)} {st.rewardsToken.symbol} was funded while nobody was staking and was never assigned to anyone. <button type="button" className="underline underline-offset-4" disabled={!!busy} onClick={sweep}>Return it to your wallet</button></p>}
            <p role="status" className="mt-4 min-h-5 font-mono text-xs text-dim">{busy ?? note ?? ""}</p>
          </form>
        ) : <p className="mt-10 border-t border-line pt-7 text-xs leading-relaxed text-dim">Sign in with the owner wallet ({short(st.owner)}) to fund rewards.</p>}

        <div className="mt-8 flex flex-wrap gap-2">
          <button className="btn btn-solid" disabled={!canBuild} onClick={() => onAddToSite(hasKit
            ? "Add a staking section to the site using the kit's real staking bindings: live total staked, rewards per day, period end, the connected wallet's staked balance and earned rewards, stake and unstake forms, claim and unstake all buttons, one status line, plus the designed not live state. Keep the existing art direction and make the section feel like a centerpiece."
            : "Add wallet connect and a real staking section to the site using the onchain kit: live total staked, rewards per day, period end, the connected wallet's staked balance and earned rewards, stake and unstake forms, claim and unstake all buttons and one status line. Keep the existing art direction.")}>Add staking to the site</button>
          <a className="btn" href={explorerAddress(st.address)} target="_blank" rel="noreferrer">View on explorer</a>
        </div>
        <dl className="mt-8 border-t border-line">
          <Row k="Contract"><a className="underline-offset-4 hover:underline" href={explorerAddress(st.address)} target="_blank" rel="noreferrer">{st.address}</a></Row>
          <Row k="Staking token">{st.stakingToken.symbol} · {st.stakingToken.address}</Row>
          <Row k="Rewards token">{st.rewardsToken.symbol} · {st.rewardsToken.address}</Row>
          <Row k="Owner">{st.owner}</Row>
          <Row k="Deploy transaction"><a className="underline-offset-4 hover:underline" href={explorerTx(st.txHash)} target="_blank" rel="noreferrer">{short(st.txHash)}</a></Row>
          <Row k="Compiler">solc {STAKING.compiler.split("+")[0]} · optimizer 200 · paris</Row>
        </dl>
        <p className="mt-8 text-xs leading-relaxed text-faint">Verified onchain by Promis: the code at this address equals the PromisStaking template byte for byte. The owner can fund rewards and reclaim rewards nobody earned. The owner cannot move, freeze or tax staked tokens. Source and ABI are in the zip export. {AUDIT}</p>
      </div></div>
    );
  }

  const valid = !!stkT && !!rwdT;
  const working = stage === "wallet" || stage === "mining" || stage === "verifying";
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
      <div className="label">Contracts · Robinhood Chain mainnet</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Real <em>staking.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">One transaction from your wallet deploys a staking contract you own. Holders stake a token and earn rewards you fund. Promis never holds your funds or keys.</p>

      {stage === "form" || stage === "error" ? (
        <form className="mt-9 space-y-5" onSubmit={(e) => { e.preventDefault(); if (valid) estimate(); }}>
          <TokenField label="Token people stake" value={stk} onChange={setStk} token={stkT} hint={project.token ? "Filled with this project's token. Any ERC-20 on Robinhood Chain works." : "Launch the project's token in the Token tab first, or paste any ERC-20 address on Robinhood Chain."} />
          <TokenField label="Token paid as rewards" value={rwd} onChange={setRwd} token={rwdT} hint="Usually the same token. Both addresses are permanent once deployed." />
          <ul className="space-y-2 border-t border-line pt-5 text-xs leading-relaxed text-dim">
            <li>Stakers can always withdraw. There is no lock, no pause and no upgrade.</li>
            <li>You fund rewards up front for a period you choose. A promised reward is always already in the contract.</li>
            <li>You cannot move, freeze or tax staked tokens. Nobody can.</li>
          </ul>
          {error && <p role="alert" className="text-xs leading-relaxed text-ink">{error}</p>}
          <button className="btn btn-solid" disabled={!valid}>Review deployment</button>
          <p className="text-xs leading-relaxed text-faint">{AUDIT}</p>
        </form>
      ) : stage === "confirm" ? (
        <div className="mt-9">
          <dl className="border-t border-line">
            <Row k="Stake">{stkT?.symbol} · {stk}</Row>
            <Row k="Rewards">{rwdT?.symbol} · {rwd}</Row>
            <Row k="Owner">your wallet</Row>
            <Row k="Network">Robinhood Chain mainnet</Row>
            <Row k="Estimated gas cost">{cost ? `${Number(cost).toFixed(6)} ETH` : "-"}</Row>
          </dl>
          <p className="mt-6 text-xs leading-relaxed text-dim">This is a real mainnet transaction and cannot be undone. The token addresses cannot be changed afterwards. {AUDIT}</p>
          <div className="mt-6 flex gap-2"><button className="btn btn-solid" onClick={deploy}>Deploy with my wallet</button><button className="btn" onClick={() => setStage("form")}>Back</button></div>
        </div>
      ) : (
        <div className="mt-10" role="status">
          <div className="label flex items-center gap-2"><span className="live-dot" />{stage === "wallet" ? "Confirm in your wallet" : stage === "mining" ? "Deploying on Robinhood Chain" : "Verifying the bytecode onchain"}</div>
          {hash && <p className="mt-4 font-mono text-xs text-dim"><a className="underline-offset-4 hover:underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">{hash}</a></p>}
          {working && <p className="mt-4 text-xs text-faint">Keep this tab open.</p>}
        </div>
      )}
    </div></div>
  );
}

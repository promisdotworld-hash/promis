"use client";
import { useEffect, useState } from "react";
import { formatEther, zeroAddress, toHex, type Address } from "viem";
import { PONS, ponsAbi, curveAbi, explorerAddress, explorerTx, short } from "@/lib/chain";
import { connectWallet, publicClient, walletClient, useWallet } from "@/lib/wallet";
import type { Project } from "./types";

type Stage = "form" | "confirm" | "wallet" | "mining" | "verifying" | "error";
const Input = ({ label, hint, ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block"><span className="label">{label}</span>
    <input {...p} className="mt-2 h-11 w-full rounded-xl border border-[var(--line-soft)] bg-white/[0.03] bg-void px-3.5 text-sm outline-none transition-colors duration-200 placeholder:text-faint focus:border-dim" />
    {hint && <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-faint">{hint}</span>}
  </label>
);
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex items-baseline justify-between gap-6 border-b py-3" style={{ borderColor: "var(--line-soft)" }}><span className="label">{k}</span><span className="min-w-0 break-all text-right font-mono text-xs text-ink">{children}</span></div>;

export interface LaunchForm { name: string; symbol: string; description: string; logo: string; website: string; twitter: string; telegram: string; tax: string }
/** The Pons launch from the creator's wallet, then linking: shared by the Token tab and the launch card in the chat. */
export function useLaunch(project: Project, onLaunched: () => void) {
  const session = useWallet();
  const [chain, setChain] = useState<{ fee: bigint; maxTax: number } | null>(null);
  const [stage, setStage] = useState<Stage>("form");
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  useEffect(() => { // live values from the Pons factory, never constants
    Promise.all([publicClient.readContract({ address: PONS.factory, abi: ponsAbi, functionName: "launchFee" }), publicClient.readContract({ address: PONS.factory, abi: ponsAbi, functionName: "maxCreatorTaxBps" })])
      .then(([fee, max]) => setChain({ fee, maxTax: Number(max) })).catch(() => setError("Could not reach Robinhood Chain. Check your connection and reload."));
  }, []);
  async function launch(f: LaunchForm) {
    setError(null); setStage("wallet");
    try {
      const account = (await connectWallet()) as Address;
      if (session.address !== account.toLowerCase()) { const a = await session.connect(); if (!a) throw new Error("Sign in with this wallet to continue."); }
      const [fee, count, allowed, balance] = await Promise.all([
        publicClient.readContract({ address: PONS.factory, abi: ponsAbi, functionName: "launchFee" }),
        publicClient.readContract({ address: PONS.factory, abi: ponsAbi, functionName: "launchConfigCount" }),
        publicClient.readContract({ address: PONS.factory, abi: ponsAbi, functionName: "canLaunch", args: [account] }),
        publicClient.getBalance({ address: account }),
      ]);
      if (!allowed) throw new Error("Pons does not allow this wallet to launch right now.");
      if (balance <= fee) throw new Error(`The launch fee is ${formatEther(fee)} ETH plus a small network fee, and this wallet holds ${Number(formatEther(balance)).toFixed(5)} ETH on Robinhood Chain. Add a little more ETH to it first.`);
      // The first enabled launch config: disabled ones revert on preview.
      let configId = -1n, economics: `0x${string}` | null = null;
      for (let i = 0n; i < count && !economics; i++) { try { economics = await publicClient.readContract({ address: PONS.factory, abi: ponsAbi, functionName: "previewLaunchEconomics", args: [i, zeroAddress] }); configId = i; } catch {} }
      if (!economics) throw new Error("Pons has no enabled launch configuration right now.");
      const params = {
        name: f.name.trim(), symbol: f.symbol.toUpperCase(), logo: f.logo.trim(), description: f.description.trim(),
        socials: { twitter: f.twitter.trim(), telegram: f.telegram.trim(), discord: "", website: f.website.trim(), farcaster: "" },
        creatorFeeRecipient: account, creatorTaxBps: Math.round(Number(f.tax || 0) * 100), buybackEnabled: false, expectedEconomics: economics, salt: toHex(crypto.getRandomValues(new Uint8Array(32))),
      };
      // Simulate against current chain state first: if it would revert, the wallet is never asked to sign.
      const { request } = await publicClient.simulateContract({ address: PONS.factory, abi: ponsAbi, functionName: "launchToken", args: [params, configId, zeroAddress], value: fee, account });
      const tx = await walletClient(account).writeContract(request);
      setHash(tx); setStage("mining");
      const receipt = await publicClient.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction reverted. No token was created.");
      setStage("verifying");
      const res = await fetch(`/api/projects/${project.id}/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ txHash: tx }) });
      const j = await res.json();
      if (!res.ok) throw new Error(`Token launched, but linking failed: ${j.error}. Transaction ${tx}`);
      onLaunched();
    } catch (e) {
      const m = (e as { shortMessage?: string; message?: string });
      setError(m.shortMessage || m.message || "Launch failed"); setStage("error");
    }
  }

  return { chain, stage, setStage, error, setError, hash, launch };
}

/** Token launch through Pons on Robinhood Chain mainnet. The creator's wallet signs; Promis never holds funds or keys. */
export function Launch({ project, onLaunched }: { project: Project; onLaunched: () => void }) {
  const dna = project.dna;
  const [f, setF] = useState({ name: (dna?.identity.name ?? project.name).slice(0, 32), symbol: (dna?.identity.name ?? project.name).replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase(), description: (dna?.identity.description ?? "").slice(0, 280), logo: "", website: "", twitter: "", telegram: "", tax: "0" });
  const L = useLaunch(project, onLaunched), { chain, stage, setStage, error, setError, hash } = L;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  // Live curve state for a launched token, read straight from chain.
  const [curve, setCurve] = useState<{ price: number; progress: number; raised: string; graduated: boolean } | null>(null);
  const curveAddr = project.token?.curve;
  useEffect(() => {
    if (!curveAddr) return;
    const address = curveAddr as Address; let stop = false;
    const read = () => Promise.all([
      publicClient.readContract({ address, abi: curveAbi, functionName: "getReserves" }), publicClient.readContract({ address, abi: curveAbi, functionName: "realQuoteReserve" }),
      publicClient.readContract({ address, abi: curveAbi, functionName: "graduationThreshold" }), publicClient.readContract({ address, abi: curveAbi, functionName: "graduated" }),
    ]).then(([[q, t], real, thr, graduated]) => { if (!stop) setCurve({ price: t > 0n ? Number((q * 10n ** 18n) / t) / 1e18 : 0, progress: thr > 0n ? Math.min(100, Number((real * 10000n) / thr) / 100) : 0, raised: formatEther(real), graduated }); }).catch(() => {});
    read(); const id = setInterval(read, 15000);
    return () => { stop = true; clearInterval(id); };
  }, [curveAddr]);

  if (project.token) {
    const t = project.token;
    return (
      <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
        <div className="label">Token · live on Robinhood Chain</div>
        <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">{t.name} <em>{t.symbol}</em></h3>
        {curve && (
          <div className="mt-8">
            <div className="flex items-baseline justify-between"><span className="label flex items-center gap-2"><span className="live-dot" />{curve.graduated ? "Graduated to a pool" : "Bonding curve"}</span><span className="font-mono text-xs">{curve.graduated ? "100%" : `${curve.progress.toFixed(1)}%`}</span></div>
            <div className="mt-3 h-px bg-line"><div className="h-px origin-left bg-ink transition-transform duration-700 ease-core" style={{ transform: `scaleX(${curve.graduated ? 1 : curve.progress / 100})` }} /></div>
            <dl className="mt-5 grid grid-cols-2 gap-6">
              <div><dt className="label">Price</dt><dd className="mt-1.5 font-mono text-sm">{curve.price.toFixed(12).replace(/0+$/, "")} ETH</dd></div>
              <div><dt className="label">Raised on curve</dt><dd className="mt-1.5 font-mono text-sm">{Number(curve.raised).toFixed(4)} ETH</dd></div>
            </dl>
          </div>
        )}
        <dl className="mt-8 border-t border-line">
          <Row k="Contract"><a className="underline-offset-4 hover:underline" href={explorerAddress(t.address)} target="_blank" rel="noreferrer">{t.address}</a></Row>
          <Row k="Bonding curve"><a className="underline-offset-4 hover:underline" href={explorerAddress(t.curve)} target="_blank" rel="noreferrer">{t.curve}</a></Row>
          <Row k="Launch transaction"><a className="underline-offset-4 hover:underline" href={explorerTx(t.txHash)} target="_blank" rel="noreferrer">{short(t.txHash)}</a></Row>
          <Row k="Creator">{t.deployer}</Row>
          <Row k="Supply">{PONS.supply} (fixed)</Row>
        </dl>
        <div className="mt-8 flex flex-wrap gap-2"><a className="btn btn-solid" href={PONS.site} target="_blank" rel="noreferrer">Trade on Pons</a><a className="btn" href={explorerAddress(t.address)} target="_blank" rel="noreferrer">View on explorer</a></div>
        <p className="mt-8 text-xs leading-relaxed text-faint">Verified onchain by Promis: the launch event came from the Pons factory and was sent by your wallet. The contract address is the only reliable identifier for this token.</p>
      </div></div>
    );
  }
  if (!dna) return <div className="grid h-full place-items-center p-8 text-center"><p className="max-w-sm text-sm leading-relaxed text-dim">Build the project first. The token takes its identity from Project DNA.</p></div>;

  const taxBps = Math.round(Number(f.tax || 0) * 100);
  const invalid = !f.name.trim() || !/^[A-Za-z0-9]{2,10}$/.test(f.symbol) || !chain || taxBps < 0 || taxBps > (chain?.maxTax ?? 0) || (f.logo !== "" && !/^(https:\/\/|ipfs:\/\/)/.test(f.logo));

  const launch = () => L.launch(f);

  const working = stage === "wallet" || stage === "mining" || stage === "verifying";
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
      <div className="label">Token · Robinhood Chain mainnet · via Pons</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Launch <em>{f.symbol || "your token"}.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">One transaction from your wallet creates a fixed supply of {PONS.supply} tokens on a Pons bonding curve. Promis never holds your funds or keys.</p>

      {stage === "form" || stage === "error" ? (
        <form className="mt-9 space-y-5" onSubmit={(e) => { e.preventDefault(); if (!invalid) setStage("confirm"); }}>
          <div className="grid gap-5 sm:grid-cols-[1fr_9rem]"><Input label="Name" value={f.name} onChange={set("name")} maxLength={32} required /><Input label="Ticker" value={f.symbol} onChange={(e) => setF((s) => ({ ...s, symbol: e.target.value.toUpperCase() }))} maxLength={10} required /></div>
          <Input label="Description" value={f.description} onChange={set("description")} maxLength={280} />
          <div>
            <Input label="Logo URL" value={f.logo} onChange={set("logo")} placeholder="https:// or ipfs://" hint="Optional. Link your own image, or publish the mark Promis drew for this project." />
            <button type="button" className="label mt-2 underline-offset-4 hover:text-ink hover:underline" onClick={async () => { const r = await fetch(`/api/projects/${project.id}/logo`, { method: "POST" }); const j = await r.json(); if (r.ok) setF((x) => ({ ...x, logo: j.url })); else setError(j.error); }}>Use the project mark (SVG, hosted by Promis)</button>
          </div>
          <div className="grid gap-5 sm:grid-cols-3"><Input label="Website" value={f.website} onChange={set("website")} placeholder="https://" /><Input label="X" value={f.twitter} onChange={set("twitter")} placeholder="https://x.com/" /><Input label="Telegram" value={f.telegram} onChange={set("telegram")} placeholder="https://t.me/" /></div>
          <Input label="Creator tax, percent" type="number" min={0} max={(chain?.maxTax ?? 0) / 100} step="0.1" value={f.tax} onChange={set("tax")} hint={chain ? `Optional tax on trades, paid to your wallet. Pons allows 0 to ${chain.maxTax / 100}%.` : "Reading limits from chain…"} />
          {error && <p role="alert" className="rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-[var(--bad)]">{error}{hash && <> <a className="underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">View transaction</a></>}</p>}
          <button className="btn btn-solid h-11 px-6" disabled={invalid}>Review launch</button>
        </form>
      ) : (
        <div className="mt-9">
          <dl className="border-t border-line">
            <Row k="Token">{f.name} ({f.symbol})</Row>
            <Row k="Network">Robinhood Chain mainnet (4663)</Row>
            <Row k="Supply">{PONS.supply}, fixed, sold on a bonding curve</Row>
            <Row k="Launch fee">{chain ? `${formatEther(chain.fee)} ETH + gas` : "…"}</Row>
            <Row k="Creator tax">{f.tax || 0}% to your wallet</Row>
            <Row k="Factory"><a className="underline-offset-4 hover:underline" href={explorerAddress(PONS.factory)} target="_blank" rel="noreferrer">{PONS.factory}</a></Row>
          </dl>
          <ul className="mt-6 space-y-2 text-xs leading-relaxed text-dim">
            <li>This uses real ETH and cannot be undone. Name and ticker cannot be changed after launch.</li>
            <li>The contracts are Pons V2, not Promis. Pons states that audits of V2 are still in progress. <a className="underline" href={PONS.docs} target="_blank" rel="noreferrer">Pons documentation</a></li>
            <li>Launching a token may have legal and tax consequences where you live. That responsibility is yours.</li>
          </ul>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button className="btn btn-solid h-11 px-6" disabled={working} onClick={launch}>{stage === "wallet" ? "Confirm in your wallet" : stage === "mining" ? "Waiting for confirmation" : stage === "verifying" ? "Verifying onchain" : "Launch on mainnet"}</button>
            {!working && <button className="btn h-11" onClick={() => setStage("form")}>Back</button>}
            {working && <span className="live-dot" />}
            {hash && <a className="label underline-offset-4 hover:underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">{short(hash)}</a>}
          </div>
        </div>
      )}
    </div></div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { concat, encodeFunctionData, erc20Abi, formatUnits, parseAbi, type Address } from "viem";
import { authChanged, takePending } from "@/lib/account";
import { connectWallet, publicClient, walletClient, walletApps } from "@/lib/wallet";
import { explorerTx } from "@/lib/chain";
import { Sheet } from "./Sheet";
import { AuthDialog } from "./auth/AuthDialog";
import { Welcome } from "./auth/Welcome";
import { Icon } from "./Icons";
import { burst } from "@/lib/fx";

interface Offer { usdPerCredit?: number; promisDiscountPct?: number; card?: { currency: string; packs: { credits: number; cents: number }[] } | null; account: { balance: number } | null; ref: `0x${string}` | null; prices: { build: number; change: number; redesign: number; advice: number; models?: number; marketing?: number }; packs: number[]; methods: { slot: "stable" | "promis" | "eth"; symbol: string; decimals: number; token: Address; contract: Address; burnBps: number; perCredit: string; /** paid straight to Promis's wallet (contract is that wallet), the account's ref riding in the payment's own data */ direct?: boolean }[]; ledger: { id: string; type: string; amount: number; note: string; at: string }[] }
const payAbi = parseAbi(["function pay(uint256 amount, bytes32 ref)"]), payEthAbi = parseAbi(["function pay(bytes32 ref) payable"]);
const amountEth = (wei: bigint) => Number(formatUnits(wei, 18)).toLocaleString("en-US", { maximumFractionDigits: 5 });
const amountText = (wei: bigint, d: number) => { const n = Number(formatUnits(wei, d)); return n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 }); };

/** Buy credits onchain. The wallet pays the PromisPay contract directly; Promis only reads the result from chain. */
function BuyDialog({ onClose }: { onClose: () => void }) {
  const [o, setO] = useState<Offer | null>(null);
  const [pack, setPack] = useState<number | null>(null); const [slot, setSlot] = useState<"stable" | "promis" | "eth" | null>(null);
  const [step, setStep] = useState<string | null>(null); const [error, setError] = useState<string | null>(null); const [hash, setHash] = useState<string | null>(null); const [got, setGot] = useState<number | null>(null); const [block, setBlock] = useState<bigint | null>(null);
  const load = useCallback(() => fetch("/api/credits", { cache: "no-store" }).then((r) => r.json()).then((j: Offer) => { setO(j); setPack((p) => p ?? j.packs[Math.min(1, j.packs.length - 1)] ?? null); setSlot((s) => s ?? j.methods[0]?.slot ?? null); }).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  const m = o?.methods.find((x) => x.slot === slot) ?? null;
  const [inv, setInv] = useState<PubInvoice | null>(null); const [making, setMaking] = useState(false);
  /** no wallet is connected: Promis makes a payment request (its address and an exact amount) and watches the chain for it */
  async function startInvoice() {
    if (!m || !pack) return; setError(null); setMaking(true);
    try { const r = await fetch("/api/credits/invoice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ credits: pack, slot: m.slot }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not make a payment request"); setInv(j.invoice); try { localStorage.setItem("promis-invoice", j.invoice.id); } catch {} }
    catch (e) { setError((e as Error).message); } finally { setMaking(false); }
  }
  /* a payment request left open (the window closed before the payment arrived) is picked up again */
  useEffect(() => { let id: string | null = null; try { id = localStorage.getItem("promis-invoice"); } catch {} if (!id) return; fetch(`/api/credits/invoice/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.invoice?.status === "open") setInv(j.invoice); else try { localStorage.removeItem("promis-invoice"); } catch {} }).catch(() => {}); }, []);
  const paid = (j: { invoice: PubInvoice; credits?: number }) => { setInv(j.invoice); if (j.invoice.status !== "open") try { localStorage.removeItem("promis-invoice"); } catch {} if (j.invoice.status === "paid" && j.invoice.txHash) { setHash(j.invoice.txHash); setBlock(j.invoice.block ? BigInt(j.invoice.block) : null); setGot(j.credits || j.invoice.credits); dispatchEvent(new Event("promis:credits")); load(); } };
  useEffect(() => { if (!inv || inv.status !== "open") return; let live = true; const look = () => fetch(`/api/credits/invoice/${inv.id}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (live && j.invoice) paid(j); }).catch(() => {}); const t = setInterval(look, 4000); look(); return () => { live = false; clearInterval(t); }; }, [inv?.id, inv?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const cost = m && pack ? (m.slot === "eth" ? (BigInt(m.perCredit) * BigInt(pack) * 101n) / 100n /* one percent over, so a price that moves while the payment confirms still covers the pack */ : BigInt(m.perCredit) * BigInt(pack)) : null;

  async function buy() {
    if (!o?.ref || !m || !cost || !pack) return;
    setError(null); setGot(null); setHash(null); setBlock(null);
    try {
      setStep("Connect your wallet");
      const a = (await connectWallet()) as Address;
      if (m.slot === "eth") {
        const have = await publicClient.getBalance({ address: a });
        if (have < cost) throw new Error(`This wallet holds ${amountEth(have)} ETH. ${pack} credits cost ${amountEth(cost)}.`);
        setStep("Confirm the payment in your wallet");
        if (m.direct) { const tx = await walletClient(a).sendTransaction({ to: m.contract, value: cost, data: o.ref }); await settle(tx, pack); return; }
        const { request } = await publicClient.simulateContract({ address: m.contract, abi: payEthAbi, functionName: "pay", args: [o.ref], value: cost, account: a });
        const tx = await walletClient(a).writeContract(request);
        await settle(tx, pack); return;
      }
      if (m.direct) {
        const have = (await publicClient.readContract({ address: m.token, abi: erc20Abi, functionName: "balanceOf", args: [a] })) as bigint;
        if (have < cost) throw new Error(`This wallet holds ${amountText(have, m.decimals)} ${m.symbol}. ${pack} credits cost ${amountText(cost, m.decimals)}.`);
        setStep("Confirm the payment in your wallet");
        const tx = await walletClient(a).sendTransaction({ to: m.token, data: concat([encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [m.contract, cost] }), o.ref]) });
        await settle(tx, pack); return;
      }
      const [bal, allowance] = await Promise.all([publicClient.readContract({ address: m.token, abi: erc20Abi, functionName: "balanceOf", args: [a] }), publicClient.readContract({ address: m.token, abi: erc20Abi, functionName: "allowance", args: [a, m.contract] })]);
      if (bal < cost) throw new Error(`This wallet holds ${amountText(bal, m.decimals)} ${m.symbol}. ${pack} credits cost ${amountText(cost, m.decimals)}.`);
      if (allowance < cost) { // exact amount, never unlimited
        setStep(`Step 1 of 2: approve ${amountText(cost, m.decimals)} ${m.symbol} in your wallet`);
        const h = await walletClient(a).writeContract({ address: m.token, abi: erc20Abi, functionName: "approve", args: [m.contract, cost] });
        setStep("Waiting for the approval"); await publicClient.waitForTransactionReceipt({ hash: h });
      }
      setStep("Confirm the payment in your wallet");
      const { request } = await publicClient.simulateContract({ address: m.contract, abi: payAbi, functionName: "pay", args: [cost, o.ref], account: a });
      const tx = await walletClient(a).writeContract(request);
      await settle(tx, pack);
    } catch (e) { const x = e as { shortMessage?: string; message?: string }; setError(x.shortMessage || x.message || "Payment failed"); }
    finally { setStep(null); }
  }
  /** Waits for the payment onchain, then asks Promis to read it there and add the credits. */
  async function settle(tx: `0x${string}`, pack: number) {
    void pack;
    try {
      setHash(tx); setStep("Waiting for confirmation");
      const r = await publicClient.waitForTransactionReceipt({ hash: tx });
      if (r.status !== "success") throw new Error("The transaction reverted. Nothing was paid."); setBlock(r.blockNumber);
      setStep("Adding your credits");
      let j: { credits?: number; error?: string } = {}; let ok = false;
      for (let i = 0; i < 4 && !ok; i++) { const res = await fetch("/api/credits/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ txHash: tx }) }); j = await res.json(); ok = res.ok; if (!ok && res.status !== 404) break; if (!ok) await new Promise((w) => setTimeout(w, 2500)); }
      if (!ok) throw new Error(`Paid, but the credits were not added: ${j.error}. Keep this transaction hash: ${tx}`);
      setGot(j.credits ?? 0); dispatchEvent(new Event("promis:credits")); load();
    } catch (e) { const x = e as { shortMessage?: string; message?: string }; setError(x.shortMessage || x.message || "Payment failed"); }
    finally { setStep(null); }
  }

  return (
    <Sheet title="Credits." onClose={onClose}>
      {!o ? <p className="label mt-6">Loading</p> : !o.account ? <p className="mt-5 text-sm text-dim">Sign in first.</p> : (
        <>
          <div className="mt-5 flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-4" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}><span className="flex items-center gap-2.5 text-sm text-dim"><Icon name="bolt" size={17} />Your credits</span><span className="font-mono text-3xl leading-none text-ink">{o.account.balance}</span></div>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-center">{([["New world", o.prices.build], ["Change", o.prices.change], ["New design", o.prices.redesign]] as const).map(([k, v]) => <div key={k} className="rounded-xl bg-white/[0.03] py-2.5"><dt className="text-[0.6875rem] text-faint">{k}</dt><dd className="mt-0.5 font-mono text-sm text-silver">{v}</dd></div>)}</dl>
          {!o.methods.length ? (o.card ? <CardPacks card={o.card} /> : <p className="mt-7 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-dim">Buying credits by card opens soon. Until then your free credits are what you build with.</p>) : (
            <>
              {(() => { const usd = o.usdPerCredit ?? 0, worlds = (n: number) => (o.prices.build > 0 ? Math.floor(n / o.prices.build) : 0), dollars = (n: number) => (n * usd).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n * usd % 1 ? 2 : 0 }), mid = o.packs[Math.min(1, o.packs.length - 1)];
                const flow = ["Connect your wallet", "Confirm the payment in your wallet", "Waiting for confirmation", "Adding your credits"], at = step ? Math.max(0, flow.indexOf(step)) : -1;
                if (got != null && hash) return (
                  <div className="mt-7 rounded-2xl bg-white/[0.04] px-5 py-6 text-center" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
                    <div className="mx-auto grid h-12 w-12 place-items-center rounded-full" style={{ background: "rgba(80,220,140,.14)", color: "#5be39a" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17 19 7" /></svg></div>
                    <p className="mt-4 text-lg text-ink">{got.toLocaleString("en-US")} credits added</p>
                    <p className="mt-1 text-sm text-dim">Confirmed on Robinhood Chain{block != null ? ` in block ${block.toLocaleString("en-US")}` : ""}.</p>
                    <a className="mt-4 inline-flex items-center gap-1.5 text-xs text-silver underline-offset-4 hover:underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">View the transaction <span className="font-mono text-faint">{hash.slice(0, 10)}…{hash.slice(-6)}</span></a>
                    <button className="btn mt-6 w-full justify-center" onClick={() => { setGot(null); setHash(null); setBlock(null); }}>Done</button>
                  </div>);
                if (inv && inv.status !== "paid") return <InvoicePanel inv={inv} onBack={() => { setInv(null); try { localStorage.removeItem("promis-invoice"); } catch {} }} onPaid={paid} />;
                return (<>
                  <div className="label mt-7">Choose a pack</div>
                  <div className="mt-2 grid grid-cols-3 gap-2">{o.packs.map((p) => { const on = pack === p; return (
                    <button key={p} aria-pressed={on} onClick={() => setPack(p)} className={`relative rounded-2xl px-3 pb-3.5 pt-5 text-left transition-all ${on ? "bg-white/[0.07]" : "bg-white/[0.02] hover:bg-white/[0.05]"}`} style={{ boxShadow: on ? "inset 0 0 0 1.5px var(--ink, #fff)" : "inset 0 0 0 1px var(--line-soft)" }}>
                      {p === mid && <span className="absolute -top-2 left-3 rounded-full bg-ink px-2 py-0.5 text-[0.625rem] font-medium text-black">Popular</span>}
                      <span className="block font-mono text-xl leading-none text-ink">{p.toLocaleString("en-US")}</span><span className="mt-1 block text-[0.6875rem] text-faint">credits</span>
                      <span className="mt-3 block text-sm text-silver">{usd ? dollars(p) : ""}</span>{worlds(p) > 0 && <span className="mt-0.5 block text-[0.6875rem] text-faint">about {worlds(p)} new world{worlds(p) === 1 ? "" : "s"}</span>}
                    </button>); })}</div>
                  <div className="label mt-6">Pay with</div>
                  <div className="mt-2 grid grid-cols-2 gap-2">{o.methods.map((x) => { const on = slot === x.slot; return (
                    <button key={x.slot} aria-pressed={on} onClick={() => setSlot(x.slot)} className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-all ${on ? "bg-white/[0.07]" : "bg-white/[0.02] hover:bg-white/[0.05]"}`} style={{ boxShadow: on ? "inset 0 0 0 1.5px var(--ink, #fff)" : "inset 0 0 0 1px var(--line-soft)" }}>
                      <TokenLogo slot={x.slot} size={32} />
                      <span><span className="block text-sm text-ink">{x.symbol}</span><span className="block text-[0.6875rem] text-dim">{x.slot === "promis" ? (o.promisDiscountPct ? `${o.promisDiscountPct}% off, 100% burned` : "100% burned, forever") : x.burnBps ? `${x.burnBps / 100}% burned` : x.slot === "eth" ? "Ethereum, at the live price" : "Global Dollar, 1 USDG = $1"}</span></span>
                    </button>); })}</div>
                  <div className="mt-6 flex items-baseline justify-between rounded-2xl bg-white/[0.03] px-4 py-3.5" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
                    <span className="text-sm text-dim">You pay</span>
                    <span className="text-right"><span className="block text-lg text-ink">{pack && usd ? dollars(pack) : "–"}</span>{cost && m && <span className="block font-mono text-[0.6875rem] text-faint">{m.slot === "eth" ? amountEth(cost) : amountText(cost, m.decimals)} {m.symbol}{m.slot === "eth" ? " at today's price" : ""}</span>}</span>
                  </div>
                  <button className="btn btn-solid mt-3 w-full justify-center py-3.5" disabled={!cost || !!step || making} onClick={m?.direct ? startInvoice : buy}>{making ? "Preparing your payment" : step ? step : pack ? `Buy ${pack.toLocaleString("en-US")} credits` : "Choose a pack"}</button>
                  {step && <ol className="mt-4 grid grid-cols-4 gap-1.5">{flow.map((f, k) => <li key={f} className="h-1 rounded-full" style={{ background: k <= at ? "var(--ink, #fff)" : "rgba(255,255,255,.12)", transition: "background .3s" }} />)}</ol>}
                  {hash && !got && <a className="mt-3 block break-all font-mono text-[0.6875rem] text-faint underline-offset-4 hover:underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">Transaction {hash}</a>}
                  {error && <p role="alert" className="mt-3 text-xs leading-relaxed text-[var(--bad)]">{error}</p>}
                  <div className="mt-5 flex items-start gap-2.5 text-[0.6875rem] leading-relaxed text-faint"><svg className="mt-0.5 shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></svg>
                    <span>Sent from your own wallet straight to {m?.slot === "promis" ? "the burn address" : "the Promis treasury"} {m ? <a className="font-mono underline-offset-4 hover:underline" href={`https://robinhoodchain.blockscout.com/address/${m.contract}`} target="_blank" rel="noreferrer">{m.contract.slice(0, 6)}…{m.contract.slice(-4)}</a> : null} on Robinhood Chain. No wallet connection needed: you get the address and the exact amount, and your credits are added as soon as the payment is confirmed onchain. {m?.burnBps ? `${m.burnBps / 100}% of the ${m.symbol} is burned in the same transaction. ` : ""}Credits are not refundable and have no cash value.</span></div>
                </>); })()}
            </>
          )}
          {o.ledger.length > 0 && <details className="mt-6 border-t border-line pt-4"><summary className="label cursor-pointer">History</summary><ul className="mt-3 max-h-40 space-y-2 overflow-y-auto">{o.ledger.map((e) => <li key={e.id} className="flex items-baseline justify-between gap-4 text-xs"><span className="min-w-0 truncate text-dim">{e.note}</span><span className="shrink-0 font-mono text-ink">{e.amount > 0 ? "+" : ""}{e.amount}</span></li>)}</ul></details>}
        </>
      )}
    </Sheet>
  );
}

/** On a phone a wallet is an app with its own browser. This hands the current page over to it. */
function WalletDialog({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Open in your wallet." onClose={onClose}>
      <p className="mt-3 text-sm leading-relaxed text-dim">This step is signed by your own wallet, and a phone browser has none built in. Open this page inside your wallet app and continue there.</p>
      <div className="mt-5 grid gap-2">{walletApps().map((w) => <a key={w.name} className="row justify-between" href={w.href}><span>Open in {w.name}</span><span className="label">Continue</span></a>)}</div>
      <p className="mt-4 text-[0.6875rem] leading-relaxed text-faint">Any wallet app with a browser works: paste promis.world into it. Sign in there with the same wallet or email and your projects are waiting.</p>
    </Sheet>
  );
}

/** Credits by card: Stripe's own payment page opens, and the credits arrive when Stripe confirms the payment to Promis. */
function CardPacks({ card }: { card: NonNullable<Offer["card"]> }) {
  const [pick, setPick] = useState(card.packs[Math.min(1, card.packs.length - 1)]?.credits ?? 0);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: card.currency.toUpperCase(), maximumFractionDigits: c % 100 ? 2 : 0 });
  const go = async () => {
    setBusy(true); setError(null);
    try { const r = await fetch("/api/credits/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ credits: pick }) }); const j = await r.json(); if (!r.ok || !j.url) throw new Error(j.error || "Failed"); location.href = j.url; }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const p = card.packs.find((x) => x.credits === pick);
  return (
    <>
      <div className="mt-6 text-xs text-dim">Choose a pack</div>
      <div className="mt-2 grid grid-cols-3 gap-2">{card.packs.map((x) => <button key={x.credits} aria-pressed={pick === x.credits} onClick={() => setPick(x.credits)} className="pick !items-center !gap-1 !py-3.5 text-center"><span className="block font-mono text-sm">{x.credits} cr</span><span className="mt-1 block text-[0.6875rem]">{money(x.cents)}</span></button>)}</div>
      <button className="pbtn pbtn-solid mt-5" disabled={!p || busy} onClick={go}>{busy ? "Opening the payment page" : p ? `Pay ${money(p.cents)} by card` : "Choose an amount"}</button>
      {error && <p role="alert" className="mt-2 text-xs leading-relaxed text-[var(--bad)]">{error}</p>}
      <p className="mt-4 text-[0.6875rem] leading-relaxed text-faint">You pay on Stripe&apos;s secure page; Promis never sees your card. Credits appear as soon as Stripe confirms the payment.</p>
    </>
  );
}

/**
 * Mounted once in the root layout. Signing up leads into the welcome steps, and whatever the visitor was doing when they were asked
 * to sign in (building a world, remixing one) carries on when those are done. A sign in that went through Google or Discord comes
 * back to this page with its result in the address, which is read here once and then removed.
 */
export function Dialogs() {
  const [open, setOpen] = useState<"auth" | "buy" | "wallet" | "welcome" | null>(null);
  const [mode, setMode] = useState<"signup" | "login">("signup"); const [notice, setNotice] = useState<string | null>(null); const [note, setNote] = useState<string | null>(null); const [toast, setToast] = useState<string | null>(null); const [step, setStep] = useState(0);
  useEffect(() => {
    const a = (e: Event) => { setMode((e as CustomEvent<{ mode?: "signup" | "login" }>).detail?.mode ?? "signup"); setNotice(null); setOpen("auth"); }, b = () => setOpen("buy"), w = () => setOpen("wallet"), o = (e: Event) => { setStep((e as CustomEvent<{ step?: number }>).detail?.step ?? 0); setOpen("welcome"); };
    addEventListener("promis:open-auth", a); addEventListener("promis:open-buy", b); addEventListener("promis:need-wallet", w); addEventListener("promis:open-welcome", o);
    try { const u = new URL(location.href), q = u.searchParams, res = q.get("auth"), err = q.get("auth_error");
      if (res || err) { if (err) { setNotice(err); setMode("login"); setOpen("auth"); } else { authChanged(); if (res === "new") { setNote(q.get("auth_note")); setOpen("welcome"); } else setToast("Welcome back"); }
        ["auth", "auth_error", "auth_note"].forEach((k) => q.delete(k)); history.replaceState(history.state, "", u); } } catch {}
    return () => { removeEventListener("promis:open-auth", a); removeEventListener("promis:open-buy", b); removeEventListener("promis:need-wallet", w); removeEventListener("promis:open-welcome", o); };
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);
  const carryOn = () => { const p = takePending(); setOpen(null); p?.(); };
  return (
    <>
      {open === "wallet" && <WalletDialog onClose={() => setOpen(null)} />}
      {open === "auth" && <AuthDialog initial={mode} notice={notice} onClose={() => { takePending(); setOpen(null); }} onDone={({ fresh, warning }) => { authChanged(); if (fresh) { setNote(warning); setOpen("welcome"); } else { setToast("Welcome back"); carryOn(); } }} />}
      {open === "welcome" && <Welcome note={note} start={step} onDone={() => { if (step === 0) { setToast("Welcome to Promis"); burst(); } setStep(0); carryOn(); }} />}
      {open === "buy" && <BuyDialog onClose={() => setOpen(null)} />}
      {toast && <div className="toast" role="status"><span className="grid h-5 w-5 place-items-center rounded-full text-void" style={{ background: "var(--live)" }}><Icon name="check" size={12} /></span>{toast}</div>}
    </>
  );
}

interface PubInvoice { id: string; credits: number; slot: "eth" | "stable" | "promis"; symbol: string; decimals: number; amount: string; to: string; usd: number; createdAt: string; expiresAt: string; status: "open" | "paid" | "expired"; txHash: string | null; block: string | null; chainId: number }
function TokenLogo({ slot, size = 28 }: { slot: string; size?: number }) {
  if (slot === "eth" || slot === "stable") return <img src={slot === "eth" ? "/brand/eth.png" : "/brand/usdg.png"} alt={slot === "eth" ? "ETH" : "USDG"} width={size} height={size} className="shrink-0 rounded-full" />; // eslint-disable-line @next/next/no-img-element
  return <img src="/brand/promis.png" alt="PROMIS" width={size} height={size} className="shrink-0 rounded-full" />; // eslint-disable-line @next/next/no-img-element
}
function CopyRow({ label, value, shown, mono = true }: { label: string; value: string; shown?: React.ReactNode; mono?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = () => { navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); }).catch(() => {}); };
  return (
    <div className="rounded-2xl bg-white/[0.03] px-4 py-3" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
      <div className="flex items-center justify-between gap-3"><span className="text-[0.6875rem] text-faint">{label}</span>
        <button type="button" onClick={copy} className="rounded-full bg-white/[0.06] px-3 py-1 text-[0.6875rem] text-silver transition-colors hover:bg-white/[0.12]">{done ? "Copied" : "Copy"}</button></div>
      <div className={`mt-1.5 break-all text-ink ${mono ? "font-mono text-[0.9375rem]" : "text-sm"}`}>{shown ?? value}</div>
    </div>
  );
}
function InvoicePanel({ inv, onBack, onPaid }: { inv: PubInvoice; onBack: () => void; onPaid: (j: { invoice: PubInvoice; credits?: number }) => void }) {
  const [now, setNow] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const [tx, setTx] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const exact = formatUnits(BigInt(inv.amount), inv.decimals), left = Math.max(0, new Date(inv.expiresAt).getTime() - now), mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
  const check = async () => { setErr(null); setBusy(true); try { const r = await fetch(`/api/credits/invoice/${inv.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ txHash: tx.trim() }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not check that transaction"); onPaid(j); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="mt-7">
      <div className="flex items-center gap-3"><TokenLogo slot={inv.slot} size={40} /><div><p className="text-lg leading-tight text-ink">Send {exact} {inv.symbol}</p><p className="text-sm text-dim">{inv.credits.toLocaleString("en-US")} credits, ${inv.usd.toLocaleString("en-US", { minimumFractionDigits: inv.usd % 1 ? 2 : 0 })}</p></div></div>
      <div className="mt-5 space-y-2">
        <CopyRow label={`Amount (exactly, in ${inv.symbol})`} value={exact} shown={<span>{exact} <span className="text-faint">{inv.symbol}</span></span>} />
        <CopyRow label={inv.slot === "promis" ? "To the burn address (every token sent here is burned forever)" : "To this address"} value={inv.to} />
        <div className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-4 py-3 text-sm" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}><span className="text-[0.6875rem] text-faint">Network</span><span className="text-ink">Robinhood Chain <span className="text-faint">(chain {inv.chainId})</span></span></div>
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-2xl px-4 py-3.5" style={{ background: "rgba(255,255,255,.04)" }}>
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: "#5be39a" }} /><span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: "#5be39a" }} /></span>
        <span className="text-sm text-ink">{inv.status === "expired" ? "This request has closed." : "Watching Robinhood Chain for your payment"}</span>
        <span className="ml-auto font-mono text-xs text-dim">{inv.status === "open" ? (left > 0 ? `${mm}:${String(ss).padStart(2, "0")}` : "still watching") : ""}</span>
      </div>
      <p className="mt-3 text-[0.6875rem] leading-relaxed text-faint">Send the exact amount, including the last digits: they tell Promis this payment is yours. Send from your own wallet on Robinhood Chain, not from an exchange. {inv.slot === "eth" ? "The ETH price is held for 30 minutes. " : inv.slot === "promis" ? "Your $PROMIS goes straight to the burn address: 100% of it leaves the supply for good. " : ""}Your credits are added by themselves once the payment is confirmed; you can keep this window open or come back to it.</p>
      <details className="mt-4 rounded-2xl bg-white/[0.02] px-4 py-3" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
        <summary className="cursor-pointer text-xs text-dim">Already sent? Paste the transaction hash</summary>
        <div className="mt-3 flex gap-2"><input value={tx} onChange={(e) => setTx(e.target.value)} placeholder="0x…" spellCheck={false} className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2 font-mono text-xs text-ink outline-none" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }} />
          <button type="button" className="btn btn-sm" disabled={busy || !/^0x[0-9a-fA-F]{64}$/.test(tx.trim())} onClick={check}>{busy ? "Checking" : "Check"}</button></div>
        {err && <p role="alert" className="mt-2 text-xs text-[var(--bad)]">{err}</p>}
      </details>
      <button type="button" className="mt-4 text-xs text-dim underline-offset-4 hover:underline" onClick={onBack}>Choose another pack</button>
    </div>
  );
}

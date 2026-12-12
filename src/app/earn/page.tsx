"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Loading } from "@/components/Blocks";
import { Icon } from "@/components/Icons";
import { openAuth, openWelcome } from "@/lib/account";
import { burst } from "@/lib/fx";
import { sfx } from "@/lib/sfx";

interface Tier { name: string; at: number; pct: number }
interface View { open: boolean; signedIn?: boolean; code?: string; named?: boolean; link?: string; tiers?: Tier[]; tier?: number; months?: number; minPayoutCents?: number; currency?: string; signups?: number; paying?: number; earnedCents?: number; paidCents?: number; availableCents?: number; pending?: { at: string; cents: number } | null; entries?: { at: string; amountCents: number; cents: number; pct: number; tier: string }[]; payouts?: { at: string; cents: number; paidAt?: string }[] }
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * The creator program: bring other creators to Promis and earn a share of what they spend. The page is the whole program for a
 * creator: the link to share, the tiers and where they stand, what they have earned, and the button that asks to be paid.
 */
export default function Earn() {
  const [v, setV] = useState<View | null>(null); const [copied, setCopied] = useState(false); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => fetch("/api/referrals", { cache: "no-store" }).then((r) => r.json()).then(setV).catch(() => setV({ open: false })), []);
  useEffect(() => { load(); addEventListener("promis:auth", load); return () => removeEventListener("promis:auth", load); }, [load]);
  const wrap = "pane-in mx-auto min-h-[100svh] w-full max-w-[1100px] space-y-4 px-[var(--pad)] pb-bar pt-[calc(var(--top)+var(--sat)+1.25rem)] lg:px-8";
  if (!v) return <main className={wrap}><Loading /></main>;
  if (!v.open) return (
    <main className={`${wrap} grid place-items-center text-center`}><div className="grid place-items-center">
      <span className="chip">Creator program</span><h1 className="h-page mt-4">Not open <em>yet.</em></h1>
      <p className="sub mt-3 max-w-sm">Soon you will be able to bring other creators to Promis and earn from what they build. Until then, the best thing to do is make something worth sharing.</p>
      <Link href="/create" className="btn btn-solid mt-7">Build a world</Link>
    </div></main>
  );
  const tiers = v.tiers ?? [], money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: (v.currency ?? "usd").toUpperCase(), maximumFractionDigits: c % 100 ? 2 : 0 });
  const at = v.tier ?? 0, cur = tiers[at], next = tiers[at + 1] ?? null, paying = v.paying ?? 0, top = tiers[tiers.length - 1];
  const copy = async () => { if (!v.link) return; try { await navigator.clipboard.writeText(v.link); setCopied(true); sfx.gain(); setTimeout(() => setCopied(false), 1800); } catch {} };
  const share = async () => { if (!v.link) return; try { if (navigator.share) await navigator.share({ title: "Promis", text: "Describe a game and Promis builds it. Come make one with me.", url: v.link }); else await copy(); } catch {} };
  const payout = async () => { setBusy(true); setError(null); try { const r = await fetch("/api/referrals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "payout", note }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not request the payout"); setV(j); setNote(""); burst(); sfx.level(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const canPay = (v.availableCents ?? 0) >= (v.minPayoutCents ?? 0) && !v.pending;
  return (
    <main className={wrap}>
      <section className="relative overflow-hidden rounded-[1.5rem] p-6 sm:p-9" style={{ background: "radial-gradient(70% 130% at 100% 0%, color-mix(in srgb, var(--live) 14%, transparent), transparent 62%), #0a0b0c", boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
        <span className="chip chip-live">Creator program</span>
        <h1 className="h-page mt-4 max-w-2xl">Bring creators. <em>Get paid.</em></h1>
        <p className="sub mt-3 max-w-xl !text-[0.9375rem]">Share your link. When someone who signed up through it buys credits, you earn {tiers[0]?.pct}% of the payment{top && top.pct > (tiers[0]?.pct ?? 0) ? `, rising to ${top.pct}% as you bring more` : ""}{v.months ? `, for their first ${v.months} months` : ""}.</p>
        {v.signedIn ? (
          <div className="mt-7 max-w-2xl">
            <div className="flex items-center gap-2 rounded-2xl bg-black/40 p-1.5 pl-4 backdrop-blur" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}>
              <Icon name="link" size={17} className="shrink-0 text-dim" /><span className="min-w-0 flex-1 truncate font-mono text-[0.8125rem] text-ink">{v.link?.replace(/^https?:\/\//, "")}</span>
              <button type="button" onClick={copy} className="btn btn-solid shrink-0"><Icon name={copied ? "check" : "link"} size={15} />{copied ? "Copied" : "Copy link"}</button>
              <button type="button" onClick={share} aria-label="Share your link" className="btn hidden shrink-0 !px-3 sm:inline-flex"><Icon name="share" size={16} /></button>
            </div>
            {!v.named && <p className="mt-3 text-xs text-dim">Your link uses your account id. <button type="button" onClick={() => openWelcome(2)} className="text-ink underline underline-offset-4">Claim a creator name</button> to get a short one.</p>}
          </div>
        ) : <div className="mt-7 flex gap-2"><button type="button" className="btn btn-lg btn-solid" onClick={() => openAuth(() => location.reload())}>Sign up to get your link</button><button type="button" className="btn btn-lg" onClick={() => openAuth(() => location.reload(), "login")}>Log in</button></div>}
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="h-sec">Tiers</h2>{v.signedIn && <span className="text-xs text-dim">{next ? `${next.at - paying} more paying creator${next.at - paying === 1 ? "" : "s"} to ${next.name}` : "You are at the top tier"}</span>}</div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{tiers.map((t, i) => { const st = !v.signedIn ? "todo" : i < at ? "done" : i === at ? "on" : "todo"; return (
          <li key={t.name} className={`tier ${st === "on" ? "tier-on" : st === "done" ? "tier-done" : ""}`}>
            <div className="flex items-center justify-between"><span className="text-sm text-ink">{t.name}</span>{st === "on" && <span className="chip chip-live !h-5 !text-[0.625rem]">You</span>}{st === "done" && <Icon name="check" size={15} className="text-dim" />}</div>
            <div className="mt-3 font-mono text-[2.25rem] leading-none tracking-tight text-ink">{t.pct}<span className="text-lg text-dim">%</span></div>
            <div className="mt-2 text-xs text-faint">{t.at === 0 ? "From your first link" : `From ${t.at} paying creators`}</div>
          </li>); })}</ol>
        {v.signedIn && next && cur && <div className="meter mt-5" data-tone="good"><i style={{ width: `${Math.min(100, ((paying - cur.at) / (next.at - cur.at)) * 100)}%` }} /></div>}
      </section>

      {v.signedIn && <>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {([["Signed up through you", String(v.signups ?? 0)], ["Have bought credits", String(paying)], ["Earned in total", money(v.earnedCents ?? 0)], ["Paid out", money(v.paidCents ?? 0)]] as const).map(([k, val]) => <div key={k} className="stat"><dt>{k}</dt><dd className="!text-2xl">{val}</dd></div>)}
        </dl>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="card flex flex-col p-5 sm:p-6">
            <h2 className="h-sec">Ready to pay out</h2>
            <div className="mt-3 font-mono text-[2.75rem] leading-none tracking-tight" style={{ color: (v.availableCents ?? 0) > 0 ? "var(--live)" : "var(--ink)" }}>{money(v.availableCents ?? 0)}</div>
            {v.pending ? <p className="mt-4 rounded-xl px-3.5 py-3 text-sm text-silver" style={{ boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--live) 35%, transparent)", background: "color-mix(in srgb, var(--live) 6%, transparent)" }}>{money(v.pending.cents)} requested on {day(v.pending.at)}. The Promis team sends it and it shows up under Paid out.</p> : <>
              <p className="sub mt-3">The smallest payout is {money(v.minPayoutCents ?? 0)}. The Promis team sends it after you ask, and contacts you on your account email.</p>
              <input className="field mt-4" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="How should we pay you? For example PayPal or bank transfer" aria-label="How should we pay you" disabled={!canPay} />
              <button type="button" className="pbtn pbtn-solid mt-2" disabled={!canPay || busy} onClick={payout}>{busy ? "One moment" : canPay ? `Request ${money(v.availableCents ?? 0)}` : `${money(Math.max(0, (v.minPayoutCents ?? 0) - (v.availableCents ?? 0)))} to go`}</button>
            </>}
            {error && <p role="alert" className="mt-2 text-xs text-[var(--bad)]">{error}</p>}
          </section>
          <section className="card p-5 sm:p-6">
            <h2 className="h-sec">Latest earnings</h2>
            {v.entries?.length ? <ul className="mt-4 grid gap-1">{v.entries.map((e, i) => <li key={i} className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm odd:bg-white/[0.03]"><span className="min-w-0 truncate text-silver">{e.pct}% of a {money(e.amountCents)} purchase<span className="ml-2 text-xs text-faint">{day(e.at)}</span></span><span className="shrink-0 font-mono text-xs" style={{ color: "var(--live)" }}>+{money(e.cents)}</span></li>)}</ul>
              : <p className="sub mt-3">Nothing yet. Earnings appear here the moment someone you brought buys credits.</p>}
            {!!v.payouts?.length && <><h3 className="mt-6 text-xs text-dim">Payouts</h3><ul className="mt-2 grid gap-1">{v.payouts.map((p, i) => <li key={i} className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-silver odd:bg-white/[0.03]"><span>Paid {p.paidAt ? day(p.paidAt) : ""}</span><span className="font-mono text-xs text-ink">{money(p.cents)}</span></li>)}</ul></>}
          </section>
        </div>
      </>}

      <section className="card p-5 sm:p-6">
        <h2 className="h-sec">How it works</h2>
        <ul className="mt-3 grid gap-x-10 sm:grid-cols-2">{[
          "Someone opens your link and signs up. From then on they count as brought by you.",
          "Each time they buy credits by card, your share is added here straight away.",
          "Your tier is set by how many of the creators you brought have bought credits.",
          v.months ? `A creator's purchases count for ${v.months} months after they sign up.` : "A creator's purchases keep counting for as long as they buy.",
          "Your own purchases never count, and neither do free credits.",
          "You also earn 200 XP for every creator you bring who buys credits.",
        ].map((t) => <li key={t} className="flex gap-3 border-t border-[var(--line-soft)] py-3 text-sm text-silver/85"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-dim" />{t}</li>)}</ul>
      </section>
    </main>
  );
}

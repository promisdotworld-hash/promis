"use client";
import { useEffect, useRef, useState } from "react";
import { DiscordMark, GoogleMark, Icon } from "@/components/Icons";
import { Mark } from "@/components/Mark";
import { useAccount, type Provider } from "@/lib/account";
import { useWallet, lastWarning } from "@/lib/wallet";
import { PAY } from "@/lib/web3";
import { CastWall } from "./CastWall";

const BEATS = [["Describe it", "One sentence is enough to start."], ["Promis builds it", "The world, the cast, the rules and the code."], ["Play it", "In your browser, a moment later."], ["Publish it", "One link that opens on any device."]] as const;
const PROVIDER: Record<Provider, { label: string; mark: React.ReactNode }> = { google: { label: "Continue with Google", mark: <GoogleMark /> }, discord: { label: "Continue with Discord", mark: <DiscordMark /> } };

/**
 * Sign up or log in. One dialog in two halves: on the left what Promis is, shown rather than told; on the right the shortest way
 * in. Google and Discord appear when the deployment has keys for them, email always works. `onDone` gets whether the account is new.
 */
export function AuthDialog({ initial = "signup", notice, onClose, onDone }: { initial?: "signup" | "login"; notice?: string | null; onClose: () => void; onDone: (r: { fresh: boolean; warning: string | null }) => void }) {
  const wallet = useWallet(); const { me } = useAccount();
  const [mode, setMode] = useState(initial); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null); const [error, setError] = useState<string | null>(notice ?? null); const [beat, setBeat] = useState(0);
  const pw = useRef<HTMLInputElement>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { removeEventListener("keydown", k); document.body.style.overflow = prev; }; }, [onClose]);
  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const t = setInterval(() => setBeat((b) => (b + 1) % BEATS.length), 4200); return () => clearInterval(t); }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy("email"); setError(null);
    try {
      const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) }); const j = await r.json();
      if (r.status === 409 && mode === "signup") { setMode("login"); setError("You already have an account with this email. Enter your password to log in."); pw.current?.focus(); return; }
      if (!r.ok) throw new Error(j.error || "That did not work. Try again.");
      onDone({ fresh: mode === "signup", warning: j.warning ?? null });
    } catch (err) { setError((err as Error).message); } finally { setBusy(null); }
  };
  const provider = (p: Provider) => { setBusy(p); location.href = `/api/auth/oauth/${p}?next=${encodeURIComponent(location.pathname + location.search)}`; };
  const withWallet = async () => { setError(null); const a = await wallet.connect(); if (a) onDone({ fresh: false, warning: lastWarning }); };
  const free = me?.signupCredits ?? 0, providers = me?.providers ?? [], signup = mode === "signup";
  return (
    <div className="overlay z-[80] flex items-end justify-center lg:items-center lg:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={signup ? "Create your account" : "Log in"} className="sheet relative grid max-h-full w-full max-w-[58rem] overflow-hidden rounded-t-[1.75rem] bg-[#0b0c0d] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1fr)] lg:rounded-[1.75rem]" style={{ boxShadow: "0 0 0 1px var(--line), 0 60px 140px -40px #000" }}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-20 grid h-9 w-9 place-items-center rounded-full text-dim transition-colors hover:bg-white/10 hover:text-ink"><Icon name="close" size={18} /></button>

        <div className="relative m-2 hidden min-h-[37rem] overflow-hidden rounded-[1.35rem] bg-[#08090a] lg:block">
          <CastWall />
          <div className="absolute inset-x-0 bottom-0 p-7">
            <p className="text-xs text-dim">Every character here was generated for a Promis game.</p>
            <div key={beat} className="mt-4"><p className="rise text-[1.75rem] leading-none tracking-[-0.03em] text-ink">{BEATS[beat][0]}</p><p className="rise mt-2 text-sm text-silver/80" style={{ ["--d" as string]: "70ms" }}>{BEATS[beat][1]}</p></div>
            <div className="segs mt-6" style={{ ["--dur" as string]: "4200ms" }}>{BEATS.map((b, i) => <i key={`${b[0]}-${i === beat ? beat : "x"}`} data-done={i < beat ? 1 : 0} data-on={i === beat ? 1 : 0} />)}</div>
          </div>
        </div>

        <div className="flex flex-col justify-center overflow-y-auto px-6 pt-9 sm:px-12 lg:px-14 lg:py-12" style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}>
          <div className="mx-auto w-full max-w-[21rem]">
            <Mark size={30} className="text-ink" />
            <h2 className="mt-6 text-[1.75rem] leading-tight tracking-[-0.03em] text-ink">{signup ? "Welcome to Promis" : "Welcome back"}</h2>
            <p className="mt-1.5 text-sm text-dim">{signup ? "Make an account to build and publish worlds." : "Log in to get back to your worlds."}</p>
            {signup && free > 0 && <p className="mt-5 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[0.8125rem]" style={{ color: "var(--live)", background: "color-mix(in srgb, var(--live) 9%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--live) 22%, transparent)" }}><Icon name="bolt" size={15} />{free} free credit{free === 1 ? "" : "s"} to start. No card needed.</p>}

            {(providers.length > 0 || PAY) && (
              <div className="mt-5 grid gap-2">
                {providers.map((p) => <button key={p} type="button" className="pbtn" disabled={!!busy} onClick={() => provider(p)}>{busy === p ? <span className="blocks"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span> : PROVIDER[p].mark}{PROVIDER[p].label}</button>)}
                {PAY && <button type="button" className="pbtn" disabled={wallet.busy || !!busy} onClick={withWallet}>{wallet.busy ? "Check your wallet" : "Continue with wallet"}</button>}
                <div className="my-2 flex items-center gap-3 text-[0.6875rem] text-faint"><span className="h-px flex-1 bg-[var(--line-soft)]" />or<span className="h-px flex-1 bg-[var(--line-soft)]" /></div>
              </div>
            )}
            <form onSubmit={submit} className={`grid gap-2 ${providers.length || PAY ? "" : "mt-5"}`}>
              <input className="field" type="email" autoComplete="email" inputMode="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required aria-label="Email address" />
              <div className="relative">
                <input ref={pw} className="field !pr-11" type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} placeholder={signup ? "Password, 8 characters or more" : "Password"} value={password} onChange={(e) => setPassword(e.target.value)} minLength={signup ? 8 : 1} required aria-label="Password" />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-xs text-dim hover:text-ink">{show ? "Hide" : "Show"}</button>
              </div>
              {(error || wallet.error) && <p role="alert" className="rounded-lg bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-xs leading-relaxed text-[var(--bad)]">{error || wallet.error}</p>}
              <button className="pbtn pbtn-solid mt-1" disabled={!!busy}>{busy === "email" ? <><span className="blocks"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>One moment</> : signup ? "Create account" : "Log in"}</button>
            </form>
            <p className="mt-6 text-center text-[0.8125rem] text-dim">{signup ? "Already have an account?" : "New to Promis?"} <button type="button" className="text-ink underline-offset-4 hover:underline" onClick={() => { setMode(signup ? "login" : "signup"); setError(null); }}>{signup ? "Log in" : "Create an account"}</button></p>
            {!PAY && !signup && <p className="mt-3 text-center text-[0.6875rem] leading-relaxed text-faint">Made your account with a wallet? <button type="button" className="underline underline-offset-4 hover:text-ink" disabled={wallet.busy} onClick={withWallet}>{wallet.busy ? "Check your wallet" : "Sign in with it"}</button>.</p>}
            {signup && <p className="mt-3 text-center text-[0.6875rem] leading-relaxed text-faint">Email accounts cannot reset a forgotten password yet, so pick one you will remember.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

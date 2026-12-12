"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { Mark } from "@/components/Mark";
import { authChanged, useAccount } from "@/lib/account";
import { worldById } from "@/lib/catalog";

const KINDS: { id: string; label: string; icon: string }[] = [
  { id: "rpg", label: "Adventures and RPGs", icon: "genesis" }, { id: "shooter", label: "Shooters and arenas", icon: "create" }, { id: "survival", label: "Survival and building", icon: "grid" },
  { id: "racing", label: "Racing and driving", icon: "bolt" }, { id: "cosy", label: "Cosy and farming", icon: "cloud" }, { id: "strategy", label: "Strategy and battles", icon: "tools" },
  { id: "story", label: "Story and puzzles", icon: "chat" }, { id: "weird", label: "Something nobody has made", icon: "wand" },
];
const HEARD = ["X", "TikTok", "YouTube", "Discord", "Instagram", "A friend", "Search", "An AI assistant", "Somewhere else"];
const ART = ["shattermoon", "spellshot", "spirebreak"].map((id) => worldById(id)!);
const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);

/**
 * The first minute after signing up: three short questions on one side, a world on the other. Everything can be skipped, and what is
 * answered is saved to the account. The creator name is checked while it is typed and can only be taken once.
 */
export function Welcome({ note, start = 0, onDone }: { note?: string | null; start?: number; onDone: () => void }) {
  const { account } = useAccount();
  const only = start === 2; /* opened just to claim a name: no other steps, nothing to skip */ const [step, setStep] = useState(start); const [kinds, setKinds] = useState<string[]>([]); const [heard, setHeard] = useState<string | null>(null);
  const [name, setName] = useState(""); const [touched, setTouched] = useState(false); const [check, setCheck] = useState<{ name: string; available: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  useEffect(() => { if (!touched && account?.email) setName(clean(account.email.split("@")[0])); }, [account, touched]);
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = prev; }; }, []);
  useEffect(() => {
    if (step !== 2 || name.length < 3) { setCheck(null); return; }
    const n = ++seq.current, t = setTimeout(() => { fetch(`/api/auth/profile?name=${encodeURIComponent(name)}`).then((r) => r.json()).then((j) => { if (n === seq.current && j.name) setCheck(j); }).catch(() => {}); }, 280);
    return () => clearTimeout(t);
  }, [name, step]);
  const save = async (body: Record<string, unknown>) => { const r = await fetch("/api/auth/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Could not save that. Try again."); };
  const skip = async () => { if (only) { onDone(); return; } setBusy(true); await save({ done: true, interests: kinds, ...(heard ? { heard } : {}) }).catch(() => {}); authChanged(); onDone(); };
  const finish = async () => { setBusy(true); setError(null); try { await save(only ? { name } : { name, interests: kinds, ...(heard ? { heard } : {}), done: true }); authChanged(); onDone(); } catch (e) { setError((e as Error).message); setBusy(false); } };
  const w = ART[step], ok = name.length >= 3 && check?.name === name && check.available;
  return (
    <div className="fixed inset-0 z-[85] grid bg-[#08090a] lg:grid-cols-2" style={{ top: "var(--vvt, 0px)", height: "var(--vvh, 100dvh)", ["--aura" as string]: w.aura }} role="dialog" aria-modal="true" aria-label="Welcome to Promis">
      <div className="relative m-2 hidden overflow-hidden rounded-[1.5rem] lg:block">
        {ART.map((x, i) => <div key={x.id} aria-hidden className="stage-wash" data-on={i === step ? 1 : 0} style={{ backgroundImage: `url(${x.cover})`, filter: "blur(50px) saturate(1.5) brightness(0.48)" }} />)}
        <div className="absolute inset-0 grid place-items-center p-12"><div className="stage-frame w-full max-w-[34rem] !rotate-0" style={{ transform: "perspective(1400px) rotateY(6deg) rotateX(2deg)" }}>{ART.map((x, i) => <img key={x.id} src={x.cover} alt="" data-on={i === step ? 1 : 0} />)}</div></div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-8"><span><span className="block text-xl tracking-tight text-ink">{w.name}</span><span className="text-sm text-silver/80">{w.genre}, built on Promis</span></span><Mark size={26} className="text-ink/70" /></div>
      </div>

      <div className="flex min-h-0 flex-col">
        <div className="flex h-16 shrink-0 items-center justify-between gap-4 px-5 pt-[var(--sat)] sm:px-8">
          <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} aria-label="Back" className={`grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-dim transition-opacity hover:text-ink ${step === 0 || only ? "pointer-events-none opacity-0" : ""}`}><Icon name="chevl" size={17} /></button>
          <div className={`segs w-28 ${only ? "invisible" : ""}`} aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <i key={i} data-done={i <= step ? 1 : 0} style={i <= step ? { background: "var(--live)" } : undefined} />)}</div>
          <button type="button" onClick={skip} disabled={busy} className="btn btn-sm btn-ghost">{only ? "Close" : "Skip"}</button>
        </div>
        <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto px-5 pb-10 sm:px-8">
          <div key={step} className="w-full max-w-[26rem]">
            {note && step === 0 && <p className="rise mb-6 rounded-xl px-3.5 py-3 text-xs leading-relaxed text-silver" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}>{note}</p>}
            {step === 0 && <>
              <h2 className="rise text-center text-[1.75rem] leading-[1.1] tracking-[-0.03em] text-ink">What do you want to build <span className="text-dim">first?</span></h2>
              <div className="mt-7 grid grid-cols-2 gap-2">{KINDS.map((k, i) => <button key={k.id} type="button" aria-pressed={kinds.includes(k.id)} onClick={() => setKinds((v) => (v.includes(k.id) ? v.filter((x) => x !== k.id) : [...v, k.id]))} className="pick rise" style={{ ["--d" as string]: `${60 + i * 35}ms` }}><Icon name={k.icon} size={19} className="text-dim" /><span className="tickmark"><Icon name="check" size={11} /></span>{k.label}</button>)}</div>
              <button type="button" onClick={() => setStep(1)} className="pbtn pbtn-solid mt-6">{kinds.length ? "Continue" : "Not sure yet"}</button>
              <p className="mt-4 text-center text-xs text-faint">Pick as many as you like. It only shapes what Promis shows you first.</p>
            </>}
            {step === 1 && <>
              <h2 className="rise text-center text-[1.75rem] leading-[1.1] tracking-[-0.03em] text-ink">How did you <span className="text-dim">find Promis?</span></h2>
              <div className="mt-7 flex flex-wrap justify-center gap-2">{HEARD.map((h, i) => <button key={h} type="button" aria-pressed={heard === h} onClick={() => { setHeard(h); setTimeout(() => setStep(2), 220); }} className="fchip rise !h-10 !px-4" style={{ ["--d" as string]: `${60 + i * 30}ms` }}>{h}</button>)}</div>
              <p className="mt-8 text-center text-xs text-faint">This helps us find more people like you.</p>
            </>}
            {step === 2 && <>
              <h2 className="rise text-center text-[1.75rem] leading-[1.1] tracking-[-0.03em] text-ink">Claim your <span className="text-dim">creator name.</span></h2>
              <p className="rise mt-2 text-center text-sm text-dim" style={{ ["--d" as string]: "60ms" }}>It goes on everything you publish.</p>
              <form onSubmit={(e) => { e.preventDefault(); if (ok && !busy) finish(); }} className="rise mt-7" style={{ ["--d" as string]: "120ms" }}>
                <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-dim">@</span><input autoFocus className="field !h-14 !pl-9 !pr-28 !text-base" value={name} onChange={(e) => { setTouched(true); setName(clean(e.target.value)); setError(null); }} placeholder="yourname" aria-label="Creator name" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs" role="status">{name.length < 3 ? <span className="text-faint">3 or more</span> : check?.name !== name ? <span className="blocks text-dim"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span> : check.available ? <span className="flex items-center gap-1" style={{ color: "var(--live)" }}><Icon name="check" size={14} />Yours</span> : <span className="text-[var(--bad)]">{check.reason ?? "Taken"}</span>}</span></div>
                {error && <p role="alert" className="mt-2 text-xs text-[var(--bad)]">{error}</p>}
                <button className="pbtn pbtn-solid mt-3" disabled={!ok || busy}>{busy ? "One moment" : only ? "Claim it" : <>Start building<Icon name="arrow" size={15} /></>}</button>
              </form>
              <p className="mt-4 text-center text-xs text-faint">Letters, numbers and underscores.</p>
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}

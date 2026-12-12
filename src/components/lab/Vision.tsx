"use client";
/* The vision: what Promis is about to create, shown over the staging world before anything is built. The creator reads the whole idea
   (the world, its places, the hero, how it plays, how it looks and sounds, what appears first and what comes after) and says yes, or
   says what to change. Every word comes from the job's vision; nothing here is filled in by the page. */
import { useEffect, useState } from "react";
import { QuestionCard } from "./QuestionCard";
import type { CardQuestion } from "@/lib/creation/question";
import { looksRaw } from "@/lib/creation/tool-repair";

export type VisionV = { title: string; logline: string; world: string; places: { name: string; what: string }[]; hero: { name: string; who: string }; play: string[]; look: string; sound: string; first: string[]; chapters: { title: string; ask: string }[]; by: "model" | "rules" };

const label = "text-[0.625rem] font-medium uppercase tracking-[0.22em] text-white/45";
const rise = (i: number) => ({ animationDelay: `${120 + i * 140}ms` });

/** While the vision is being written: one quiet line, no invented progress. */
export function VisionWaiting() {
  return <div className="pointer-events-none fixed inset-0 z-[80] grid place-items-center" aria-live="polite">
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(6,7,10,0.88),rgba(6,7,10,0.95))]" />
    <div className="relative text-center">
      <div className="mx-auto h-10 w-10 animate-[vision-breathe_2.4s_ease-in-out_infinite] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.9),rgba(160,190,255,0.25)_55%,transparent_70%)]" />
      <p className="mt-5 text-sm text-white/80">Promis is reading your idea</p>
      <p className="mt-1 text-xs text-white/40">You will see the whole world before anything is built</p>
    </div>
  </div>;
}

/** FIXPLAN: whatever reaches the page, a line that is still markup or JSON is never shown */
export function readableVision(v: VisionV): VisionV {
  const ok = (t: unknown) => typeof t === "string" && !!t.trim() && !looksRaw(t);
  const txt = (t: unknown) => (ok(t) ? String(t) : "");
  return { ...v, title: ok(v.title) ? v.title : "Your world", logline: txt(v.logline), world: txt(v.world), look: txt(v.look), sound: txt(v.sound),
    places: (v.places ?? []).filter((p) => ok(p?.name)).map((p) => ({ name: p.name, what: txt(p.what) })),
    hero: { name: txt(v.hero?.name), who: txt(v.hero?.who) },
    play: (v.play ?? []).filter(ok), first: (v.first ?? []).filter(ok), chapters: (v.chapters ?? []).filter((c) => ok(c?.title)) };
}

export function VisionReveal({ v: raw, credits, busy, err, onCreate, onChange, onClose, question }: { v: VisionV; credits: number; busy: boolean; err?: string | null; onCreate: () => void; onChange: (text: string) => void; onClose: () => void; /** front UX: the one question before building; an answer changes the vision */ question?: CardQuestion | null }) {
  const v = readableVision(raw);
  const [changing, setChanging] = useState(false), [text, setText] = useState("");
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !changing) onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [changing, onClose]);
  let n = 0; const sec = () => ({ className: "vision-rise", style: rise(n++) });
  return <div className="fixed inset-0 z-[80] flex" role="dialog" aria-modal="true" aria-label={`The vision: ${v.title}`}>
    {/* the staging world stays in view on the right; the vision reads on a deep shade on the left */}
    <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(6,7,10,0.94)_0%,rgba(6,7,10,0.86)_46%,rgba(6,7,10,0.35)_78%,rgba(6,7,10,0.1)_100%)] max-md:bg-[rgba(6,7,10,0.9)]" />
    <div className="relative flex h-full w-full flex-col">
      <div className="min-h-0 w-full max-w-[46rem] flex-1 overflow-y-auto px-6 pb-8 pt-20 sm:px-12">
        <p {...sec()} className={`vision-rise ${label}`}>Promis sees your world</p>
        {question && !busy && <div className="mt-5"><QuestionCard q={question} onAnswer={onChange} /></div>}
        <h1 {...sec()} className="vision-rise mt-3 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl">{v.title}</h1>
        {v.logline && <p {...sec()} className="vision-rise mt-4 max-w-[36rem] text-lg leading-snug text-white/80">{v.logline}</p>}
        {v.world && <section {...sec()}><p className={`mt-9 ${label}`}>The world</p><p className="mt-2 max-w-[38rem] text-[0.9375rem] leading-relaxed text-white/75">{v.world}</p></section>}
        {v.places.length > 0 && <section {...sec()}><p className={`mt-9 ${label}`}>Places</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">{v.places.map((p) => <li key={p.name} className="rounded-2xl bg-white/[0.05] px-4 py-3 ring-1 ring-white/[0.07]"><p className="text-sm font-medium text-white">{p.name}</p><p className="mt-0.5 text-xs leading-relaxed text-white/55">{p.what}</p></li>)}</ul></section>}
        {(v.hero.name || v.hero.who) && <section {...sec()}><p className={`mt-9 ${label}`}>Your hero</p><p className="mt-2 text-[0.9375rem] leading-relaxed text-white/75">{v.hero.name && <span className="font-medium text-white">{v.hero.name}. </span>}{v.hero.who}</p></section>}
        {v.play.length > 0 && <section {...sec()}><p className={`mt-9 ${label}`}>How it plays</p>
          <ol className="mt-3 space-y-2">{v.play.map((x, i) => <li key={i} className="flex gap-3 text-[0.875rem] leading-relaxed text-white/75"><span className="mt-[0.1rem] grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[0.625rem] text-white/60">{i + 1}</span><span>{x}</span></li>)}</ol></section>}
        {(v.look || v.sound) && <section {...sec()} className="vision-rise mt-9 grid gap-6 sm:grid-cols-2">
          {v.look && <div><p className={label}>How it looks</p><p className="mt-2 text-[0.875rem] leading-relaxed text-white/70">{v.look}</p></div>}
          {v.sound && <div><p className={label}>How it sounds</p><p className="mt-2 text-[0.875rem] leading-relaxed text-white/70">{v.sound}</p></div>}</section>}
        {v.first.length > 0 && <section {...sec()}><p className={`mt-9 ${label}`}>Built first, in front of you</p>
          <ol className="mt-3 flex flex-wrap gap-1.5">{v.first.map((x, i) => <li key={i} className="flex items-center gap-1.5 rounded-full bg-white/[0.07] py-1 pl-1.5 pr-3 text-xs text-white/80"><span className="grid h-4 w-4 place-items-center rounded-full bg-white/15 text-[0.5625rem]">{i + 1}</span>{x}</li>)}</ol>
          <p className="mt-2 text-xs text-white/40">You can fly around while it builds, and play as soon as your hero is ready.</p></section>}
        {v.chapters.length > 0 && <section {...sec()}><p className={`mt-9 ${label}`}>After that</p>
          <ul className="mt-3 space-y-1.5">{v.chapters.map((c, i) => <li key={i} className="flex gap-3 text-[0.875rem] text-white/70"><span className="text-white/35">{String(i + 1).padStart(2, "0")}</span><span>{c.title}</span></li>)}</ul>
          <p className="mt-2 text-xs text-white/40">Each one is offered when the world stands; you start it when you want.</p></section>}
        {v.by === "rules" && <p className="mt-8 text-xs text-white/35">Read from your words only: the full vision needs Promis's model, which is not set up here.</p>}
      </div>
      {/* full width: it covers the dock while the vision is open, the one thing to decide now */}
      <div className="border-t border-white/10 bg-[rgba(6,7,10,0.72)] px-6 py-4 backdrop-blur-xl sm:px-12"><div className="max-w-[40rem]">
        {err && <p className="mb-3 text-xs text-[#ff9b8a]">{err}</p>}
        {changing ? <form onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) onChange(t); }} className="flex items-end gap-2">
          <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const t = text.trim(); if (t) onChange(t); } if (e.key === "Escape") setChanging(false); }} rows={2} maxLength={2000} placeholder="What should be different? A darker night, a different hero, a desert instead of a valley..." className="min-h-[3rem] flex-1 resize-none rounded-2xl bg-white/[0.08] px-4 py-3 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/25" />
          <button type="submit" disabled={!text.trim() || busy} className="h-11 rounded-full bg-white px-5 text-sm font-medium text-black disabled:opacity-40">{busy ? "Rethinking" : "Change it"}</button>
          <button type="button" onClick={() => setChanging(false)} className="h-11 px-2 text-sm text-white/50">Back</button>
        </form> : <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onCreate} disabled={busy} className="h-11 rounded-full bg-white px-6 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Starting" : "Create this world"}</button>
          <button type="button" onClick={() => setChanging(true)} disabled={busy} className="h-11 rounded-full px-4 text-sm text-white ring-1 ring-white/20 hover:bg-white/[0.06]">Change something</button>
          <button type="button" onClick={onClose} className="h-11 px-3 text-sm text-white/45 hover:text-white/80">Not now</button>
          <span className="ml-auto text-right text-xs leading-tight text-white/45">{credits > 0 ? `${credits} credits` : "Included"}<br /><span className="text-white/30">its own models are made right after, from your credits</span></span>
        </div>}
      </div></div>
    </div>
  </div>;
}

"use client";
import { useRef, useState } from "react";
import { LiveFilm } from "./LiveFilm";
import { Icon } from "@/components/Icons";
import { Mark } from "@/components/Mark";
import { openWorld } from "@/lib/account";
import type { World } from "@/lib/catalog";

/** A world's picture, or its name on its own colour when it has none yet. */
export function Cover({ w, eager, className = "" }: { w: World; eager?: boolean; className?: string }) {
  return w.cover
    ? <img src={w.cover} alt={`${w.name}, ${w.genre.toLowerCase()}`} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} className={className} />
    : <span className={`absolute inset-0 grid place-items-center ${className}`} style={{ background: `radial-gradient(120% 100% at 30% 0%, color-mix(in srgb, ${w.aura} 34%, transparent), transparent 62%), #0c0d0e` }}><span className="grid place-items-center gap-2 px-4 text-center"><Mark size={26} className="text-ink/50" /><span className="text-lg tracking-tight text-ink/90">{w.name}</span></span></span>;
}

/** One world as a card. Opening it shows the world sheet; the world's own colour lights the card while the pointer is on it. */
export function WorldCard({ w, rank, wide, eager }: { w: World; rank?: number; wide?: boolean; eager?: boolean }) {
  // Resting on a card for a moment starts the world itself behind its picture; passing over it does nothing.
  const [live, setLive] = useState(false), wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enter = (e: React.PointerEvent) => { if (e.pointerType !== "mouse" || !w.film) return; clearTimeout(wait.current); wait.current = setTimeout(() => setLive(true), 320); };
  const leave = () => { clearTimeout(wait.current); setLive(false); };
  return (
    <button type="button" onClick={() => openWorld(w)} onPointerEnter={enter} onPointerLeave={leave} className="wcard group" style={{ ["--a" as string]: w.aura, width: wide ? undefined : undefined }} aria-label={`${w.name}, ${w.genre}`}>
      <span className="wcard-art block">
        <Cover w={w} eager={eager} />
        {w.film && <LiveFilm src={w.play} on={live} />}
        {rank != null && <span className="rank">{rank}</span>}
        {w.community && <span className="chip chip-live absolute left-2 top-2 !h-6 !bg-black/60 !text-[0.6875rem] backdrop-blur">Live</span>}
        <span className="wcard-play"><Icon name="play" size={16} /></span>
      </span>
      <span className="mt-2.5 block px-0.5"><span className="block truncate text-[0.9375rem] tracking-tight text-ink">{w.name}</span><span className="mt-0.5 block truncate text-xs text-dim">{w.genre}{w.tags[0] ? `, ${w.tags[0].toLowerCase()}` : ""}</span></span>
    </button>
  );
}

/** A titled row of worlds that scrolls sideways, with arrows on a desktop. */
export function WorldRow({ title, sub, worlds, action }: { title: string; sub?: string; worlds: World[]; action?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const by = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  if (!worlds.length) return null;
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div><h2 className="h-sec">{title}</h2>{sub && <p className="sub mt-1">{sub}</p>}</div>
        <div className="flex items-center gap-1.5">{action}<span className="hidden gap-1.5 lg:flex"><button type="button" onClick={() => by(-1)} aria-label="Scroll back" className="grid h-8 w-8 place-items-center rounded-full bg-white/5 text-dim transition-colors hover:bg-white/10 hover:text-ink"><Icon name="chevl" size={16} /></button><button type="button" onClick={() => by(1)} aria-label="Scroll on" className="grid h-8 w-8 place-items-center rounded-full bg-white/5 text-dim transition-colors hover:bg-white/10 hover:text-ink"><Icon name="chevr" size={16} /></button></span></div>
      </div>
      <div ref={ref} className="rowscroll -mx-[var(--gut,0px)] px-[var(--gut,0px)] pt-1.5">{worlds.map((w, i) => <div key={w.id} className="w-[72vw] max-w-[19rem] sm:w-[19rem]"><WorldCard w={w} eager={i < 4} /></div>)}</div>
    </section>
  );
}

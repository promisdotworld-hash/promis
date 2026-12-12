"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { openWorld } from "@/lib/account";
import type { World } from "@/lib/catalog";
import { LiveFilm, canFilm } from "./LiveFilm";

const DUR = 7000, FILM_DUR = 20000;
/**
 * The stage: one world at a time, shown big. Its picture, blurred far past recognition, becomes the light of the whole panel, and
 * its colour becomes --aura for the page, so the interface takes on the world in front of you. It moves on by itself every few
 * seconds, waits while the pointer is on it, and stands still for anyone who asked for less motion. Where it can be afforded the
 * world is not a picture: the game itself runs behind it as a silent film, and the stage then stays longer on each world.
 */
export function Stage({ worlds, compact }: { worlds: World[]; compact?: boolean }) {
  const [i, setI] = useState(0); const [hold, setHold] = useState(false); const box = useRef<HTMLDivElement>(null); const seen = useRef(true); const [inView, setInView] = useState(false); const [films, setFilms] = useState(false);
  const w = worlds[i % worlds.length];
  useEffect(() => { if (w) document.documentElement.style.setProperty("--aura", w.aura); }, [w]);
  useEffect(() => () => { document.documentElement.style.removeProperty("--aura"); }, []);
  useEffect(() => { const el = box.current; if (!el) return; setFilms(canFilm()); const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; setInView(e.isIntersecting); }, { threshold: 0.35 }); io.observe(el); return () => io.disconnect(); }, []);
  useEffect(() => {
    if (hold || worlds.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (seen.current && !document.hidden) setI((n) => (n + 1) % worlds.length); }, films && w?.film ? FILM_DUR : DUR);
    return () => clearInterval(t);
  }, [i, hold, worlds.length, films, w?.film]);
  if (!w) return null;
  return (
    <div ref={box} className="stage" data-hold={hold ? 1 : 0} onPointerEnter={(e) => { if (e.pointerType === "mouse") setHold(true); }} onPointerLeave={() => setHold(false)} style={{ ["--dur" as string]: `${films && w.film ? FILM_DUR : DUR}ms` }}>
      {worlds.map((x, n) => x.cover && <div key={x.id} aria-hidden className="stage-wash" data-on={n === i ? 1 : 0} style={{ backgroundImage: `url(${x.cover})` }} />)}
      <div className={`grid items-center gap-8 p-6 sm:p-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] ${compact ? "lg:min-h-[22rem]" : "lg:min-h-[27rem]"}`}>
        <div key={w.id} className="stage-copy order-2 lg:order-1">
          <div className="flex flex-wrap gap-1.5"><span className="chip">{w.genre}</span>{w.tags.slice(0, 2).map((t) => <span key={t} className="chip">{t}</span>)}</div>
          <h2 className="mt-4 text-[clamp(2.1rem,4.4vw,3.6rem)] font-normal leading-[0.98] tracking-[-0.04em] text-ink">{w.name}</h2>
          <p className="mt-3 max-w-md text-[0.9375rem] leading-relaxed text-silver/90">{w.tagline}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" onClick={() => openWorld(w)} className="btn btn-lg aura-btn"><Icon name="play" size={16} />Play now</button>
            {w.idea && <Link href={`/create?idea=${encodeURIComponent(w.idea)}${w.like ? `&like=${w.like}` : ""}`} className="btn btn-lg btn-ghost"><Icon name="wand" size={16} />Build one like this</Link>}
          </div>
        </div>
        <button type="button" onClick={() => openWorld(w)} aria-label={`Open ${w.name}`} className="stage-frame order-1 w-full lg:order-2">
          {worlds.map((x, n) => x.cover && <img key={x.id} src={x.cover} alt="" data-on={n === i ? 1 : 0} loading={n === 0 ? "eager" : "lazy"} draggable={false} />)}
          {w.film && <LiveFilm src={w.play} on={films && inView} rank={0} />}
        </button>
      </div>
      <div className="no-bar flex gap-2 overflow-x-auto px-6 pb-6 pt-1 sm:px-9 lg:justify-end" role="tablist" aria-label="Featured worlds">
        {worlds.map((x, n) => <button key={x.id} type="button" role="tab" aria-selected={n === i} aria-current={n === i} aria-label={x.name} onClick={() => setI(n)} className="stage-thumb">{x.cover && <img src={x.cover} alt="" loading="lazy" draggable={false} />}<i key={n === i ? `on-${i}` : "off"} /></button>)}
      </div>
    </div>
  );
}

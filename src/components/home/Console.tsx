"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { openWorld, playWorld } from "@/lib/account";
import type { World } from "@/lib/catalog";
import { LiveFilm, canFilm } from "@/components/world/LiveFilm";
import { Cover } from "@/components/world/WorldCard";
import { sfx } from "@/lib/sfx";

/**
 * The console: the top of home. One world fills the whole screen and runs for real behind everything (a silent film of the game
 * itself), with a shelf of worlds along the bottom. Moving along the shelf, by pointer, arrow keys or touch, changes the world
 * behind you. Play opens the world out of the screen, straight into the game. The rest of the page scrolls up over it.
 */
export function Console({ worlds, kicker }: { worlds: World[]; kicker?: React.ReactNode }) {
  const [i, setI] = useState(0); const [inView, setInView] = useState(true); const [films, setFilms] = useState(false);
  const box = useRef<HTMLElement>(null), shelf = useRef<HTMLDivElement>(null), dwell = useRef<ReturnType<typeof setTimeout>>(undefined), touched = useRef(false);
  const w = worlds[i % Math.max(1, worlds.length)];
  const play = () => { if (w) playWorld(w, box.current?.getBoundingClientRect()); };
  useEffect(() => { setFilms(canFilm()); const el = box.current; if (!el) return; const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 }); io.observe(el); return () => io.disconnect(); }, []);
  useEffect(() => { if (w) document.documentElement.style.setProperty("--aura", w.aura); }, [w]);
  useEffect(() => () => { document.documentElement.style.removeProperty("--aura"); }, []);
  const pick = (n: number, quiet = false) => { const k = (n + worlds.length) % worlds.length; if (k === i) return; touched.current = true; setI(k); if (!quiet) sfx.tap(); shelf.current?.querySelector<HTMLElement>(`[data-i="${k}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); };
  // it moves on by itself only until someone takes the controls
  useEffect(() => { if (touched.current || worlds.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return; const t = setTimeout(() => { if (!touched.current && inView && !document.hidden) setI((n) => (n + 1) % worlds.length); }, films && w?.film ? 22000 : 8000); return () => clearTimeout(t); }, [i, inView, films, w?.film, worlds.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null; if (!inView || e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) || document.querySelector("[aria-modal='true'], .overlay")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); pick(i + 1); } else if (e.key === "ArrowLeft") { e.preventDefault(); pick(i - 1); } else if (e.key === "Enter" && w && (!t || t === document.body)) { e.preventDefault(); play(); }
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  if (!w) return null;
  return (
    <section ref={box} className="console" aria-label="Featured worlds" style={{ ["--a" as string]: w.aura }}>
      <div className="console-bg" aria-hidden>
        {worlds.map((x, n) => x.cover && <img key={x.id} src={x.cover} alt="" data-on={n === i ? 1 : 0} loading={n < 2 ? "eager" : "lazy"} draggable={false} />)}
        {w.film && <LiveFilm src={w.play} on={films && inView} rank={0} />}
      </div>
      <div className="console-shade" aria-hidden />
      <div className="console-body">
        <div key={w.id} className="console-copy">
          {kicker && <div className="mb-5 text-sm text-silver/90">{kicker}</div>}
          <div className="flex flex-wrap gap-1.5"><span className="chip chip-glass">{w.genre}</span>{w.tags.slice(0, 2).map((t) => <span key={t} className="chip chip-glass">{t}</span>)}</div>
          <h2 className="console-name">{w.name}</h2>
          <p className="mt-3 max-w-md text-[1rem] leading-relaxed text-silver">{w.tagline}</p>
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <button type="button" onClick={play} className="btn btn-lg aura-btn"><Icon name="play" size={16} />Play now</button>
            {w.idea && <Link href={`/create?idea=${encodeURIComponent(w.idea)}${w.like ? `&like=${w.like}` : ""}`} className="btn btn-lg btn-ghost btn-glass"><Icon name="wand" size={16} />Build one like this</Link>}
            <button type="button" onClick={() => openWorld(w)} className="btn btn-lg btn-ghost btn-glass hidden sm:inline-flex" aria-label={`About ${w.name}`}><Icon name="more" size={16} /></button>
          </div>
        </div>
        <div className="console-shelf-wrap">
          <div className="mb-3 hidden items-center gap-2 text-xs text-faint lg:flex"><kbd className="kbd">←</kbd><kbd className="kbd">→</kbd><span>to move</span><kbd className="kbd ml-2">Enter</kbd><span>to play</span></div>
          <div ref={shelf} role="tablist" aria-label="Worlds" className="console-shelf no-bar">
            {worlds.map((x, n) => (
              <button key={x.id} type="button" role="tab" data-i={n} aria-selected={n === i} aria-label={x.name}
                onClick={() => (n === i ? play() : pick(n))}
                onPointerEnter={(e) => { if (e.pointerType !== "mouse") return; clearTimeout(dwell.current); dwell.current = setTimeout(() => pick(n, true), 420); }}
                onPointerLeave={() => clearTimeout(dwell.current)}
                className="console-tile" style={{ ["--a" as string]: x.aura }}>
                <span className="console-tile-art"><Cover w={x} /></span>
                <span className="console-tile-name">{x.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

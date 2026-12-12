"use client";
import { useEffect, useRef, useState } from "react";
import type { ShowcaseItem } from "@/lib/showcase";

/** Worlds made with the Promis game engine, the most different ones first. The pictures are taken inside the running games, with the interface hidden. */
const WORLDS = [
  { id: "spellshot", name: "Spellshot", kind: "Hero shooter" }, { id: "shattermoon", name: "Shattermoon 64", kind: "Adventure across worlds" }, { id: "spirebreak", name: "Spirebreak", kind: "Lane battle" }, { id: "emberwake", name: "Emberwake", kind: "Dragon flight" },
  { id: "vesper", name: "Vesper Pass", kind: "Road racing" }, { id: "kaizen", name: "Kaizen", kind: "Anime action" },
];
type Card = { key: string; href: string; name: string; kind: string; img?: string; logo?: string | null; external?: boolean };
const GAP = 22;

/**
 * A curved band of real things built with Promis, drifting past. Games first, then whatever people have published.
 * Every card is a still picture: a game's own cover, or the project's name and mark. Nothing runs live inside the band, so the page
 * stays smooth. It slows to a stop under the pointer, follows a finger that drags it, stands still for anyone who asked for less
 * motion, and does no work at all while it is off screen or the tab is hidden.
 */
export function WorldBand() {
  const [cards, setCards] = useState<Card[]>(() => WORLDS.map((w) => ({ key: w.id, href: `/games/${w.id}.html`, name: w.name, kind: w.kind, img: `/showcase/${w.id}.webp` }))); // straight into the game itself
  const box = useRef<HTMLDivElement>(null), els = useRef<(HTMLAnchorElement | null)[]>([]), hover = useRef(false), off = useRef(0), dragged = useRef(false);
  const [W, setW] = useState(340); const H = Math.round(W * 0.588), STEP = W + GAP;
  useEffect(() => { const el = box.current; if (!el) return; const fit = () => setW(el.clientWidth < 640 ? Math.max(220, Math.round(el.clientWidth * 0.62)) : 340); fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); }, []);
  // A finger (or a held mouse) moves the band directly. A drag is not a click, so the card under it does not open.
  const down = (e: React.PointerEvent) => { const x0 = e.clientX; let last = x0; dragged.current = false;
    const move = (ev: PointerEvent) => { if (!dragged.current && Math.abs(ev.clientX - x0) < 8) return; dragged.current = true; hover.current = true; off.current -= ev.clientX - last; last = ev.clientX; };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (e.pointerType !== "mouse") hover.current = false; setTimeout(() => { dragged.current = false; }, 0); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up); };
  useEffect(() => { fetch("/api/showcase").then((r) => r.json()).then((j: { items?: ShowcaseItem[] }) => {
    const all = j.items ?? [], games = all.filter((p) => p.cover), rest = all.filter((p) => !p.cover); // games with a cover lead; the rest follow as name cards
    const live = [...games, ...rest].slice(0, 8).map((p): Card => ({ key: `s-${p.slug}`, href: p.tags.some((t) => /game/i.test(t)) ? `${p.url}/play` : p.url, name: p.name, kind: p.tags[0] ?? "Live project", img: p.cover ?? undefined, logo: p.logo, external: true })); // a published game opens on the game, anything else on its site
    if (live.length) setCards((c) => { const out: Card[] = []; const base = c.filter((x) => !x.external); for (let i = 0; i < Math.max(base.length, live.length); i++) { if (base[i]) out.push(base[i]); if (live[i]) out.push(live[i]); } return out; });
  }).catch(() => {}); }, []);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches; let raf = 0, last = performance.now(), speed = still ? 0 : 26, shown = true;
    const z: number[] = [];
    const place = () => { const el = box.current; if (!el) return; const half = el.clientWidth / 2, total = cards.length * STEP;
      els.current.forEach((a, i) => { if (!a) return; let x = (((i * STEP - off.current) % total) + total) % total; if (x > total / 2) x -= total; const t = Math.max(-1.4, Math.min(1.4, x / Math.max(half, STEP * 1.18)));
        a.style.transform = `translate3d(${(x - W / 2).toFixed(1)}px,0,${(-(Math.abs(t) ** 2) * 260).toFixed(1)}px) rotateY(${(-t * 34).toFixed(2)}deg)`; a.style.opacity = Math.max(0, 1 - Math.max(0, Math.abs(t) - 0.75) * 2.2).toFixed(3);
        const zi = 100 - Math.round(Math.abs(t) * 50); if (z[i] !== zi) { z[i] = zi; a.style.zIndex = String(zi); } }); }; // the stacking order is only touched when it changes
    const tick = (now: number) => { raf = 0; if (!shown || document.hidden) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; speed += ((hover.current || still ? 0 : 26) - speed) * Math.min(1, dt * 4); off.current += speed * dt; place(); raf = requestAnimationFrame(tick); };
    const wake = () => { if (!raf && shown && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { shown = e.isIntersecting; wake(); }); if (box.current) io.observe(box.current);
    document.addEventListener("visibilitychange", wake); place(); wake();
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener("visibilitychange", wake); };
  }, [cards, W, STEP]);
  return (
    <div ref={box} onPointerDown={down} onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }} onPointerEnter={(e) => { if (e.pointerType === "mouse") hover.current = true; }} onPointerLeave={() => { hover.current = false; }} className="relative mx-auto w-full max-w-[1500px] touch-pan-y select-none overflow-hidden" style={{ height: H + 36, perspective: "1300px", maskImage: "linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)" }} aria-label="Built with Promis">
      <div className="absolute left-1/2 top-3 w-0" style={{ height: H, transformStyle: "preserve-3d" }}>
        {cards.map((c, i) => (
          <a key={c.key} ref={(el) => { els.current[i] = el; }} href={c.href} {...(c.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} draggable={false} className="group absolute left-0 top-0 block overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] bg-[#0a0a0b] will-change-transform" style={{ width: W, height: H, boxShadow: "0 24px 50px -24px rgba(0,0,0,.9), inset 0 0 0 1px rgba(255,255,255,.04)" }}>
            {c.img ? <img src={c.img} alt={`${c.name}, a ${c.kind.toLowerCase()} made with Promis`} width={680} height={400} loading={i < 4 ? "eager" : "lazy"} decoding="async" draggable={false} className="h-full w-full object-cover transition-transform duration-700 ease-core group-hover:scale-[1.04]" />
              : <span className="absolute inset-0 grid place-items-center gap-3 px-6 text-center" style={{ background: "radial-gradient(120% 90% at 50% 30%, rgba(255,255,255,.08), transparent 62%), #0a0a0b" }}>
                  <span className="grid place-items-center gap-3">{c.logo && <span aria-hidden className="block h-12 w-12 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: c.logo }} />}<span className="text-2xl font-light tracking-tight text-ink/85">{c.name}</span></span>
                </span>}
            <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-3 pt-10">
              <span><span className="block text-[0.9375rem] tracking-tight text-ink">{c.name}</span><span className="label mt-0.5 block">{c.kind}</span></span>
              <span className="label flex items-center gap-1.5 !text-ink"><span className="live-dot" />{c.external ? "Live" : "Play"}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

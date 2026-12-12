"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameSpec } from "@/game/spec";

/**
 * A 2D game on the Promis Arcade runtime, in a sandboxed frame (scripts only, no access to this page).
 * Normal use loads it when someone presses Play. With `demo`, it is a preview instead: the runtime's attract mode plays
 * the game by itself, silently, nothing can be clicked, and it only runs while it is on screen.
 */
export function ArcadePlayer({ spec, className = "", label, autoplay = false, touch, demo = false, bare = false }: { spec: GameSpec; className?: string; label?: string; autoplay?: boolean; touch?: boolean; demo?: boolean; bare?: boolean }) {
  const [on, setOn] = useState(autoplay);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!demo || !box.current) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // a still poster instead of a moving game
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: "120px" });
    io.observe(box.current); return () => io.disconnect();
  }, [demo]);
  const doc = useMemo(() => {
    if (!on || typeof window === "undefined") return "";
    const src = `${location.origin}/engine/promis-arcade.js`;
    const extra = `${touch == null ? "" : `, touch: ${touch}`}${demo ? ", demo: true" : ""}`;
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:${spec.world.background}}#game{position:fixed;inset:0}${bare ? ".ia-hud,.ia-boss{display:none!important}" : ""}</style></head><body><main id="game"></main><script type="module">import { createArcade } from ${JSON.stringify(src)}; createArcade({ mount: "#game", spec: ${JSON.stringify(spec).replace(/</g, "\\u003c")}${extra} });</script></body></html>`;
  }, [on, spec, touch, demo, bare]);
  const glow = { background: `radial-gradient(60% 70% at 30% 30%, ${spec.world.accent}33, transparent 70%), radial-gradient(50% 60% at 80% 80%, ${spec.player.shape.color}40, transparent 70%)` };
  if (demo) return (
    <div ref={box} className={`relative overflow-hidden ${className}`} style={{ background: spec.world.background }}>
      <span aria-hidden className="absolute inset-0" style={glow} />
      {on && <iframe title={`${spec.meta.title}, preview`} tabIndex={-1} sandbox="allow-scripts" srcDoc={doc} className="pointer-events-none absolute inset-0 h-full w-full border-0" />}
    </div>
  );
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: spec.world.background }}>
      {on ? <iframe title={`${spec.meta.title}, playable`} sandbox="allow-scripts" srcDoc={doc} className="absolute inset-0 h-full w-full border-0" allow="autoplay" />
        : <button type="button" onClick={() => setOn(true)} className="group absolute inset-0 grid place-items-center text-left" aria-label={`Play ${spec.meta.title}`}>
            <span aria-hidden className="absolute inset-0 opacity-90" style={glow} />
            <span className="relative flex flex-col items-center gap-3">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-white text-ink shadow-lift transition-transform duration-300 group-hover:scale-110"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M5 3.5v11l9-5.5z" fill="currentColor" /></svg></span>
              <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-ink backdrop-blur">{label ?? `Play ${spec.meta.title}`}</span>
            </span>
          </button>}
    </div>
  );
}

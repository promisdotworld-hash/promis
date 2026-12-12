"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mark } from "./Mark";

/**
 * The moment a world starts being built: blocks fly in from where the prompt was and close over the page, the way a Promis game
 * loads. One short canvas animation, drawn once; with reduced motion it is a plain cover.
 */
export function BlockWipe({ from, label = "Opening the Lab" }: { from?: { x: number; y: number }; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost(document.body); }, []); // drawn on the page itself, so no parent can clip it
  useEffect(() => {
    const c = ref.current; if (!c) return; const g = c.getContext("2d"); if (!g) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr; g.scale(dpr, dpr);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { g.fillStyle = "#050505"; g.fillRect(0, 0, W, H); return; }
    const S = Math.max(34, Math.round(Math.min(W, H) / 13)), cols = Math.ceil(W / S), rows = Math.ceil(H / S), ox = from?.x ?? W / 2, oy = from?.y ?? H / 2, far = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy));
    const cells = Array.from({ length: cols * rows }, (_, k) => { const cx = (k % cols) * S, cy = Math.floor(k / cols) * S, d = Math.hypot(cx + S / 2 - ox, cy + S / 2 - oy) / far; return { cx, cy, at: d * 520 + Math.random() * 140, lift: 10 + Math.random() * 26 }; });
    const t0 = performance.now(); let raf = 0;
    const draw = (now: number) => {
      const t = now - t0; g.clearRect(0, 0, W, H); let done = true;
      for (const b of cells) {
        const p = Math.max(0, Math.min(1, (t - b.at) / 260)); if (p <= 0) { done = false; continue; } if (p < 1) done = false;
        const e = 1 - (1 - p) ** 3, s = S * (0.4 + 0.6 * e), o = (S - s) / 2, y = b.cy - (1 - e) * b.lift, glow = Math.max(0, 1 - Math.max(0, t - b.at - 200) / 320);
        const v = Math.round(5 + glow * (p < 1 ? 60 : 34)); g.fillStyle = `rgb(${v},${v},${v + 1})`; g.fillRect(b.cx + o, y + o, s + 0.6, s + 0.6);
        if (glow > 0.05) { g.strokeStyle = `rgba(244,244,242,${0.22 * glow})`; g.lineWidth = 1; g.strokeRect(b.cx + o + 0.5, y + o + 0.5, s - 1, s - 1); }
      }
      if (!done || t < 1100) raf = requestAnimationFrame(draw); else { g.fillStyle = "#050505"; g.fillRect(0, 0, W, H); }
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [from, host]);
  if (!host) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100]" role="status" aria-live="polite">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 grid place-items-center"><div className="rise grid place-items-center gap-4 text-ink" style={{ ["--d" as string]: "620ms" }}><Mark size={44} /><span className="flex items-center gap-3 text-sm text-dim"><span className="blocks text-ink"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>{label}</span></div></div>
    </div>, host);
}

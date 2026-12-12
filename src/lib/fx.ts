"use client";
import { sfx } from "./sfx";

/** A burst of blocks from a point: the same square everything in Promis is made of, thrown in the air. One short canvas, then gone. */
export function burst(x = innerWidth / 2, y = innerHeight * 0.42, n = 70) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas"), g = c.getContext("2d"); if (!g) return;
  const dpr = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:120"; document.body.appendChild(c); g.scale(dpr, dpr);
  const aura = getComputedStyle(document.documentElement).getPropertyValue("--aura").trim() || "#c9ccd0", tones = ["#f4f4f2", "#c9ccd0", "#6fe3a1", aura, "#919396"];
  const bits = Array.from({ length: n }, (_, i) => { const a = Math.random() * Math.PI * 2, v = 5 + Math.random() * 11; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, s: 4 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: tones[i % tones.length] }; });
  const t0 = performance.now();
  const draw = (now: number) => { const t = (now - t0) / 1500; g.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) { b.vy += 0.42; b.vx *= 0.985; b.x += b.vx; b.y += b.vy; b.r += b.vr; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.globalAlpha = Math.max(0, 1 - t * t); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 2, b.s, b.s); g.restore(); }
    if (t < 1) requestAnimationFrame(draw); else c.remove(); };
  requestAnimationFrame(draw);
}

const PRESS = ".btn-solid, .aura-btn, .pbtn-solid, .wcard, .idea, .fchip, .pick, .side-link, .appbar-tab, .stage-thumb, .quest, [data-sfx]";
let installed = false;
/**
 * The feel of the interface, set up once for the whole app: world cards lean toward the pointer and catch a light where it is,
 * and the things worth pressing answer with a small sound. Both are delegated from the document, so no component needs to opt in.
 */
export function installFeel() {
  if (installed || typeof window === "undefined") return; installed = true;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let hot: HTMLElement | null = null;
  const reset = (el: HTMLElement) => { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); el.style.removeProperty("--mx"); el.style.removeProperty("--my"); };
  if (fine && !still) document.addEventListener("pointermove", (e) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(".wcard-art, .tilt") ?? null;
    if (hot && hot !== el) { reset(hot); hot = null; }
    if (!el) return; hot = el; const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", `${((px - 0.5) * 9).toFixed(2)}deg`); el.style.setProperty("--rx", `${((0.5 - py) * 7).toFixed(2)}deg`); el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`); el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
  }, { passive: true });
  document.addEventListener("click", (e) => { if ((e.target as Element | null)?.closest?.(PRESS)) sfx.tap(); }, { capture: true, passive: true });
}

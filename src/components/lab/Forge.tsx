"use client";
import { useEffect, useRef } from "react";
import type { ProjectDNA } from "@/lib/dna";

/**
 * The forge: what a creator sees while a world is made. The world itself stays sealed until it is whole; in its place an island
 * of blocks is raised, one block at a time, and its size follows the real work: the phases of the build, then the game's own
 * models. Nothing of the game is shown before it can be played.
 *
 * Progress is kept per project for the life of the page, so the island never shrinks when the view under it changes, and the
 * island is drawn from the project id, so every world gets its own shape.
 */
export interface ForgeStep { id: string; label: string; state: "done" | "on" | "todo" }

const kept = new Map<string, number>(), epochs = new Map<string, number>();
/** The island as it stood when the view under it last changed: the next forge for the same project starts from here. */
export const forgeProgress = (id: string) => kept.get(id) ?? 0;
/** A new build starts a new island. */
export const resetForge = (id: string) => { kept.delete(id); epochs.set(id, (epochs.get(id) ?? 0) + 1); };

const CHROME = { top: "#eceef2", side: "#a3a6ae", deep: "#5d6068", glow: "#c9ccd0" };

function rng(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c: number[], k = 1) => `rgb(${Math.round(Math.min(255, c[0] * k))},${Math.round(Math.min(255, c[1] * k))},${Math.round(Math.min(255, c[2] * k))})`;
const lum = (c: number[]) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

interface Block { x: number; y: number; z: number; kind: "top" | "side" | "deep" | "gem"; rank: number }
/** One island per project: a rough disc of columns, highest near the middle, with a few gems on the peaks. */
function island(seed: string): Block[] {
  const r = rng(seed), N = 9, c = (N - 1) / 2, cols: number[][] = [];
  const bumps = Array.from({ length: 4 }, () => [r() * N, r() * N, 0.6 + r() * 1.6]);
  for (let x = 0; x < N; x++) { cols[x] = []; for (let y = 0; y < N; y++) {
    const d = Math.hypot(x - c, y - c) / (c + 0.6) + (r() - 0.5) * 0.22; if (d > 1) { cols[x][y] = 0; continue; }
    let h = 1 + (1 - d) * 3.2; for (const [bx, by, bh] of bumps) h += bh * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / 3.2);
    cols[x][y] = Math.max(1, Math.round(h));
  } }
  const out: Block[] = []; let max = 0;
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { const h = cols[x][y]; max = Math.max(max, h); for (let z = 0; z < h; z++) out.push({ x, y, z, kind: z === h - 1 ? "top" : z < h - 2 ? "deep" : "side", rank: 0 }); }
  // built from the ground up, a layer at a time, each layer in its own order
  const order = out.map((b) => ({ b, k: b.z + r() * 0.92 })).sort((a, b) => a.k - b.k);
  order.forEach((o, i) => { o.b.rank = i; });
  const peaks = out.filter((b) => b.kind === "top" && b.z >= max - 2).sort(() => r() - 0.5).slice(0, 3);
  for (const p of peaks) out.push({ x: p.x, y: p.y, z: p.z + 1, kind: "gem", rank: out.length });
  return out.sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z || a.x - b.x);
}

export function Forge({ id, progress, title, dna, caption, steps, children, sealedNote }: {
  id: string; progress: number; title?: string | null; dna?: ProjectDNA | null; caption: string; steps?: ForgeStep[]; children?: React.ReactNode; sealedNote?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null), target = useRef(0), colors = useRef({ top: hex(CHROME.top), side: hex(CHROME.side), deep: hex(CHROME.deep), glow: hex(CHROME.glow) });
  const p = Math.max(kept.get(id) ?? 0, Math.min(1, Math.max(0, progress))); kept.set(id, p); target.current = p;
  const pal = dna?.creative.palette, epoch = epochs.get(id) ?? 0;
  const want = useRef(colors.current);
  if (pal) { // the island takes the world's colours as soon as its identity is known; a dark accent is lifted so the blocks still read
    const acc = hex(pal.accent), lifted = lum(acc) < 0.35 ? mix(acc, [255, 255, 255], 0.35) : acc, surf = hex(pal.surface), bg = hex(pal.background);
    want.current = { top: lifted, side: lum(surf) < 0.12 ? mix(surf, lifted, 0.45) : surf, deep: mix(lum(bg) < 0.1 ? mix(bg, lifted, 0.3) : bg, [20, 20, 24], 0.2), glow: lifted };
  }

  useEffect(() => {
    const cv = ref.current; if (!cv) return; const g = cv.getContext("2d"); if (!g) return;
    const blocks = island(id), total = blocks.filter((b) => b.kind !== "gem").length, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const born = new Map<number, number>(); let shown = Math.floor(target.current * total), raf = 0, last = performance.now(), flash = 0, wasDone = target.current >= 1;
    for (const b of blocks) if (b.rank < shown || (b.kind === "gem" && wasDone)) born.set(b.rank, -1e9); // what was already built is simply there
    const motes = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: 1.5 + Math.random() * 2.5, v: 0.02 + Math.random() * 0.05 }));
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const c = colors.current, w = want.current, k = Math.min(1, dt * 2.2); c.top = mix(c.top, w.top, k); c.side = mix(c.side, w.side, k); c.deep = mix(c.deep, w.deep, k); c.glow = mix(c.glow, w.glow, k);
      // blocks are placed a few at a time, so a jump in progress still reads as building rather than appearing
      const goal = Math.floor(target.current * total); if (shown < goal) { const step = Math.max(1, Math.ceil((goal - shown) * dt * 2.4)); for (let i = 0; i < step && shown < goal; i++) { born.set(shown, now + i * 40); shown++; } }
      const done = target.current >= 1 && shown >= total; if (done && !wasDone) { wasDone = true; flash = 1; blocks.filter((b) => b.kind === "gem").forEach((b, i) => born.set(b.rank, now + 250 + i * 160)); }
      flash = Math.max(0, flash - dt * 1.1);
      const tw = Math.min(W * 0.058, H * 0.052), th = tw / 2, bh = tw * 0.62, cx = W / 2, bob = still ? 0 : Math.sin(now / 1100) * tw * 0.08, cy = H * 0.42 - tw * 6.2 + bob; // the island's foot sits well clear of the words under it
      const glow = g.createRadialGradient(cx, cy + tw * 4.4, 0, cx, cy + tw * 4.4, tw * 8.5); glow.addColorStop(0, rgb(c.glow).replace("rgb", "rgba").replace(")", `,${0.1 + flash * 0.25 + (shown / total) * 0.08})`)); glow.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = glow; g.fillRect(0, 0, W, H);
      if (!still) for (const m of motes) { m.y -= m.v * dt; if (m.y < 0) { m.y = 1; m.x = Math.random(); } const a = Math.sin(m.y * Math.PI) * 0.35; g.fillStyle = rgb(c.glow).replace("rgb", "rgba").replace(")", `,${a})`); g.fillRect(cx + (m.x - 0.5) * tw * 16, H * (0.15 + m.y * 0.7), m.s, m.s); }
      // the plinth the island is raised on: its footprint, faint, so an empty forge still shows where the world will stand
            const ox = (x: number, y: number) => cx + (x - y) * (tw / 2), oy = (x: number, y: number, z: number) => cy + (x + y) * (th / 2) - z * bh + bh * 4;
      g.strokeStyle = "rgba(255,255,255,0.07)"; g.lineWidth = 1; g.beginPath(); g.moveTo(ox(-0.5, -0.5), oy(-0.5, -0.5, 0) + th / 2); g.lineTo(ox(8.5, -0.5), oy(8.5, -0.5, 0) + th / 2); g.lineTo(ox(8.5, 8.5), oy(8.5, 8.5, 0) + th / 2); g.lineTo(ox(-0.5, 8.5), oy(-0.5, 8.5, 0) + th / 2); g.closePath(); g.stroke();
      for (const b of blocks) {
        const t0 = born.get(b.rank); if (t0 === undefined || now < t0) continue;
        const age = (now - t0) / 420, e = still || age >= 1 ? 1 : 1 - Math.pow(1 - Math.min(1, age), 3), drop = (1 - e) * tw * 2.2;
        const gem = b.kind === "gem", s = gem ? 0.5 : 1, x = ox(b.x, b.y), y = oy(b.x, b.y, b.z) - drop - (gem ? bh * 0.25 + Math.sin(now / 500 + b.x) * bh * 0.12 : 0);
        const base = gem ? mix(c.top, [255, 255, 255], 0.55) : b.kind === "top" ? c.top : b.kind === "side" ? c.side : c.deep;
        const hw = (tw / 2) * s, hh = (th / 2) * s, hz = bh * s, lift = 1 + flash * 0.35 + (age < 1 ? (1 - age) * 0.5 : 0);
        g.globalAlpha = Math.min(1, e * 1.4);
        g.fillStyle = rgb(base, 0.78 * lift); g.beginPath(); g.moveTo(x - hw, y); g.lineTo(x, y + hh); g.lineTo(x, y + hh + hz); g.lineTo(x - hw, y + hz); g.closePath(); g.fill();
        g.fillStyle = rgb(base, 0.58 * lift); g.beginPath(); g.moveTo(x + hw, y); g.lineTo(x, y + hh); g.lineTo(x, y + hh + hz); g.lineTo(x + hw, y + hz); g.closePath(); g.fill();
        g.fillStyle = rgb(base, 1.04 * lift); g.beginPath(); g.moveTo(x, y - hh); g.lineTo(x + hw, y); g.lineTo(x, y + hh); g.lineTo(x - hw, y); g.closePath(); g.fill();
        g.strokeStyle = `rgba(255,255,255,${gem ? 0.5 : 0.14})`; g.beginPath(); g.moveTo(x - hw, y); g.lineTo(x, y - hh); g.lineTo(x + hw, y); g.stroke();
        if (gem) { g.globalCompositeOperation = "lighter"; const gl = g.createRadialGradient(x, y, 0, x, y, tw * 1.2); gl.addColorStop(0, rgb(c.glow).replace("rgb", "rgba").replace(")", ",0.35)")); gl.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gl; g.fillRect(x - tw * 1.2, y - tw * 1.2, tw * 2.4, tw * 2.4); g.globalCompositeOperation = "source-over"; }
        g.globalAlpha = 1;
      }
      if (flash > 0) { const r = (1 - flash) * tw * 11; g.strokeStyle = rgb(c.glow).replace("rgb", "rgba").replace(")", `,${flash * 0.6})`); g.lineWidth = 2; g.beginPath(); g.ellipse(cx, oy(4, 4, 0) + th / 2, r, r / 2, 0, 0, Math.PI * 2); g.stroke(); }
      raf = requestAnimationFrame(draw);
    };
    const go = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(draw); } };
    document.addEventListener("visibilitychange", go); go();
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", go); };
  }, [id, epoch]);

  return (
    <div className="forge absolute inset-0 overflow-hidden bg-void" role="status" aria-live="polite">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center px-6 pb-[max(2.5rem,8svh)] text-center">
        <div key={title ?? ""} className="display rise text-[clamp(2rem,4.2vw,3.5rem)]" style={{ animationDuration: "700ms" }}>{title ? title : <>Your <em>world</em></>}</div>
        <p key={caption} className="rise mt-2 text-sm text-dim" style={{ animationDuration: "500ms" }}>{caption}</p>
        {steps && steps.length > 0 && <ol className="phases mt-5 justify-center" aria-label="Progress">{steps.map((s) => <li key={s.id} data-state={s.state}><i />{s.label}</li>)}</ol>}
        {sealedNote && <p className="mt-5 max-w-sm text-xs leading-relaxed text-faint">{sealedNote}</p>}
        {children && <div className="pointer-events-auto mt-5">{children}</div>}
      </div>
    </div>
  );
}

/** Where a build stands, from what the pipeline has reported. A game that gets its own models leaves the last part of the island to them. */
export function buildProgress(phase: string | null | undefined, bytes: number, models: boolean) {
  const span = models ? 0.55 : 1, at: Record<string, number> = { understanding: 0.06, planning: 0.16, creating: 0.22, reviewing: 0.86, completed: 1 };
  let p = at[phase ?? "understanding"] ?? 0.04; if (phase === "creating") p = 0.22 + 0.6 * Math.min(1, bytes / 70000);
  return p * span;
}

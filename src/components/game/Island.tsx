"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { hueOf, type ProjectItem } from "@/lib/useWorlds";

/**
 * A creator's island. It is raised from their own name, so it is theirs alone, and it grows with what they have made: every level
 * and every world adds ground. Each world they built stands on it as a landmark in that world's colour, with its name on a pin;
 * resting on a pin shows the world as it last ran, and the pin opens it in the Lab.
 */
type Col = { x: number; y: number; h: number };
function rng(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hsl = (h: number, s: number, l: number, k = 1) => `hsl(${h} ${s}% ${Math.max(0, Math.min(100, l * k))}%)`;

function ground(seed: string, N: number): Col[] {
  const r = rng(seed), c = (N - 1) / 2, out: Col[] = [], bumps = Array.from({ length: 3 + Math.floor(N / 4) }, () => [r() * N, r() * N, 0.5 + r() * 1.4]);
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
    const d = Math.hypot(x - c, y - c) / (c + 0.5) + (r() - 0.5) * 0.2; if (d > 1) continue;
    let h = 1 + (1 - d) * 2.4; for (const [bx, by, bh] of bumps) h += bh * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / 3); out.push({ x, y, h: Math.max(1, Math.round(h)) });
  }
  return out;
}
/** Places for the landmarks, spread over the island: each new one as far as it can be from those already placed. */
function plots(cols: Col[], n: number, seed: string): Col[] {
  if (!n) return []; const r = rng(seed + "plots"), inner = cols.filter((q) => q.h >= 2), pool = inner.length >= n ? inner : cols, out: Col[] = [pool[Math.floor(r() * pool.length)]];
  while (out.length < Math.min(n, pool.length)) { let best = pool[0], far = -1; for (const q of pool) { const d = Math.min(...out.map((o) => Math.hypot(o.x - q.x, o.y - q.y))) + r() * 0.3; if (d > far) { far = d; best = q; } } out.push(best); }
  return out;
}

export function Island({ seed, hue, level, projects }: { seed: string; hue: number; level: number; projects: ProjectItem[] }) {
  const cv = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null);
  const built = projects.filter((p) => p.current > 0).slice(0, 12);
  const N = Math.min(15, 7 + Math.floor(level * 0.6) + Math.ceil(Math.sqrt(built.length) * 1.4));
  const cols = useMemo(() => ground(seed, N), [seed, N]);
  const marks = useMemo(() => plots(cols, built.length || 1, seed), [cols, built.length, seed]);
  const [pins, setPins] = useState<{ x: number; y: number }[]>([]); const [hot, setHot] = useState(-1);

  useEffect(() => {
    const c = cv.current, box = wrap.current; if (!c || !box) return; const g = c.getContext("2d"); if (!g) return;
    const draw = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), W = box.clientWidth, H = box.clientHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const tw = Math.min((W * 0.86) / N, (H * 0.95) / (N * 0.5 + 7)), th = tw / 2, bh = tw * 0.6, cx = W / 2, top = (H - (N * th + 6 * bh)) / 2 + 5 * bh;
      const ox = (x: number, y: number) => cx + (x - y) * (tw / 2), oy = (x: number, y: number, z: number) => top + (x + y) * (th / 2) - z * bh;
      const cube = (x: number, y: number, z: number, h: number, s: number, l: number, size = 1, glow = 0) => {
        const X = ox(x, y), Y = oy(x, y, z), hw = (tw / 2) * size, hh = (th / 2) * size, hz = bh * size;
        g.fillStyle = hsl(h, s, l, 0.72); g.beginPath(); g.moveTo(X - hw, Y); g.lineTo(X, Y + hh); g.lineTo(X, Y + hh + hz); g.lineTo(X - hw, Y + hz); g.fill();
        g.fillStyle = hsl(h, s, l, 0.52); g.beginPath(); g.moveTo(X + hw, Y); g.lineTo(X, Y + hh); g.lineTo(X, Y + hh + hz); g.lineTo(X + hw, Y + hz); g.fill();
        g.fillStyle = hsl(h, s, l, 1.02 + glow); g.beginPath(); g.moveTo(X, Y - hh); g.lineTo(X + hw, Y); g.lineTo(X, Y + hh); g.lineTo(X - hw, Y); g.fill();
        g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1; g.beginPath(); g.moveTo(X - hw, Y); g.lineTo(X, Y - hh); g.lineTo(X + hw, Y); g.stroke();
      };
      // the sea the island stands in: a faint grid of tiles, wider than the island
      g.strokeStyle = "rgba(255,255,255,0.045)"; for (let i = -3; i <= N + 3; i++) { g.beginPath(); g.moveTo(ox(i - 0.5, -3.5), oy(i - 0.5, -3.5, 0) + th / 2); g.lineTo(ox(i - 0.5, N + 2.5), oy(i - 0.5, N + 2.5, 0) + th / 2); g.stroke(); g.beginPath(); g.moveTo(ox(-3.5, i - 0.5), oy(-3.5, i - 0.5, 0) + th / 2); g.lineTo(ox(N + 2.5, i - 0.5), oy(N + 2.5, i - 0.5, 0) + th / 2); g.stroke(); }
      const tall = new Map<string, { k: number; ph: number }>(); marks.forEach((m, k) => tall.set(`${m.x},${m.y}`, { k, ph: built[k] ? hueOf(built[k].id + built[k].name) : hue }));
      const order = [...cols].sort((a, b) => a.x + a.y - (b.x + b.y));
      const at: { x: number; y: number }[] = [];
      for (const q of order) {
        for (let z = 0; z < q.h; z++) cube(q.x, q.y, z, hue, z === q.h - 1 ? 42 : 18, z === q.h - 1 ? 60 : z < q.h - 2 ? 22 : 34);
        const m = tall.get(`${q.x},${q.y}`); if (!m) continue;
        const floors = built.length ? 2 + (m.k % 3) : 1, on = m.k === hot;
        for (let f = 0; f < floors; f++) cube(q.x, q.y, q.h + f, m.ph, 62, built.length ? 58 - f * 3 : 30, 0.78, on ? 0.25 : 0);
        cube(q.x, q.y, q.h + floors + 0.15, m.ph, 90, 78, 0.42, on ? 0.3 : 0.1);
        const gx = ox(q.x, q.y), gy = oy(q.x, q.y, q.h + floors + 0.6), gl = g.createRadialGradient(gx, gy, 0, gx, gy, tw * 1.4); gl.addColorStop(0, hsl(m.ph, 90, 70).replace("hsl(", "hsla(").replace(")", ` / ${on ? 0.55 : 0.3})`)); gl.addColorStop(1, "rgba(0,0,0,0)"); g.globalCompositeOperation = "lighter"; g.fillStyle = gl; g.fillRect(gx - tw * 1.4, gy - tw * 1.4, tw * 2.8, tw * 2.8); g.globalCompositeOperation = "source-over";
        at[m.k] = { x: gx, y: oy(q.x, q.y, q.h + floors + 1.2) };
      }
      setPins(at);
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(box); return () => ro.disconnect();
  }, [cols, marks, N, hue, built.length, hot]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={wrap} className="island">
      <canvas ref={cv} className="absolute inset-0 h-full w-full" aria-hidden />
      {built.length ? built.map((p, k) => pins[k] && (
        <Link key={p.id} href={`/lab/${p.id}`} className="island-pin" data-hot={hot === k ? 1 : 0} style={{ left: pins[k].x, top: pins[k].y, ["--a" as string]: `hsl(${hueOf(p.id + p.name)} 80% 66%)` }} onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot(-1)} onFocus={() => setHot(k)} onBlur={() => setHot(-1)}>
          <span className="island-pin-name">{p.name}</span>
          <span className="island-peek" aria-hidden><img src={`/api/projects/${p.id}/cover?k=still&v=${encodeURIComponent(p.updatedAt)}`} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} /><span>v{p.current}, open in the Lab</span></span>
        </Link>
      )) : pins[0] && <Link href="/create" className="island-pin" style={{ left: pins[0].x, top: pins[0].y, ["--a" as string]: `hsl(${hue} 80% 66%)` }}><span className="island-pin-name">Build your first world here</span></Link>}
    </div>
  );
}

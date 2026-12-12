/* Front K4: kit 4, the obby and 3D platformer (docs/loop/market.md section 6).
 *
 * A designed course, not the open world with a jump button: a run of sections (stepping pads, a mover, a spinning bar, tiles that fall away,
 * a belt, a bounce pad, a narrow beam, a wall kick shaft, a swinging hammer, rising lava), harder along the course, themed by the words
 * (candy, clouds, lava, neon, jungle, rainbow), a checkpoint at the start of every section, a start pad and a finish arch, gems off the path.
 * Every jump is proved by a solver that flies the controller's own jump (the same gravity, hang and fall boost as engine/src/9-kit.js) and
 * keeps a margin; a section that fails is made easier and proved again. The engine half is engine/src/99994a-obby.js.
 * Original content only: the course, its pieces, names and look are Promis's own; references are for feel, never for names or levels. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";

export type PieceKind = "pad" | "start" | "check" | "finish" | "mover" | "spinner" | "vanish" | "belt" | "bounce" | "beam" | "wall" | "hammer" | "lava";
export type SectionKind = "steps" | "beam" | "mover" | "vanish" | "belt" | "bounce" | "spinner" | "wall" | "hammer" | "lava";
export interface Piece {
  id: string; kind: PieceKind; section: number;
  /** centre of the top face: x, y (the top), z; size w (x), d (z), t (thickness) */ x: number; y: number; z: number; w: number; d: number; t: number;
  /** a mover's travel: to (dx, dz, dy) and back in `period` seconds; a spinner's or hammer's turn in `period`; a belt's push (bx, bz) m/s */
  move?: { dx: number; dy: number; dz: number; period: number; phase: number };
  spin?: { len: number; h: number; period: number; phase: number };
  belt?: [number, number]; bounce?: number; vanish?: { after: number; back: number }; lava?: { rise: number; from: number; to: number };
}
export interface Edge { from: string; to: string; kind: "jump" | "walk" | "ride" | "bounce" | "kick" | "time"; gap: number; rise: number; margin: number; window?: number }
export interface Gem { id: string; x: number; y: number; z: number }
export interface Course {
  theme: Theme; seed: number; pieces: Piece[]; edges: Edge[]; gems: Gem[]; sections: { kind: SectionKind; check: string; margin: number }[];
  /** the seconds a good run takes, and the times for three and two stars */ par: number; stars: [number, number];
  /** below this a fall is a fall: the hero is back at the last checkpoint */ fallY: number;
  /** LIVE-FIX 3: the course is the whole world (asked in the sky): no land, no sea, nothing under it but the drop */ sky?: boolean;
  /** the physics the solver proved it with (the controller's own) */ jump: JumpModel;
  /** colours and the course's name for the engine (the style system may tint the engine's own forms) */ look: { pads: string[]; accent: string; sky: string; under: string; name: string };
}
export type Theme = "rainbow" | "candy" | "clouds" | "lava" | "neon" | "jungle";

/* ---------- the jump, as the controller flies it ---------- */
export interface JumpModel { speed: number; jump: number; g: number; hangBand: number; hangEase: number; fallBoost: number; dt: number }
/** The controller's settings in a world (engine/src/99999-blueprint-world.js: speed 8, jump 11, feel "platformer"; engine/src/9-kit.js: gravity
    26, hang band 1.1 at 0.25, fall boost 0.8). Walking pace, no sprint, one jump: the solver proves the course with the plainest jump. */
export const JUMP: JumpModel = { speed: 8, jump: 11, g: 28, hangBand: 1.1, hangEase: 0.25, fallBoost: 0.8, dt: 1 / 60 }; /* g 28, not the physics' 26: measured in the node engine the real jump tops out at 2.07 m and lands 5.8 m on at walking pace (tests/k4-world.test.ts); 28 flies that arc, a little short, so the solver never promises more than the hero has */
/** The arc: points (x along, y up) from take-off at full walking pace with jump held, until it has fallen 8 m below the take-off. */
export function arc(m: JumpModel = JUMP, vy0 = m.jump): [number, number][] {
  const out: [number, number][] = [[0, 0]]; let x = 0, y = 0, vy = vy0;
  for (let i = 0; i < 600; i++) { if (Math.abs(vy) < m.hangBand) vy += m.g * m.hangEase * m.dt; else if (vy < 0) vy -= m.g * m.fallBoost * m.dt; vy -= m.g * m.dt; x += m.speed * m.dt; y += vy * m.dt; out.push([x, y]); if (y < -8) break; }
  return out;
}
const ARC = new Map<string, [number, number][]>();
const arcOf = (m: JumpModel, vy0: number) => { const k = `${m.speed}|${m.jump}|${vy0}`; let a = ARC.get(k); if (!a) { a = arc(m, vy0); ARC.set(k, a); } return a; };
/** The highest the arc goes (m). */
export const apex = (m: JumpModel = JUMP, vy0 = m.jump) => Math.max(...arcOf(m, vy0).map((p) => p[1]));
/** How far along the hero is when the arc comes down through `rise` metres above the take-off (falling), or 0 if it never gets that high. */
export function reach(rise: number, m: JumpModel = JUMP, vy0 = m.jump): number {
  const a = arcOf(m, vy0); let top = 0; for (let i = 1; i < a.length; i++) { if (a[i][1] > a[top][1]) top = i; }
  if (a[top][1] < rise) return 0; for (let i = top; i < a.length; i++) if (a[i][1] <= rise) return a[i][0]; return a[a.length - 1][0];
}
/* the take-off is at most this far back from the edge (the feet leave it with the centre still on it) and the landing must put the centre this
   far inside the next piece: both counted against the gap, so a margin of 0 is still a jump a person makes */
const TAKEOFF = 0.3, LAND = 0.6;
/** The margin of a jump across `gap` metres (edge to edge) rising `rise` metres: how much farther the arc reaches than it must. */
export const jumpMargin = (gap: number, rise: number, m: JumpModel = JUMP, vy0 = m.jump) => reach(rise, m, vy0) - (gap + TAKEOFF + LAND);

/* ---------- words ---------- */
export function themeOf(words: string): Theme {
  const w = words.toLowerCase();
  /* LIVE-FIX 3: "lava floors" in a sky course is a hazard, not the course's look (it named a colourful sky obby "the Ember Tower"): a lava world is asked by a volcano, magma or a lava tower, or by lava with no other place */
  if (/\bmagma|volcan|vulkan|fire tower|lava (tower|world|land|castle|mountain|level|temple|cave)/.test(w)) return "lava";
  if (/\bcandy|sweet|sugar|choco|godis|sötsak|choklad|candy factory/.test(w)) return "candy";
  if (/\bneon|cyber|synth|retro ?wave|laser/.test(w)) return "neon";
  if (/\bjungle|temple ruins|vines|djungel|liana/.test(w)) return "jungle";
  if (/\bcloud|sky|heaven|moln|himmel/.test(w)) return "clouds";
  if (/\blava|eld\b/.test(w)) return "lava";
  return "rainbow";
}
export const THEME_LOOK: Record<Theme, { pads: string[]; accent: string; sky: string; under: string; name: string }> = {
  rainbow: { pads: ["#ff5d5d", "#ffa34d", "#ffe14d", "#6bdc6b", "#4dc3ff", "#8a6bff", "#e46bff"], accent: "#ffffff", sky: "#9fd7ff", under: "#e9f6ff", name: "the Rainbow Run" },
  candy: { pads: ["#ff9ec7", "#9ef0d6", "#ffe39e", "#c7a8ff", "#ffb38a"], accent: "#ffffff", sky: "#ffd9ec", under: "#fff0f7", name: "the Sugar Sprint" },
  clouds: { pads: ["#ffffff", "#eaf4ff", "#dbeaff", "#fff7d6"], accent: "#ffd24a", sky: "#8fcaff", under: "#ffffff", name: "the Cloud Climb" },
  lava: { pads: ["#3a3330", "#4a3f3a", "#2f2a28"], accent: "#ff7a1a", sky: "#40201a", under: "#ff5a14", name: "the Ember Tower" },
  neon: { pads: ["#14162b", "#1c1f3a"], accent: "#3df2ff", sky: "#0b0b1a", under: "#ff3dd6", name: "the Neon Circuit" },
  jungle: { pads: ["#7a5a3a", "#6b8f3a", "#8a6a44"], accent: "#ffd24a", sky: "#bfe8b0", under: "#3f6b2a", name: "the Vine Dash" },
};
/** The sections a course asks for by its words: "moving platforms" puts a mover early, "lava" a rising lava, "tower" more height. */
function asked(words: string): SectionKind[] {
  const w = words.toLowerCase(), out: SectionKind[] = [];
  if (/moving platform|rörliga plattform|mover/.test(w)) out.push("mover");
  if (/\blava|magma|rising/.test(w)) out.push("lava");
  if (/conveyor|belt|factory|fabrik|band/.test(w)) out.push("belt");
  if (/bounce|trampolin|studs/.test(w)) out.push("bounce");
  if (/spin|rotat|snurr/.test(w)) out.push("spinner");
  if (/hammer|pendulum|hammare/.test(w)) out.push("hammer");
  if (/wall ?jump|wall kick|väggstuds|väggsprång/.test(w)) out.push("wall");
  return out;
}

/* ---------- the course ---------- */
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rnd = (seed: number) => { let a = seed || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const r1 = (v: number) => Math.round(v * 100) / 100;

/** The margin a section is built to, from easy at the start (1.7 m) to tight at the end (0.45 m): the ramp the feel check measures. */
export const marginAt = (k: number) => r1(1.7 - 1.25 * Math.max(0, Math.min(1, k)));

interface Cursor { x: number; y: number; z: number; dir: number; last: Piece }
/** Builds a course for the words: 8 to 10 sections after the start, each opening on a checkpoint pad, the finish arch at the end. Proved by
    the solver; a section the solver refuses is made easier (less gap, less rise, a slower mover, a wider window) until it passes. */
export function makeCourse(words: string, seed = hash(words), m: JumpModel = JUMP): Course {
  const theme = themeOf(words), R = rnd(seed), pieces: Piece[] = [], edges: Edge[] = [], gems: Gem[] = [], sections: Course["sections"] = [];
  const want = asked(words), pool: SectionKind[] = ["steps", "beam", "mover", "vanish", "belt", "bounce", "spinner", "hammer", "wall", "lava"];
  const n = 9, order: SectionKind[] = ["steps"];
  for (const k of want) if (!order.includes(k)) order.push(k);
  const rest = pool.filter((k) => !order.includes(k)); while (order.length < n) { const i = Math.floor(R() * rest.length); order.push(rest.splice(i, 1)[0] ?? "steps"); if (!rest.length) rest.push(...pool.filter((k) => k !== "lava")); }
  let id = 0; const P = (p: Omit<Piece, "id">): Piece => { const q = { ...p, id: `${p.kind}-${id++}` } as Piece; pieces.push(q); return q; };
  const start = P({ kind: "start", section: 0, x: 0, y: 0, z: 0, w: 7, d: 7, t: 1.2 });
  const cur: Cursor = { x: 0, y: 0, z: 0, dir: 0, last: start };
  const fwd = (d: number, side = 0) => ({ x: cur.x + Math.cos(cur.dir) * d - Math.sin(cur.dir) * side, z: cur.z + Math.sin(cur.dir) * d + Math.cos(cur.dir) * side });
  /** edge-to-edge gap between two pieces along the run (their half sizes along the heading) */
  const half = (p: Piece) => Math.max(p.w, p.d) / 2;
  const link = (a: Piece, b: Piece, kind: Edge["kind"], margin: number, gap: number, rise: number, window?: number) => edges.push({ from: a.id, to: b.id, kind, gap: r1(gap), rise: r1(rise), margin: r1(margin), window: window != null ? r1(window) : undefined });
  /** lays b `gap` metres past a's edge (edge to edge along the heading), `rise` up, `side` across; links a jump; returns b */
  const jumpTo = (a: Piece, b0: Omit<Piece, "id" | "x" | "y" | "z">, gap: number, rise: number, side = 0): Piece => {
    const along = half(a) + gap + Math.max(b0.w, b0.d) / 2, p = { x: a.x + Math.cos(cur.dir) * along - Math.sin(cur.dir) * side, z: a.z + Math.sin(cur.dir) * along + Math.cos(cur.dir) * side };
    const b = P({ ...b0, x: r1(p.x), y: r1(a.y + rise), z: r1(p.z) } as Omit<Piece, "id">); const sideGap = Math.max(0, Math.hypot(p.x - a.x, p.z - a.z) - half(a) - Math.max(b0.w, b0.d) / 2);
    link(a, b, "jump", jumpMargin(Math.max(gap, sideGap), rise, m), Math.max(gap, sideGap), rise); cur.x = b.x; cur.y = b.y; cur.z = b.z; cur.last = b; return b;
  };
  /** the gap a jump rising `rise` may have to keep `mg` of margin */
  const gapFor = (rise: number, mg: number) => Math.max(0.6, reach(rise, m) - TAKEOFF - LAND - mg);
  for (let s = 0; s < order.length; s++) {
    const k = s / (order.length - 1), mg = marginAt(k), kind = order[s];
    if (s > 0 && R() < 0.45) cur.dir = Math.abs(cur.dir) > 0.1 ? 0 : R() < 0.5 ? Math.PI / 2 : -Math.PI / 2; /* the course turns a quarter now and then (never back on itself), so the camera has something to frame and every piece stays square to the run */
    const check = jumpTo(cur.last, { kind: "check", section: s + 1, w: 5, d: 5, t: 1 }, gapFor(0, Math.max(mg, 1.1)), 0);
    sections.push({ kind, check: check.id, margin: mg });
    const S = s + 1;
    if (kind === "steps") { const nn = 3 + Math.floor(R() * 2); for (let i = 0; i < nn; i++) { const rise = r1(Math.min(apex(m) * 0.55, 0.4 + R() * 1.4) * (R() < 0.3 ? 0 : 1)), sz = r1(3.4 - 1.1 * k); jumpTo(cur.last, { kind: "pad", section: S, w: sz, d: sz, t: 0.8 }, gapFor(rise, mg), rise, (R() - 0.5) * 2.2); } }
    else if (kind === "beam") { const L = r1(8 + R() * 4), w = r1(1.3 - 0.5 * k); jumpTo(cur.last, { kind: "beam", section: S, w: L, d: w, t: 0.6 }, gapFor(0, mg), 0); const b = cur.last; b.w = L; b.d = w; /* along the heading */
      const rot = Math.abs(Math.sin(cur.dir)) > 0.7; if (rot) { b.w = w; b.d = L; }
      gems.push({ id: `gem-${gems.length}`, x: r1(b.x - Math.sin(cur.dir) * 3.2), y: r1(b.y + 1.6), z: r1(b.z + Math.cos(cur.dir) * 3.2) }); /* a gem off the beam's side: a leap out and back for the brave */
      jumpTo(cur.last, { kind: "pad", section: S, w: 3, d: 3, t: 0.8 }, gapFor(0, mg), 0); }
    else if (kind === "mover") { /* a pad that slides across a gap too wide to jump: ride it */
      const span = r1(6 + 4 * k), mv = jumpTo(cur.last, { kind: "mover", section: S, w: 3, d: 3, t: 0.6 }, gapFor(0, mg + 1), 0); const period = r1(4.6 - 1.2 * k);
      mv.move = { dx: r1(Math.cos(cur.dir) * span), dy: 0, dz: r1(Math.sin(cur.dir) * span), period, phase: 0 };
      edges[edges.length - 1].kind = "jump"; /* onto the mover at its near end: the window is the part of the period it is within reach */
      edges[edges.length - 1].window = r1(windowOf(edges[edges.length - 1].gap, span, period, mg, m));
      cur.x = mv.x + mv.move.dx; cur.z = mv.z + mv.move.dz; const fake = { ...mv, x: cur.x, z: cur.z } as Piece;
      const land = P({ kind: "pad", section: S, w: 3.4, d: 3.4, t: 0.8, x: 0, y: mv.y, z: 0 }); const along = half(fake) + gapFor(0, mg) * 0.5 + 1.7; land.x = r1(fake.x + Math.cos(cur.dir) * along); land.z = r1(fake.z + Math.sin(cur.dir) * along);
      link(mv, land, "ride", jumpMargin(gapFor(0, mg) * 0.5, 0, m), gapFor(0, mg) * 0.5, 0, windowOf(gapFor(0, mg) * 0.5, span, period, mg, m)); cur.x = land.x; cur.z = land.z; cur.last = land; }
    else if (kind === "vanish") { const nn = 4; for (let i = 0; i < nn; i++) { const v = jumpTo(cur.last, { kind: "vanish", section: S, w: 2.6, d: 2.6, t: 0.5 }, gapFor(0, Math.max(mg, 0.9)), 0, (R() - 0.5) * 1.6); v.vanish = { after: r1(0.9 - 0.25 * k), back: 3 }; } jumpTo(cur.last, { kind: "pad", section: S, w: 3, d: 3, t: 0.8 }, gapFor(0, mg), 0); }
    else if (kind === "belt") { const L = r1(10 + 4 * k); const b = jumpTo(cur.last, { kind: "belt", section: S, w: L, d: 3.2, t: 0.6 }, gapFor(0, mg), 0); if (Math.abs(Math.sin(cur.dir)) > 0.7) { b.w = 3.2; b.d = L; } const push = r1(1.6 + 1.6 * k); b.belt = [r1(-Math.sin(cur.dir) * push), r1(Math.cos(cur.dir) * push)];
      jumpTo(cur.last, { kind: "pad", section: S, w: 3, d: 3, t: 0.8 }, gapFor(0, mg), 0); }
    else if (kind === "bounce") { const pad = jumpTo(cur.last, { kind: "bounce", section: S, w: 2.6, d: 2.6, t: 0.5 }, gapFor(0, mg), 0); pad.bounce = 18; const hi = r1(Math.min(apex(m, 18) - 1.2, 6 + 2 * k)); const top = jumpTo(cur.last, { kind: "pad", section: S, w: 3.6, d: 3.6, t: 0.8 }, 1.0, hi); /* 1 m out: the throw goes straight up past the ledge, never into the pad's underside */ edges[edges.length - 1].kind = "bounce"; edges[edges.length - 1].margin = r1(jumpMargin(1.0, hi, m, 18)); void top; }
    else if (kind === "spinner") { const sp = jumpTo(cur.last, { kind: "spinner", section: S, w: 8, d: 8, t: 0.8 }, gapFor(0, mg), 0); const h = r1(0.55 + 0.25 * k); sp.spin = { len: 3.6, h, period: r1(3.6 - 1.2 * k), phase: R() }; jumpTo(cur.last, { kind: "pad", section: S, w: 3, d: 3, t: 0.8 }, gapFor(0, mg), 0); }
    else if (kind === "hammer") { const L = 10, bm = jumpTo(cur.last, { kind: "beam", section: S, w: L, d: 2.2, t: 0.6 }, gapFor(0, mg), 0); if (Math.abs(Math.sin(cur.dir)) > 0.7) { bm.w = 2.2; bm.d = L; }
      const hm = P({ kind: "hammer", section: S, x: bm.x, y: bm.y, z: bm.z, w: 1.2, d: 1.2, t: 0.6 }); hm.spin = { len: 5.5, h: 1.0, period: r1(3.2 - 0.8 * k), phase: R() }; edges.push({ from: bm.id, to: hm.id, kind: "time", gap: 0, rise: 0, margin: 0, window: 0.5 });
      cur.last = bm; jumpTo(cur.last, { kind: "pad", section: S, w: 3, d: 3, t: 0.8 }, gapFor(0, mg), 0); }
    else if (kind === "wall") { /* a shaft of two walls to kick up between: two kicks of rise each, then a ledge */
      const w0 = jumpTo(cur.last, { kind: "pad", section: S, w: 3.6, d: 3.6, t: 0.8 }, gapFor(0, mg), 0), kickRise = r1(apex(m, m.jump * 0.92) * 0.6);
      const side = 2.2, wallH = r1(kickRise * 2 + 3); for (const sd of [-1, 1]) { const wx = w0.x - Math.sin(cur.dir) * side * sd, wz = w0.z + Math.cos(cur.dir) * side * sd; P({ kind: "wall", section: S, x: r1(wx), y: r1(w0.y + wallH), z: r1(wz), w: Math.abs(Math.cos(cur.dir)) > 0.7 ? 3.4 : 0.6, d: Math.abs(Math.cos(cur.dir)) > 0.7 ? 0.6 : 3.4, t: wallH }); }
      const top = jumpTo(cur.last, { kind: "pad", section: S, w: 3.6, d: 3.6, t: 0.8 }, 0.4, r1(kickRise * 2)); const e = edges[edges.length - 1]; e.kind = "kick"; e.margin = r1(kickRise * 2 + apex(m) * 0.5 - e.rise - 0.2); void top; }
    else if (kind === "lava") { /* rising lava under a climb of steps: the climb takes about 0.9 s a step, the lava gives 1.8 times that */
      const nn = 5, risePer = r1(Math.min(apex(m) * 0.5, 1.2)), first = cur.last; for (let i = 0; i < nn; i++) jumpTo(cur.last, { kind: "pad", section: S, w: 3, d: 3, t: 0.8 }, gapFor(risePer, Math.max(mg, 0.8)), risePer, (R() - 0.5) * 1.6);
      const lv = P({ kind: "lava", section: S, x: r1((first.x + cur.x) / 2), y: r1(first.y - 6), z: r1((first.z + cur.z) / 2), w: 40, d: 40, t: 0.2 }); const climb = nn * risePer, t = nn * 0.9 * 1.8; lv.lava = { from: r1(first.y - 6), to: r1(first.y + climb - 0.6), rise: r1((climb + 5.4) / t) }; }
    /* a gem off the path in most sections: a short leap to the side and back */
    if (kind !== "beam" && R() < 0.7) { const p = cur.last; gems.push({ id: `gem-${gems.length}`, x: r1(p.x - Math.sin(cur.dir) * 3.4), y: r1(p.y + 2.2), z: r1(p.z + Math.cos(cur.dir) * 3.4) }); }
  }
  jumpTo(cur.last, { kind: "finish", section: order.length + 1, w: 7, d: 7, t: 1.2 }, gapFor(0, 1.2), 0);
  const course: Course = { theme, seed, look: THEME_LOOK[theme], pieces, edges, gems, sections, par: 0, stars: [0, 0] as [number, number], fallY: Math.min(...pieces.filter((p) => p.kind !== "lava").map((p) => p.y)) - 12, jump: m };
  repair(course, m);
  const par = r1(edges.reduce((t, e) => t + (e.kind === "ride" ? 0.5 : e.kind === "time" ? 1.6 : e.kind === "kick" ? 2.2 : 1.1), 0) + course.sections.length * 1.2 + pieces.filter((p) => p.kind === "beam" || p.kind === "belt").length * 1.4);
  course.par = par; course.stars = [r1(par * 1.25), r1(par * 1.8)];
  return course;
}

/** The part of a mover's period (seconds) in which a jump of `gap` at its near end keeps margin `mg`: the mover runs a sine of `span` metres, so
    it is within reach while its offset from the near end is at most (reach - needed) metres. */
export function windowOf(gap: number, span: number, period: number, mg: number, m: JumpModel = JUMP): number {
  const slack = Math.max(0, reach(0, m) - TAKEOFF - LAND - gap - Math.min(mg, 0.4)); let ok = 0; const N = 200;
  for (let i = 0; i < N; i++) { const off = span * (1 - Math.cos((i / N) * Math.PI * 2)) / 2; if (off <= slack) ok++; }
  return (ok / N) * period;
}

/** The solver: every edge is checked again from the pieces as laid, with the controller's jump. A failing edge's piece is moved closer (or a
    mover slowed) and checked again, up to 12 times; what still fails is listed. */
export function solveCourse(c: Course, m: JumpModel = c.jump || JUMP): { ok: boolean; fails: string[]; margins: number[] } {
  const byId = new Map(c.pieces.map((p) => [p.id, p])), fails: string[] = [], margins: number[] = [];
  const half = (p: Piece) => Math.max(p.w, p.d) / 2;
  for (const e of c.edges) {
    const a = byId.get(e.from), b = byId.get(e.to); if (!a || !b) { fails.push(`${e.from}->${e.to}: missing`); continue; }
    if (e.kind === "time") { const ok = (e.window ?? 0) >= 0.35 && !!b.spin && b.spin.period >= 2; if (!ok) fails.push(`${e.from}: hammer window`); margins.push(ok ? 0.5 : -1); continue; }
    if (e.kind === "kick") { const kick = apex(m, m.jump * 0.92) * 0.6 * 2 + apex(m) * 0.5, need = b.y - a.y; const mg = kick - need - 0.2; margins.push(r1(mg)); if (mg < 0) fails.push(`${e.from}->${e.to}: kick ${need.toFixed(2)} m`); continue; }
    const ax = a.move ? a.x + (e.kind === "ride" ? a.move.dx : 0) : a.x, az = a.move ? a.z + (e.kind === "ride" ? a.move.dz : 0) : a.z;
    const gap = Math.max(0, Math.hypot(b.x - ax, b.z - az) - half(a) - half(b)), rise = b.y - a.y, vy0 = e.kind === "bounce" ? a.bounce ?? 18 : m.jump;
    const mg = jumpMargin(gap, rise, m, vy0); margins.push(r1(mg));
    if (mg < 0) fails.push(`${e.from}->${e.to}: gap ${gap.toFixed(2)} rise ${rise.toFixed(2)} margin ${mg.toFixed(2)}`);
    if (b.move && (e.window ?? 0) < 0.6) fails.push(`${e.from}->${e.to}: mover window ${(e.window ?? 0).toFixed(2)} s`);
    if (a.move && e.kind === "ride" && (e.window ?? 0) < 0.6) fails.push(`${e.from}->${e.to}: ride window ${(e.window ?? 0).toFixed(2)} s`);
  }
  for (const p of c.pieces) { if (p.belt && Math.hypot(p.belt[0], p.belt[1]) > m.speed * 0.5) fails.push(`${p.id}: belt faster than half the walk`); if (p.vanish && p.vanish.after < 0.5) fails.push(`${p.id}: tile falls too soon`);
    if (p.lava && p.lava.rise * 0.9 > 1.4) fails.push(`${p.id}: lava too fast`); if (p.spin && p.kind === "spinner" && p.spin.h > apex(m) * 0.6) fails.push(`${p.id}: bar too high to jump`); }
  return { ok: fails.length === 0, fails, margins };
}

/** Makes what the solver refuses easier until it passes: a jump's far piece is pulled back along the line between the two, a mover is
    slowed (its window grows), a belt eased. Changes the course in place. */
export function repair(c: Course, m: JumpModel = c.jump || JUMP) {
  const byId = new Map(c.pieces.map((p) => [p.id, p]));
  for (let round = 0; round < 12; round++) {
    const res = solveCourse(c, m); if (res.ok) return res;
    for (const f of res.fails) {
      const [ids] = f.split(":"), [fa, fb] = ids.split("->"), a = byId.get(fa), b = fb ? byId.get(fb) : a; if (!a || !b) continue;
      if (/belt/.test(f) && a.belt) { a.belt = [a.belt[0] * 0.7, a.belt[1] * 0.7]; continue; }
      if (/falls too soon/.test(f) && a.vanish) { a.vanish.after = 0.6; continue; }
      if (/lava/.test(f) && a.lava) { a.lava.rise *= 0.8; continue; }
      if (/bar too high/.test(f) && a.spin) { a.spin.h = r1(apex(m) * 0.5); continue; }
      if (/window/.test(f)) { const mv = b.move ? b : a.move ? a : null; if (mv && mv.move) { mv.move.period = r1(mv.move.period * 1.2); const e = c.edges.find((q) => q.from === fa && q.to === fb); if (e) e.window = r1(windowOf(e.gap, Math.hypot(mv.move.dx, mv.move.dz), mv.move.period, 0.4, m)); if (e && (e.window ?? 0) < 0.6) { /* still short: bring the far piece a little nearer */ const far = b.move ? a : b; if (far !== mv) { far.x = r1(far.x + (mv.x - far.x) * 0.08); far.z = r1(far.z + (mv.z - far.z) * 0.08); } } } continue; }
      if (/kick/.test(f)) { b.y = r1(a.y + (b.y - a.y) * 0.85); continue; }
      /* a jump: lower the rise first, then pull the far piece back toward the near one; everything after it moves with it */
      const later = c.pieces.filter((p) => c.pieces.indexOf(p) >= c.pieces.indexOf(b));
      const rise = b.y - a.y; if (rise > 0.6) { const dy = -Math.min(0.5, rise * 0.25); for (const p of later) { p.y = r1(p.y + dy); if (p.lava) { p.lava.from += dy; p.lava.to += dy; } } }
      else { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, mvx = (-dx / L) * 0.5, mvz = (-dz / L) * 0.5; for (const p of later) { p.x = r1(p.x + mvx); p.z = r1(p.z + mvz); } for (const g of c.gems) { const gi = c.pieces.findIndex((p) => Math.hypot(p.x - g.x, p.z - g.z) < 5); if (gi >= c.pieces.indexOf(b)) { g.x = r1(g.x + mvx); g.z = r1(g.z + mvz); } } }
    }
    for (const e of c.edges) { const a = byId.get(e.from), b = byId.get(e.to); if (!a || !b || e.kind === "time" || e.kind === "kick") continue; const half = (p: Piece) => Math.max(p.w, p.d) / 2; const ax = a.move && e.kind === "ride" ? a.x + a.move.dx : a.x, az = a.move && e.kind === "ride" ? a.z + a.move.dz : a.z; e.gap = r1(Math.max(0, Math.hypot(b.x - ax, b.z - az) - half(a) - half(b))); e.rise = r1(b.y - a.y); e.margin = r1(jumpMargin(e.gap, e.rise, m, e.kind === "bounce" ? a.bounce ?? 18 : m.jump)); }
  }
  c.fallY = Math.min(...c.pieces.filter((p) => p.kind !== "lava").map((p) => p.y)) - 12;
  return solveCourse(c, m);
}

/** Stars for a time: three at or under the first mark, two under the second, one for finishing. */
export const starsFor = (c: Course, t: number) => (t <= c.stars[0] ? 3 : t <= c.stars[1] ? 2 : 1);

export const OBBY: Omit<Kit, "id"> & { id: "obby" } = { /* typed apart from KitId until it is registered in index.ts */
  id: "obby", n: 4, name: "Obby and 3D platformer",
  needs: ["a designed course with rising difficulty", "a reachability solver", "checkpoints and instant respawn", "moving, spinning, falling and pushing pieces", "a run timer, best time and stars", "a platformer camera and a drop shadow"],
  space: "course",
  controller: { feel: "platformer", camera: "platformer", shadow: true },
  hud: ["run timer", "checkpoint", "gems", "best time and stars"],
  feel: [
    { id: "reach", says: "every jump is reachable by the solver with the controller's own jump", test: "tests/k4-course.test.ts" },
    { id: "finish", says: "a scripted good player finishes the course", test: "tests/k4-world.test.ts" },
    { id: "respawn", says: "respawn at the last checkpoint in under 0.5 s", test: "tests/k4-world.test.ts" },
    { id: "stuck", says: "no spot on the course where the hero gets stuck", test: "tests/k4-world.test.ts" },
    { id: "ramp", says: "jump margins shrink along the course", test: "tests/k4-course.test.ts" },
  ],
  words: /\b(obby|obstacle course|parkour|platformer|platforming|jump(?:ing)? course|jump'?n'?run)\b|hinderbana|plattformsspel|(?<!racer|kart|tävlings)bana bland|regnbågsbana/i,
  apply(bp, words) { return { ...bp, kit: "obby", obby: makeCourse(words) } as Blueprint; },
};

import type { Blueprint } from "./blueprint";
/*
 * LAND EDITS (blueprint.terrain.edits, one list, the engine's own): land the world assistant adds to a standing world, { kind, x, z, r, h }.
 * The engine replays them in order after the world's form (99999-blueprint-world.js bpwReshape over 9-kit.js mesh.reshape) and applies the
 * same edit live ({ op: "land", kind, x, z, r, h }). Per ground point at distance d from (x, z), nothing changes where d >= r, otherwise
 *   w = (1 - (d / r)^2)^2                                   (1 at the centre, 0 at the rim)
 *   island:  y = max(y, lvl - 2 + (h + 2) * min(1, 1.6 w))  (top h above the water level lvl; h default 2.5)
 *   hill:    y = y + h * w                                  (h default 8)
 *   lake:    y = y - h * min(1, 1.4 w)                      (h is the depth, default 3)
 *   flatten: y = y + (H - y) * min(1, 2.5 w)                (H = h, or the height at the centre when h is not given)
 * lvl is the water level (W.level, -0.6 by default). A plateau is flatten with h. landAt below and editHeight follow this exactly.
 */

/**
 * The form of a world, chosen from the idea: real games are not all a round island in a sea. A valley ringed by mountains, a coast with the sea
 * on one side, an archipelago, islands afloat over a sea of cloud, a canyon, a mountain to climb, open plains. Each has its own size and its
 * own land; the plan's village keeps its layout and is set where that form wants it, and everything else is laid on land that is there.
 * The engine shapes the ground from blueprint.terrain.format (99999-blueprint-world.js, bpwShape), the same rules as landAt below.
 */
import { evalScript, type ScriptEval, type WorldScript } from "./worldscript";
const SCRIPTS = new WeakMap<object, ScriptEval>();
/** The evaluator of a format's script, made once per script. */
export const scriptEvalOf = (script: unknown): ScriptEval => { let e = SCRIPTS.get(script as object); if (!e) { e = evalScript(script as WorldScript); SCRIPTS.set(script as object, e); } return e; };
export type FormatKind = "valley" | "coast" | "archipelago" | "sky" | "canyon" | "climb" | "plains";
export interface Island { x: number; z: number; r: number; h: number; /** part of the landmass of another island (its parent is -2): no bridge is laid to it, it is the same ground */ lobe?: boolean }
/** How a world of islands is laid out: how they stand to each other, what shape the main land has, and the thing the words put the world on (a whale, a turtle), when they do. */
export interface Layout { arr: "hub" | "chain" | "ring" | "spiral" | "cluster" | "satellites"; shape: "round" | "long" | "crescent" | "whale" | "turtle"; subject?: string; /** where the subject's head is and which way it looks: the world's centrepiece stands there */ head?: { x: number; z: number; r: number; yaw: number } }
export interface Format { /** the land written as a world script (worldscript.ts): when set, it is the land, and kind only says how water and sky behave */ script?: unknown; kind: FormatKind; dir: number; rim: number; snow: number; layout?: Layout; islands?: Island[]; /** which island each one was reached from (its bridge) */ parent?: number[]; canyon?: [number, number][]; /** wide places in a canyon (the town, the camps) */ basins?: { x: number; z: number; r: number }[]; peak?: { x: number; z: number; h: number }; }
export interface LandEdit { kind: "island" | "hill" | "lake" | "flatten"; x: number; z: number; r: number; h?: number }
type V2 = [number, number];
const r2 = (v: number) => Math.round(v * 100) / 100;
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SIZES: Record<FormatKind, number> = { valley: 600, coast: 600, archipelago: 640, sky: 560, canyon: 560, climb: 520, plains: 580 };

/** Which form a world takes, from its words and what was read from them. */
export function formatKindOf(words: string, terrain: string): FormatKind {
  /* the creator's own words decide first ("the idea | what was read from it"): a pirate harbour stays a coast even if its look mentions clouds */
  const [own, read] = words.split(" | "); if (read !== undefined) { const k = formatKindOf(own, ""); if (k !== "valley" || /valley|dal\b/i.test(own)) return k; return formatKindOf(read, terrain); }
  const w = words.toLowerCase();
  if (/float(ing)? (islands?|city|castle|kingdom|rocks?|land|isles?|world)|flying (islands?|city|castle)|sky ?(islands?|city|kingdom|realm|castle|isles?)|islands? (in|above) the (sky|clouds)|above the clouds|svävande|himmelsö/.test(w)) return "sky"; /* only floating land asked for in so many words: "lanterns floating" or "clouds" is not a world in the sky */
  if (/archipelago|islands|skärgård|atoll|isles/.test(w)) return "archipelago";
  if (/coast|beach|pirate|harbou?r|port\b|shore|seaside|bay\b|strand|hamn|kust|ocean|lagoon/.test(w) || terrain === "coast" || terrain === "island") return "coast";
  if (/canyon|desert|western|mesa|badlands|wild west|dune|öken|kanjon/.test(w) || terrain === "canyon") return "canyon";
  if (/climb|summit|peak|mount(ain)? (top|pass)|alpine|ascent|topp|bestig/.test(w)) return "climb";
  if (/city|town|street|urban|metropol|neon|cyber|stad|gata/.test(w) || terrain === "urban" || terrain === "flat") return "plains";
  if (/\bplains\b|prairie|steppe|savann?ah?|grassland|open fields|slätt/.test(w)) return "plains"; /* open grass land asked for in so many words */
  return "valley";
}

/** Whether (x, z) is land a thing can stand on in this form (not sea, not the abyss, not a cliff or a peak). */
export function landAt(f: Format, half: number, x: number, z: number, edits?: LandEdit[]): boolean {
  if (edits?.length) { const k = editLand(edits, x, z); if (k !== null) return k; }
  if (f.script) { const ev = scriptEvalOf(f.script); return ev.land(x, z) && !ev.wet(x, z) && ev.height(x, z) > -40; }
  const d = Math.hypot(x, z), c = Math.cos(f.dir), s = Math.sin(f.dir), along = x * c + z * s;
  switch (f.kind) {
    case "valley": return d < half * 0.58;
    case "coast": return along < half * 0.12 && along > -half * 0.5 && Math.abs(-x * s + z * c) < half * 0.85;
    case "archipelago": case "sky": return (f.islands ?? []).some((i) => Math.hypot(x - i.x, z - i.z) < i.r * 0.86);
    case "canyon": { const p = f.canyon ?? []; let m = 1e9; for (let k = 1; k < p.length; k++) m = Math.min(m, segDist(x, z, p[k - 1], p[k])); for (const b of f.basins ?? []) m = Math.min(m, Math.hypot(x - b.x, z - b.z) - b.r + 17); return m < 17; }
    case "climb": return d < half * 0.8 && (!f.peak || Math.hypot(x - f.peak.x, z - f.peak.z) > half * 0.28);
    default: return d < half * 0.75;
  }
}
/** The weight an edit gives a point: (1 - (d/r)^2)^2 inside r, else 0 (9-kit.js mesh.reshape). */
export const editWeight = (e: LandEdit, x: number, z: number) => { const q = Math.hypot(x - e.x, z - e.z) / e.r; return q >= 1 ? 0 : (1 - q * q) ** 2; };
/** How far out (as a share of r) an island stands above the water: where (h + 2) * min(1, 1.6 w) > 2. */
export const islandShore = (h = 2.5) => Math.sqrt(1 - Math.sqrt(Math.min(1, 2 / (1.6 * (h + 2)))));
/** What the edits make of a point, the latest first: an island is land inside its shore, a lake water in its deep middle (deeper than
    about 1.2 m); null when no edit decides it. */
export function editLand(edits: LandEdit[], x: number, z: number): boolean | null {
  for (let i = edits.length - 1; i >= 0; i--) { const e = edits[i], w = editWeight(e, x, z); if (!w) continue;
    if (e.kind === "island" && Math.hypot(x - e.x, z - e.z) < e.r * islandShore(e.h)) return true;
    if (e.kind === "lake" && (e.h ?? 3) * Math.min(1, 1.4 * w) > 1.2) return false; }
  return null;
}
/** landAt with the land edits, also for a world made before formats (sea round a middle of land when it has a sea). */
export function landWith(f: Format | undefined, edits: LandEdit[] | undefined, half: number, x: number, z: number, sea = false): boolean {
  if (f) return landAt(f, half, x, z, edits);
  const k = edits?.length ? editLand(edits, x, z) : null; return k ?? !(sea && Math.hypot(x, z) > half * 0.5);
}
/** The ground height an edit gives at (x, z) on top of y, with the water level lvl and the centre height at (for flatten without h). */
export function editHeight(e: LandEdit, x: number, z: number, y: number, lvl = -0.6, at = y): number {
  const w = editWeight(e, x, z); if (!w) return y;
  switch (e.kind) { case "island": { const h = e.h ?? 2.5; return Math.max(y, lvl - 2 + (h + 2) * Math.min(1, w * 1.6)); } case "hill": return y + (e.h ?? 8) * w; case "lake": return y - (e.h ?? 3) * Math.min(1, w * 1.4); case "flatten": return y + ((e.h ?? at) - y) * Math.min(1, w * 2.5); }
}
const segDist = (x: number, z: number, a: V2, b: V2) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };

const hashW = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** What the words say about how the islands stand and what the land is shaped like; where they say nothing, the words themselves and the seed pick,
    so two ideas never get the same map. */
export function layoutOf(words: string, pick: number): { arr: Layout["arr"]; shape: Layout["shape"]; subject?: string } {
  const w = words.toLowerCase(), on = /(on|upon|atop) (the )?(back|top|shell|deck|body) of|built (on|into|atop)|riding (on )?|on (a|an|the) (giant|colossal|huge|enormous|sleeping|great|ancient|flying|drifting)/.test(w);
  const long = /\b(whale|leviathan|serpent|dragon|fish|shark|eel|worm|airship|ship|wreck|galleon|ark|zeppelin)\b/.exec(w), round = /\b(turtle|tortoise|crab|beetle|snail|titan|golem|moon|asteroid)\b/.exec(w);
  const subject = on ? (long?.[1] ?? round?.[1]) : undefined, shape: Layout["shape"] = subject ? (long && subject === long[1] ? "whale" : "turtle") : /\b(crescent|horseshoe|bay)\b/.test(w) ? "crescent" : /\b(long|ridge|spine|strip)\b/.test(w) ? "long" : (["round", "long", "crescent", "round"] as const)[pick % 4];
  const arr: Layout["arr"] = /\b(chain|string|row|line|trail) of\b|\bstepping\b/.test(w) ? "chain" : /(arena|temple|core|tower|tree|crystal) in the (middle|centre|center)|central (arena|island|hub)|around (a|the) (central|great)|\bring of\b|\bcircle of\b/.test(w) ? "ring" : /\bspiral\b|winding (up|upward)/.test(w) ? "spiral" : /\bscattered\b|\bcluster\b/.test(w) ? "cluster" : /one (huge|big|great|main) (island|land)|\bsatellite/.test(w) ? "satellites" : subject ? "satellites" : (["hub", "chain", "ring", "spiral", "cluster", "satellites"] as const)[(pick >>> 3) % 6];
  return { arr, shape, ...(subject ? { subject } : {}) };
}
/** The islands of an archipelago or a sky world: the main land (one island or several lobes that are one ground), then the rest, each a bridge away from the one it rose from. */
function layIslands(words: string, kind: FormatKind, half: number, vr: number, dir: number, R: () => number): { isl: Island[]; parent: number[]; layout: Layout } {
  const lay = layoutOf(words, (hashW(words) ^ Math.floor(R() * 0xffff)) >>> 0), sky = kind === "sky", h0 = sky ? 0 : 2, ux = Math.cos(dir), uz = Math.sin(dir), px = -uz, pz = ux;
  const big = lay.shape === "whale" || lay.shape === "turtle", r0 = r2(big ? Math.max(vr * 1.45, half * 0.2) : lay.arr === "satellites" ? Math.max(vr * 1.9, half * 0.27) : Math.max(vr * 1.7, half * (0.19 + R() * 0.05)));
  const isl: Island[] = [{ x: 0, z: 0, r: r0, h: h0 }], parent: number[] = [-1]; let head: Layout["head"];
  const lobe = (along: number, side: number, r: number) => { isl.push({ x: r2(ux * along * r0 + px * side * r0), z: r2(uz * along * r0 + pz * side * r0), r: r2(r * r0), h: h0, lobe: true }); parent.push(-2); return isl.length - 1; };
  let tail = 0;
  if (lay.shape === "long") { lobe(1.05, 0, 0.8); lobe(-1.05, 0, 0.75); }
  else if (lay.shape === "crescent") { lobe(0.85, 0.55, 0.72); lobe(-0.85, 0.55, 0.72); lobe(1.35, 1.25, 0.5); lobe(-1.35, 1.25, 0.5); }
  else if (lay.shape === "whale") { const hd = lobe(1.05, 0, 0.85); lobe(-1.05, 0, 0.8); tail = lobe(-1.95, 0, 0.55); lobe(0.25, 1.05, 0.5); lobe(0.25, -1.05, 0.5); head = { x: isl[hd].x, z: isl[hd].z, r: isl[hd].r, yaw: r2(Math.atan2(ux, uz)) }; }
  else if (lay.shape === "turtle") { isl[0].r = r2(r0 * 1.2); const hd = lobe(1.4, 0, 0.5); for (const [a, b] of [[0.9, 0.95], [0.9, -0.95], [-0.9, 0.95], [-0.9, -0.95]]) lobe(a, b, 0.42); lobe(-1.45, 0, 0.3); head = { x: isl[hd].x, z: isl[hd].z, r: isl[hd].r, yaw: r2(Math.atan2(ux, uz)) }; }
  const fits = (x: number, z: number, r: number) => Math.hypot(x, z) + r <= half * 0.97 && !isl.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 12);
  /* an island off island `from`, toward angle a: a bridge's length away; the angle is nudged until it fits */
  const add = (from: number, a: number, r: number, h: number): number => { const p = isl[from]; for (let t = 0; t < 14; t++) { const aa = a + (t ? (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.22 : 0), d = p.r + r + 16 + R() * 22, x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d; if (!fits(x, z, r)) continue; isl.push({ x: r2(x), z: r2(z), r: r2(r), h: r2(h) }); parent.push(from); return isl.length - 1; } return -1; };
  const rr = (a: number, b: number) => half * (a + R() * (b - a)), hh = (k: number) => (sky ? (lay.arr === "spiral" || lay.arr === "chain" ? k * (3 + R() * 2) * (lay.arr === "chain" && k % 2 ? -0.6 : 1) : (R() - 0.4) * 16) : 1.5 + R() * 3 + (R() < 0.35 ? 10 + R() * 14 : 0));
  /* the edge of the main land in a direction: the lobe that reaches furthest that way */
  const edge = (a: number) => { let best = 0, far = -1e9; isl.forEach((o, k) => { if (k && !o.lobe) return; const v = o.x * Math.cos(a) + o.z * Math.sin(a) + o.r; if (v > far) { far = v; best = k; } }); return best; };
  if (lay.shape === "whale") { const back = dir + Math.PI; add(tail, back + 0.5, r0 * 0.42, h0 + (sky ? 3 : 0)); add(tail, back - 0.5, r0 * 0.42, h0 + (sky ? 3 : 0)); } /* the flukes: two small islands off the tail */
  const mainN = isl.length;
  switch (lay.arr) {
    case "hub": { const k = 3 + Math.floor(R() * 4), a0 = dir + R() * 6.28; for (let i = 0; i < k; i++) { const a = a0 + (i / k) * 6.283, id = add(edge(a), a, rr(0.1, 0.19), hh(i + 1)); if (id > 0 && R() < 0.45) add(id, a + (R() - 0.5) * 0.8, rr(0.08, 0.13), hh(i + 2)); } break; }
    case "chain": { for (const sgn of [1, -1]) { let from = edge(dir + (sgn > 0 ? 0 : Math.PI)), a = dir + (sgn > 0 ? 0 : Math.PI); for (let i = 0; i < 4; i++) { a += (i % 2 ? 1 : -1) * (0.35 + R() * 0.3); const id = add(from, a, rr(0.09, 0.16), hh(i + 1)); if (id < 0) break; from = id; } } break; }
    case "ring": { const k = 5 + Math.floor(R() * 3), a0 = R() * 6.28; let prev = -1; for (let i = 0; i < k; i++) { const a = a0 + (i / k) * 6.283, id = add(prev < 0 || i % 2 === 0 ? edge(a) : prev, a + (prev < 0 || i % 2 === 0 ? 0 : 1.2), rr(0.09, 0.14), hh(i + 1)); if (id > 0) prev = id; } break; }
    case "spiral": { let from = edge(dir), a = dir; for (let i = 0; i < 7; i++) { a += 0.95 + R() * 0.3; const id = add(from, a, rr(0.09, 0.15) * (1 - i * 0.05), hh(i + 1)); if (id < 0) break; from = id; } break; }
    case "satellites": { const k = big ? 2 + Math.floor(R() * 3) : 5 + Math.floor(R() * 4), a0 = R() * 6.28; for (let i = 0; i < k; i++) { const a = a0 + (i / k) * 6.283 + (R() - 0.5) * 0.5; add(edge(a), a, rr(0.06, 0.1), hh(i + 1)); } break; }
    default: { const n = 4 + Math.floor(R() * 4); for (let t = 0; isl.length < mainN + n && t < 200; t++) { const cand = isl.map((_, k) => k).filter((k) => !isl[k].lobe || k < mainN); add(cand[Math.floor(R() * cand.length)], R() * 6.28, rr(0.09, 0.2), hh(1 + Math.floor(R() * 3))); } } }
  if (isl.filter((o) => !o.lobe).length < 3) for (let t = 0; t < 60 && isl.filter((o) => !o.lobe).length < 4; t++) add(edge(R() * 6.28), R() * 6.28, rr(0.08, 0.13), hh(1)); /* never a world of one island */
  return { isl, parent, layout: { arr: lay.arr, shape: lay.shape, ...(lay.subject ? { subject: lay.subject } : {}), ...(head ? { head } : {}) } };
}
export interface Planned { f: Format; size: number; half: number; village: V2; spots: { x: number; z: number; r: number }[]; land: (x: number, z: number) => boolean; links: { at: V2; yaw: number; span: number; from: V2; to: V2; end: V2 }[] }
/** The form of a world before anything is laid on it: its size, where the village is, where the other places are, what is land. */
export function planFormat(words: string, terrain: string, seed: number, o: { sizeM?: number; villageR?: number } = {}): Planned {
  const R = rng(seed ^ 0x51f0), kind = formatKindOf(words, terrain), size = Math.round(o.sizeM ? Math.max(120, Math.min(900, o.sizeM)) : SIZES[kind]), half = size / 2, dir = R() * Math.PI * 2, vr = o.villageR ?? 40;
  const f: Format = { kind, dir: r2(dir), rim: r2(kind === "valley" || kind === "climb" ? 90 + R() * 60 : 60 + R() * 50), snow: kind === "canyon" || kind === "sky" || kind === "archipelago" ? 999 : r2(48 + R() * 20) };
  let village: V2 = [0, 0]; const spots: Planned["spots"] = [];
  if (kind === "coast") village = [r2(-Math.cos(dir) * half * 0.14), r2(-Math.sin(dir) * half * 0.14)];
  if (kind === "climb") { village = [r2(-Math.cos(dir) * half * 0.45), r2(-Math.sin(dir) * half * 0.45)]; f.peak = { x: r2(Math.cos(dir) * half * 0.3), z: r2(Math.sin(dir) * half * 0.3), h: r2(95 + R() * 40) }; }
  if (kind === "archipelago" || kind === "sky") { const L = layIslands(words, kind, half, vr, dir, R); f.islands = L.isl; f.parent = L.parent; f.layout = L.layout;
    for (const [k, is] of L.isl.entries()) if (k && !is.lobe) spots.push({ x: is.x, z: is.z, r: r2(is.r * 0.75) }); }
  if (kind === "canyon") { const pts: V2[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8 - 0.5, along = t * size * 0.95, side = Math.sin(t * Math.PI * 2.2 + R() * 2) * half * 0.22; pts.push([r2(Math.cos(dir) * along - Math.sin(dir) * side), r2(Math.sin(dir) * along + Math.cos(dir) * side)]); } f.canyon = pts; const tx = pts[5][0] - pts[3][0], tz = pts[5][1] - pts[3][1], tl = Math.hypot(tx, tz) || 1, off = vr + 16; village = [r2(pts[4][0] - (tz / tl) * off), r2(pts[4][1] + (tx / tl) * off)]; spots.push({ x: pts[2][0], z: pts[2][1], r: 22 }, { x: pts[6][0], z: pts[6][1], r: 22 }); f.basins = [{ x: village[0], z: village[1], r: r2(vr * 1.35 + 10) }, { x: pts[2][0], z: pts[2][1], r: 30 }, { x: pts[6][0], z: pts[6][1], r: 30 }]; }
  const land = (x: number, z: number) => landAt(f, half, x, z);
  for (let t = 0; spots.length < 2 && t < 200; t++) { const a = R() * 6.28, d = half * (0.28 + R() * 0.3), q: V2 = [village[0] + Math.cos(a) * d, village[1] + Math.sin(a) * d]; if (land(q[0], q[1]) && spots.every((s) => Math.hypot(s.x - q[0], s.z - q[1]) > half * 0.3)) spots.push({ x: r2(q[0]), z: r2(q[1]), r: r2(half * 0.2) }); }
  /* a bridge across each gap between the main island and the others, with a path to it on either side */
  const links: Planned["links"] = []; if (f.islands) f.islands.forEach((is, k) => { if (!k || is.lobe || (f.parent?.[k] ?? 0) < 0) return; const m = f.islands![f.parent?.[k] ?? 0], dx = is.x - m.x, dz = is.z - m.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, a0 = m.r * 0.84, a1 = L - is.r * 0.84;
    links.push({ at: [r2(m.x + ux * (a0 + a1) / 2), r2(m.z + uz * (a0 + a1) / 2)], yaw: r2(Math.atan2(-uz, ux)), span: r2(Math.max(10, a1 - a0) + 8), from: [r2(m.x + ux * a0), r2(m.z + uz * a0)], to: [r2(m.x + ux * a1), r2(m.z + uz * a1)], end: [is.x, is.z] }); });
  return { f, size, half, village, spots, land, links };
}

/** A point on the water just off the land, looking out from the village: for ships, docks, a beach. */
export function offShore(p: Planned, R: () => number, out: number): [number, number, number] | null {
  for (let t = 0; t < 20; t++) { const a = R() * 6.28; let x = p.village[0], z = p.village[1]; for (let d = 0; d < p.half * 1.2; d += 3) { x = p.village[0] + Math.cos(a) * d; z = p.village[1] + Math.sin(a) * d; if (!p.land(x, z)) { const X = x + Math.cos(a) * out, Z = z + Math.sin(a) * out; if (Math.abs(X) < p.half - 6 && Math.abs(Z) < p.half - 6 && (out < 0 || !p.land(X, Z))) return [r2(X), r2(Z), r2(a)]; break; } } }
  return null;
}

/** The same form on larger land (a world made larger): what was land stays land; a valley widens, a canyon runs on, new islands rise beyond. */
export function growFormat(f: Format, oldHalf: number, half: number, seed: number): { f: Format; links: Planned["links"] } {
  const R = rng(seed ^ 0x9e37 ^ Math.round(half)), g: Format = JSON.parse(JSON.stringify(f)), links: Planned["links"] = [];
  if (g.canyon && g.canyon.length > 1) { const ext = (a: V2, b: V2): V2[] => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, out: V2[] = []; for (let d = 60; Math.hypot(b[0] + (dx / L) * d, b[1] + (dz / L) * d) < half * 1.02; d += 60) out.push([r2(b[0] + (dx / L) * d + (R() - 0.5) * 30), r2(b[1] + (dz / L) * d + (R() - 0.5) * 30)]); return out; };
    const p = g.canyon, head = ext(p[1], p[0]).reverse(), tail = ext(p[p.length - 2], p[p.length - 1]); g.canyon = [...head, ...p, ...tail]; }
  if (g.islands && g.islands.length) { const have = g.islands.slice(), n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, r = half * (0.07 + R() * 0.05), d = oldHalf * 0.95 + r + R() * (half - oldHalf) * 0.6, is: Island = { x: r2(Math.cos(a) * d), z: r2(Math.sin(a) * d), r: r2(r), h: r2(f.kind === "sky" ? (R() - 0.4) * 16 : 1.5 + R() * 3) };
      if (Math.hypot(is.x, is.z) + is.r > half * 0.98 || g.islands.some((o) => Math.hypot(o.x - is.x, o.z - is.z) < o.r + is.r + 14)) continue; g.islands.push(is);
      const pi = g.islands.indexOf(have.slice().sort((p, q) => Math.hypot(p.x - is.x, p.z - is.z) - p.r - (Math.hypot(q.x - is.x, q.z - is.z) - q.r))[0]); g.parent = [...(g.parent ?? g.islands.slice(0, -1).map(() => -1)), pi];
      const near = have.slice().sort((p, q) => Math.hypot(p.x - is.x, p.z - is.z) - p.r - (Math.hypot(q.x - is.x, q.z - is.z) - q.r))[0], dx = is.x - near.x, dz = is.z - near.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, a0 = near.r * 0.84, a1 = L - is.r * 0.84;
      links.push({ at: [r2(near.x + ux * (a0 + a1) / 2), r2(near.z + uz * (a0 + a1) / 2)], yaw: r2(Math.atan2(-uz, ux)), span: r2(Math.max(10, a1 - a0) + 8), from: [r2(near.x + ux * a0), r2(near.z + uz * a0)], to: [r2(near.x + ux * a1), r2(near.z + uz * a1)], end: [is.x, is.z] }); } }
  return { f: g, links };
}

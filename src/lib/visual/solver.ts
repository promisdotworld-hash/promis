/* Front W, round 11: places and relations, laid out by a solver.
 *
 * A world used to be laid by coordinates (a recipe's or the planner model's) and then repaired: a house moved off a ramp, a bridge taken away,
 * a ladder to nowhere removed. Here a place says what it is and how it stands to the others ("the lighthouse beside the water", "the keep on
 * the height", "the well inside the village", "the mine far from the village", "a bridge crossing the river"), and the solver lays every
 * place on the land so that what it says holds: groups first (the settlements are the anchors), then their members, each on ground a figure
 * can stand on, level, dry, off the ways, clear of the others, and inside the place when the place has an inside. A bridge is made only where
 * a way to a place crosses the river, from one walkable bank to the other, so its purpose holds by construction.
 *
 * What the solver could not make true is said honestly (script.unmet), never hidden. Deterministic: the same script gives the same layout.
 * Research behind it (docs/loop/concept.md part 3): Holodeck (the model states relations, a solver places), Townscaper (context rules),
 * hierarchical WFC (groups, not tiles), Unreal PCG (masks by slope, height and water).
 */
import { evalScript, walkableOf, lotsOf, type WorldScript as WS } from "./worldscript";

export const REL_KINDS = ["beside-water", "on-height", "below", "above", "facing", "along-road", "inside", "inside-wall", "end-of-bridge", "between", "far-from", "near", "in-sight-of-start", "crosses"] as const;
export type RelKind = (typeof REL_KINDS)[number];
export interface Relation { a: string; rel: RelKind; b?: string; c?: string }
export interface RelPlace { id: string; name?: string; kind: "zone" | "mark" | "settle" | "sight" | "bridge"; size?: "s" | "m" | "l"; tags?: string[]; need?: boolean; group?: string; x?: number; z?: number }

/** The relations a place's own name gives it, for the places a recipe or a planner named without saying how they stand. */
const LEX: [RegExp, Omit<Relation, "a">[]][] = [
  [/lighthouse|\bpier\b|\bquay\b|harbou?r|\bdock|wharf|jetty|boathouse|fish(ing|ery|market)|ferry|beach|\bshore\b|landing stage|net shed|boatyard/, [{ rel: "beside-water" }]],
  [/\bmill\b|water ?wheel|washing place|laundry|bathhouse|\bbaths\b|\bford\b|spring\b/, [{ rel: "beside-water" }]],
  [/\bkeep\b|castle|citadel|lookout|watch ?tower|beacon|signal fire|temple|shrine|monastery|observatory|crow'?s nest|summit|overlook|\bfort\b|fortress|pagoda/, [{ rel: "on-height" }]],
  [/\bmine\b|quarry|\bpit\b|excavation|\bruins?\b|graveyard|crypt|\btomb|hermit|\blair\b|\bden\b|outpost|the wilds/, [{ rel: "far-from", b: "settle:0" }]],
  [/\bfarm|\bfields?\b|orchard|paddy|pasture|vineyard|terraced fields/, [{ rel: "near", b: "settle:0" }]],
  [/square|market|plaza|fountain|\bwell\b|buttercross|guild ?hall|village green|bazaar|forum|agora|tavern|\binn\b|chapel|church|town hall/, [{ rel: "inside", b: "settle:0" }]],
];
/** A name that places itself by another thing ("by the harbour", "outside the temple") or that is the settlement itself ("the market town") says nothing of its own ground. */
const BESIDE = /^(the )?(by|outside|near|beyond|under|behind|below|above|around|before|past|off) (the )?|\b(town|village|city|hamlet|settlement)$/;
const SIZE_R: Record<string, number> = { s: 6, m: 12, l: 24 };
const MARK_R: Record<string, number> = { tower: 7, hall: 9, gate: 6, stall: 3, house: 6 };

type Pt = { x: number; z: number; r: number };
const seg = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); return { d: Math.hypot(x - ax - dx * t, z - az - dz * t), t }; };
const polyD = (pts: [number, number][], x: number, z: number) => { let b = 1e9; for (let i = 0; i + 1 < pts.length; i++) b = Math.min(b, seg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]).d); return b; };
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

/** The inside of an enclosed place (the hollow of a tree, under a dome, a cave's great basin): nothing is laid outside it. */
function enclosure(s: WS): Pt | null { if (s.hollow) return { x: s.hollow.x, z: s.hollow.z, r: s.hollow.r * 0.8 }; if (s.overhead && s.masses[0]?.r) return { x: s.masses[0].x ?? 0, z: s.masses[0].z ?? 0, r: s.masses[0].r * 0.92 }; if (s.look?.grade === "cavern") { const o = s.ops.filter((q) => (q.op === "basin" || q.op === "crater") && (q.r ?? 0) >= 40).sort((p, q) => (q.r ?? 0) - (p.r ?? 0))[0]; if (o?.r) return { x: o.x ?? 0, z: o.z ?? 0, r: o.r * 0.8 }; } return null; }

/** The land read once on a grid: height, where a figure stands, water and how far it is, level ground, the ways, the place's inside. */
export interface Field { s: WS; c: number; n: number; half: number; h: Float32Array; walk: Uint8Array; wet: Uint8Array; level: Uint8Array; wd: Float32Array; way: Uint8Array; pct: (h: number) => number; at: (x: number, z: number) => number; xOf: (i: number) => number; enc: Pt | null; ok: (x: number, z: number) => boolean; height: (x: number, z: number) => number }
export function fieldOf(s: WS): Field {
  const ev = evalScript(s), ok = walkableOf(s, ev), half = s.size / 2, c = Math.max(3, Math.min(8, s.size / 90)), n = Math.ceil(s.size / c), N = n * n;
  const h = new Float32Array(N), walk = new Uint8Array(N), wet = new Uint8Array(N), level = new Uint8Array(N), wd = new Float32Array(N).fill(1e9), way = new Uint8Array(N), xOf = (i: number) => -half + (i + 0.5) * c;
  const rivers = s.water.filter((w) => (w.kind === "river" || w.kind === "lava") && w.pts && w.pts.length > 1), pools = s.water.filter((w) => w.kind !== "river" && w.x != null && w.r != null);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = xOf(i), z = xOf(j), k = j * n + i, hh = ev.height(x, z); h[k] = hh;
    const inW = !s.void && !s.overhead && (ev.wet(x, z) || rivers.some((w) => polyD(w.pts!, x, z) < (w.w ?? 6) / 2 + 1) || pools.some((w) => Math.hypot(x - (w.x ?? 0), z - (w.z ?? 0)) < (w.r ?? 0)));
    wet[k] = inW ? 1 : 0; walk[k] = !inW && ok(x, z) ? 1 : 0; if (inW) wd[k] = 0;
    if (walk[k]) { let m = 0; for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) m = Math.max(m, Math.abs(ev.height(x + dx, z + dz) - hh)); level[k] = m <= 1.6 ? 1 : 0; } }
  /* how far the water is, by a two-pass chamfer over the grid */ const d1 = c, d2 = c * Math.SQRT2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i > 0) wd[k] = Math.min(wd[k], wd[k - 1] + d1); if (j > 0) { wd[k] = Math.min(wd[k], wd[k - n] + d1); if (i > 0) wd[k] = Math.min(wd[k], wd[k - n - 1] + d2); if (i < n - 1) wd[k] = Math.min(wd[k], wd[k - n + 1] + d2); } }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (i < n - 1) wd[k] = Math.min(wd[k], wd[k + 1] + d1); if (j < n - 1) { wd[k] = Math.min(wd[k], wd[k + n] + d1); if (i < n - 1) wd[k] = Math.min(wd[k], wd[k + n + 1] + d2); if (i > 0) wd[k] = Math.min(wd[k], wd[k + n - 1] + d2); } }
  /* the ways: a ramp cut up a rise, a bridge, a raised road */ const ways: { pts: [number, number][]; w: number }[] = [...(s.ops as unknown as { op: string; pts?: [number, number][]; w?: number }[]).filter((o) => o.op === "ramp" && o.pts && o.pts.length > 1).map((o) => ({ pts: o.pts!, w: (o.w ?? 6) / 2 + 3 })), ...s.links.map((l) => ({ pts: [l.a, l.b] as [number, number][], w: 4 }))];
  if (ways.length) for (let k = 0; k < N; k++) { const x = xOf(k % n), z = xOf(Math.floor(k / n)); if (ways.some((w) => polyD(w.pts, x, z) < w.w)) way[k] = 1; }
  const hs: number[] = []; for (let k = 0; k < N; k++) if (walk[k]) hs.push(h[k]); hs.sort((a, b) => a - b);
  const pct = (v: number) => { if (!hs.length) return 0.5; let lo = 0, hi = hs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (hs[m] < v) lo = m + 1; else hi = m; } return lo / hs.length; };
  const at = (x: number, z: number) => { const i = Math.min(n - 1, Math.max(0, Math.floor((x + half) / c))), j = Math.min(n - 1, Math.max(0, Math.floor((z + half) / c))); return j * n + i; };
  return { s, c, n, half, h, walk, wet, level, wd, way, pct, at, xOf, enc: enclosure(s), ok, height: ev.height };
}

/** Every place of a script with its position: the start, the settlements (the groups), the named places, the landmarks, the sights and the links. */
export function placesOf(s: WS): Map<string, Pt & { name: string; kind: RelPlace["kind"] | "start" }> {
  const m = new Map<string, Pt & { name: string; kind: RelPlace["kind"] | "start" }>(), sp = s.spawn ?? { x: 0, z: 0 };
  m.set("start", { x: sp.x, z: sp.z, r: 6, name: "the start", kind: "start" });
  s.settle.forEach((t, i) => m.set(`settle:${i}`, { x: t.x, z: t.z, r: t.r ?? 45, name: i ? `settlement ${i + 1}` : "the settlement", kind: "settle" }));
  for (const q of s.zones) m.set(q.id, { x: q.x, z: q.z, r: q.r ?? 20, name: q.name, kind: "zone" });
  for (const q of s.marks ?? []) if (!m.has(q.id)) m.set(q.id, { x: q.x, z: q.z, r: MARK_R[q.kind] ?? 6, name: q.name, kind: "mark" });
  (s.sights ?? []).forEach((q, i) => m.set(`sight:${i}`, { x: q.x, z: q.z, r: q.r ?? 10, name: `the ${q.kind}`, kind: "sight" }));
  s.links.forEach((l, i) => m.set(`link:${i}`, { x: (l.a[0] + l.b[0]) / 2, z: (l.a[1] + l.b[1]) / 2, r: Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / 2, name: `the ${l.kind}`, kind: "bridge" }));
  return m;
}

/** The relations a script holds: the ones it was written with (the planner's, a recipe's), and the ones its places' own names give them. */
export function relationsOf(s: WS): Relation[] {
  const out: Relation[] = [...(s.relations ?? [])], has = (r: Relation) => out.some((q) => q.a === r.a && q.rel === r.rel && q.b === r.b), P = placesOf(s);
  for (const [id, p] of P) { if (p.kind !== "zone" && p.kind !== "mark") continue; const nm = String(p.name || "").toLowerCase(); if (!nm) continue;
    if (BESIDE.test(nm)) continue; const hit = LEX.find(([re]) => re.test(nm)); /* one name, one reading: "the chapel ruin" is a ruin, not a chapel in the square */
    if (hit) for (const r of hit[1]) { if (r.b && !P.has(r.b)) continue; if (r.b === id) continue; const rr = { a: id, ...r } as Relation; if (!has(rr)) out.push(rr); } }
  /* a harbour settlement, and a place laid along water (a canyon's river, a lake town, an oasis), has its houses beside the water */ s.settle.forEach((t, i) => { if (t.kind === "harbour" || (i === 0 && /^(canyon|river|lake|ice|oasis|port)$/.test(String(s.name ?? "")))) { const r = { a: `settle:${i}`, rel: "beside-water" as const }; if (!has(r)) out.push(r); } });
  /* a link stands for crossing water or a gap: its relation is that it crosses */ s.links.forEach((l, i) => { if (l.kind === "bridge") { const r = { a: `link:${i}`, rel: "crosses" as const }; if (!has(r)) out.push(r); } });
  return out.slice(0, 80);
}

/** How well a relation holds for place a standing at (x, z): a score in 0..1 and whether it holds. */
function judge(F: Field, P: ReturnType<typeof placesOf>, r: Relation, x: number, z: number): { sc: number; ok: boolean } {
  const k = F.at(x, z), b = r.b ? P.get(r.b) : undefined, c = r.c ? P.get(r.c) : undefined, hh = F.h[k];
  switch (r.rel) {
    case "beside-water": { const d = F.wd[k]; if (F.wet[k]) return { sc: 0, ok: false }; const sc = d <= 24 ? 1 : Math.max(0, 1 - (d - 24) / 40); return { sc, ok: d <= 28 }; }
    case "on-height": { const p = F.pct(hh); return { sc: p, ok: p >= 0.66 }; }
    case "below": { if (!b) return { sc: 0, ok: false }; const d = F.h[F.at(b.x, b.z)] - hh; return { sc: Math.max(0, Math.min(1, d / 8)), ok: d >= 2 }; }
    case "above": { if (!b) return { sc: 0, ok: false }; const d = hh - F.h[F.at(b.x, b.z)]; return { sc: Math.max(0, Math.min(1, d / 8)), ok: d >= 2 }; }
    case "inside": case "inside-wall": { if (!b) return { sc: 0, ok: false }; const d = Math.hypot(x - b.x, z - b.z), lim = b.r * (r.rel === "inside-wall" ? 0.7 : 0.85); return { sc: d <= lim ? 1 : Math.max(0, 1 - (d - lim) / 40), ok: d <= lim }; }
    case "near": { if (!b) return { sc: 0, ok: false }; const d = Math.hypot(x - b.x, z - b.z) - b.r; return { sc: d <= 30 ? 1 : Math.max(0, 1 - (d - 30) / 60), ok: d <= 40 }; }
    case "far-from": { if (!b) return { sc: 0, ok: false }; const d = Math.hypot(x - b.x, z - b.z) - b.r; return { sc: Math.max(0, Math.min(1, d / 50)), ok: d >= 30 }; }
    case "between": { if (!b || !c) return { sc: 0, ok: false }; const q = seg(x, z, b.x, b.z, c.x, c.z); return { sc: q.t > 0.15 && q.t < 0.85 ? Math.max(0, 1 - q.d / 40) : 0, ok: q.t > 0.15 && q.t < 0.85 && q.d < 30 }; }
    case "end-of-bridge": { const ls = F.s.links.filter((l, i) => !r.b || r.b === `link:${i}`); let d = 1e9; for (const l of ls) d = Math.min(d, Math.hypot(x - l.a[0], z - l.a[1]), Math.hypot(x - l.b[0], z - l.b[1])); return { sc: Math.max(0, 1 - d / 40), ok: d <= 18 }; }
    case "along-road": { let d = 1e9; for (const t of F.s.settle) if (t.along && t.along.length > 1) d = Math.min(d, polyD(t.along, x, z)); for (const l of F.s.links) d = Math.min(d, polyD([l.a, l.b], x, z)); const sp = P.get("start"); if (sp) for (const t of F.s.settle) d = Math.min(d, seg(x, z, sp.x, sp.z, t.x, t.z).d); return { sc: Math.max(0, 1 - d / 30), ok: d <= 16 }; }
    case "in-sight-of-start": { const sp = P.get("start")!, d = Math.hypot(x - sp.x, z - sp.z); if (d < 15 || d > 160) return { sc: 0, ok: false }; const h0 = F.h[F.at(sp.x, sp.z)] + 1.7; let clear = true; for (let t = 0.1; t < 0.95; t += 0.1) { const lx = sp.x + (x - sp.x) * t, lz = sp.z + (z - sp.z) * t, line = h0 + (hh + 4 - h0) * t; if (F.h[F.at(lx, lz)] > line + 1) { clear = false; break; } } return { sc: clear ? 1 : 0.2, ok: clear }; }
    case "facing": { if (!b) return { sc: 1, ok: true }; const d = Math.hypot(x - b.x, z - b.z); return { sc: d < 120 ? 1 : 0, ok: d < 120 }; }
    case "crosses": return { sc: 1, ok: true };
  }
}
/** Whether a link crosses something: water under its middle, or a gap (no land, or a drop) between two ends a figure can stand on. */
export function linkCrosses(F: Field, l: { a: [number, number]; b: [number, number] }): boolean {
  const ends = [l.a, l.b].every(([x, z]) => { for (let d = 0; d <= 4; d += 2) for (const [dx, dz] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]]) if (F.walk[F.at(x + dx, z + dz)]) return true; return false; }); if (!ends) return false;
  for (let t = 0.2; t <= 0.8; t += 0.1) { const x = l.a[0] + (l.b[0] - l.a[0]) * t, z = l.a[1] + (l.b[1] - l.a[1]) * t, k = F.at(x, z); if (F.wet[k] || !F.walk[k]) return true; const hEnd = Math.min(F.h[F.at(l.a[0], l.a[1])], F.h[F.at(l.b[0], l.b[1])]); if (hEnd - F.h[k] > 3) return true; }
  return false;
}
function holds(F: Field, P: ReturnType<typeof placesOf>, r: Relation): boolean {
  if (r.rel === "crosses") { const m = /^link:(\d+)$/.exec(r.a), l = m ? F.s.links[+m[1]] : null; return !!l && (l.kind !== "bridge" || linkCrosses(F, l)); }
  const a = P.get(r.a); if (!a) return false; if (a.kind === "settle" && r.rel === "beside-water") return F.wd[F.at(a.x, a.z)] <= a.r + 28; /* a settlement is beside the water when its edge is */ return judge(F, P, r, a.x, a.z).ok;
}
const say = (P: ReturnType<typeof placesOf>, r: Relation) => `${P.get(r.a)?.name ?? r.a} ${r.rel.replace(/-/g, " ")}${r.b ? ` ${P.get(r.b)?.name ?? r.b}` : ""}${r.c ? ` and ${P.get(r.c)?.name ?? r.c}` : ""}`;

/** The relations of a script that do not hold, in plain words. */
export function unmetOf(s: WS, F = fieldOf(s)): string[] { if (s.rooms?.length) return []; const P = placesOf(s); return relationsOf(s).filter((r) => !holds(F, P, r)).map((r) => say(P, r)); }

/** A bridge where a way to a place crosses a river and no bridge is near: from the first walkable bank to the other, square to the river. */
function bridgesFor(s: WS, F: Field, P: ReturnType<typeof placesOf>): { links: WS["links"]; made: number } {
  const links = [...s.links]; let made = 0; const rivers = s.water.filter((w) => w.kind === "river" && w.pts && w.pts.length > 1); if (!rivers.length || s.void) return { links, made };
  const sp = P.get("start")!, targets = [...P.values()].filter((p) => p.kind === "settle" || p.kind === "zone" || p.kind === "mark");
  for (const t of targets) { if (links.length >= 24 || made >= 4) break;
    for (const w of rivers) { const pts = w.pts!; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], d1x = t.x - sp.x, d1z = t.z - sp.z, d2x = bx - ax, d2z = bz - az, den = d1x * d2z - d1z * d2x; if (Math.abs(den) < 1e-6) continue;
        const u = ((ax - sp.x) * d2z - (az - sp.z) * d2x) / den, v = ((ax - sp.x) * d1z - (az - sp.z) * d1x) / den; if (u <= 0.02 || u >= 0.98 || v < 0 || v > 1) continue;
        const cx = sp.x + d1x * u, cz = sp.z + d1z * u; if (links.some((l) => seg(cx, cz, l.a[0], l.a[1], l.b[0], l.b[1]).d < 45)) continue;
        const L = Math.hypot(d2x, d2z) || 1, nx = -d2z / L, nz = d2x / L, bank = (sg: number): [number, number] | null => { for (let d = 1; d <= 26; d += 0.5) { const x = cx + nx * d * sg, z = cz + nz * d * sg, k = F.at(x, z); if (F.walk[k] && F.ok(x, z) && F.h[k] >= (w.level ?? -1e9) + 0.6) return [+(x + nx * 1.5 * sg).toFixed(1), +(z + nz * 1.5 * sg).toFixed(1)]; } return null; }; /* C3: a bank is dry ground, over the river's surface */
        const a = bank(-1), b = bank(1); if (!a || !b || Math.hypot(b[0] - a[0], b[1] - a[1]) > 40) continue; links.push({ a, b, kind: "bridge" }); made++; } } }
  return { links, made };
}

export interface Solved { script: WS; unmet: string[]; met: number; total: number; moved: string[]; bridges: number; ms: number }
/** Lays the places of a script out by their relations on its land. A place whose relations hold stays where it is (the recipe's or the
 *  planner's own placing is kept); one whose relations do not hold is moved to the best ground where more of them hold. PROMIS_SOLVER=off
 *  keeps the script as it is. */
export function solveRelations(s0: WS, o: { env?: Record<string, string | undefined> } = {}): Solved {
  const t0 = Date.now(), env = o.env ?? (typeof process !== "undefined" ? process.env : {}); if (s0.rooms?.length || env.PROMIS_SOLVER === "off") return { script: s0, unmet: [], met: 0, total: 0, moved: [], bridges: 0, ms: 0 };
  const s: WS = { ...s0, zones: s0.zones.map((q) => ({ ...q })), marks: s0.marks?.map((q) => ({ ...q })), sights: s0.sights?.map((q) => ({ ...q })), links: [...s0.links], settle: s0.settle.map((t) => ({ ...t })) };
  /* the places a planner wrote by name and not by coordinate are named places of the land, set first at their hint or by the first settlement */
  const t00 = s.settle[0] ?? { x: s.spawn?.x ?? 0, z: s.spawn?.z ?? 0, r: 30 };
  for (const p of s.places ?? []) { if (s.zones.some((q) => q.id === p.id) || s.marks?.some((q) => q.id === p.id)) continue; const r = SIZE_R[p.size ?? "m"], at = { x: p.x ?? t00.x + (hash(p.id) - 0.5) * (t00.r ?? 30), z: p.z ?? t00.z + (hash(p.id + "z") - 0.5) * (t00.r ?? 30) };
    if (p.kind === "mark") s.marks = [...(s.marks ?? []), { id: p.id, name: p.name ?? p.id, kind: "tower" as const, x: at.x, z: at.z }].slice(0, 8); else if (s.zones.length < 12) s.zones.push({ id: p.id, name: p.name ?? p.id, x: at.x, z: at.z, r }); }
  let F = fieldOf(s), P = placesOf(s); const rels = relationsOf(s), moved: string[] = [];
  const lots = lotsOf(s, 40).lots, sp = P.get("start")!;
  /* the members, nearest the groups' anchors first: a place whose relations do not hold is moved to the ground where most of them hold */
  const ids = [...new Set(rels.map((r) => r.a))].filter((id) => { const p = P.get(id); return p && (p.kind === "zone" || p.kind === "mark"); });
  for (const id of ids) { const mine = rels.filter((r) => r.a === id), p = P.get(id)!, now = mine.filter((r) => holds(F, P, r)).length; if (now === mine.length) continue;
    const inside = mine.some((r) => r.rel === "inside" || r.rel === "inside-wall"), rad = Math.min(14, p.r * 0.5); let best: { x: number; z: number; met: number; sc: number } | null = null;
    for (let k = 0; k < F.n * F.n; k++) { if (!F.walk[k] || !F.level[k] || F.way[k]) continue; const x = F.xOf(k % F.n), z = F.xOf(Math.floor(k / F.n));
      if (Math.abs(x) > F.half - rad - 6 || Math.abs(z) > F.half - rad - 6) continue; if (F.enc && Math.hypot(x - F.enc.x, z - F.enc.z) > F.enc.r - rad) continue; if (Math.hypot(x - sp.x, z - sp.z) < 18) continue;
      let clear = true; for (const [oid, q] of P) { if (oid === id || q.kind === "start" || q.kind === "settle" || q.kind === "bridge") continue; if (Math.hypot(q.x - x, q.z - z) < Math.max(14, (q.r + p.r) * 0.6)) { clear = false; break; } } if (!clear) continue;
      if (!inside && lots.some((l) => Math.hypot(l.x - x, l.z - z) < 9)) continue;
      let met = 0, sc = 0; for (const r of mine) { const j = judge(F, P, r, x, z); sc += j.sc; if (j.ok) met++; }
      sc -= Math.hypot(x - p.x, z - p.z) / 3000; sc += hash(`${id}:${k}`) * 1e-4; /* the nearest of equal grounds, the same every time */
      if (!best || met > best.met || (met === best.met && sc > best.sc)) best = { x, z, met, sc }; }
    if (!best || best.met <= now) continue;
    const nx = +best.x.toFixed(1), nz = +best.z.toFixed(1), zq = s.zones.find((q) => q.id === id), mq = s.marks?.find((q) => q.id === id);
    if (zq) { zq.x = nx; zq.z = nz; } if (mq) { mq.x = nx; mq.z = nz; } if (zq && mq) { /* a landmark and its named place move together */ }
    else if (mq) { const twin = s.zones.find((q) => q.name === mq.name); if (twin) { twin.x = nx; twin.z = nz; } }
    moved.push(p.name); P = placesOf(s); }
  /* the bridges: where a way to a place crosses the river with no bridge near, one is made from bank to bank */
  const br = bridgesFor(s, F, P); if (br.made) { s.links = br.links; F = fieldOf(s); P = placesOf(s); }
  /* C3: a bridge lands on walkable banks at both ends: an end that stands in the water (a market town's river is wider than its recipe's 24 m span) is walked out along the bridge to the first bank, at most 22 m; a bridge with no bank within reach is not kept */
  { let fixed = false; const keep: typeof s.links = []; for (const l of s.links) { if (l.kind !== "bridge") { keep.push(l); continue; } const dx = l.b[0] - l.a[0], dz = l.b[1] - l.a[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, lvl = Math.max(-1e9, ...s.water.filter((w) => w.level != null).map((w) => w.level as number)), okAt = (x: number, z: number) => { const k = F.at(x, z); return !!F.walk[k] && F.ok(x, z) && F.h[k] >= lvl + 0.6; };
      const out = (p: [number, number], sg: number): [number, number] | null => { if (okAt(p[0], p[1])) return p; for (let d = 1; d <= 22; d += 1) { const x = p[0] + ux * d * sg, z = p[1] + uz * d * sg; if (okAt(x, z)) return [+(x + ux * 1.5 * sg).toFixed(1), +(z + uz * 1.5 * sg).toFixed(1)]; } return null; };
      const a = out(l.a, -1), b = out(l.b, 1); if (!a || !b) { fixed = true; continue; } if (a !== l.a || b !== l.b) fixed = true; keep.push({ ...l, a, b }); }
    if (fixed) { s.links = keep; F = fieldOf(s); P = placesOf(s); } }
  const all = relationsOf(s), unmet = all.filter((r) => !holds(F, P, r)).map((r) => say(P, r));
  return { script: { ...s, relations: (s0.relations ?? []).slice(0, 60), unmet: unmet.slice(0, 40) }, unmet, met: all.length - unmet.length, total: all.length, moved, bridges: br.made, ms: Date.now() - t0 };
}

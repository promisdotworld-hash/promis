/**
 * Front W, round 8: coherence before freedom. The owner, on a live world: "it just spawns things a bit everywhere."
 * Two things live here.
 *
 * 1. namedPlaces(bp): the world's own places by name (zones, landmarks, settlements, sights, rooms, raised forms), with where they are.
 *    The rules get this list, so a game thing stands at the market or the vault and not on a ring round the start.
 * 2. coherence(bp): what a placed world must hold, whoever wrote it (a recipe, the free composer, the planner model):
 *    every thing set down belongs to a named part of the place; the parts are joined by ways from the start; nothing floats
 *    (off the land and on no form); nothing overlaps; nothing stands outside an enclosure.
 *    The counts are faults: a coherent place has none.
 */
import type { Blueprint } from "./blueprint";
import { evalScript, unreached, type WorldScript } from "./worldscript";
import { enclosureOf } from "./worldscript-traits";
import { onForm, walks, unwalked3d, formTop } from "./worldscript-free";

export interface NamedPlace { name: string; x: number; z: number; r: number; kind: "zone" | "landmark" | "settlement" | "sight" | "room" | "form" | "start"; y?: number; deck?: number }
const r1 = (n: number) => Math.round(n * 10) / 10;
const scriptOf = (bp: Blueprint): WorldScript | null => ((bp.terrain as unknown as { format?: { script?: WorldScript } })?.format?.script) ?? null;

/** The world's own places, the nearest to the start first within each kind. Works on a world with no script too (its named buildings and rooms). */
export function namedPlaces(bp: Blueprint): NamedPlace[] {
  const s = scriptOf(bp), out: NamedPlace[] = [], seen = new Set<string>(), sp = bp.spawn ?? { x: 0, z: 0 };
  const add = (name: string | undefined, x: number, z: number, r: number, kind: NamedPlace["kind"], more: Partial<NamedPlace> = {}) => { const n = String(name ?? "").trim(); if (!n || !Number.isFinite(x) || !Number.isFinite(z)) return; const key = n.toLowerCase(); if (seen.has(key)) return; seen.add(key); out.push({ name: n.slice(0, 60), x: r1(x), z: r1(z), r: r1(Math.max(3, r)), kind, ...more }); };
  const I = bp.interior as unknown as { rooms?: { x: number; z: number; w: number; d: number; name?: string; role?: string; deck?: number }[] } | undefined;
  for (const room of I?.rooms ?? []) add(room.name ?? room.role, room.x, room.z, Math.min(room.w, room.d) / 2, "room", room.deck ? { deck: room.deck } : {});
  if (s) {
    for (const q of s.zones ?? []) add(q.name, q.x, q.z, q.r ?? 12, "zone");
    for (const m of s.marks ?? []) add(m.name, m.x, m.z, 8, "landmark");
    for (const f of s.forms ?? []) if (f.name && walks(f)) add(f.name, f.x, f.z, f.r ?? Math.min(f.w ?? 8, f.d ?? f.w ?? 8) / 2, "form", { y: r1(f.y) });
    for (const t of (s.settle ?? []) as unknown as { name?: string; x: number; z: number; r: number }[]) add(t.name, t.x, t.z, t.r * 0.5, "settlement");
    for (const g of ((s as unknown as { sights?: { name?: string; kind: string; x: number; z: number; r?: number }[] }).sights ?? [])) add(g.name ?? `the ${g.kind}`, g.x, g.z, g.r ?? 8, "sight");
  }
  for (const b of (bp.structures ?? []) as unknown as { name?: string; x: number; z: number; size?: number }[]) if (b.name) add(b.name, b.x, b.z, (b.size ?? 6) * 0.6, "landmark");
  const d = (p: NamedPlace) => Math.hypot(p.x - sp.x, p.z - sp.z); out.sort((a, b) => d(a) - d(b));
  return out.slice(0, 40);
}

export interface Coherence { orphans: string[]; unjoined: string[]; floating: string[]; overlaps: string[]; outside: string[]; total: number }
/** The faults of a placed world. An interior of rooms is judged by its rooms: every prop in a room. */
export function coherence(bp: Blueprint): Coherence {
  const s = scriptOf(bp), c: Coherence = { orphans: [], unjoined: [], floating: [], overlaps: [], outside: [], total: 0 };
  const st = (bp.structures ?? []) as unknown as { id: string; kind: string; x: number; z: number; y?: number; size?: number; span?: number; name?: string }[], props = (bp.props ?? []) as unknown as { id?: string; kind?: string; x: number; z: number; y?: number; room?: string; place?: string }[];
  const I = bp.interior as unknown as { rooms?: { id: string; x: number; z: number; w: number; d: number }[] } | undefined;
  if (I?.rooms?.length && (!s || s.rooms?.length)) { for (const p of props) if (!I.rooms.some((r) => Math.abs(p.x - r.x) <= r.w / 2 + 0.5 && Math.abs(p.z - r.z) <= r.d / 2 + 0.5)) c.orphans.push(p.id ?? p.kind ?? "prop"); c.total = c.orphans.length; return c; }
  if (!s) return c;
  const ev = evalScript(s), enc = enclosureOf(s), half = s.size / 2, parts = namedPlaces(bp), lanes = (bp.paths ?? []) as unknown as { points?: ([number, number] | { x: number; z: number })[] }[];
  const settle = (s.settle ?? []) as unknown as { x: number; z: number; r: number; along?: [number, number][] }[];
  const nearLane = (x: number, z: number, lim: number) => lanes.some((p) => { /* W10b: by the lane's line, not only its points (a house halfway along a straight lane of two points was an orphan) */ const P = (p.points ?? []).map((q) => (Array.isArray(q) ? q : [q.x, q.z]) as [number, number]); if (P.length === 1) return Math.hypot(P[0][0] - x, P[0][1] - z) < lim; for (let i = 0; i + 1 < P.length; i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], t = Math.max(0, Math.min(1, ((x - P[i][0]) * dx + (z - P[i][1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - P[i][0] - dx * t, z - P[i][1] - dz * t) < lim) return true; } return false; });
  /* belongs: inside a named part's reach, a settlement's ground, or along a way of the place */
  const belongs = (x: number, z: number) => parts.some((p) => Math.hypot(p.x - x, p.z - z) <= Math.max(p.r * 1.6, 26)) || settle.some((t) => Math.hypot(t.x - x, t.z - z) <= t.r * 1.25 + 8 || (t.along ?? []).some(([ax, az]) => Math.hypot(ax - x, az - z) <= t.r * 0.8 + 12)) || nearLane(x, z, 16) || Math.hypot(x - (bp.spawn?.x ?? 0), z - (bp.spawn?.z ?? 0)) < 30;
  const stood = (x: number, z: number) => (Math.abs(x) < half && Math.abs(z) < half && ev.land(x, z) && !ev.wet(x, z) && ev.height(x, z) > -40) || formTop(s, x, z) != null || (s.forms ?? []).some((f) => onForm(f, x, z, 1));
  for (const b of st) { const tag = b.name ?? b.id;
    if (b.kind !== "bridge" && !b.name && !/^lm-/.test(b.id) && !belongs(b.x, b.z)) c.orphans.push(tag); /* a building with a name of its own is a part of the place itself */
    if (b.kind !== "bridge" && !/pier|quay|dock|boat|ship|buoy|raft/.test(`${b.id} ${b.kind}`) && b.y == null && !stood(b.x, b.z)) c.floating.push(tag);
    if (enc && Math.hypot(b.x - enc.x, b.z - enc.z) > enc.r / 0.8) c.outside.push(tag); }
  for (const p of props) { if (p.room || p.place === "water" || p.place === "ceiling") continue; const tag = p.id ?? p.kind ?? "prop"; if (!belongs(p.x, p.z)) c.orphans.push(tag); if (p.y == null && !stood(p.x, p.z)) c.floating.push(tag); if (enc && Math.hypot(p.x - enc.x, p.z - enc.z) > enc.r / 0.8) c.outside.push(tag); }
  /* overlaps: two buildings whose footprints share most of their ground (walls, gates and bridges touch what they join by design) */
  const solid = st.filter((b) => !/bridge|wall|gate|fence|pier|quay|dock|lift|stairs|arch/.test(`${b.id} ${b.kind}`));
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) { const a = solid[i], b = solid[j], ra = (a.size ?? 6) * 0.38, rb = (b.size ?? 6) * 0.38; if (Math.abs((a.y ?? 0) - (b.y ?? 0)) < 2 && Math.hypot(a.x - b.x, a.z - b.z) < Math.max(ra, rb) * 0.9) c.overlaps.push(`${a.id}+${b.id}`); }
  /* joined: every named part is walked to from the start; every raised form is got onto */
  try { for (const id of unreached(s)) c.unjoined.push(s.zones.find((q) => q.id === id)?.name ?? id); for (const n of unwalked3d(s)) c.unjoined.push(n); } catch { /* a script that cannot be walked is told by the planner's own checks */ }
  c.total = c.orphans.length + c.unjoined.length + c.floating.length + c.overlaps.length + c.outside.length; return c; }

const NATURAL = new Set(["grass", "moss", "dirt", "sand", "snow", "ice", "rock", "mud", "coral", "lavarock", "meadow", "heath", "redrock", "dust", "paddy", "shell"]);
/** Run last over a planned world: what belongs nowhere is given a place or taken out. The loose things of a plan (the twelve rocks set
 *  "anywhere" on the land) were the scatter the owner saw. On natural ground they are gathered into outcrops of three at the rim of the
 *  place's named parts, by preference at the foot of a slope; on built ground (a street, a tabletop, brass, parchment) a boulder has no
 *  reason and is left out. */
export function withCoherence(bp: Blueprint): Blueprint { gather(bp); { /* C15: a plain house that still belongs to no part of the place is not built (land nobody asked to settle has no outlying hamlet to hold it now) */ const lone = new Set(coherence(bp).orphans); if (lone.size) bp.structures = bp.structures.filter((q) => q.kind === "bridge" || /^lm-/.test(q.id) || (q as unknown as { name?: string }).name || !lone.has(q.id)); } (bp as unknown as { named?: NamedPlace[] }).named = namedPlaces(bp); /* the world's own places, written on the blueprint for the rules and the engine */ return bp; }
function gather(bp: Blueprint): Blueprint { const s = scriptOf(bp); if (!s || s.rooms?.length) return bp; /* built ground first: a boulder has no reason on a street, a tabletop or a brass cog, wherever it lies */ if (!(NATURAL.has(String((s as unknown as { look?: { ground?: string } }).look?.ground ?? "grass")) && !String(s.name ?? "").startsWith("free:"))) bp.props = (bp.props as unknown as { family?: string; room?: string }[]).filter((q) => q.room || q.family !== "rocks") as unknown as Blueprint["props"]; const c0 = coherence(bp); if (!c0.orphans.length) return bp;
  const ev = evalScript(s), enc = enclosureOf(s), half = s.size / 2, orphan = new Set(c0.orphans), parts = namedPlaces(bp).filter((p) => p.kind !== "form").slice(0, 8), natural = NATURAL.has(String((s as unknown as { look?: { ground?: string } }).look?.ground ?? "grass")) && !String(s.name ?? "").startsWith("free:");
  const st = (bp.structures ?? []) as unknown as { x: number; z: number; size?: number }[], lanes = (bp.paths ?? []) as unknown as { points?: ([number, number] | { x: number; z: number })[] }[], props = bp.props as unknown as { id?: string; kind?: string; family?: string; x: number; z: number; room?: string }[];
  const ok = (x: number, z: number) => Math.abs(x) < half - 4 && Math.abs(z) < half - 4 && ev.land(x, z) && !ev.wet(x, z) && ev.height(x, z) > -40 && Math.abs(ev.height(x + 1.5, z) - ev.height(x - 1.5, z)) < 1.6 && Math.abs(ev.height(x, z + 1.5) - ev.height(x, z - 1.5)) < 1.6 && !(enc && Math.hypot(x - enc.x, z - enc.z) > enc.r * 0.9) && !(s.forms ?? []).some((f) => onForm(f, x, z, 2)) && !st.some((b) => Math.hypot(b.x - x, b.z - z) < (b.size ?? 6) * 0.6 + 3) && !lanes.some((l) => (l.points ?? []).some((q) => { const [qx, qz] = Array.isArray(q) ? q : [q.x, q.z]; return Math.hypot(qx - x, qz - z) < 4; })) && Math.hypot(x - (bp.spawn?.x ?? 0), z - (bp.spawn?.z ?? 0)) > 9;
  /* anchors: at the rim of a named part, the foot of a slope first */ const anchors: { x: number; z: number; foot: number }[] = [];
  if (natural) for (const p of parts) { let best: { x: number; z: number; foot: number } | null = null; const d = Math.min(Math.max(p.r * 1.1, 12), Math.max(p.r * 1.6, 26) - 6); for (let k = 0; k < 12; k++) { const a = k * 0.5236 + p.x * 0.01, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!ok(x, z) || anchors.some((q) => Math.hypot(q.x - x, q.z - z) < 14)) continue; const h = ev.height(x, z), foot = Math.max(...[[7, 0], [-7, 0], [0, 7], [0, -7]].map(([dx, dz]) => ev.height(x + dx, z + dz) - h)); if (!best || foot > best.foot) best = { x, z, foot }; } if (best) anchors.push(best); if (anchors.length >= 4) break; }
  const used = anchors.map(() => 0), out: typeof props = []; let n = 0;
  for (const q of props) { const tag = q.id ?? q.kind ?? "prop"; if (q.room || !orphan.has(tag)) { out.push(q); continue; } /* one that belongs nowhere */ let set = false; for (let t = 0; t < anchors.length && !set; t++) { const i = (n + t) % anchors.length; if (used[i] >= 3) continue; const A = anchors[i]; for (let k = 0; k < 6 && !set; k++) { const a = used[i] * 2.1 + k * 1.05, r = 1.2 + used[i] * 1.6 + k * 0.5, x = A.x + Math.cos(a) * r, z = A.z + Math.sin(a) * r; if (!ok(x, z)) continue; q.x = r1(x); q.z = r1(z); used[i]++; set = true; } } n++; if (set) out.push(q); }
  bp.props = out as unknown as Blueprint["props"]; (bp as unknown as { gathered?: { kept: number; out: number } }).gathered = { kept: out.length, out: props.length - out.length };
  return bp; }

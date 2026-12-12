/**
 * CORE-2: self-play fix rounds that can change the WORLD, not only the code. After the world is built, its code written and dry-run,
 * and (when the Lab has shown it) the art critic has looked, a director model reads the design, the built world (rooms, things,
 * places, light) and what the dry run and the critics found, and answers with safe world ops and code repairs together. The ops are
 * applied here (move, add, remove a placed thing; add, rename or re-role a room; light and palette through the art critic's own ops),
 * the world is saved as a new version, and the code repairs go to the coder as one repair round. At most FIX_ROUNDS rounds, each one
 * call, metered. Nothing is chosen by keywords: the model decides from the design and what it sees in the facts.
 */
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import type { Blueprint, Family } from "@/lib/visual/blueprint";
import { applyArtOps, type ArtOp } from "@/lib/quality/art-critic";
import { ROOM_ROLES } from "@/lib/creation/space";

export const FIX_ROUNDS = 2, FIX_USD = 0.05, FIX_MAX_OPS = 10, FIX_MAX_ADDS = 3;
type AnyBp = Record<string, any>;
export type WorldOp =
  | { op: "move"; id: string; x: number; z: number }
  | { op: "remove"; id: string }
  | { op: "add"; name: string; description: string; size: number; count: number; near: string }
  | { op: "room.add"; name: string; role: string; floor: number; size: "s" | "m" | "l" }
  | { op: "room.rename"; id: string; name: string }
  | { op: "room.role"; id: string; role: string }
  | { op: "light"; time?: "day" | "dusk" | "night"; weather?: string; exposure?: number; fogDensity?: number; sky?: [string, string] }
  | { op: "palette"; role: string; hex: string };
export interface FixPlan { verdict: string; ops: WorldOp[]; codeFixes: string[] }

export const FIX_SYSTEM = `You are the director of a small, very good game studio, play-testing ONE 3D browser game before the player sees it. You get its game design document, the built world (its rooms or places, every placed thing by id, the light) and what the automatic play test and the critics found.
Find what most hurts the first minute against the design: a missing space or object the core loop needs, a thing standing in the way or in the wrong room, a room with the wrong role, light that hides the action, colours off the art direction, a code fault. Fix it with world ops (move, remove or add a thing; add, rename or re-role a room; light; palette) and code fixes (short, concrete instructions for the gameplay programmer, naming the function or the behaviour to change).
Only real problems, at most ${FIX_MAX_OPS} ops and 4 code fixes; none when the world and the code already serve the design. Keep everything inside the world. Original content only. Never use a long dash. Return the play_fix tool.`;

const S = { type: "string" } as const, N = { type: "number" } as const;
export const FIX_TOOL = { name: "play_fix", description: "Safe world ops and code fixes for this one game.", input_schema: { type: "object", required: ["verdict", "ops", "code_fixes"], properties: {
  verdict: { type: "string", description: "one sentence: how the first minute serves the design now" },
  ops: { type: "array", maxItems: FIX_MAX_OPS, items: { type: "object", required: ["op"], properties: {
    op: { type: "string", enum: ["move", "remove", "add", "room.add", "room.rename", "room.role", "light", "palette"] },
    id: { type: "string", description: "move, remove: a thing's id; room.rename, room.role: a room's id" }, x: N, z: N,
    name: S, description: { type: "string", description: "add: what a 3D artist makes" }, size: N, count: N, near: { type: "string", description: "add: a room id, a place name or a thing id" },
    role: { type: "string", description: `room.add, room.role: one of ${ROOM_ROLES.join(", ")}; palette: ground, structure, accent, foliage, highlight, shadow or sky` }, floor: N, room_size: { type: "string", enum: ["s", "m", "l"] },
    time: { type: "string", enum: ["day", "dusk", "night"] }, weather: S, exposure: N, fogDensity: N, sky: { type: "array", items: { type: "string" } }, hex: S } } },
  code_fixes: { type: "array", maxItems: 4, items: { type: "string" } } } } };

const noDash = (t: unknown, n = 300) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").trim().slice(0, n);
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
const r1 = (v: number) => Math.round(v * 10) / 10;
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "thing";

/** The built world in short lines: what the director model is shown. */
export function worldSummary(bp: AnyBp): string[] {
  const out: string[] = [`Mode ${bp.mode ?? "outdoor"}, ${bp.size ?? "?"} m, time ${bp.style?.time ?? "day"}, weather ${bp.effects?.weather ?? "clear"}, start at ${r1(num(bp.spawn?.x, 0))},${r1(num(bp.spawn?.z, 0))}`];
  const I = bp.interior; if (I?.rooms?.length) out.push(...I.rooms.map((r: AnyBp) => `Room ${r.id}: ${r.name ?? ""} (floor ${(r.deck ?? 0) + 1}, ${r.role ?? "hub"}) at ${r1(r.x)},${r1(r.z)} ${r1(r.w)}x${r1(r.d)}`));
  for (const n of (bp.named ?? []).slice(0, 14)) if (!I) out.push(`Place ${n.name} at ${r1(n.x)},${r1(n.z)} r${r1(n.r ?? 10)}`);
  const fam = new Map<string, string>((bp.families ?? []).map((f: AnyBp) => [f.id, f.name ?? f.id]));
  for (const s of (bp.structures ?? []).slice(0, 24)) out.push(`Thing ${s.id}: ${s.role ?? fam.get(s.family) ?? s.kind} at ${r1(s.x)},${r1(s.z)} size ${r1(num(s.size, 6))}`);
  for (const p of (bp.props ?? []).slice(0, 40)) out.push(`Thing ${p.id}: ${fam.get(p.family) ?? p.kind} at ${r1(p.x)},${r1(p.z)}${p.room ? ` in ${p.room}` : ""} size ${r1(num(p.size, 1.5))}`);
  if (bp.art?.palette?.length) out.push(`Palette ${bp.art.palette.map((c: AnyBp) => `${c.role} ${c.hex}`).join(", ")}`);
  return out;
}

export function fixUser(o: { gdd: string[]; world: string[]; dry?: string[]; critic?: string[]; round: number }): string {
  return `THE GAME DESIGN DOCUMENT:\n${o.gdd.join("\n").slice(0, 4500)}\n\nTHE BUILT WORLD:\n${o.world.join("\n").slice(0, 5000)}\n` + (o.dry?.length ? `\nTHE PLAY TEST OF THE CODE: ${o.dry.join("; ").slice(0, 900)}\n` : "") + (o.critic?.length ? `\nTHE CRITICS: ${o.critic.join("; ").slice(0, 900)}\n` : "") + `\nFix round ${o.round}. Return the play_fix tool.`;
}

/** The model's answer made safe: ops of known kinds with their fields, ids that exist, at most FIX_MAX_OPS. */
export function checkFix(raw: unknown, bp: AnyBp): FixPlan {
  const p = (raw ?? {}) as AnyBp, things = new Set([...(bp.props ?? []), ...(bp.structures ?? [])].map((t: AnyBp) => t.id)), rooms = new Set((bp.interior?.rooms ?? []).map((r: AnyBp) => r.id)), ops: WorldOp[] = [];
  for (const o of (Array.isArray(p.ops) ? p.ops : []).slice(0, FIX_MAX_OPS * 2)) {
    const id = String(o?.id ?? "");
    if (o?.op === "move" && things.has(id)) ops.push({ op: "move", id, x: num(o.x, 0), z: num(o.z, 0) });
    else if (o?.op === "remove" && things.has(id)) ops.push({ op: "remove", id });
    else if (o?.op === "add" && noDash(o.name)) ops.push({ op: "add", name: noDash(o.name, 50), description: noDash(o.description) || noDash(o.name, 50), size: Math.max(0.3, Math.min(8, num(o.size, 1.2))), count: Math.max(1, Math.min(6, Math.round(num(o.count, 1)))), near: noDash(o.near, 60) });
    else if (o?.op === "room.add" && bp.interior && noDash(o.name)) ops.push({ op: "room.add", name: noDash(o.name, 50), role: ROOM_ROLES.includes(o.role) ? o.role : "hub", floor: Math.max(0, Math.round(num(o.floor, 0))), size: ["s", "m", "l"].includes(o.room_size) ? o.room_size : "m" });
    else if (o?.op === "room.rename" && rooms.has(id) && noDash(o.name)) ops.push({ op: "room.rename", id, name: noDash(o.name, 50) });
    else if (o?.op === "room.role" && rooms.has(id) && ROOM_ROLES.includes(o.role)) ops.push({ op: "room.role", id, role: o.role });
    else if (o?.op === "light") ops.push({ op: "light", ...(["day", "dusk", "night"].includes(o.time) ? { time: o.time } : {}), ...(o.weather ? { weather: noDash(o.weather, 20) } : {}), ...(o.exposure != null ? { exposure: Math.max(0.6, Math.min(1.4, num(o.exposure, 1))) } : {}), ...(o.fogDensity != null ? { fogDensity: Math.max(0, Math.min(0.02, num(o.fogDensity, 0.004))) } : {}), ...(Array.isArray(o.sky) && o.sky.length === 2 && o.sky.every((c: unknown) => /^#[0-9a-f]{6}$/i.test(String(c))) ? { sky: [o.sky[0], o.sky[1]] as [string, string] } : {}) });
    else if (o?.op === "palette" && /^#[0-9a-f]{6}$/i.test(String(o.hex)) && o.role) ops.push({ op: "palette", role: noDash(o.role, 20), hex: String(o.hex) });
    if (ops.length >= FIX_MAX_OPS) break;
  }
  return { verdict: noDash(p.verdict), ops, codeFixes: (Array.isArray(p.code_fixes) ? p.code_fixes : []).map((t: unknown) => noDash(t, 300)).filter(Boolean).slice(0, 4) };
}

/** The world ops applied to a copy of the blueprint. Returns what was done, in plain words. Never throws. */
export function applyWorldOps(bp0: AnyBp, ops: WorldOp[], seed = 1): { bp: AnyBp; applied: string[] } {
  let bp = JSON.parse(JSON.stringify(bp0)) as AnyBp; const applied: string[] = [], half = num(bp.size, 200) / 2 - 4, I = bp.interior as AnyBp | undefined;
  const gap = I ? num(I.height, 3.4) + 0.4 : 0, art: ArtOp[] = []; let adds = 0, s = (seed >>> 0) || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const roomAt = (x: number, z: number, deck: number) => I?.rooms?.find((r: AnyBp) => (r.deck ?? 0) === deck && Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2);
  const fit = (x: number, z: number, deck: number, size: number): [number, number] => { if (I) { const r = roomAt(x, z, deck) ?? I.rooms.filter((q: AnyBp) => (q.deck ?? 0) === deck).sort((a: AnyBp, b: AnyBp) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (r) { const mx = Math.max(0, r.w / 2 - size / 2 - 0.6), mz = Math.max(0, r.d / 2 - size / 2 - 0.6); return [r1(Math.max(r.x - mx, Math.min(r.x + mx, x))), r1(Math.max(r.z - mz, Math.min(r.z + mz, z)))]; } } return [r1(Math.max(-half, Math.min(half, x))), r1(Math.max(-half, Math.min(half, z)))]; };
  for (const o of ops) {
    if (o.op === "move") { const t = [...(bp.props ?? []), ...(bp.structures ?? [])].find((q: AnyBp) => q.id === o.id); if (!t) continue; const deck = I ? Math.round(num(t.y, 0) / gap) : 0; const [x, z] = fit(o.x, o.z, deck, num(t.size, 1.5)); t.x = x; t.z = z; if (I) { const r = roomAt(x, z, deck); if (r) t.room = r.id; } applied.push(`moved ${o.id}`); }
    else if (o.op === "remove") { const n0 = (bp.props ?? []).length + (bp.structures ?? []).length; bp.props = (bp.props ?? []).filter((q: AnyBp) => q.id !== o.id); bp.structures = (bp.structures ?? []).filter((q: AnyBp) => q.id !== o.id); if ((bp.props.length + bp.structures.length) < n0) applied.push(`removed ${o.id}`); }
    else if (o.op === "add" && adds < FIX_MAX_ADDS) {
      const room = I?.rooms?.find((r: AnyBp) => r.id === o.near || (r.name ?? "").toLowerCase() === o.near.toLowerCase()), place = (bp.named ?? []).find((n: AnyBp) => n.name?.toLowerCase() === o.near.toLowerCase()), thing = [...(bp.props ?? []), ...(bp.structures ?? [])].find((q: AnyBp) => q.id === o.near);
      const c = room ?? place ?? thing ?? { x: num(bp.spawn?.x, 0) + 6, z: num(bp.spawn?.z, 0), deck: 0 }, deck = room ? room.deck ?? 0 : thing ? Math.round(num(thing.y, 0) / (gap || 1)) : 0, id = `fix-${slug(o.name)}-${adds}`;
      const asset = { route: "generate", prompt: o.description.slice(0, 600), provider: "trellis" };
      bp.families = [...(bp.families ?? []), { id, name: o.name, kind: "prop", placement: "anywhere", size: o.size, count: o.count, look: o.description.slice(0, 200), asset, provenance: "inferred" } as Family];
      for (let k = 0; k < o.count; k++) { const a = rnd() * 6.28, rr = room ? 0 : 2 + rnd() * Math.min(10, num(c.r, 8)), [x, z] = fit(num(c.x, 0) + Math.cos(a) * rr + (room ? (rnd() - 0.5) * room.w * 0.6 : 0), num(c.z, 0) + Math.sin(a) * rr + (room ? (rnd() - 0.5) * room.d * 0.6 : 0), deck, o.size);
        bp.props = [...(bp.props ?? []), { id: `${id}-${k}`, kind: "prop", x, z, ...(deck ? { y: r1(deck * gap) } : {}), yaw: r1(rnd() * 6.28), s: 1, provenance: "inferred", family: id, asset, size: o.size, ...(room ? { room: room.id, place: "floor" } : {}) }]; }
      adds++; applied.push(`added ${o.name}${o.count > 1 ? ` x${o.count}` : ""}`); }
    else if (o.op === "room.add" && I) { /* a room at the east end of its floor, joined by a door to the room it touches */
      const deck = Math.min(o.floor, Math.max(0, ...I.rooms.map((r: AnyBp) => r.deck ?? 0))), mine = I.rooms.filter((r: AnyBp) => (r.deck ?? 0) === deck && !String(r.id).startsWith("hall-")); if (!mine.length) continue;
      const last = mine.reduce((a: AnyBp, b: AnyBp) => (b.x + b.w / 2 > a.x + a.w / 2 ? b : a)), w = { s: 6, m: 9, l: 13 }[o.size], edge = r1(last.x + last.w / 2), id = `f${deck}-x${I.rooms.length}`;
      I.rooms.push({ id, x: r1(edge + w / 2), z: last.z, w, d: last.d, name: o.name, role: o.role, ...(deck ? { deck } : {}) }); I.doors.push({ x: edge, z: last.z, along: "z", w: 1.4, ...(deck ? { deck } : {}) });
      applied.push(`added the room ${o.name} on floor ${deck + 1}`); }
    else if (o.op === "room.rename" && I) { const r = I.rooms.find((q: AnyBp) => q.id === o.id); if (r) { r.name = o.name; applied.push(`renamed ${o.id} to ${o.name}`); } }
    else if (o.op === "room.role" && I) { const r = I.rooms.find((q: AnyBp) => q.id === o.id); if (r) { r.role = o.role; applied.push(`${o.id} furnished as ${o.role}`); } }
    else if (o.op === "light") { if (o.time) bp.style = { ...(bp.style ?? {}), time: o.time }; if (o.weather) bp.effects = { ...(bp.effects ?? {}), weather: o.weather }; if (o.exposure != null || o.fogDensity != null || o.sky) art.push({ op: "light", ...(o.exposure != null ? { exposure: o.exposure } : {}), ...(o.fogDensity != null ? { fogDensity: o.fogDensity } : {}), ...(o.sky ? { sky: o.sky } : {}) }); applied.push(`light${o.time ? ` ${o.time}` : ""}${o.weather ? `, ${o.weather}` : ""}`); }
    else if (o.op === "palette") { art.push({ op: "palette", role: o.role, hex: o.hex }); applied.push(`palette ${o.role} ${o.hex}`); }
  }
  if (art.length && bp.art) { try { bp = applyArtOps(bp, art, seed).bp; } catch { /* the light stays */ } }
  return { bp, applied };
}

export type FixWriter = (system: string, user: string) => Promise<unknown>;
const writerOf = (sink: ModelCall[], signal?: AbortSignal): FixWriter => async (system, user) => (await callTool<unknown>({ system, user, tool: FIX_TOOL, maxTokens: 3000, signal, meter: { label: "Director: fix round", sink } })).input;
/** One fix round: one model call. Null when no model answered. */
export async function fixRound(o: { bp: AnyBp; gdd: string[]; dry?: string[]; critic?: string[]; round: number; sink: ModelCall[]; write?: FixWriter; signal?: AbortSignal }): Promise<{ plan: FixPlan; bp: AnyBp; applied: string[] } | null> {
  const write = o.write ?? (globalThis as { __PROMIS_FIX_WRITE?: FixWriter }).__PROMIS_FIX_WRITE /* tests only */ ?? (hasModel() ? writerOf(o.sink, o.signal) : null);
  if (!write) return null;
  try { const plan = checkFix(await write(FIX_SYSTEM, fixUser({ gdd: o.gdd, world: worldSummary(o.bp), dry: o.dry, critic: o.critic, round: o.round })), o.bp), r = applyWorldOps(o.bp, plan.ops, 7919 * o.round); return { plan, ...r }; }
  catch { return null; }
}

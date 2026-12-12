/* STAGE-D 2026-11-30: blocks stack. Owner: "never templates, quality and creativity". A spec may list several blocks (a kart race inside a
   giant clock tower is ["tower", "track"], a first person shooter on Mars is ["planet", "level"], a ki fight on a red planet is ["planet",
   "arena"]). Before, a later block replaced the earlier one's land, so the race lost its tower and the shooter lost its planet. Here a later
   block stands on what the earlier one laid: the track runs round the tower's ground floor inside a tower made wide enough for it, the
   level or the interior is drawn on the planet's ground (levelled under it), the arena's ring sits in the middle of the planet's dunes.
   A pair this file does not know falls back to the plain replace (applyStage). */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { GameSpec, StageResult, StageKind } from "./types";
import { applyStage } from "./index";
import { buildTrack } from "./track";
import { towerStage } from "./tower";
import { arenaStage } from "./arena";
import { buildLevel } from "./level";
import { buildInterior } from "./interior";

type Out = { bp: Blueprint; result: StageResult | null };
type Rec = Record<string, unknown>;
const r1 = (v: number) => Math.round(v * 10) / 10;
const scriptOf = (bp: Blueprint): Rec | null => ((bp.terrain as unknown as { format?: { script?: Rec } })?.format?.script ?? null);
const withScript = (bp: Blueprint, script: Rec): Blueprint => { const t = bp.terrain as unknown as Rec & { format?: Rec }; return { ...bp, terrain: { ...t, format: { ...(t.format ?? {}), script } } as unknown as Blueprint["terrain"] }; };
const stageOf = (bp: Blueprint) => ((bp as unknown as { stage?: Rec }).stage ?? {}) as Rec & { kind?: string; provides?: string[] };
const join = (a: StageResult, b: StageResult, stage: StageKind): StageResult => ({ stage, spawn: b.spawn, provides: [...new Set([...a.provides, ...b.provides])], parts: { ...a.parts, ...b.parts } });

/** Points of a ring road round a centre: radius R with a soft wobble (it can never cross itself: the angle only rises). */
export function ringRoad(R: number, seed = 1, n = 16): { x: number; z: number }[] {
  const ph = ((seed >>> 0) % 628) / 100; return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, r = R + Math.sin(a * 3 + ph) * R * 0.1; return { x: r1(Math.cos(a) * r), z: r1(Math.sin(a) * r) }; });
}

/** A later block on an earlier one. Returns null when the pair has no stacking rule (the caller then replaces as before). */
export function stackOn(bp: Blueprint, prev: StageResult, spec: GameSpec, words: string, seed = 1): Out | null {
  const k = spec.stage, p = prev.stage;
  if (p === "tower" && k === "track") return trackInTower(bp, prev, spec, words, seed);
  if ((p === "planet" || p === "arena" || p === "track") && (k === "level" || k === "interior")) return roomsOnLand(bp, prev, spec, words, seed);
  if (p === "planet" && k === "arena") return arenaOnPlanet(bp, prev, spec, words, seed);
  if (p === "planet" && k === "track") return trackOnLand(bp, prev, spec, words, seed);
  return null;
}

/** A race inside a tower: the tower is made wide enough (radius 50) for a ring road round its ground floor, between the gear spiral in the
    middle and the lifts and vents at the wall; the kart kit drives it, the tower stays the world (its wall, galleries, gears, clock). */
function trackInTower(bp: Blueprint, prev: StageResult, spec: GameSpec, words: string, seed: number): Out {
  const R = 50, road = 28, tower = towerStage({ ...spec, stage: "tower" }, words, seed, { R });
  const tr = buildTrack({ words: `${spec.place ?? ""} ${words}`, seed, shape: ringRoad(road, seed), width: 11, grandstands: 0, laps: 3 });
  const ts = tower.parts.script as Rec, trs = tr.parts.script as Rec, base = applyStage(bp, { ...spec, stage: "tower" }, words, seed); /* the tower as the land, rebuilt at its new width */
  const t0 = withScript(base.bp, { ...(scriptOf(base.bp) ?? {}), ...ts, hollow: (ts.hollow as Rec), zones: [...((ts.zones as unknown[]) ?? []), ...((trs.zones as unknown[]) ?? [])], spawn: trs.spawn });
  const pm = tr.parts.playMode as Rec, st = stageOf(t0);
  const out = { ...t0, kit: "kart", gameplay: tr.parts.gameplay, playMode: pm, spawn: { ...(bp.spawn ?? {}), x: tr.spawn.x, z: tr.spawn.z, yaw: tr.spawn.yaw }, stage: { ...st, kind: "tower", track: { points: (tr.parts.stage as Rec).points, width: 11 }, provides: [...new Set([...prev.provides, ...tr.provides, "race inside the tower"])] } } as unknown as Blueprint;
  const result = join(tower, tr, "track"); result.provides = (out as unknown as { stage: { provides: string[] } }).stage.provides;
  return { bp: out, result };
}

/** A shooter level or an inside drawn on open land (a planet's dunes, beside a ring or a circuit): the ground is levelled under it, its rooms
    stand on that ground with sky over their roofs, and the land, its sky and its colours stay the earlier block's. */
function roomsOnLand(bp: Blueprint, prev: StageResult, spec: GameSpec, words: string, seed: number): Out {
  const r = spec.stage === "level" ? buildLevel(spec, words, seed) : buildInterior(spec, words, seed), I = r.parts.interior as { rooms: { x: number; z: number; w: number; d: number }[]; doors: { x: number; z: number }[]; lifts?: { x: number; z: number }[] } & Rec;
  const prevR = Number((stageOf(bp).r as number) ?? 0), far = prev.stage === "planet" ? 0 : prev.stage === "arena" ? prevR + 46 : 160, at = { x: far, z: 0 };
  const sh = <T extends { x: number; z: number }>(q: T): T => ({ ...q, x: r1(q.x + at.x), z: r1(q.z + at.z) });
  const rooms = I.rooms.map(sh), doors = I.doors.map(sh), lifts = I.lifts?.map(sh);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity; for (const q of rooms) { minX = Math.min(minX, q.x - q.w / 2); maxX = Math.max(maxX, q.x + q.w / 2); minZ = Math.min(minZ, q.z - q.d / 2); maxZ = Math.max(maxZ, q.z + q.d / 2); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, rad = Math.hypot(maxX - minX, maxZ - minZ) / 2 + 6, s0 = scriptOf(bp) ?? {};
  const script = { ...s0, ops: [...((s0.ops as unknown[]) ?? []), { op: "flat", x: r1(cx), z: r1(cz), r: r1(rad / 0.6), h: 0 }], zones: [...((s0.zones as unknown[]) ?? []), { id: "rooms", name: rooms.length ? String((r.parts.interior as { rooms: { name?: string }[] }).rooms.find((q) => q.name && q.name !== "corridor")?.name ?? "the building") : "the building", x: r1(cx), z: r1(cz), r: r1(rad) }] };
  const fps0 = r.parts.fps as (Rec & { cover?: { x: number; z: number }[]; enemies?: ({ x: number; z: number; patrol?: [number, number][] } & Rec)[]; objective?: { x: number; z: number } & Rec }) | undefined;
  const nav0 = fps0?.nav as { rooms?: { x: number; z: number }[]; doors?: { x: number; z: number }[] } | undefined;
  const fps = fps0 ? { ...fps0, ...(nav0 ? { nav: { rooms: (nav0.rooms ?? []).map(sh), doors: (nav0.doors ?? []).map(sh) } } : {}), pickups: ((fps0.pickups as { x: number; z: number }[] | undefined) ?? []).map(sh), cover: (fps0.cover ?? []).map(sh), enemies: (fps0.enemies ?? []).map((e) => ({ ...sh(e), patrol: (e.patrol ?? []).map(([x, z]) => [r1(x + at.x), r1(z + at.z)] as [number, number]) })), objective: fps0.objective ? sh(fps0.objective) : undefined } : undefined;
  const placed = { interior: { ...I, rooms, doors, ...(lifts ? { lifts } : {}) }, at: { x: 0, y: 0, z: 0 }, kind: spec.stage };
  const sp = sh(r.spawn), keepKit = prev.stage === "arena" ? {} : { kit: (bp as unknown as { kit?: string }).kit === "kart" ? null : (bp as unknown as { kit?: string }).kit ?? null };
  const out = { ...withScript(bp, script), ...keepKit, ...(fps ? { fps } : {}), ...(r.parts.playMode && spec.stage === "level" ? { playMode: r.parts.playMode } : {}), spawn: { ...(bp.spawn ?? {}), x: sp.x, z: sp.z, ...(sp.yaw != null ? { yaw: sp.yaw } : {}) }, stage: { ...stageOf(bp), placed, provides: [...new Set([...prev.provides, ...r.provides])] } } as unknown as Blueprint;
  const result: StageResult = { stage: spec.stage, spawn: sp, provides: (out as unknown as { stage: { provides: string[] } }).stage.provides, parts: { ...r.parts, placed } };
  return { bp: out, result };
}

/** A fight on a planet: the ring in the middle of the planet's ground (levelled under it), the planet's sky, colours and far land round it. */
function arenaOnPlanet(bp: Blueprint, prev: StageResult, spec: GameSpec, words: string, seed: number): Out {
  const a = arenaStage(spec, words, seed), A = { ...(a.parts.arena as Rec & { r: number }) }, ground = String(stageOf(bp).ground ?? "dunes");
  A.kind = ground === "craters" ? "moon" : "plateau"; /* the ring's own stone in the planet's colours (the moon's grey or the plateau's red) */
  const s0 = scriptOf(bp) ?? {}, script = { ...s0, ops: [...((s0.ops as unknown[]) ?? []), { op: "flat", x: 0, z: 0, r: r1((A.r + 14) / 0.6), h: 0 }], zones: [...((s0.zones as unknown[]) ?? []), { id: "ring", name: "the ring", x: 0, z: 0, r: A.r }], spawn: { x: a.spawn.x, z: a.spawn.z } };
  const st = stageOf(bp), provides = [...new Set([...prev.provides, ...a.provides.filter((q) => !/floating rock|sea of clouds|above the clouds/.test(q))])];
  const out = { ...withScript(bp, script), kit: "anime-arena", arena: A, gameplay: a.parts.gameplay, spawn: { ...(bp.spawn ?? {}), x: a.spawn.x, z: a.spawn.z, yaw: 0 }, stage: { ...st, kind: "arena", backdrop: "planet", r: A.r, provides } } as unknown as Blueprint;
  return { bp: out, result: { ...a, provides, parts: { ...a.parts, arena: A } } };
}

/** A race on open land (a planet): the circuit over the planet's ground, each bend levelled so the road never meets a dune head on. */
function trackOnLand(bp: Blueprint, prev: StageResult, spec: GameSpec, words: string, seed: number): Out {
  const tr = buildTrack({ words: `${spec.place ?? ""} ${words}`, seed, radius: 90 }), pts = (tr.parts.stage as { points: { x: number; z: number }[] }).points, s0 = scriptOf(bp) ?? {};
  const script = { ...s0, ops: [...((s0.ops as unknown[]) ?? []), ...pts.map((q) => ({ op: "flat", x: q.x, z: q.z, r: 26, h: 0 }))], zones: [...((s0.zones as unknown[]) ?? []), ...(((tr.parts.script as Rec).zones as unknown[]) ?? [])] };
  const st = stageOf(bp), provides = [...new Set([...prev.provides, ...tr.provides])];
  const out = { ...withScript(bp, script), kit: "kart", gameplay: tr.parts.gameplay, playMode: tr.parts.playMode, spawn: { ...(bp.spawn ?? {}), x: tr.spawn.x, z: tr.spawn.z, yaw: tr.spawn.yaw }, stage: { ...st, kind: "track", points: pts, clear: 16, grandstands: 3, theme: "space", provides } } as unknown as Blueprint;
  return { bp: out, result: { ...tr, provides } };
}

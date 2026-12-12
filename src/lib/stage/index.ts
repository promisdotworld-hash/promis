/* STAGE-A 2026-11-30: the TOOLBOX of world blocks. Owner: "never templates, quality and creativity". The game decides the world, and a
   world is composed from blocks, not picked from fixed types: the understand step's GameSpec lists the blocks it needs (spec.blocks, in
   order: a race inside a tower is ["tower", "track"]), the director composes them with applyBlocks, and a game's own code may call any block
   directly (here: buildTrack in ./track; in the running game: window.Promis.track(...), engine/src/99998t-track-stage.js).
   A block that has no builder yet is skipped, and the open-world land planner stands (without villages: fitLand keeps to LIVED_WORDS).
   One line per block; each lives in its own file.

   Blocks so far:
   - track: buildTrack(params: TrackParams) => StageResult. A closed racing circuit (shape "loop" | "oval" | your own points, radius,
     bends, width, laps, grandstands, sections, at, seed) with the land under it and the place's scenery beyond the barriers. The kart kit
     lays road, kerbs, barriers, grid, finish arch, boost pads, item boxes and rivals on its points. In the running game:
     Promis.track({ points, theme, clear, grandstands }) draws grandstands, crowd and scenery round any loop. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { GameSpec, StageBuilder, StageKind, StageResult } from "./types";
import { trackStage, buildTrack, type TrackParams } from "./track";
export { buildTrack, type TrackParams };
import { buildLevel } from "./level"; /* STAGE-B */
import { buildInterior } from "./interior"; /* STAGE-B */
import { arenaStage } from "./arena"; /* STAGE-C */
import { planetStage } from "./planet"; /* STAGE-C */
import { towerStage } from "./tower"; /* STAGE-C */
import { stackOn } from "./stack"; /* STAGE-D: a later block stands on the earlier one's ground */

export const STAGES: Record<StageKind, StageBuilder | undefined> = {
  track: trackStage, /* STAGE-A */
  level: (spec, words, seed) => buildLevel(spec, words, seed), /* STAGE-B: first person shooter level */
  interior: (spec, words, seed) => buildInterior(spec, words, seed), /* STAGE-B: inside a building or a vessel */
  arena: arenaStage, /* STAGE-C: fighting stage */
  planet: planetStage, /* STAGE-C: surface of another world */
  tower: towerStage, /* STAGE-C: tall interior climbed upward */
  course: undefined, /* the obby kit lays its own course */
  map: undefined, /* the moba and tower defence kits lay their own maps */
  open: undefined, /* the open world is today's land planner */
};

export const builderFor = (stage: StageKind | null | undefined): StageBuilder | undefined => (stage && stage !== "open" ? STAGES[stage] : undefined);

/** The stage's world put into a blueprint: the builder's parts REPLACE the land, the buildings, the things and the water of the open world,
    the kit runs on it, and the blueprint remembers the stage (the critic counts what it provides; the first-minute gate never plans an
    island again over it). Returns the blueprint unchanged when the stage has no builder. */
/** Compose the blocks a spec lists, in order, into the blueprint. Each block's parts go over what the earlier ones laid (a later block
    must keep what it does not own). Returns the blocks that were built. */
export function applyBlocks(bp: Blueprint, spec: GameSpec | null | undefined, words: string, seed = 1): { bp: Blueprint; built: StageResult[] } {
  if (!spec) return { bp, built: [] };
  const list = (spec.blocks?.length ? spec.blocks : spec.stage && spec.stage !== "open" ? [spec.stage] : []) as StageKind[], built: StageResult[] = [];
  let out = bp; for (const k of list) { const prev = built[built.length - 1], st = prev ? stackOn(out, prev, { ...spec, stage: k }, words, seed) : null; const r = st ?? applyStage(out, { ...spec, stage: k }, words, seed); if (r.result) { out = r.bp; built.push(r.result); } }
  if (built.length > 1) (out as unknown as { stage?: { provides?: string[] } }).stage = { ...((out as unknown as { stage?: object }).stage ?? {}), provides: [...new Set(built.flatMap((r) => r.provides))] } as never;
  return { bp: out, built };
}

/** One block into the blueprint (applyBlocks calls this for each). */
export function applyStage(bp: Blueprint, spec: GameSpec | null | undefined, words: string, seed = 1): { bp: Blueprint; result: StageResult | null } {
  const b = builderFor(spec?.stage); if (!spec || !b) return { bp, result: null };
  let r: StageResult; try { r = b(spec, words, seed); } catch { return { bp, result: null }; }
  const { script, frame, stage, foes, quiet, ...rest } = r.parts as { script?: Record<string, unknown>; frame?: Record<string, unknown>; stage?: { points?: { x: number; z: number }[]; clear?: number } & Record<string, unknown>; foes?: unknown[]; quiet?: { people?: boolean; day?: boolean } } & Record<string, unknown>;
  const out = { ...bp, ...(rest as Partial<Blueprint>) } as Blueprint & Record<string, unknown>;
  /* LF6: a block that is one fight keeps the open world's people out of it and its sky in day light unless the words ask (live: two villagers stood in a ki duel under a night sky) */
  if (quiet) { const life = ((out as { life?: Record<string, unknown> }).life ?? (bp as unknown as { life?: Record<string, unknown> }).life) as ({ npcs?: unknown[]; quests?: unknown[]; vehicles?: unknown[]; env?: { time?: string } & Record<string, unknown> } & Record<string, unknown>) | undefined;
    if (life) { const l2: Record<string, unknown> = { ...life }; if (quiet.people) { l2.npcs = []; l2.quests = []; l2.vehicles = []; } if (quiet.day && life.env && (life.env.time === "night" || life.env.time === "dusk")) l2.env = { ...life.env, time: "day" }; (out as Record<string, unknown>).life = l2; }
    if (quiet.day && /night|dusk/i.test(String((bp.style as { time?: string } | undefined)?.time ?? ""))) out.style = { ...bp.style, time: "day" }; }
  /* STAGE-D: a block's own foes (the boss on a tower's top floor) join the world's life, never replacing it */
  if (Array.isArray(foes) && foes.length) { const life = ((out as unknown as { life?: { foes?: unknown[] } & Record<string, unknown> }).life ?? {}) as { foes?: unknown[] } & Record<string, unknown>; (out as Record<string, unknown>).life = { ...life, foes: [...(life.foes ?? []), ...foes] }; }
  /* the land: the stage's own script over the planner's (its look, colours and seed stay), the format no longer an island or a sea */
  if (script) { const t0 = bp.terrain as unknown as { format?: { script?: Record<string, unknown> } & Record<string, unknown> } & Record<string, unknown>, s0 = t0.format?.script ?? {};
    out.terrain = { ...t0, form: "plains", relief: Math.min(Number((t0 as { relief?: number }).relief ?? 0.3), 0.3), format: { ...(t0.format ?? {}), kind: "plains", script: { ...s0, v: 1, size: (rest.size as number) ?? (s0 as { size?: number }).size ?? bp.size, seed, ...script } } } as unknown as Blueprint["terrain"];
    /* LF6: a block that names its own surface (a tower's brass or planks) is drawn with it: no street of the planner's land, no road marks, no plazas */
    const lk = (script as { look?: { ground?: string; plants?: string } }).look; if (lk?.ground) (out.terrain as unknown as { surface?: unknown }).surface = { ground: lk.ground, plants: lk.plants ?? "none", plazas: [] }; }
  if (frame) out.frame = { ...((bp as unknown as { frame?: object }).frame ?? {}), ...frame } as never;
  /* the open world's plants keep off the stage's own ground (the road and its run-off) */
  if (stage?.points?.length && Array.isArray(bp.vegetation) && !Array.isArray((rest as { vegetation?: unknown }).vegetation)) { /* LOOK-D: a block that brings its own plants (the track: none) keeps them */ const pts = stage.points, clear = stage.clear ?? 16, near = (x: number, z: number) => { let best = Infinity; for (let i = 0; i < pts.length; i++) { const a = pts[i], q = pts[(i + 1) % pts.length], dx = q.x - a.x, dz = q.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)); best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return best; };
    out.vegetation = bp.vegetation.map((v) => ({ ...v, spots: (v.spots ?? []).filter((sp: unknown) => { const p = sp as { x?: number; z?: number } | number[]; const x = Array.isArray(p) ? p[0] : p.x ?? 0, z = Array.isArray(p) ? p[1] : p.z ?? 0; return near(x, z) > clear; }) })) as Blueprint["vegetation"]; }
  out.spawn = { ...(bp.spawn ?? {}), x: r.spawn.x, z: r.spawn.z, ...(r.spawn.yaw != null ? { yaw: r.spawn.yaw } : {}) } as Blueprint["spawn"];
  out.stage = { kind: r.stage, provides: r.provides, ...(stage ?? {}) };
  return { bp: out as Blueprint, result: r };
}

/** What a world's stage draws itself (read by the critic): empty for a world with no stage. */
export const stageProvides = (bp: unknown): string[] => { const s = (bp as { stage?: { provides?: unknown } } | null)?.stage; return Array.isArray(s?.provides) ? (s!.provides as unknown[]).map(String) : []; };

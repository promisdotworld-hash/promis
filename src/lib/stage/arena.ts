/* STAGE-C 2026-11-30: the arena stage. A fighting game is the fight and its backdrop, nothing else: one ring (the anime-arena kit's floor,
   props that break, the two fighters) at the centre of the world, and round it only what the words name as the place: a floating rock over a
   sea of clouds, a ruined temple court in a forest, a wasteland of mesas, a city of rooftops, the moon with a planet in its sky.
   No island, no sea, no village, no houses. The fight already flies (hold jump in the air), charges, shoots, beams, dashes and blinks behind
   the rival (engine/src/99995b-fighter.js); the camera frames both fighters. */
import type { GameSpec, StageResult } from "./types";
import { makeArena, type ArenaKind } from "@/lib/kits/anime-arena";

function rng(seed: number) { let s = (seed >>> 0) || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The backdrop kind the words ask for (a wasteland and a mountain plateau are both the plateau ring). */
export function arenaBackdrop(words: string): ArenaKind {
  const w = String(words || "").toLowerCase();
  if (/\b(roof ?tops?|rooftop|skyscraper|city|street|downtown|metropolis|stad|tak)\b/.test(w) && !/floating|above the clouds|in the sky|sky island/.test(w)) return "city";
  return makeArena(words, 1).kind;
}

/** The land round the ring: terrain ops and a frame by backdrop. The ring stands at the centre; the land keeps clear of it. */
function backdrop(kind: ArenaKind, r: number, seed: number, spires = false) {
  const R = rng(seed ^ 0x2a7e), ring = (n: number, d0: number, d1: number, h0: number, h1: number, op: string, rr: [number, number]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + R() * 0.5, d = d0 + R() * (d1 - d0); return { op, x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(rr[0] + R() * (rr[1] - rr[0])), h: r1(h0 + R() * (h1 - h0)) }; });
  if (kind === "sky") return { script: { void: true, base: -80, masses: [], ops: [] }, frame: { kind: "void", edge: "void" }, style: { fogDensity: 0.0012 } };
  if (kind === "moon") return { script: { void: false, ground: -0.6, masses: [], ops: [{ op: "noise", scale: 60, amp: 1.2 }, ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.7 + R(), d = r + 40 + R() * 160; return { op: "crater", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(10 + R() * 26), depth: r1(3 + R() * 6), rim: r1(2 + R() * 3), rimW: 6 }; })] }, frame: { kind: "regolith", edge: "far", stars: true, planet: true, low: "#8d8f94", high: "#4a4c52" }, style: { sky: ["#05060c", "#0c1020"], fog: "#0a0d18", fogDensity: 0.0008, terrainColors: { low: "#8d8f94", high: "#4a4c52", rock: "#5a5c62", path: "#6a6c72" } } };
  if (kind === "temple") return { script: { void: false, ground: -0.6, masses: [], ops: [{ op: "noise", scale: 40, amp: 0.6 }, ...ring(12, r + 50, r + 140, 18, 40, "peak", [24, 40])] }, frame: { kind: "forest", edge: "far" }, style: {} };
  if (kind === "city") return { script: { void: false, ground: -0.6, masses: [], ops: [] }, frame: { kind: "city", edge: "far", low: "#5a5d66", high: "#8a8f99" }, style: {} };
  /* LOOK-F: spires are carved rock columns the engine builds (strata bands, erosion, mesa caps you can land on), not land cones: as land
     peaks they read as flat pale triangles. Near ones are lower so a flying fighter has heights to use; far ones tower. */
  const spireRing = spires ? [...ring(10, r + 22, r + 60, 10, 30, "spire", [3, 6]), ...ring(14, r + 60, r + 160, 28, 72, "spire", [5, 10])].map((q) => ({ x: q.x, z: q.z, h: q.h, r: q.r })) : [];
  return { script: { void: false, ground: -0.6, masses: [], ops: [{ op: "noise", scale: 55, amp: 0.9 }, ...ring(9, r + 70, r + 190, 22, 55, "peak", [26, 46])] }, frame: { kind: "mountains", edge: "far" }, style: {}, spireRing };
}
/** LF6: the words ask for tall narrow rock (spires, needles, pinnacles, hoodoos, mesas): the wasteland ring gets a forest of them near the ring (live: "a wasteland of rock spires" got only far round hills). */
export const SPIRE_WORDS = /\b(spires?|needles?|pinnacles?|hoodoos?|rock towers?|stone towers?|mesas?|buttes?|spikes?|klipptorn|spiror)\b/i;
/** LF6: people in the ring only when the words ask for them */
export const ASKS_PEOPLE = /\b(crowd|spectators?|audience|villagers?|townsfolk|people|master|sensei|teacher|referee|publik|åskådare)\b/i;
/** LF6: a night fight only when the words ask */
export const ASKS_NIGHT = /\b(night|midnight|moonlit|starry|dark sky|natt|nattetid)\b/i;

export function arenaStage(spec: GameSpec, words: string, seed: number): StageResult {
  const all = `${words} ${spec.place ?? ""}`, arena = makeArena(all, seed >>> 0 || 1), kind = arenaBackdrop(all), A = { ...arena, kind }, b = backdrop(kind, A.r, seed, SPIRE_WORDS.test(all));
  const provides = ["arena", "fight", "fighting", "duel", "fighters", "two fighters", "martial artists", "rival", "energy blasts", "energy blast", "beam", "beams", "ki", "aura", "flight", "flying", "dash", "teleport", "health bars", "rounds",
    kind === "sky" ? "floating rock" : kind, SPIRE_WORDS.test(all) ? "rock spires" : "", kind === "sky" ? "sea of clouds" : "", kind === "sky" ? "above the clouds" : "", "broken pillars", "ruined arena", "cracked ring"].filter(Boolean);
  return {
    stage: "arena",
    spawn: { x: A.hero.x, z: A.hero.z, yaw: 0 },
    provides,
    parts: {
      size: 520,
      kit: "anime-arena", arena: A,
      water: null, structures: [], props: [], landmarks: [], paths: [],
      vegetation: [],
      gameplay: { mode: "duel", objectives: [] },
      script: { sea: null, links: [], settle: [], forms: [], marks: [], sights: [], water: [], zones: [{ id: "ring", name: kind === "sky" ? "the ring on the floating rock" : "the ring", x: 0, z: 0, r: A.r }], spawn: { x: A.hero.x, z: A.hero.z }, ...b.script },
      frame: b.frame,
      stage: { backdrop: kind, r: A.r, ...b.style, ...(SPIRE_WORDS.test(all) && kind !== "sky" && kind !== "moon" ? { spires: true } : {}), ...((b as { spireRing?: unknown[] }).spireRing?.length ? { spireRing: (b as { spireRing: unknown[] }).spireRing } : {}) },
      quiet: { people: !ASKS_PEOPLE.test(all), day: !ASKS_NIGHT.test(all) && kind !== "moon" },
    },
  };
}

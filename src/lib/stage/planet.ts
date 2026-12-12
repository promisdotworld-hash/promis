/* STAGE-C 2026-11-30: the planet stage. Another world's surface to the horizon, not the green island: alien ground of the kind the words name
   (red dunes, a field of craters, crystal spires, ice plains, lava flats), a sky with a great planet and moons (stars when it is night or
   airless), low gravity when the words ask for it or the place is small, and bases, domes or ruins only where the words ask for them. */
import type { GameSpec, StageResult } from "./types";

export type PlanetGround = "dunes" | "craters" | "crystal" | "ice" | "lava";
function rng(seed: number) { let s = (seed >>> 0) || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r1 = (v: number) => Math.round(v * 10) / 10;

export function planetGround(words: string): PlanetGround {
  const w = String(words || "").toLowerCase();
  if (/crystal|gem|kristall/.test(w)) return "crystal";
  if (/\bice\b|icy|frozen|snow|glacier|is\b|frusen/.test(w)) return "ice";
  if (/lava|volcan|magma|molten|vulkan/.test(w)) return "lava";
  if (/moon|lunar|asteroid|airless|måne/.test(w)) return "craters";
  if (/dune|sand|desert|red|mars|martian|öken|röd/.test(w)) return "dunes"; /* red dunes with craters among them is a dune world */
  if (/crater|krater/.test(w)) return "craters";
  return "dunes";
}
/** low gravity: asked for, or a moon or asteroid */
export const lowGravity = (words: string) => /low[- ]?grav|zero[- ]?g|moon|lunar|asteroid|bouncy|floaty|låg gravitation|måne/i.test(String(words || ""));
/** the words ask for something built: a base, domes, a colony, ruins, a crash site */
export const asksBuilt = (words: string) => /\b(base|bases|dome|domes|colony|outpost|station|habitat|ruins?|temple|crash(ed)? (ship|site)|wreck|settlement|city|bas|kupol|koloni|ruin)\b/i.test(String(words || ""));

const COLORS: Record<PlanetGround, { low: string; high: string; sky: [string, string]; fog: string }> = {
  dunes: { low: "#c4673f", high: "#7e3b2b", sky: ["#a9825c", "#e6c59c"], fog: "#d2a87c" },
  craters: { low: "#8d8f94", high: "#4a4c52", sky: ["#05060c", "#0c1020"], fog: "#0a0d18" },
  crystal: { low: "#4b3f6e", high: "#2c2546", sky: ["#2a1d4a", "#8a6fc0"], fog: "#5a4a8a" },
  ice: { low: "#cfe6f2", high: "#8fb3c9", sky: ["#3d5f8f", "#cfe2f4"], fog: "#b8d0e4" },
  lava: { low: "#2b2523", high: "#141110", sky: ["#2a0e08", "#a8441c"], fog: "#5a2412" },
};

/** LOOK-E: a colour the words name for the ground wins over the kind's own colours ("a red alien planet with crystal spires" is red ground with
    crystals on it, not the crystal world's purple). Sky and fog follow the ground's colour, kept light enough to read the horizon. */
export const PLANET_TINT: [RegExp, { low: string; high: string; sky: [string, string]; fog: string }][] = [
  [/\b(red|crimson|rust|mars|martian|röd|röda)\b/, { low: "#b95a36", high: "#6e3022", sky: ["#b07a58", "#efcaa0"], fog: "#d29a74" }],
  [/\b(purple|violet|lila)\b/, { low: "#5e4a86", high: "#33284f", sky: ["#3b2a62", "#b39ae0"], fog: "#7a64aa" }],
  [/\b(blue|azure|blå)\b/, { low: "#3f6a9a", high: "#22385a", sky: ["#2f4f86", "#a9c8ee"], fog: "#6f94c4" }],
  [/\b(green|emerald|grön)\b/, { low: "#4f7d4a", high: "#2b4a2a", sky: ["#4a7a6a", "#c4e6c0"], fog: "#86b08e" }],
  [/\b(gold|golden|yellow|gul)\b/, { low: "#c49a3a", high: "#7a5a22", sky: ["#b09060", "#f4dca0"], fog: "#d8b878" }],
  [/\b(white|pale|vit)\b/, { low: "#d8d4cc", high: "#9a958c", sky: ["#8a9ab0", "#e8eef6"], fog: "#c8d0dc" }],
  [/\b(black|obsidian|dark|svart)\b/, { low: "#2e2c30", high: "#151418", sky: ["#2a2a3a", "#7a7a96"], fog: "#3c3c50" }],
];
export const planetColors = (words: string, kind: PlanetGround) => { const w = String(words || "").toLowerCase(); const hit = PLANET_TINT.find(([re]) => re.test(w)); if (!hit || (kind === "dunes" && hit === PLANET_TINT[0])) return COLORS[kind]; /* red dunes are already red */ return hit[1]; };

export function planetStage(spec: GameSpec, words: string, seed: number): StageResult {
  const all = `${words} ${spec.place ?? ""}`, kind = planetGround(all), R = rng(seed ^ 0x9e11), C = planetColors(words, kind), size = 520, half = size / 2;
  const ops: Record<string, unknown>[] = [{ op: "noise", scale: 90, amp: kind === "dunes" ? 4 : 1.6 }, { op: "noise", scale: 26, amp: kind === "dunes" ? 1.2 : 0.6 }];
  if (kind === "dunes") for (let i = 0; i < 8; i++) { const a = R() * 6.28, d = 60 + R() * (half - 80); ops.push({ op: "ridge", pts: [[r1(Math.cos(a) * d), r1(Math.sin(a) * d)], [r1(Math.cos(a) * d + Math.cos(a + 1.4) * 70), r1(Math.sin(a) * d + Math.sin(a + 1.4) * 70)]], w: 26, h: r1(5 + R() * 7) }); }
  if (kind === "craters" || kind === "crystal" || kind === "ice") for (let i = 0; i < 10; i++) { const a = R() * 6.28, d = 40 + R() * (half - 60); ops.push({ op: "crater", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(8 + R() * 22), depth: r1(2 + R() * 5), rim: r1(1.5 + R() * 2.5), rimW: 6 }); }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + R() * 0.5, d = half - 30 - R() * 40; ops.push({ op: "peak", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(30 + R() * 30), h: r1(kind === "lava" ? 40 + R() * 40 : 20 + R() * 30) }); }
  const water: Record<string, unknown>[] = kind === "lava" ? Array.from({ length: 3 }, () => { const a = R() * 6.28, d = 70 + R() * 110; return { kind: "lava", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(14 + R() * 16), level: 0.2 }; }) : [];
  /* what stands on the ground: crystal spires and ice shards are the place itself; built things only when asked */
  const forms: Record<string, unknown>[] = [];
  if (kind === "crystal" || kind === "ice") for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = 18 + R() * (half - 70); forms.push({ id: `spire-${i}`, kind: "pillar", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(0.6 + R() * 1.6), h: r1(3 + R() * 11), mat: kind === "crystal" ? "crystal" : "ice" }); }
  if (asksBuilt(all)) { const domes = /ruin|temple/i.test(all) ? 0 : 4; for (let i = 0; i < domes; i++) { const a = 0.8 + i * 1.2, d = 34 + i * 6; forms.push({ id: `dome-${i}`, kind: "vault", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(7 + R() * 5), h: r1(5 + R() * 3), mat: "glass" }); }
    if (/ruin|temple/i.test(all)) for (let i = 0; i < 6; i++) { const a = 2 + i * 0.5, d = 46; forms.push({ id: `ruin-${i}`, kind: i % 2 ? "arch" : "pillar", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: 1.2, h: r1(5 + R() * 4), w: 7, rot: r1(a), mat: "stone" }); } }
  const zones = [{ id: "landing", name: "the landing site", x: 0, z: 0, r: 16 }, { id: "far", name: kind === "dunes" ? "the red dunes" : kind === "craters" ? "the crater field" : kind === "crystal" ? "the crystal spires" : kind === "ice" ? "the ice plain" : "the lava flats", x: r1(half * 0.45), z: r1(-half * 0.3), r: 40 }];
  const provides = ["planet", "alien planet", "alien world", "another world", "alien ground", "sky with planets", "planet in the sky", "moons", "stars", kind, kind === "dunes" ? "red dunes" : "", kind === "crystal" ? "crystal spires" : "", lowGravity(all) ? "low gravity" : ""].filter(Boolean);
  return {
    stage: "planet",
    spawn: { x: 0, z: 0, yaw: 0 },
    provides,
    parts: {
      size,
      water: null, structures: [], props: [], landmarks: [], paths: [],
      vegetation: [],
      ...(lowGravity(all) ? { physics: { gravity: 11 } } : {}),
      script: { void: false, sea: null, base: 0, ground: 0, masses: [], ops, water, links: [], settle: [], forms, marks: [], sights: [], zones, spawn: { x: 0, z: 0 } },
      frame: { kind: "regolith", edge: "far", low: C.low, high: C.high, stars: kind === "craters" || kind === "crystal", planet: true },
      stage: { ground: kind, terrainColors: { low: C.low, high: C.high, rock: C.high, path: C.high }, sky: C.sky, fog: C.fog, fogDensity: kind === "craters" ? 0.0008 : 0.0035 },
    },
  };
}

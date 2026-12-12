/* STAGE-C 2026-11-30: the tower stage. A game set inside a tall tower is the tower: a round wall from the floor to a roof, galleries on every
   floor, lifts between them (the sure way up), a spiral of gear platforms up the shaft (some turning), bridges from the gears to the
   galleries and across the top, steam vents that throw the hero up to the next landing, and for a clock tower a great clock face high on the
   wall. The climb is the game: the hero starts on the ground floor and the goal (or the boss) waits on the top floor. Live, the owner's
   "steampunk city inside a giant clock tower" became the open island with a village and an obby course 260 m away in the sky, and he fell
   through the land; the engine draws this stage in engine/src/99997c2-hollow-tower.js, the obby course is never laid outside it. */
import type { GameSpec, StageResult } from "./types";

const r1 = (v: number) => Math.round(v * 10) / 10;
export const TOWER_FLOOR_H = 8;

/** LF6: the ground floor's surface by the tower's material: no street, no plants */
export const TOWER_FLOOR: Record<string, string> = { brass: "brass", stone: "cobble", brick: "cobble", iron: "deck", wood: "planks" };
export const towerLook = (mat: string) => ({ ground: TOWER_FLOOR[mat] ?? "planks", plants: "none", density: 0 });
export function towerMat(words: string): "brass" | "stone" | "brick" | "iron" | "wood" {
  const w = String(words || "").toLowerCase();
  if (/steampunk|brass|clockwork|copper|gear|mässing|kugg/.test(w)) return "brass";
  if (/brick|tegel/.test(w)) return "brick";
  if (/industrial|iron|steel|factory|foundry|sci-?fi|metal|järn|stål/.test(w)) return "iron";
  if (/wood|timber|treehouse|trä/.test(w)) return "wood";
  return "stone";
}

/** The tower for the words: its size, floors, wall, clock and the climb inside it. Pure: the same words and seed give the same tower. */
export function towerPlan(words: string, seed = 1, o: { R?: number } = {}) {
  const w = String(words || "").toLowerCase(), giant = /giant|huge|great|enormous|tall|massive|jätte|enorm|hög/.test(w), R = o.R ?? (giant ? 28 : 24), levels = giant ? 6 : 5, clock = /clock|klock/.test(w), mat = towerMat(w);
  const lv = Array.from({ length: levels }, (_, k) => (k + 1) * TOWER_FLOOR_H), topY = lv[lv.length - 1], gw = 5, edge = R - gw, a0 = ((seed % 628) / 100) || 0.3;
  /* one spiral of gear platforms up the shaft, 2 m a step, from the ground to floor 4; at floors 2 and 4 a bridge runs from its gear to the gallery */
  const gears: { x: number; z: number; y: number; r: number; spin?: number }[] = [], bridges: { a: [number, number]; b: [number, number]; y: number; w?: number }[] = [];
  const upTo = lv[Math.min(3, levels - 2)], steps = Math.round(upTo / 2); let a = a0;
  for (let i = 1; i <= steps; i++) { a += 0.62; const y = i * 2; gears.push({ x: r1(Math.cos(a) * 9), z: r1(Math.sin(a) * 9), y, r: 2.6, ...(i % 3 === 2 && !lv.includes(y) ? { spin: 0.45 } : {}) });
    if (lv.includes(y)) bridges.push({ a: [r1(Math.cos(a) * 11.4), r1(Math.sin(a) * 11.4)], b: [r1(Math.cos(a) * (edge + 0.6)), r1(Math.sin(a) * (edge + 0.6))], y, w: 2.6 }); }
  /* bridges across the shaft on the top floors (no gears up there) */
  for (const k of [levels - 2, levels - 1]) { if (lv[k] <= upTo) continue; const ac = a0 + k * 1.1; bridges.push({ a: [r1(Math.cos(ac) * (edge + 0.6)), r1(Math.sin(ac) * (edge + 0.6))], b: [r1(-Math.cos(ac) * (edge + 0.6)), r1(-Math.sin(ac) * (edge + 0.6))], y: lv[k], w: 3 }); }
  /* steam vents: one on the ground floor and one on each floor up to the second from the top, on a small plate by the gallery, throwing the hero up past the gallery above */
  const vents: { x: number; z: number; y0: number; y1: number }[] = [];
  for (let k = 0; k < levels - 1; k++) { const av = a0 + 3.4 + k * 1.9, rv = edge - 2.4, x = r1(Math.cos(av) * rv), z = r1(Math.sin(av) * rv), y0 = k === 0 ? 0 : lv[k - 1]; if (k > 0) gears.push({ x, z, y: y0, r: 2.2 }); vents.push({ x, z, y0, y1: lv[k] }); }
  return { R, levels, topY, clock, mat, gears: gears.slice(0, 24), bridges: bridges.slice(0, 16), vents: vents.slice(0, 12), giant };
}

export function towerStage(spec: GameSpec, words: string, seed: number, o: { R?: number } = {}): StageResult {
  const all = `${words} ${spec.place ?? ""}`, T = towerPlan(all, seed >>> 0 || 1, o), boss = /\bboss|villain|captain|king|queen|tyrant|chef|boss\w*/i.test(all);
  const zones = [{ id: "ground", name: T.clock ? "the clock tower floor" : "the tower floor", x: 0, z: 0, r: 10 },
    ...Array.from({ length: T.levels }, (_, k) => ({ id: `floor-${k + 1}`, name: k === T.levels - 1 ? (T.clock ? "the clock room" : "the top floor") : `floor ${k + 1}`, x: 0, z: r1(-(T.R - 2.5)), r: 6 }))];
  /* STAGE-D: the top floor is a whole floor (the clock room, the boss's hall): a deck over the middle of the shaft, a ring short of the galleries
     so the last lift and the last vent come up through the gap, joined to the galleries by three short bridges away from both */
  const deckR = Math.max(8, T.R - 10), topLift = 0.6 + (T.levels - 1) * 2.1, ventA = (k: number) => ((seed >>> 0) % 628) / 100 + 3.4 + k * 1.9;
  const clearOf = (a: number) => [topLift, ventA(T.levels - 2)].every((b) => { let d = Math.abs(a - b) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; return d > 0.45; });
  const deckBridges: { a: [number, number]; b: [number, number]; y: number; w: number }[] = [];
  for (let i = 0, a = topLift + 1.05; deckBridges.length < 3 && i < 24; i++, a += 0.7) if (clearOf(a)) { if (deckBridges.some((q) => Math.abs(Math.atan2(q.a[1], q.a[0]) - Math.atan2(Math.sin(a), Math.cos(a))) < 1.2)) continue; deckBridges.push({ a: [r1(Math.cos(a) * (deckR - 0.6)), r1(Math.sin(a) * (deckR - 0.6))], b: [r1(Math.cos(a) * (T.R - 4.4)), r1(Math.sin(a) * (T.R - 4.4))], y: T.topY, w: 2.6 }); }
  const bossName = (() => { const m = all.match(/\b([a-z][a-z-]{2,}\s)?(boss|captain|king|queen|tyrant|villain|warlord|overlord)\b/i); if (!m) return "the tower's master"; const head = (m[1] || "").trim(); return `the ${head ? head + " " : ""}${m[2].toLowerCase() === "boss" && head ? "boss" : m[2].toLowerCase()}`; })();
  const foes = boss ? [{ id: "tower-boss", name: bossName.replace(/^the /, "The "), kind: "boss" as const, count: 1, x: 0, z: 0, r: 2, hp: 480, damage: 14, height: 2.6, floor: T.topY, fixed: true }] : [];
  const provides = ["tower", "inside the tower", T.clock ? "clock tower" : "", T.clock ? "clock" : "", T.clock ? "clock face" : "", "floors", "galleries", "bridges", "brass bridges", "bridges between the floors", "gear platforms", "rotating gear platforms", "gears", "platforms", "lifts", "steam vents", "vents", "climb", "climbing", T.mat, T.mat === "brass" ? "steampunk" : "", boss ? "boss at the top" : "the top"].filter(Boolean);
  return {
    stage: "tower",
    spawn: { x: 0, z: 0, yaw: 0 },
    provides,
    parts: {
      size: 160,
      kit: null,
      water: null, structures: [], props: [], landmarks: [], paths: [],
      vegetation: [],
      gameplay: { mode: "climb", objectives: [] },
      script: { void: false, sea: null, base: 0, ground: 0, masses: [], ops: [], water: [], links: [], settle: [], forms: [], marks: [], sights: [], zones, spawn: { x: 0, z: 0 }, look: towerLook(T.mat) /* LF6: the floor is the tower's own, never the planner's street (live: grey asphalt with road stripes inside a brass clock tower) */,
        hollow: { x: 0, z: 0, r: T.R, kind: "tower", mat: T.mat, levels: T.levels, clock: T.clock, bridges: [...T.bridges.filter((b) => b.y !== T.topY), ...deckBridges], gears: T.gears, vents: T.vents, deck: { r: deckR, y: T.topY } } },
      frame: { kind: "interior", edge: "none" },
      stage: { floors: T.levels, top: T.topY, R: T.R, deck: deckR, goal: { y: T.topY, boss, name: boss ? bossName : "the top floor" }, fogDensity: 0.002 },
      ...(foes.length ? { foes } : {}),
    },
  };
}

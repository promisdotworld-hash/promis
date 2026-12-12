/* Front K5: kit 5, the survivors-like horde (docs/loop/market.md section 6).
 *
 * Survive the waves: an arena cut from the start of the land (cleared of plants, bounded softly, a few blocks to weave round), hundreds of foes
 * that walk a flow field toward the hero and keep apart, weapons that fire on their own, XP gems with a magnet, a level-up every half minute
 * or so early with three choices, evolutions, a boss at 10:00 and dawn at 15:00, coins that buy small permanent boosts. The foes, their names
 * and the look come from the place (zombies in a city, slimes in a cave, rust drones in a sci-fi place, bones in a graveyard). The run itself
 * is engine/src/99993a-horde.js (pkHordeSim headless, pkHordeWorld in a world). Original content only: references are for feel, never for
 * names, weapons or foes. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";

export type HordePlace = "city" | "cave" | "scifi" | "grave" | "forest" | "desert" | "snow" | "candy";
export interface HordeBlock { x: number; z: number; r: number; h?: number; shape: "rock" | "crate" }
export interface Horde {
  place: HordePlace; name: string; seed: number; R: number; blocks: HordeBlock[]; difficulty: "easy" | "normal" | "hard";
  boss: number; dawn: number; start: "lash" | "orbit" | "seeker" | "pulse" | "spark";
  /** what the foes are called (plural), the boss's name, and the foe kinds' names: runner, brute, spitter, burster, boss */ foeWord: string; bossName: string; foeNames: string[];
  look: { foes: string[]; foeShape: "walker" | "blob" | "bot"; block: string; edge: string };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const PLACES: Record<HordePlace, { re: RegExp; foeWord: string; bossName: string; names: string[]; foes: string[]; shape: Horde["look"]["foeShape"]; block: string; edge: string; blockShape: HordeBlock["shape"] }> = {
  city: { re: /\b(city|street|neon|urban|town|downtown|cyber)\b|stad|neonstad/, foeWord: "shamblers", bossName: "the Hollow Mayor", names: ["shambler", "bloater", "spitter", "popper", "the Hollow Mayor"], foes: ["#7fa36a", "#5e7d52", "#9bc46d", "#c9a14a", "#3f5f3a"], shape: "walker", block: "#5a6070", edge: "#ff5ad1", blockShape: "crate" },
  cave: { re: /\b(cave|cavern|crystal|mine|underground|grotto)\b|grotta|gruva|kristall/, foeWord: "slimes", bossName: "the Gloam Heart", names: ["skitter slime", "boulder slime", "spit slime", "pop slime", "the Gloam Heart"], foes: ["#6fe0c9", "#4aa6b8", "#9b7cf0", "#f0a24a", "#3b3f8f"], shape: "blob", block: "#6b6a7a", edge: "#7ad8ff", blockShape: "rock" },
  scifi: { re: /\b(sci-?fi|space|station|alien|planet|robot|drone|mars|moon|colony)\b|rymd|planet|robot/, foeWord: "drones", bossName: "the Rust Warden", names: ["dart drone", "hull drone", "needle drone", "spark drone", "the Rust Warden"], foes: ["#c9d2dc", "#8a96a3", "#7ad8ff", "#ffb14a", "#a34a3a"], shape: "bot", block: "#8a929e", edge: "#66e0ff", blockShape: "crate" },
  grave: { re: /\b(grave|graveyard|cemetery|crypt|haunted|undead|bones?|skeletons?)\b|kyrkog|grav|spök/, foeWord: "bones", bossName: "the Lantern Saint", names: ["rattler", "ossuary brute", "hex spitter", "grave popper", "the Lantern Saint"], foes: ["#e6e0cf", "#b7ad93", "#9be2a4", "#f0c060", "#5a4a6a"], shape: "walker", block: "#6a6670", edge: "#c8a0ff", blockShape: "rock" },
  forest: { re: /\b(forest|woods|jungle|grove|swamp|marsh)\b|skog|djungel|träsk/, foeWord: "thornlings", bossName: "the Bramble King", names: ["thornling", "barkback", "seed spitter", "pod popper", "the Bramble King"], foes: ["#7fb45a", "#6a5232", "#c4d65a", "#e08a3a", "#3e5a2a"], shape: "walker", block: "#5d5a4a", edge: "#b6ff7a", blockShape: "rock" },
  desert: { re: /\b(desert|dune|sand|canyon|wasteland)\b|öken|kanjon/, foeWord: "dune crawlers", bossName: "the Sunken Maw", names: ["dune crawler", "sand hulk", "grit spitter", "dust popper", "the Sunken Maw"], foes: ["#d9b77a", "#a8854e", "#e6d08a", "#f07a3a", "#7a4a2a"], shape: "walker", block: "#b0895a", edge: "#ffd27a", blockShape: "rock" },
  snow: { re: /\b(snow|ice|frozen|winter|tundra|arctic)\b|snö|frusen|vinter/, foeWord: "frostlings", bossName: "the White Hunger", names: ["frostling", "ice hulk", "sleet spitter", "frost popper", "the White Hunger"], foes: ["#cfe8ff", "#9fc2e0", "#e8f4ff", "#7ad0ff", "#5a7aa0"], shape: "walker", block: "#a8b8c8", edge: "#bfe8ff", blockShape: "rock" },
  candy: { re: /\b(candy|sweet|sugar|gingerbread|cake)\b|godis|pepparkak/, foeWord: "gummies", bossName: "the Sour Queen", names: ["gummy", "fudge brute", "sprinkle spitter", "fizz popper", "the Sour Queen"], foes: ["#ff8ac8", "#a8643a", "#ffd24a", "#7af0c8", "#c83a7a"], shape: "blob", block: "#f0c6a0", edge: "#ff8ad8", blockShape: "crate" },
};
/** The place a horde happens in, from the words (a plain field is a forest's edge). */
export function hordePlace(words: string): HordePlace {
  const w = words.toLowerCase(); for (const k of ["candy", "grave", "scifi", "cave", "snow", "desert", "city", "forest"] as HordePlace[]) if (PLACES[k].re.test(w)) return k; return "forest";
}
export const hordeDifficulty = (words: string): Horde["difficulty"] => /\b(easy|relaxed|chill|gentle)\b|lätt|enkel/i.test(words) ? "easy" : /\b(hard|brutal|nightmare|insane)\b|svår|brutal/i.test(words) ? "hard" : "normal";

/** Lays out the horde for the words around the world's start: the arena's radius by the open ground there, blocks on clear ground away from
    the start (so nothing spawns on the hero), the world's plants cleared inside the arena, the world's own foes and their camps taken out
    (the horde is the fight). Returns the plan and the cleared blueprint. */
export function makeHorde(bp: Blueprint, words: string, seed = hash(words)): { horde: Horde; bp: Blueprint } {
  const place = hordePlace(words), P = PLACES[place], sp = bp.spawn ?? { x: 0, z: 0 }, half = (bp.size || 200) / 2;
  const R = Math.max(30, Math.min(55, half - Math.max(Math.abs(sp.x), Math.abs(sp.z)) - 8));
  const rnd = (k: number) => hash(`${seed}:${k}`) / 4294967296, blocks: HordeBlock[] = [];
  for (let k = 0, tries = 0; blocks.length < 9 && tries < 600; tries++, k++) {
    const a = rnd(k) * Math.PI * 2, d = 10 + rnd(k + 77) * (R - 13), x = Math.round((sp.x + Math.cos(a) * d) * 10) / 10, z = Math.round((sp.z + Math.sin(a) * d) * 10) / 10, r = 1.4 + Math.round(rnd(k + 5) * 12) / 10;
    if (blocks.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r + 2.5)) continue; blocks.push({ x, z, r, h: 1.6 + Math.round(rnd(k + 9) * 14) / 10, shape: P.blockShape }); }
  /* the arena is clear: no plants inside it, no buildings on the floor, no other foes */
  const inside = (x: number, z: number, pad = 0) => Math.hypot(x - sp.x, z - sp.z) < R + pad;
  const vegetation = (bp.vegetation || []).map((v) => ({ ...v, spots: ((v as { spots?: number[][] }).spots || []).filter((p) => !inside(p[0], p[1], 2)) })) as Blueprint["vegetation"];
  const structures = (bp.structures || []).filter((q) => !inside(q.x, q.z, 3));
  const props = (bp.props || []).filter((q) => !inside(q.x, q.z, 1));
  const life = bp.life ? { ...bp.life, foes: [] } : bp.life;
  const name = /zomb/i.test(words) ? "The zombie night" : /slime/i.test(words) ? "The slime tide" : `Hold the ${place === "scifi" ? "outpost" : place === "grave" ? "graveyard" : place === "cave" ? "cave" : place === "candy" ? "sweet field" : place === "city" ? "streets" : "clearing"}`;
  const zombie = /zomb/i.test(words), foeWord = zombie ? "zombies" : P.foeWord, names = zombie ? ["zombie", "brute", "spitter", "bloater", P.bossName] : P.names;
  const horde: Horde = { place, name, seed, R, blocks, difficulty: hordeDifficulty(words), boss: 600, dawn: 900, start: "lash", foeWord, bossName: P.bossName, foeNames: names,
    look: { foes: zombie ? PLACES.city.foes : P.foes, foeShape: zombie ? "walker" : P.shape, block: P.block, edge: P.edge } };
  return { horde, bp: { ...bp, vegetation, structures, props, life } as Blueprint };
}

export const HORDE: Omit<Kit, "id"> & { id: "horde" } = {
  id: "horde", n: 5, name: "Survivors-like horde",
  needs: ["an arena cut from the land", "hundreds of foes on a flow field", "weapons that fire on their own", "XP, level-ups and evolutions", "waves, a boss and dawn", "coins and permanent boosts"],
  space: "arena",
  controller: { feel: "horde", camera: "high-follow" },
  hud: ["run clock", "kills", "level and XP", "health", "level-up cards", "end screen and boosts"],
  feel: [
    { id: "survive", says: "an average player survives the first 3 minutes and dies before 15 more often than not", test: "tests/k5-sim.test.ts" },
    { id: "levels", says: "a level-up every 30 to 60 s in the first 5 minutes", test: "tests/k5-sim.test.ts" },
    { id: "budget", says: "300 foes and their shots within the frame budget", test: "tests/k5-sim.test.ts" },
    { id: "world", says: "the horde runs in a real world with instanced foes", test: "tests/k5-world.test.ts" },
  ],
  words: /\b(survive the (?:waves|night|horde|hordes)|survive the \w+ night|zombie night|hold out against|endless (?:waves|hordes)|hordes? of|horde|survivors?-like|bullet heaven|wave survival)\b|överlev|horder|zombienatt/i,
  apply(bp, words) { const r = makeHorde(bp, words); return { ...r.bp, kit: "horde", horde: r.horde } as Blueprint; },
};

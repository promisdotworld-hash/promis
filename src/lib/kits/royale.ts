/* Front K9: kit 9, the mini battle royale with build fights (docs/loop/market.md section 6).
 *
 * Drop in from the sky, loot, build, survive the closing storm, be the last one standing. A compact field cut from the world's land around the
 * start (an island when the words ask for one: the genre is played on one), 6 to 10 named places found on the land's walkable ground through
 * the relation solver's field, loot spots by tier (rich ones at the named places, poor ones between), things to hit for building material
 * (the world's own trees and rocks inside the field), a storm schedule, and 12 fighters: the players present, bots for the rest.
 * The match itself is engine/src/99990r-royale.js (pkRoyaleSim headless, pkRoyaleNet for a shared world, pkRoyaleWorld in a world).
 * Original content only: references are for feel, never for names, weapons, vehicles, skins or places. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";
import { namedPlaces } from "@/lib/visual/coherence";

export type RoyaleTheme = "toy" | "neon" | "jungle" | "snow" | "desert" | "candy" | "scifi" | "plain";
export interface RoyalePoi { name: string; x: number; z: number; r: number }
export interface RoyaleLoot { x: number; z: number; tier: 0 | 1 }
export interface RoyaleProp { x: number; z: number; kind: "tree" | "rock" | "crate" }
export interface Royale {
  theme: RoyaleTheme; name: string; seed: number; R: number; players: number; difficulty: "easy" | "normal" | "hard";
  pois: RoyalePoi[]; loot: RoyaleLoot[]; props: RoyaleProp[];
  /** the storm: each phase waits, then shrinks to its radius (a share of R) over its time, and hurts this much a second outside */
  storm: { wait: number; shrink: number; r: number; dmg: number }[];
  look: { ground: string; build: string; storm: string; accent: string };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rnd = (seed: number, k: number) => hash(`${seed}:${k}`) / 4294967296;
const THEMES: Record<RoyaleTheme, { re: RegExp; names: string[]; look: Royale["look"] }> = {
  toy: { re: /\b(toy|toys|plastic|lego|blocks?|playroom)\b|leksak/, names: ["Block Fort", "Marble Ridge", "Crayon Yard", "Spinning Top Hill", "Rubber Duck Pond", "Kite Field", "Domino Row", "Puzzle Plaza", "Teddy Hollow", "Robot Workshop"], look: { ground: "#7cc66a", build: "#ffd34a", storm: "#a050ff", accent: "#ff5a5a" } },
  neon: { re: /\b(neon|cyber|city|street|urban|downtown)\b|neonstad|stad/, names: ["Glow Market", "Circuit Square", "Rooftop Row", "Arcade Alley", "Signal Tower", "Rain Plaza", "Metro Yard", "Hologram Park", "Neon Docks", "Server Block"], look: { ground: "#2a2f3c", build: "#5ad8ff", storm: "#ff3ad0", accent: "#ffd84a" } },
  jungle: { re: /\b(jungle|rainforest|tropical|island)\b|djungel/, names: ["Vine Temple", "Parrot Point", "Waterfall Basin", "Banyan Camp", "Lagoon Huts", "Old Lookout", "Fern Gully", "Stone Steps", "Canopy Bridge", "Turtle Beach"], look: { ground: "#4f9a4a", build: "#c79a5a", storm: "#7a50ff", accent: "#ffb43a" } },
  snow: { re: /\b(snow|ice|frozen|winter|arctic)\b|snö|frusen|vinter/, names: ["Frost Lodge", "Glacier Gate", "Pine Hollow", "Ice Cave", "Sled Hill", "Aurora Peak", "Cabin Row", "Frozen Lake", "Yeti Ridge", "Snowman Square"], look: { ground: "#e6f0f8", build: "#7ac0ff", storm: "#8a5aff", accent: "#ff6a6a" } },
  desert: { re: /\b(desert|dune|sand|canyon|mesa)\b|öken|kanjon/, names: ["Sun Bazaar", "Dune Camp", "Red Mesa", "Oasis Wells", "Bone Canyon", "Old Mine", "Cactus Flats", "Dust Station", "Scorpion Pass", "Mirage Ruins"], look: { ground: "#d9b77a", build: "#c86a3a", storm: "#9a50e0", accent: "#4ad0ff" } },
  candy: { re: /\b(candy|sweet|sugar|gingerbread|cake)\b|godis|pepparkak/, names: ["Gumdrop Gardens", "Fudge Falls", "Lollipop Lane", "Cocoa Castle", "Sprinkle Square", "Jelly Pier", "Taffy Towers", "Cookie Crossing", "Marshmallow Hill", "Licorice Loop"], look: { ground: "#ffc8e0", build: "#ff8ac8", storm: "#7a3aff", accent: "#7af0c8" } },
  scifi: { re: /\b(sci-?fi|space|station|alien|planet|moon|mars|colony)\b|rymd|planet/, names: ["Dock Seven", "Reactor Ring", "Hydro Domes", "Comms Spire", "Crater Labs", "Cargo Bay", "Rover Depot", "Solar Fields", "Habitat Row", "Launch Pad"], look: { ground: "#b46a4a", build: "#9fd8ff", storm: "#ff4ad0", accent: "#ffe04a" } },
  plain: { re: /$^/, names: ["Old Mill", "Hilltop Fort", "Lake Shacks", "Windy Farm", "River Bend", "Stone Circle", "Market Cross", "Lighthouse Point", "Pine Ridge", "Quarry"], look: { ground: "#6aa85a", build: "#d0a060", storm: "#8050ff", accent: "#ffcf4a" } },
};
/** The theme from the words; a plain field when none fits. */
export function royaleTheme(words: string): RoyaleTheme { const w = words.toLowerCase(); for (const k of ["toy", "candy", "scifi", "snow", "desert", "neon", "jungle"] as RoyaleTheme[]) if (THEMES[k].re.test(w)) return k; return "plain"; }
/** How many fight: a number in the words (12 by default), 4 to 16. */
export function royalePlayers(words: string): number { const m = words.match(/\b(\d{1,2})\s*(?:-?\s*(?:player|players|spelare|fighters|people))?\b/i); const n = m ? +m[1] : 12; return Math.max(4, Math.min(16, Number.isFinite(n) && n >= 4 ? n : 12)); }
export const royaleDifficulty = (words: string): Royale["difficulty"] => /\b(easy|relaxed|chill|casual)\b|lätt|enkel/i.test(words) ? "easy" : /\b(hard|brutal|sweaty|pro|insane)\b|svår/i.test(words) ? "hard" : "normal";

/** The storm schedule: five closes from the whole field down to nothing, about nine minutes in all (a match of 12 ends in 8 to 12). */
export const ROYALE_STORM: Royale["storm"] = [
  { wait: 90, shrink: 60, r: 0.62, dmg: 1 }, { wait: 70, shrink: 50, r: 0.36, dmg: 2 }, { wait: 60, shrink: 45, r: 0.18, dmg: 4 }, { wait: 45, shrink: 40, r: 0.07, dmg: 7 }, { wait: 30, shrink: 40, r: 0, dmg: 12 },
];

/** Lays the match out on the world around its start: the field's radius by the open walkable ground, 6 to 10 named places spread over the
    walkable ground (the land's own named places first, then the farthest walkable points from those already chosen), rich loot at the named
    places and poor loot between, the world's trees and rocks inside the field to hit for material, the world's own foes taken out. */
export function makeRoyale(bp: Blueprint, words: string, seed = hash(words)): { royale: Royale; bp: Blueprint } {
  const theme = royaleTheme(words), T = THEMES[theme], sp = bp.spawn ?? { x: 0, z: 0 }, half = (bp.size || 200) / 2;
  const R = Math.max(45, Math.min(140, half - 12));
  const inside = (x: number, z: number, pad = 0) => Math.hypot(x - sp.x, z - sp.z) < R - pad;
  /* walkable ground from the relation solver's field (falls back to a ring of points when the world has no script) */
  const s = scriptOf(bp), walkPts: [number, number][] = [];
  if (s && !s.rooms?.length) { const F = fieldOf(s); for (let j = 0; j < F.n; j++) for (let i = 0; i < F.n; i++) { const k = j * F.n + i; if (!F.walk[k]) continue; const x = -F.half + (i + 0.5) * F.c, z = -F.half + (j + 0.5) * F.c; if (inside(x, z, 6)) walkPts.push([x, z]); } }
  if (walkPts.length < 30) for (let k = 0; k < 400; k++) { const a = rnd(seed, k) * Math.PI * 2, d = Math.sqrt(rnd(seed, k + 999)) * (R - 8); walkPts.push([sp.x + Math.cos(a) * d, sp.z + Math.sin(a) * d]); }
  const want = Math.max(6, Math.min(10, Math.round(R / 14))), pois: RoyalePoi[] = [], used = new Set<string>();
  const nameNext = (prefer?: string) => { if (prefer && !used.has(prefer)) { used.add(prefer); return prefer; } for (const n of T.names) if (!used.has(n)) { used.add(n); return n; } const n = `Spot ${used.size + 1}`; used.add(n); return n; };
  for (const p of namedPlaces(bp)) { if (pois.length >= Math.ceil(want / 2)) break; if (!inside(p.x, p.z, 10)) continue; if (pois.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 26)) continue; const near = walkPts.reduce((b, c) => (Math.hypot(c[0] - p.x, c[1] - p.z) < Math.hypot(b[0] - p.x, b[1] - p.z) ? c : b), walkPts[0]); pois.push({ name: nameNext(p.name.replace(/^the\s+/i, "").replace(/^\w/, (c) => c.toUpperCase())), x: Math.round(near[0]), z: Math.round(near[1]), r: 9 }); }
  /* farthest-point sampling over the walkable ground: places spread across the field, none on the start */
  for (let guard = 0; pois.length < want && guard < want * 3; guard++) {
    let best: [number, number] | null = null, bd = -1;
    for (let k = 0; k < walkPts.length; k += Math.max(1, Math.floor(walkPts.length / 900))) { const [x, z] = walkPts[k]; if (Math.hypot(x - sp.x, z - sp.z) < 14) continue; const d = pois.length ? Math.min(...pois.map((q) => Math.hypot(q.x - x, q.z - z))) : Math.hypot(x - sp.x, z - sp.z) + rnd(seed, k) * 10; if (d > bd) { bd = d; best = [x, z]; } }
    if (!best || (pois.length && bd < 18)) break; pois.push({ name: nameNext(), x: Math.round(best[0]), z: Math.round(best[1]), r: 9 }); }
  /* loot: 3 to 5 rich spots at each named place, poor spots scattered between */
  const loot: RoyaleLoot[] = [];
  pois.forEach((p, i) => { const n = 3 + Math.floor(rnd(seed, 300 + i) * 3); for (let k = 0; k < n; k++) { const a = rnd(seed, 400 + i * 10 + k) * Math.PI * 2, d = 2 + rnd(seed, 500 + i * 10 + k) * (p.r - 2); loot.push({ x: Math.round((p.x + Math.cos(a) * d) * 10) / 10, z: Math.round((p.z + Math.sin(a) * d) * 10) / 10, tier: 1 }); } });
  for (let k = 0, n = 0; n < 14 && k < 300; k++) { const q = walkPts[Math.floor(rnd(seed, 700 + k) * walkPts.length)]; if (!q || pois.some((p) => Math.hypot(p.x - q[0], p.z - q[1]) < p.r + 6) || loot.some((l) => Math.hypot(l.x - q[0], l.z - q[1]) < 10)) continue; loot.push({ x: Math.round(q[0] * 10) / 10, z: Math.round(q[1] * 10) / 10, tier: 0 }); n++; }
  /* things to hit for material: the world's trees and rocks inside the field, and crates at the named places */
  const props: RoyaleProp[] = [];
  for (const v of bp.vegetation || []) for (const p of ((v as { spots?: number[][] }).spots || [])) { if (props.length >= 90) break; if (inside(p[0], p[1], 4)) props.push({ x: p[0], z: p[1], kind: "tree" }); }
  for (const q of bp.props || []) { if (props.length >= 120) break; if (inside(q.x, q.z, 4)) props.push({ x: q.x, z: q.z, kind: "rock" }); }
  pois.forEach((p, i) => { for (let k = 0; k < 2; k++) { const a = rnd(seed, 900 + i * 3 + k) * Math.PI * 2; props.push({ x: Math.round(p.x + Math.cos(a) * (p.r + 2)), z: Math.round(p.z + Math.sin(a) * (p.r + 2)), kind: "crate" }); } });
  const life = bp.life ? { ...bp.life, foes: [] } : bp.life;
  const name = theme === "toy" ? "Toy Island Showdown" : theme === "neon" ? "Last Light in the Neon City" : theme === "candy" ? "Sugar Rush Royale" : theme === "snow" ? "Whiteout Royale" : theme === "desert" ? "Dust Storm Royale" : theme === "scifi" ? "Orbit Drop" : theme === "jungle" ? "Jungle Drop" : "Last One Standing";
  const royale: Royale = { theme, name, seed, R, players: royalePlayers(words), difficulty: royaleDifficulty(words), pois, loot, props, storm: ROYALE_STORM, look: T.look };
  return { royale, bp: { ...bp, life } as Blueprint };
}

export const ROYALE_WORDS = /\b(battle ?royale|last (?:one|man|player|team|woman) standing|closing storm|storm (?:closes|closing|circle)|shrinking (?:circle|zone|storm|ring)|drop in and loot|build fights?)\b|battle ?royale|sista (?:överlevande|man kvar|spelare)|krympande (?:storm|zon|cirkel)/i;

export const ROYALE: Omit<Kit, "id"> & { id: "royale" } = {
  id: "royale", n: 9, name: "Mini battle royale",
  needs: ["a compact field with named places", "the drop from the sky", "loot by rarity", "quick building from gathered material", "a closing storm", "bots that loot, rotate, fight and build", "shared play for real players"],
  space: "arena",
  controller: { feel: "royale", camera: "over-shoulder" },
  hud: ["players left", "storm timer", "health and shield", "five-slot bar", "material", "minimap with the storm", "placement and victory"],
  feel: [
    { id: "storm", says: "the circle shrinks on schedule", test: "tests/k9-sim.test.ts" },
    { id: "loot", says: "loot rarity spread matches the table", test: "tests/k9-sim.test.ts" },
    { id: "build", says: "a build piece snaps in under 100 ms", test: "tests/k9-sim.test.ts" },
    { id: "match", says: "a match with 11 bots ends with one winner within 15 minutes", test: "tests/k9-sim.test.ts" },
    { id: "budget", says: "12 fighters within the frame budget", test: "tests/k9-sim.test.ts" },
    { id: "world", says: "the match runs in a real world and is shared with a second player", test: "tests/k9-world.test.ts" },
  ],
  words: ROYALE_WORDS,
  apply(bp, words) { const r = makeRoyale(bp, words); return { ...r.bp, kit: "royale", royale: r.royale } as Blueprint; },
};

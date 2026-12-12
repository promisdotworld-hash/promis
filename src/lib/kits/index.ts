/* Front K, round 1: game kits.
 *
 * A kit is a real kind of game, not a camera on the one open world: what systems it needs, how its space is made, how the hero moves in it,
 * what the screen shows, and the feel checks that prove it plays well. The world's brief names the kit (front AI's understand step sets
 * `kit`); until then the game plan's `kit`, then the words. Kits so far:
 *   kart       kit 1, built by fixer 6 (engine/src/99998k-kart.js, play mode "drive" with a kart): a course, drift, items, rivals
 *   adventure  kit 2: an open-air adventure: climb with stamina where the land is meant to be climbed, a glider, things that burn, soak, blow
 *              and conduct, small puzzle rooms with a solver, something to find every 100 to 200 m
 * Original content only: references are for feel, never for names, characters, items, rooms, tracks or music. */
import type { Blueprint } from "@/lib/visual/blueprint";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";
import type { WorldScript as WS } from "@/lib/visual/worldscript";
import { evalScript } from "@/lib/visual/worldscript";
import { makeRoom, solve, type Mech, type Room } from "./rooms";
import { ARENA } from "./anime-arena"; /* front K3: kit 3, the anime arena fighter */
import { OBBY } from "./obby"; /* front K4: kit 4, the obby and 3D platformer */
import { HORDE } from "./horde"; /* front K5: kit 5, the survivors-like horde */
import { WESTERN } from "./western"; /* front K6: kit 6, the western open world */
import { FARM } from "./farm"; /* front K7: kit 7, the cozy farm */
import { ROYALE } from "./royale"; /* front K9: kit 9, the mini battle royale */
import { TOWERS } from "./towers"; /* front K8: kit 8, tower defence */
import { MOBA } from "./moba"; /* front K10: kit 10, the mini MOBA */
import { HORROR } from "./horror"; /* front K12: kit 12, co-op horror */
import { DUNGEON } from "./dungeon"; /* front K11: kit 11, the dungeon RPG / MMO-lite */
import { STEALTH, SOCCER, BUILDER, FLIGHT, SURVIVAL, PUZZLE, RHYTHM, FOOTRACE, FISHING } from "./newkits"; /* 12 Dec 2026: kits 13 to 21 */

import { FIGHT_SAID } from "@/lib/stage/spec";
export type KitId = "kart" | "adventure" | "anime-arena" | "obby" | "western" | "horde" | "farm" | "royale" | "towers" | "moba" | "horror" | "dungeon" | "stealth" | "soccer" | "builder" | "flight" | "survival" | "puzzle" | "rhythm" | "footrace" | "fishing";
export interface KitKey { key: string; does: string; code?: string; tap?: boolean; /** the word on its phone button */ label?: string }
export interface FeelCheck { id: string; says: string; test: string }
export interface Kit {
  id: KitId; n: number; name: string;
  /** the systems the kit needs (what the engine must have running) */ needs: string[];
  /** how its space is made */ space: "course" | "open" | "arena" | "rooms";
  /** the engine's controller settings for this kit */ controller: Record<string, unknown>;
  /** the parts of the screen it shows */ hud: string[];
  /** front UX: what its keys do, shown as a short strip when the world starts (tap: a button on touch screens) */ keys?: KitKey[];
  /** the feel checks, each run by a test */ feel: FeelCheck[];
  /** words that ask for it (English and Swedish), used only when no brief or plan names a kit */ words: RegExp;
  /** lays the kit into a planned world */ apply(bp: Blueprint, words: string): Blueprint;
}

const KART: Kit = { id: "kart", n: 1, name: "Kart racing", needs: ["kart physics", "track", "rivals", "items", "laps", "positions"], space: "course",
  controller: { mode: "drive", vehicle: "kart" }, hud: ["race panel", "minimap", "countdown"],
  feel: [{ id: "lap", says: "a lap completes", test: "tests/fix6-race.test.ts" }, { id: "air", says: "airtime over 0.3 s off a crest", test: "tests/fix6-kart.test.ts" }, { id: "drift", says: "drift boost fires in three tiers", test: "tests/fix6-kart.test.ts" }, { id: "hud", says: "one race panel", test: "tests/fix6-race.test.ts" }],
  words: /\bkart|go-?kart|racing game|race through|kartrace|kart ?race/i,
  apply: (bp) => ({ ...bp, kit: "kart" } as Blueprint) };

/* ---------- kit 2: the open-air adventure ---------- */
export interface Poi { kind: "viewpoint" | "camp" | "room" | "foes" | "peak"; name: string; x: number; z: number; y: number; r: number; room?: string }
export interface Adventure { climb: "cliffs"; wind: [number, number]; pois: Poi[]; rooms: Room[]; spacing: [number, number]; crags?: { x: number; z: number; r: number; h: number }[] }
const POI_NAMES: Record<Poi["kind"], string[]> = { viewpoint: ["the watch spire", "the high lookout", "the old beacon"], camp: ["a travellers' camp", "a quiet camp", "a hunters' fire"], room: ["a sealed door", "a stone hatch", "an old gate in the rock"], foes: ["a raiders' camp", "a nest of brutes"], peak: ["a glint on the peak", "a seed on the summit"] };
const ROOM_MECHS: Mech[] = ["plates", "beams", "burn", "chain", "platforms"];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** A seeded random per index: each (seed, k) is mixed on its own (32-bit integer hash), so neighbouring k give unrelated values. */
export const seedRand = (seed: number, salt: number) => (k: number) => { let h = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((k + salt) | 0, 0xc2b2ae35)) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/** Points of interest on the open land, every 100 to 200 m: the land is cut into cells of `spacing` metres and each cell gets the thing that
    fits its best walkable ground (the highest point is a viewpoint or a peak, low level ground by the start a camp, ground far from the start a
    foe camp, rock or rise a puzzle room's door), so any walkable point is within reach of one. Uses the relation solver's field (walk, height). */
export function placePois(bp: Blueprint, seed: number, spacing = 150): Poi[] {
  const s = scriptOf(bp); if (!s || s.rooms?.length) return [];
  const F = fieldOf(s), half = F.half, sp = bp.spawn ?? { x: 0, z: 0 }, out: Poi[] = [], R = seedRand(seed, 101);
  const cells = Math.max(1, Math.round((half * 2) / spacing)), step = (half * 2) / cells; let k = 0;
  for (let cj = 0; cj < cells; cj++) for (let ci = 0; ci < cells; ci++) {
    const x0 = -half + ci * step, z0 = -half + cj * step; let best: { x: number; z: number; h: number } | null = null, low: { x: number; z: number; h: number } | null = null, any = 0;
    for (let z = z0 + F.c / 2; z < z0 + step; z += F.c) for (let x = x0 + F.c / 2; x < x0 + step; x += F.c) { const q = F.at(x, z); if (!F.walk[q]) continue; any++; const h = F.h[q]; if (!best || h > best.h) best = { x, z, h }; if (F.level[q] && !F.way[q] && (!low || Math.hypot(x - sp.x, z - sp.z) < Math.hypot(low.x - sp.x, low.z - sp.z))) low = { x, z, h }; }
    if (!best || any < 6) continue;
    const far = Math.hypot(best.x - sp.x, best.z - sp.z), top = F.pct(best.h), pick: Poi["kind"] = top > 0.85 ? (k % 2 ? "peak" : "viewpoint") : far > spacing * 1.2 && k % 3 === 2 ? "foes" : k % 3 === 1 ? "room" : "camp";
    const at = pick === "camp" && low ? low : best, names = POI_NAMES[pick], name = names[Math.floor(R(k) * names.length)];
    out.push({ kind: pick, name, x: Math.round(at.x), z: Math.round(at.z), y: Math.round(at.h * 10) / 10, r: pick === "viewpoint" ? 5 : 4 }); k++; }
  if (!out.some((p) => p.kind === "viewpoint") && out.length) { const hi = out.reduce((a, b) => (b.y > a.y ? b : a)); hi.kind = "viewpoint"; hi.name = POI_NAMES.viewpoint[0]; hi.r = 5; }
  if (!out.some((p) => p.kind === "room") && out.length > 1) { const p = out.find((q) => q.kind === "camp") ?? out[1]; p.kind = "room"; p.name = POI_NAMES.room[0]; }
  /* a foe camp is never by the start: the start is for looking around (fixer 4's 44 m rule) */
  for (const p of out) if (p.kind === "foes" && Math.hypot(p.x - sp.x, p.z - sp.z) < 60) p.kind = "camp";
  return out;
}

/** POLISH-A: the foe camp gets its foes. Each "foes" point of interest becomes a pack in bp.life.foes (the world life runs them with 997-foes.js): a few melee
    fighters and one ranged, ringed round the flag, never nearer the start than the first-minute rule's 44 m (CAMP_SAFE_M). */
export function campFoes(pois: Poi[], spawn: { x: number; z: number }, seed = 1): NonNullable<NonNullable<Blueprint["life"]>["foes"]> {
  const out: NonNullable<NonNullable<Blueprint["life"]>["foes"]> = [];
  pois.filter((p) => p.kind === "foes").forEach((p, i) => {
    let x = p.x, z = p.z; const d = Math.hypot(x - spawn.x, z - spawn.z);
    if (d < 48) { const k = d > 0.01 ? 48 / d : 1; x = spawn.x + (x - spawn.x) * k + (d > 0.01 ? 0 : 48); z = spawn.z + (z - spawn.z) * k; }
    const n = 3 + ((seed + i) % 2);
    out.push({ id: `camp-${i}-melee`, name: `${p.name}: raiders`, kind: "melee", count: n, x: Math.round(x), z: Math.round(z), r: Math.max(4, p.r + 2), hp: 30, damage: 8, speed: 3.2, color: "#8a3b2e", height: 1.7 });
    out.push({ id: `camp-${i}-ranged`, name: `${p.name}: archer`, kind: "ranged", count: 1, x: Math.round(x), z: Math.round(z), r: Math.max(3, p.r), hp: 20, damage: 6, speed: 2.6, color: "#5b4a2e", height: 1.7 });
  });
  return out;
}

/** Rock crags to climb: a few steep-sided tables of rock (the world script's "plateau" with a 1.2 m edge), on clear level ground away from the
    buildings, plants and ways, the first 25 to 60 m from the start so the climb is found at once; a find waits on the top of each. Returns the
    crags laid (the script in bp.terrain.format.script gets the ops; nothing already placed is moved). */
export function addCrags(bp: Blueprint, seed: number, n = 3): { x: number; z: number; r: number; h: number }[] {
  const T = bp.terrain as unknown as { format?: { script?: WS } }, s0 = T.format?.script; if (!s0 || s0.rooms?.length || (s0 as { void?: boolean }).void) return [];
  const F = fieldOf(s0), sp = bp.spawn ?? { x: 0, z: 0 }, out: { x: number; z: number; r: number; h: number }[] = [], R = seedRand(seed, 7);
  const busy: [number, number, number][] = [...bp.structures.map((q) => [q.x, q.z, (q.size || 6) / 2 + 6] as [number, number, number]), ...bp.props.map((q) => [q.x, q.z, 3] as [number, number, number])];
  for (const v of bp.vegetation || []) for (const p of (v as { spots?: number[][] }).spots || []) busy.push([p[0], p[1], 2]);
  const clear = (x: number, z: number, r: number) => { for (let a = 0; a < 12; a++) for (const rr of [0, r * 0.5, r, r + 3]) { const px = x + Math.cos(a * 0.52) * rr, pz = z + Math.sin(a * 0.52) * rr, q = F.at(px, pz); if (!F.walk[q] || (needLevel && !F.level[q]) || F.way[q] || F.wet[q]) return false; } return !busy.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + r) && !out.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r + 20) && Math.hypot(x - sp.x, z - sp.z) > r + 12; };
  /* C15: open ground nobody settled is not levelled by a hamlet any more (fitLand), so a crag that finds no level spot may stand on walkable ground (it is a plateau of its own) */
  let needLevel = true;
  for (let k = 0, tries = 0; out.length < n && tries < 1200; tries++, k++) { if (tries === 600 && out.length < 2) needLevel = false; const first = out.length === 0, d = first ? 25 + R(k) * 35 : 40 + R(k) * (F.half * 0.8), a = R(k + 999) * Math.PI * 2, x = Math.round(sp.x + Math.cos(a) * d), z = Math.round(sp.z + Math.sin(a) * d), r = 6 + Math.round(R(k + 7) * 4);
    if (Math.abs(x) > F.half - 20 || Math.abs(z) > F.half - 20 || !clear(x, z, r)) continue; out.push({ x, z, r, h: 8 + Math.round(R(k + 3) * 5) }); }
  if (out.length) { const s = JSON.parse(JSON.stringify(s0)) as WS; for (const c of out) (s.ops as unknown as Record<string, unknown>[]).push({ op: "plateau", x: c.x, z: c.z, r: c.r, h: c.h, edge: 1.2 }); T.format = { ...T.format, script: s }; }
  return out;
}

const ADVENTURE: Kit = { id: "adventure", n: 2, name: "Open-air adventure", needs: ["climb with stamina", "glider", "elements", "puzzle rooms", "points of interest"], space: "open",
  controller: { profile: "adventurer", climb: "cliffs", glide: true, fireKey: "KeyQ" }, hud: ["stamina wheel", "found places"],
  feel: [{ id: "climb", says: "climb only where the land is meant to be climbed", test: "tests/k1-adventure.test.ts" }, { id: "glide", says: "glide covers about 3x the height", test: "tests/k1-adventure.test.ts" }, { id: "fire", says: "fire spreads to grass within a few seconds", test: "tests/k1-adventure.test.ts" }, { id: "poi", says: "a point of interest within 200 m of any walkable point", test: "tests/k1-adventure.test.ts" }, { id: "rooms", says: "every puzzle room is solved by the solver and by a scripted player", test: "tests/k1-rooms.test.ts" }],
  words: /\b(climb|glide|glider|shrines?|explore|adventure|open[- ]air|ruins to explore)\b|klättr|glidfly|helgedom|utforska|äventyr/i,
  apply(bp, words) {
    bp = { ...bp, terrain: { ...bp.terrain } } as Blueprint; const seed = hash(words), crags = addCrags(bp, seed), s = scriptOf(bp), pois = s && !s.rooms?.length ? placePois(bp, seed) : [];
    if (s && crags.length) { const ev = evalScript(s); crags.forEach((c, i) => pois.push({ kind: i === 0 ? "viewpoint" : "peak", name: i === 0 ? "the crag top" : POI_NAMES.peak[i % 2], x: c.x, z: c.z, y: Math.round(ev.height(c.x, c.z) * 10) / 10, r: Math.max(4, c.r - 1) })); }
    const rooms: Room[] = []; pois.filter((p) => p.kind === "room").forEach((p, i) => { const r = makeRoom(ROOM_MECHS[(seed + i) % ROOM_MECHS.length], seed + i * 7, `room-${i}`); if (r) { p.room = r.id; rooms.push(r); } });
    if (!rooms.length) { const r = makeRoom(ROOM_MECHS[seed % ROOM_MECHS.length], seed, "room-0"); if (r) rooms.push(r); }
    const wind: [number, number] = [Math.round(Math.cos(seed % 628 / 100) * 20) / 10, Math.round(Math.sin(seed % 628 / 100) * 20) / 10];
    const adventure: Adventure = { climb: "cliffs", wind, pois, rooms, spacing: [100, 200], crags };
    const camp = campFoes(pois, bp.spawn ?? { x: 0, z: 0 }, seed), L0 = (bp.life ?? {}) as NonNullable<Blueprint["life"]>;
    return { ...bp, kit: "adventure", adventure, ...(camp.length ? { life: { ...L0, foes: [...(L0.foes ?? []), ...camp] } } : {}) } as Blueprint;
  } };

export const KITS: Record<KitId, Kit> = { kart: KART, adventure: ADVENTURE, "anime-arena": ARENA, obby: OBBY as Kit, western: WESTERN as unknown as Kit, horde: HORDE as Kit, farm: FARM as unknown as Kit, royale: ROYALE as unknown as Kit, towers: TOWERS as unknown as Kit, moba: MOBA as unknown as Kit, horror: HORROR as unknown as Kit, dungeon: DUNGEON as unknown as Kit , stealth: STEALTH as unknown as Kit, soccer: SOCCER as unknown as Kit, builder: BUILDER as unknown as Kit, flight: FLIGHT as unknown as Kit, survival: SURVIVAL as unknown as Kit, puzzle: PUZZLE as unknown as Kit, rhythm: RHYTHM as unknown as Kit, footrace: FOOTRACE as unknown as Kit, fishing: FISHING as unknown as Kit };
/* front UX: each kit's keys, short. code is the KeyboardEvent.code a tap sends; tap marks the 3 to 5 main actions that get a button on touch screens */
export const KIT_KEYS: Record<KitId, KitKey[]> = {
  kart: [{ key: "W S", does: "drive, brake" }, { key: "A D", does: "steer" }, { key: "Space", does: "drift for a boost", code: "Space", tap: true }, { key: "E", does: "use item", code: "KeyE", tap: true }],
  adventure: [{ key: "Space", does: "jump, hold in the air to glide", code: "Space", tap: true }, { key: "Space at a wall", does: "climb" }, { key: "Q", does: "light a fire", code: "KeyQ", tap: true }, { key: "E", does: "open, use", code: "KeyE", tap: true }, { key: "M", does: "map (after a viewpoint)", code: "KeyM", tap: true }],
  "anime-arena": [{ key: "J", does: "light, K after it launches", code: "KeyJ", tap: true }, { key: "K", does: "heavy", code: "KeyK", tap: true }, { key: "Shift", does: "dash", code: "ShiftLeft", tap: true }, { key: "L", does: "energy shot", code: "KeyL" }, { key: "U", does: "beam, mash in a clash", code: "KeyU", tap: true }, { key: "E", does: "charge" }, { key: "O", does: "dodge", code: "KeyO", tap: true }, { key: "I", does: "parry" }, { key: "T", does: "ultimate" }, { key: "F", does: "fly" }],
  obby: [{ key: "W A S D", does: "run" }, { key: "Space", does: "jump, hold for higher", code: "Space", tap: true }, { key: "Space at a wall", does: "wall kick" }],
  western: [{ key: "H", does: "whistle for your horse", code: "KeyH", tap: true }, { key: "F", does: "shoot", code: "KeyF", tap: true }, { key: "R", does: "Steady Eye", code: "KeyR", tap: true }, { key: "B N", does: "brush, feed the horse" }, { key: "1 2 3", does: "choose" }, { key: "C", does: "rest at camp", code: "KeyC", tap: true }],
  horde: [{ key: "W A S D", does: "move, weapons fire by themselves" }, { key: "1 2 3", does: "pick an upgrade", code: "Digit1", tap: true }, { key: "R", does: "run again", code: "KeyR", tap: true }, { key: "V", does: "high camera", code: "KeyV", tap: true }],
  farm: [{ key: "F", does: "till, plant, water, harvest", code: "KeyF", tap: true }, { key: "1 to 4", does: "pick a seed" }, { key: "V", does: "sell at the box", code: "KeyV", tap: true }, { key: "B", does: "buy a seed at the shop", code: "KeyB" }, { key: "K", does: "feed, gather", code: "KeyK", tap: true }, { key: "G", does: "give a gift", code: "KeyG" }, { key: "X", does: "place a fence" }, { key: "Z", does: "sleep", code: "KeyZ" }],
  /* FEEL-B: the royale draws its own touch buttons (fire held, wall, ramp, floor, edit, slot, drop), so only heal is a tap here; Q is a ramp too (a pad's LT) */
  royale: [{ key: "F R", does: "fire, hold for more" }, { key: "B V C", does: "wall, ramp, floor" }, { key: "Q", does: "ramp" }, { key: "E", does: "edit the piece ahead" }, { key: "G", does: "gather" }, { key: "H", does: "heal", code: "KeyH", tap: true }, { key: "1 to 5", does: "pick a slot" }],
  towers: [{ key: "1 to 5", does: "build a tower", code: "Digit1", tap: true }, { key: "U", does: "upgrade", code: "KeyU", tap: true }, { key: "B N", does: "pick a branch" }, { key: "T", does: "aim mode" }, { key: "X", does: "sell" }, { key: "G", does: "call the next wave", code: "KeyG", tap: true }],
  moba: [{ key: "Click", does: "move" }, { key: "Q W E R", does: "abilities", code: "KeyQ", tap: true }, { key: "Ctrl + key", does: "learn" }, { key: "1 to 0", does: "buy in base" }, { key: "Tab", does: "scoreboard" }, { key: "[ ]", does: "switch target", code: "BracketRight" }],
  horror: [{ key: "E", does: "pick up, hand in", code: "KeyE", tap: true }, { key: "C", does: "hide", code: "KeyC", tap: true }, { key: "F", does: "flashlight", code: "KeyF", tap: true }, { key: "Q", does: "ping" }, { key: "G", does: "drop" }],
  dungeon: [{ key: "Tab", does: "target", code: "Tab", tap: true }, { key: "1 to 7", does: "abilities", code: "Digit1", tap: true }, { key: "F", does: "talk, take loot", code: "KeyF", tap: true }, { key: "G", does: "loot to bag" }, { key: "E", does: "enter the dungeon", code: "KeyE" }, { key: "Q", does: "drink" }, { key: "T", does: "talents" }], /* POLISH-C: all seven ability keys, Q and G are the dungeon's own (3 to 7 still fired the world's slots) */
  stealth: STEALTH.keys ?? [], soccer: SOCCER.keys ?? [], builder: BUILDER.keys ?? [], flight: FLIGHT.keys ?? [], survival: SURVIVAL.keys ?? [], puzzle: PUZZLE.keys ?? [], rhythm: RHYTHM.keys ?? [], footrace: FOOTRACE.keys ?? [], fishing: FISHING.keys ?? [],
};
for (const id of Object.keys(KITS) as KitId[]) if (!KITS[id].keys?.length) (KITS[id] as Kit).keys = KIT_KEYS[id];
/** The keys a kit shows, never empty for a registered kit. */
export const keysOf = (id: string | undefined | null): KitKey[] => (id && (KITS as Record<string, Kit>)[id]?.keys) || (id && (KIT_KEYS as Record<string, KitKey[]>)[id]) || [];
/* front K4: the brief (front AI's understand step) names the obby "platformer" */
const KIT_ALIAS: Record<string, KitId> = { "city-builder": "builder", strategy: "builder", "sports-soccer": "soccer", football: "soccer", sports: "soccer", "survival-crafting": "survival", crafting: "survival", infiltration: "stealth", "flight-course": "flight", "puzzle-rooms": "puzzle", "rhythm-music": "rhythm", "foot-race": "footrace", running: "footrace", "fishing-cozy": "fishing", platformer: "obby", survivors: "horde", "cozy-farm": "farm", "battle-royale": "royale", "tower-defence": "towers", "tower-defense": "towers", "co-op-horror": "horror", "dungeon-rpg": "dungeon", "mmo-lite": "dungeon", mmo: "dungeon", "dungeon-raid": "dungeon" }; /* front K11: the brief may name the dungeon kit "dungeon-rpg" or "mmo-lite" */ /* front K8: the brief names it "tower-defence" */ /* front K9: the brief names the royale "battle-royale" */ /* front K7: the brief names the farm "cozy-farm" */ /* front K5: the brief names the horde "survivors" */

/** The kit a world plays as: the brief's (front AI), then the game plan's, then plain words that ask for one; null for the plain world. */
export function pickKit(words: string, o: { brief?: { kit?: string } | null; plan?: { kit?: string } | null; /** DETEMPLATE: only a kit named by the model's reading; no word picks one */ wordsOff?: boolean } = {}): Kit | null {
  /* 12 Dec 2026, the owner: the anime arena fighter only when the words ask for a fight game; an anime adventure roams its world */
  const k = pickKit0(words, o); return k && k.id === "anime-arena" && words.trim() && !FIGHT_SAID.test(words) ? null : k;
}
function pickKit0(words: string, o: Parameters<typeof pickKit>[1] = {}): Kit | null {
  if (o.wordsOff) { const n0 = o.brief?.kit, n = n0 && KIT_ALIAS[n0] ? KIT_ALIAS[n0] : n0; return n && n in KITS ? KITS[n as KitId] : null; }
  const named0 = o.brief?.kit ?? o.plan?.kit, named = named0 && KIT_ALIAS[named0] ? KIT_ALIAS[named0] : named0; if (named && named in KITS && !(named === "farm" && !o.brief?.kit && !(FARM as unknown as { words: RegExp }).words.test(words))) return KITS[named as KitId]; /* LF9: a plan may name the farm; without a checked brief only farming words make it one (the brief is checked in understand) */
  const w = words.toLowerCase(); if (KART.words.test(w)) return KART; if (MOBA.words.test(w)) return MOBA as unknown as Kit; /* front K10: before the arena ("a 1v1 lane duel") and tower defence ("towers and minions") */ if (DUNGEON.words.test(w)) return DUNGEON as unknown as Kit; /* front K11: party-RPG words only ("dungeon raid", "tank and healer", "quest hub", "MMO", "dvärgräd"); a place noun alone ("a dungeon", "a cave", "en grotta") never picks it */ if (HORROR.words.test(w)) return HORROR as unknown as Kit; /* front K12: horror-game words only ("before it finds us", "escape the creature", "skräck"); a place noun alone ("a haunted graveyard", "spökhus") never picks it */ if (ARENA.words.test(w)) return ARENA; if (OBBY.words.test(w)) return OBBY as Kit; if (ROYALE.words.test(w)) return ROYALE as unknown as Kit; if (TOWERS.words.test(w)) return TOWERS as unknown as Kit; if (HORDE.words.test(w)) return HORDE as Kit; if (WESTERN.words.test(w)) return WESTERN as unknown as Kit; if (FARM.words.test(w)) return FARM as unknown as Kit; if (STEALTH.words.test(w)) return STEALTH as unknown as Kit; if (SOCCER.words.test(w)) return SOCCER as unknown as Kit; if (BUILDER.words.test(w)) return BUILDER as unknown as Kit; if (FLIGHT.words.test(w)) return FLIGHT as unknown as Kit; if (SURVIVAL.words.test(w)) return SURVIVAL as unknown as Kit; if (PUZZLE.words.test(w)) return PUZZLE as unknown as Kit; if (RHYTHM.words.test(w)) return RHYTHM as unknown as Kit; if (FOOTRACE.words.test(w)) return FOOTRACE as unknown as Kit; if (FISHING.words.test(w)) return FISHING as unknown as Kit; if (ADVENTURE.words.test(w)) return ADVENTURE; return null;
}
/** Lays the kit into a planned world (a no-op for the plain world and for a world that already has one). */
export function applyKit(bp: Blueprint, words: string, o: Parameters<typeof pickKit>[1] = {}): Blueprint {
  if ((bp as { kit?: string }).kit) return bp; const k = pickKit(words, o); if (!k) return bp; try { const out = k.apply(bp, words); if ((out as { kit?: string }).kit) (out as { kitKeys?: KitKey[] }).kitKeys = keysOf((out as { kit?: string }).kit); /* front UX: the world shows them */ return out; } catch { return bp; }
}
/** Every room of an adventure is solvable (the solver's proof), for the feel checks and the first-minute gate. */
export const roomsSolvable = (a: Adventure | undefined) => !!a && a.rooms.every((r) => !!solve(r));
export { makeRoom, solve } from "./rooms";
export type { Room, Mech } from "./rooms";
export { OBBY, makeCourse, solveCourse, repair, reach, apex, arc, jumpMargin, marginAt, themeOf, starsFor, JUMP } from "./obby";
export type { Course, Piece, Edge, Gem, JumpModel, Theme } from "./obby";
export { WESTERN, planWestern, WEST_WORDS } from "./western";
export type { Western, WestBuilding, TownRole } from "./western";
export { HORDE, makeHorde, hordePlace, hordeDifficulty } from "./horde";
export type { Horde, HordeBlock, HordePlace } from "./horde";
export { FARM, planFarm, FARM_WORDS } from "./farm";
export type { Farm, FarmPlot, FarmNeighbour } from "./farm";
export { TOWERS, makeTowers, towersPlace, towersDifficulty, coreName, TOWERS_WORDS } from "./towers"; /* front K8 */
export { ROYALE, makeRoyale, royaleTheme, royalePlayers, royaleDifficulty, ROYALE_STORM, ROYALE_WORDS } from "./royale";
export type { Royale, RoyalePoi, RoyaleLoot, RoyaleProp, RoyaleTheme } from "./royale";
export { MOBA, makeMoba, mobaTheme, mobaTeam, mobaDifficulty, MOBA_WORDS } from "./moba"; /* front K10 */
export { DUNGEON, makeDungeon, makeInterior, dunTheme, dunRole, dunDifficulty, onFloor, DUNGEON_WORDS } from "./dungeon"; /* front K11 */
export type { Dungeon, DunRoom, DunCorridor, DunMob, DunBoss, DunQuest, DunGiver, DunTheme, DunRole } from "./dungeon";
export { HORROR, makeHorror, horrorPlace, horrorDifficulty, secondThreat, keysSolvable, HORROR_WORDS } from "./horror"; /* front K12 */
export type { Moba, MobaLane, MobaTower, MobaCamp, MobaTheme } from "./moba";

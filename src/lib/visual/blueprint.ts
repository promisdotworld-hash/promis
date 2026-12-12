/**
 * From the Visual World DNA to a world blueprint: an editable, deterministic plan of the world (terrain, water, regions, paths, vegetation,
 * structures, props, landmarks, light, sky, weather, effects, spawn), never one merged mesh. Every placed thing has an id (so it can be
 * moved, replaced or regenerated alone) and a provenance: observed (seen in the reference), inferred (implied by it) or expansion
 * (added to extend the world past the image). The engine builds the scene from this JSON with kit.blueprintWorld.
 *
 * Alongside it, the asset manifest: each family of assets (houses, trees, rocks, a hero) with its route: built by the engine
 * (procedural, free), reused from Promis's own models (library, free), or generated (image to 3D, paid, by tier), and the cost estimate.
 */
import { plannedOf } from "./worldscript-plan";
import { planFormat, offShore, type Format, type Planned } from "./format";
import { PLACEMENTS, type QualityTier, type StyleLock, type VisualAnalysis, type Provenance } from "./schema";

export const BLUEPRINT_VERSION = 1 as const;
export type Vec2 = [number, number];
export interface BPThing { id: string; kind: string; x: number; z: number; yaw?: number; s?: number; provenance: Provenance; family: string; note?: string }
export type HammerModule = "gravity" | "lightning" | "fire" | "ice" | "restoration";
export interface WorldLife {
  npcs?: { id: string; name: string; role: string; x: number; z: number; yaw?: number; lines: string[]; asset?: AssetRoute; color?: string; wander?: number; /** front L1 */ want?: string; greet?: string; gives?: boolean; routine?: [number, number][]; stages?: string[][]; done?: string; look?: string }[];
  foes?: { id: string; name: string; kind: "melee" | "ranged" | "boss" | "swarm"; count: number; x: number; z: number; r: number; hp: number; damage?: number; speed?: number; asset?: AssetRoute; color?: string; height?: number;
    /** how it fights, by name (the engine's own: bandit, assassin, guardian, mage, archer, duelist, brute; the hammer's: slime, sentinel, stalker, colossus) */ archetype?: string }[];
  quests?: { id: string; title: string; giver?: string; steps: { kind: "talk" | "collect" | "defeat" | "reach"; target: string; count?: number; x?: number; z?: number; text?: string }[]; reward?: string }[];
  vehicles?: { id: string; kind: "car" | "sport" | "truck" | "jeep" | "kart" | "bike" | "boat"; x: number; z: number; yaw: number; color?: string; asset?: AssetRoute; topSpeed?: number }[];
  pickups?: { id: string; name: string; count: number; x: number; z: number; r: number; color?: string; asset?: AssetRoute; heals?: boolean }[];
  env?: { /** minutes per day: the hour turns from the one asked, so night ends at dawn; unset keeps the hour */ cycle?: number; time?: "dawn" | "day" | "dusk" | "night"; weather?: "clear" | "rain" | "snow" | "fog" | "storm"; fogDensity?: number; sky?: [string, string]; particles?: Blueprint["effects"]["particles"]; music?: string };
  hero?: { speed?: number; sprint?: number; jump?: number; doubleJump?: boolean; glide?: boolean; dash?: boolean; hearts?: number; scale?: number;
    /** spells and attacks the hero can use, each on its own key with a cooldown shown on the screen */
    powers?: { name: string; kind: "fireball" | "ice" | "lightning" | "heal" | "shield" | "dash" | "spin" | "heavy" | "arrow" | "summon" | "quake"; key?: string; cooldown?: number; damage?: number; color?: string }[] };
  rules?: { timeLimit?: number; score?: boolean; respawn?: boolean; pvp?: boolean; text?: string; /** the players of the published world share it: they see each other and fight the same foes */ multiplayer?: boolean | { max?: number } };
  /** a heavy weapon that changes the world: the abilities it has (smash, shift, restore), the elements it can be set to, the scrap it starts with */
  hammer?: { abilities?: ("smash" | "shift" | "restore")[]; modules?: HammerModule[]; module?: HammerModule; scrap?: number; melee?: boolean; weapon?: boolean };
  /** things a heavy blow or SMASH breaks, for scrap */
  breakables?: { id: string; kind: "crate" | "rock" | "crystal" | "wall"; x: number; z: number; yaw?: number; size?: number; hp?: number; scrap?: number; color?: string }[];
  /** things SHIFT turns or moves: a mirror turns, a platform rises, a block slides, a bridge of light holds for a while */
  shiftables?: { id: string; kind: "mirror" | "platform" | "block" | "lightbridge"; x: number; z: number; yaw?: number; x2?: number; z2?: number; axis?: "rotate" | "x" | "y" | "z" | "toggle"; step?: number; min?: number; max?: number; hold?: number; size?: number; h?: number }[];
  /** broken things RESTORE rebuilds for a cost in scrap (or the world's coin): they are whole, solid and kept after */
  restorables?: { id: string; kind: "bridge" | "gate" | "platform" | "plant" | "core"; name?: string; x: number; z: number; yaw?: number; x2?: number; z2?: number; cost?: number; r?: number; count?: number; h?: number; size?: number }[];
  /** a beam of light led by mirrors to a receiver, or plates that each want a body; solved, it restores, moves or breaks its target (a thing's id) */
  puzzles?: ({ id: string; kind: "beam"; x: number; z: number; yaw?: number; receiver: { x: number; z: number }; mirrors: { id?: string; x: number; z: number; yaw?: number }[]; target?: string; text?: string } | { id: string; kind: "plates"; plates: { x: number; z: number }[]; need?: number; target?: string; text?: string })[];
  /** what the player has changed with the hammer, by id: kept so the world stays as it was left */
  restored?: string[]; broken?: string[]; solved?: string[]; shifted?: Record<string, number>;
  /** places that hurt (lava, poison, spikes, the sea itself when it is lava) or heal (a spring): x, z, r, or the whole water when water is true */
  hazards?: { id: string; kind: "lava" | "poison" | "spikes" | "cold" | "heal"; x?: number; z?: number; r?: number; water?: boolean; dps?: number }[];
  /** coins and what they buy: a shop is kept by an npc (by id) and sells items that change the hero or give things */
  economy?: { coin?: string; start?: number; shops?: { id: string; keeper: string; items: { name: string; price: number; gives: "heart" | "speed" | "jump" | "weapon" | "glide" | "key" | "item"; amount?: number }[] }[] };
  /** things to ride or fly: a mount follows the ground, a glider or plane flies (WASD, Space up, Shift down) */
  rides?: { id: string; kind: "horse" | "glider" | "plane" | "dragon" | "hoverboard"; x: number; z: number; yaw?: number; color?: string; /** a ground mount that is not a horse (camel, donkey, cart, any creature), ridden through the horse path */ mount?: string; asset?: AssetRoute }[];
  /** doors that lead inside a building: a small room built inside the engine, entered with E */
  interiors?: { id: string; building: string; kind: "tavern" | "shop" | "house" | "temple" | "dungeon"; npcs?: string[] }[];
}
export interface Blueprint {
  /** front K: the game kit this world plays as ("kart", "adventure"), and the adventure kit's own plan (src/lib/kits) */ kit?: string; /** front LOOK2: the kit's cast to make (src/lib/kits/cast.ts), and what waits for "make the models" */ kitCast?: import("@/lib/kits/cast").KitCastItem[]; kitCastLater?: import("@/lib/kits/cast").KitCastItem[]; /** front K8: kit 8, tower defence (src/lib/kits/towers.ts) */ towers?: import("@/lib/kits/towers").Towers; /** front K9: kit 9, the mini battle royale (src/lib/kits/royale.ts) */ royale?: import("@/lib/kits/royale").Royale; /** front K10: kit 10, the mini MOBA (src/lib/kits/moba.ts) */ moba?: import("@/lib/kits/moba").Moba; /** front K11: kit 11, the dungeon RPG (src/lib/kits/dungeon.ts) */ dungeon?: import("@/lib/kits/dungeon").Dungeon; /** front K12: kit 12, co-op horror (src/lib/kits/horror.ts) */ horror?: import("@/lib/kits/horror").Horror; adventure?: import("@/lib/kits").Adventure; /** front K4: the obby's course (src/lib/kits/obby.ts) */ obby?: import("@/lib/kits/obby").Course; /** front K3: the anime arena fighter's arena */ arena?: import("@/lib/kits/anime-arena").Arena; /** front K5: the horde's arena and foes (src/lib/kits/horde.ts) */ horde?: import("@/lib/kits/horde").Horde; /** front K6: the western kit's plan (src/lib/kits/western.ts) */ western?: import("@/lib/kits/western").Western; /** front K7: the cozy farm's plan (src/lib/kits/farm.ts) */ farm?: import("@/lib/kits/farm").Farm;
  /** closer C2: the place's ambient sound layer, set by the first-minute gate (src/lib/quality/first-minute.ts ambienceFor) and played by the engine */ ambience?: string;
  /** closer C2: what the first-minute gate found before version 1 was shown (src/lib/quality/first-minute.ts) */ quality?: { checks?: { id: string; pass: boolean; faults: string[] }[]; fixed?: number; at?: string; /** front Q2: the picture critic: pending until it has looked (first worlds and lands planned again), then done */ critic?: "pending" | "done"; criticScore?: number; /** front Q2: buildings the critic set to stand as plain blocks */ massing?: string[] };
  /** closer C2: the world's one game plan (src/lib/creation/game-plan.ts), written before the land */ game?: import("@/lib/creation/game-plan").GamePlan;
  /** how the world is played (camera, movement, aim, HUD): written by the play modes (src/lib/creation/modes.ts), read by the engine after the world is built */ playMode?: import("@/lib/creation/modes").PlayMode;
  /** SURFACE: the PBR surfaces of the built space, picked from the design's words (src/lib/assets/surfaces.ts), drawn by engine/src/99997b-surface.js */ surfaces?: import("@/lib/assets/surfaces").Surfaces;
  version: typeof BLUEPRINT_VERSION; n: number; seed: number; size: number; mode: "outdoor" | "interior";
  /** a world built from the library: the mountains and cliffs round it, reused models in its colours (no painting); and which place of the world it is */
  skyline?: { pieces: { ref: string; recolor?: Recolor[]; finish?: Finish; share: number }[] }; place?: number;
  /** how a world from the library moves on its own: its plants in the wind (0 still, 1 a breeze, 2 a gale), islands afloat round it (share of ten), its crystals and standing stones turning */
  motion?: { sway: number; islands: number; bob: boolean };
  /** What lives and happens in the world beyond its land and buildings: people to talk to, foes, quests, vehicles to drive, the sky and weather,
      what the hero can do, things to pick up. Written by the world assistant from what the creator asks; built by engine/src/99999b-world-life.js. */
  life?: WorldLife;
  style: { art: string; time: string; sky: [string, string]; fog: string; fogDensity: number; sun: { az: number; el: number; color: string; strength: number }; bloom: number; exposure: number; saturation: number; outline: boolean };
  /** front S: the render style the world is drawn in (style.ts) and how it meets the horizon (framing.ts) */ render?: import("./style").RenderOut; frame?: import("./framing").Frame;
  palette: StyleLock["palette"];
  terrain: { form: string; relief: number; ring: number; seed: number; colors: { low: string; high: string; rock: string; path: string }; /** the surface the world script chose: what the ground and streets are made of, whether signs glow, whether it is wet, and how an unmade building stands in (a village's timber house only in a village) */ surface?: { ground: string; street?: string; plants?: string; grade?: string; glow?: boolean; wet?: boolean; standIn?: "village" | "massing" | "japan"; /** the open squares of the place: paved, kept free of houses, where stalls and a landmark stand */ plazas?: { x: number; z: number; r: number }[] }; /** the world's form: the engine shapes its land from it */ format?: Format; /** land the world assistant added, replayed by the engine after the form (format.ts LAND EDITS) */ edits?: import("./format").LandEdit[] };
  water: { kind: string; level: number; x: number; z: number; r: number; color: string; points?: Vec2[] } | null;
  regions: { id: string; kind: string; x: number; z: number; r: number; provenance: Provenance }[];
  paths: { id: string; points: Vec2[]; width: number; provenance: Provenance; /** a main street, a lane or a quay: street furniture stands denser on a main street, moorings on a quay */ kind?: "main" | "lane" | "quay" }[];
  vegetation: { family: string; kind: "round" | "tall" | "pine" | "giant" | "bush"; leaf: string; spots: [number, number, number, number][]; provenance: Provenance; /** a made plant (a palm): planted from its model instead of the engine's trees */ model?: AssetRoute; height?: number }[];
  structures: (BPThing & { size: number; colors: { wall: string; roof: string; trim: string }; asset: AssetRoute; /** a bridge: the length from bank to bank, laid along yaw */ span?: number; /** a copy that stands as the mirror image of its model (never recoloured) */ mirror?: boolean; /** what the house is in the place (the inn, the smithy, a barn, a lab): one model per role can be made for it */ role?: string; /** its own shape by seed, in form only: storeys, roof form, one add-on (building-roles.ts) */ variant?: { storeys: number; roof: string; addon: string } })[];
  props: (BPThing & { asset: AssetRoute; place?: Placement; size?: number; y?: number; /** the deck of an inside world it stands on (0 the lowest) */ deck?: number })[];
  /** an interior: rooms on a plan, the doors between them, and the materials of floor, walls and ceiling */
  interior?: { kind: string; height: number; rooms: { id: string; x: number; z: number; w: number; d: number; name?: string; role?: string; /** the deck it is on, 0 the lowest */ deck?: number }[]; doors: { x: number; z: number; along: "x" | "z"; w: number; deck?: number }[]; /** lifts between decks: a platform that carries the hero from one deck to the next */ lifts?: { x: number; z: number; from: number; to: number }[]; floor: string; wall: string; trim: string; light: string; /** what the engine draws itself: pipes on the walls, cable trays overhead, light strips, hazard stripes on the floor */ extras: { pipes: boolean; strips: boolean; hazard: boolean } };
  /** one line per kind of thing the reference shows, each with one asset shared by all its copies: what the manifest prices and makes */
  families: Family[];
  /** a painted world: its painting all around and the painting's depth (assets/paint/...), made after the plan; the engine makes it a place */
  paint?: { pano: string; depth: string; meta?: string; eye?: number; front?: number; /** which place of the world this is: 1 the first */ place?: number; /** horizon: the painting is the sky and far lands of a world built of its own kit; otherwise the painting is the place */ mode?: "horizon" | "place" };
  /** a world of several places: each earlier place kept whole (the newest is this blueprint itself), so the way back leads to it as it was */
  places?: { n: number; name: string; bp: Omit<Blueprint, "places"> }[]; name?: string;
  /** the world's own places by name (zones, landmarks, settlements, sights, rooms, raised forms), the nearest to the start first: where a game thing stands when the words name a place (src/lib/visual/coherence.ts) */ named?: { name: string; x: number; z: number; r: number; kind: "zone" | "landmark" | "settlement" | "sight" | "room" | "form" | "start"; y?: number; deck?: number }[];
  /** the first play of the place: a thing to gather, a foe to beat, the goal, and the way on (made as the world's own models: assets/3d/...) */
  play?: { collect: { name: string; count: number; color: string; prompt: string; height: number; asset: AssetRoute }; foe: { name: string; count: number; color: string; prompt: string; height: number; hp: number; moves: "hop" | "walk" | "float"; asset: AssetRoute }; /** the hero's own weapon (made for this world) */ weapon?: { name: string; kind: string; prompt: string; height: number; asset: AssetRoute }; /** the landmark that makes the place its own (stood as a prop where the hero first looks) */ signature?: { name: string; prompt: string; height: number; asset: AssetRoute }; goal: string; next: { name: string; ask: string } };
  landmarks: (BPThing & { h: number })[];
  effects: { clouds: boolean; wind: number; particles: "none" | "petals" | "fireflies" | "leaves" | "snow" | "embers" | "dust" | "sparkles" | "motes" | "wisps" | "bubbles"; weather: string; grass: boolean };
  spawn: { x: number; z: number; yaw: number };
  gameplay: { mode: "explore" | "adventure"; objectives: { id: string; text: string; x: number; z: number }[] };
  hero: { asset: AssetRoute; height: number };
  /** how a reference-matching shot is framed: the camera that best shows the world as the image did */
  referenceShot: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number };
}
export type Placement = (typeof PLACEMENTS)[number];
export interface Family { id: string; name: string; kind: string; placement: Placement; at?: string; prominence?: number; size: number; count: number; look: string; asset: AssetRoute; provenance: Provenance }
export interface LibraryEntry { id: string; ref: string; name: string; kind: string; tags: string[]; height: number; owner?: string; shared: boolean; /** who made it: a figure stands in only when Tripo made it (CHAR-Q) */ maker?: string }
/** A colour rule for a reused model: a band of hues (fromHue, plus or minus range, in degrees) turned to a colour, or (grey) its unsaturated parts tinted. */
export type Recolor = { fromHue: number; range: number; to: string; /** how bright that band is on the model (0 to 1): the new colour lands at the palette's own brightness */ v?: number; grey?: undefined } | { grey: true; to: string; fromHue?: undefined; range?: undefined };
export const FINISHES = ["rainbow", "noir", "gold", "pastel", "frost"] as const;
export type Finish = (typeof FINISHES)[number];
export type AssetRoute = { route: "procedural"; builder: string } | { route: "library"; ref: string; recolor?: Recolor[]; /** a finish over the whole model: a rainbow, black with a glow, gold, pastel or frost */ finish?: Finish } | { route: "generate"; prompt: string; provider: string; ref?: string; status: "planned" | "made" | "failed" };

/** Seeded random (mulberry32), so the same analysis and seed always give the same world. */
export const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const has = (list: string[], re: RegExp) => list.some((w) => re.test(w));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Promis's own models that may be reused, with what they are and the looks they fit. Paths are served from promis.world with CORS. */
export const LIBRARY = [
  { roofHue: 185, ref: "https://promis.world/games/kaizen/house.glb", kind: "house", looks: ["anime", "japanese", "village", "cel-shaded", "cartoon"], h: 7 },
  { roofHue: 185, ref: "https://promis.world/games/kaizen/shop.glb", kind: "shop", looks: ["anime", "japanese", "village", "market"], h: 7 },
  { roofHue: 185, ref: "https://promis.world/games/kaizen/dojo.glb", kind: "hall", looks: ["anime", "japanese", "temple", "dojo"], h: 9 },
  { ref: "https://promis.world/games/kaizen/shrine.glb", kind: "shrine", looks: ["anime", "japanese", "shrine", "temple"], h: 4 },
  { ref: "https://promis.world/games/kaizen/gate.glb", kind: "gate", looks: ["anime", "japanese", "torii", "gate"], h: 6 },
  { roofHue: 185, ref: "https://promis.world/games/kaizen/lookout.glb", kind: "tower", looks: ["anime", "japanese", "tower", "pagoda"], h: 10 },
  { ref: "https://promis.world/games/kaizen/lantern.glb", kind: "lantern", looks: ["anime", "japanese", "lantern"], h: 1.8 },
  { ref: "https://promis.world/games/kaizen/stall.glb", kind: "stall", looks: ["anime", "japanese", "market", "stall"], h: 3 },
  { ref: "https://promis.world/games/kaizen/bridge.glb", kind: "bridge", looks: ["anime", "japanese", "bridge"], h: 3 },
  { ref: "https://promis.world/games/kaizen/rocks.glb", kind: "rocks", looks: ["anime", "cartoon", "stylized", "rocks"], h: 1.6 },
  { ref: "https://promis.world/games/kaizen/bloomtree.glb", kind: "blossom", looks: ["anime", "japanese", "cherry", "sakura", "blossom"], h: 9 },
  /* FIX-STANDIN: Kaito stays in the cast a creator can pick by hand in Assets, but is never picked on his own (auto: false): his spiky hair and red scarf read as a known anime hero */
  { ref: "https://promis.world/games/nextlevel/kaito.glb", kind: "hero", looks: ["anime", "shonen", "hero", "cel-shaded"], h: 1.8, auto: false },
  /* Promis's own cast (rigged, with Tripo motion and the motion library): playable from Assets, and stand-ins for people being made */
  { ref: "https://promis.world/games/nextlevel/ren.glb", kind: "hero", looks: ["anime", "sage", "monk", "elder", "martial"], h: 1.8 },
  { ref: "https://promis.world/games/nextlevel/tide.glb", kind: "hero", looks: ["anime", "water", "sea", "elf", "island"], h: 1.6 },
  { ref: "https://promis.world/games/nextlevel/vor.glb", kind: "hero", looks: ["anime", "dark", "demon", "villain", "armor"], h: 2.1 },
  { ref: "https://promis.world/games/nextlevel/thorn.glb", kind: "hero", looks: ["anime", "forest", "ranger", "nature", "druid"], h: 1.7 },
  /* made for Promis from words (Tripo v3.1, rigged in house with the motion library): a martial artist. FIX-RAIKO: re-looked (a short brown crop instead of a spiky black crown, a teal top, sand trousers) so he reads as his own; still never picked on his own (auto: false), only by hand in Assets */
  { ref: "https://promis.world/games/nextlevel/raiko.glb", kind: "hero", looks: ["anime", "martial", "fighter", "thunder"], h: 1.8, auto: false },
] as const;

/** Provider costs we know, in USD per item, from the scripts that call them (scripts/gen-hq.mjs, src/lib/game-models.ts). Not invented:
 *  the real spend of a run is read back from usage and replaces these. */
export const PROVIDER_COST = { /** fal BiRefNet v2: the thing cut out of its picture before 3D (an upper estimate per image, not a measured bill) */ cutout: 0.01, picture: 0.04, trellis: 0.02, trellis2: 0.3, hunyuan3d: 0.375, tripoV31: 0.3, tripoP2: 1.1, compareCall: 0.035, analysisCall: 0.03 } as const;
export const TIERS: Record<QualityTier, { label: string; structures: "procedural" | "trellis" | "hunyuan3d"; hero: "library" | "tripoV31" | "tripoP2" | "hunyuan3d"; refine: number; uniques: number; note: string }> = {
  budget: { label: "Budget", structures: "procedural", hero: "library", refine: 1, uniques: 0, note: "Engine built and reused assets only, one refinement pass. Fast blockout." },
  standard: { label: "Standard", structures: "trellis", hero: "tripoV31", refine: 2, uniques: 3, note: "Its own hero and people (Tripo v3.1, Hunyuan3D v3 when Tripo cannot; rigged in house) and distinct buildings drawn and made fast, two refinement passes." },
  premium: { label: "Premium", structures: "hunyuan3d", hero: "tripoV31", refine: 3, uniques: 5, note: "Detailed buildings, an own hero with a rig, three refinement passes." },
  ultra: { label: "Ultra", structures: "hunyuan3d", hero: "tripoP2", refine: 4, uniques: 8, note: "Clean topology hero, more unique assets, four refinement passes." },
};

/** front W12: kinds that are a place's landmarks, never homes; a shrine or a gate stands only where the creator's words name one (or its culture: a torii in a Japanese place). */
export const LANDMARK_KINDS = ["gate", "shrine", "tower", "bridge"];
export function landmarkAsked(kind: string, words: string): boolean { const w = words.toLowerCase(), japan = /samurai|shogun|ninja|japan|pagoda|dojo|\bedo\b|torii|sakura|cherry blossom|ronin|shrine|temple|japansk/.test(w); if (kind === "shrine") return japan || /shrine|temple|altar|chapel|helgedom|tempel/.test(w); if (kind === "gate") return japan || /\bgates?\b|walled|wall\b|fort|castle|torii|port|mur/.test(w); if (kind === "tower") return /tower|lookout|watch|spire|torn|keep\b/.test(w); return true; }
/** The kind of building a word in the analysis names. */
function structureKinds(arch: string[]): string[] { const k: string[] = []; const map: [RegExp, string][] = [[/shrine|temple|altar/i, "shrine"], [/torii|gate|arch/i, "gate"], [/pagoda|tower|lookout|watch/i, "tower"], [/market|stall|stand|shop/i, "stall"], [/bridge/i, "bridge"], [/hall|dojo|manor|palace|castle/i, "hall"], [/house|home|cottage|hut|village|building|dwelling|inn|tavern/i, "house"], [/warehouse|factory|hangar|bunker|industrial/i, "warehouse"]]; for (const w of arch) for (const [re, kind] of map) if (re.test(w) && !k.includes(kind)) k.push(kind); if (!k.length && arch.length) k.push("house"); return k; }
const looksOf = (a: VisualAnalysis) => Object.entries(a.style.attributes).filter(([, v]) => v >= 0.4).map(([k]) => k.toLowerCase()).concat(a.environment.architecture.map((x) => x.toLowerCase()));
/** A library model that fits a kind and the look, or null. */
export const roofHueOf = (ref: string) => (LIBRARY.find((l) => l.ref === ref) as { roofHue?: number } | undefined)?.roofHue ?? null;
/* LF4: a Japanese lantern, shrine, gate or pagoda stands only where the look or the words name Japan: the anime look alone gave a candy kart world a ring of stone lanterns */
const JP_KINDS = /^(lantern|shrine|gate|tower|dojo|bell|totem)$/, jpAsked = (looks: string[]) => looks.some((x) => /japan|samurai|shogun|ninja|shrine|dojo|torii|sakura|cherry|pagoda|onsen|ronin|zen\b/.test(x));
export function libraryFor(kind: string, looks: string[]): string | null { const c = LIBRARY.filter((l) => (l as { auto?: boolean }).auto !== false && (l.kind === kind || (kind === "hall" && l.kind === "hall")) && !(JP_KINDS.test(l.kind) && (l.looks as readonly string[]).includes("japanese") && !jpAsked(looks))), best = c.map((l) => ({ l, s: l.looks.filter((w) => looks.some((x) => x.includes(w) || w.includes(x))).length })).sort((p, q) => q.s - p.s)[0]; return best && best.s >= 2 ? best.l.ref : null; }

export interface Intent { /** FIX-COMP: a world built from its design picks its look from the design's art lines, not the player's sentence */ styleWords?: string; /** DETEMPLATE: the renderer the design picked by its look (GDD art.renderer); with styleWords set, no genre map picks the style */ renderer?: string; designed?: boolean; /** DETEMPLATE-2: the design's own palette (GDD art.palette, hex): a designed world's sky, fog and land take it, not a style preset */ palette?: string[]; /** DETEMPLATE: the design's own framing (GDD world.framing) */ framing?: string; /** the land as a world script (worldscript.ts): when set it is the land, in place of one of the old forms */ script?: import("./worldscript").WorldScript; prompt: string; size?: "small" | "medium" | "large"; /** an exact width in metres (a world being made larger) */ sizeM?: number; tier: QualityTier; seed?: number; gameplay?: boolean; /** models made before (this creator's, and shared ones) that may be reused */ library?: LibraryEntry[] }

/** The blueprint of a world from the merged analysis, its lock and the creator's words. Deterministic for the same inputs. */
export function blueprintFrom(a: VisualAnalysis, lock: StyleLock, it: Intent): Blueprint {
  const seed = it.seed ?? hashStr(lock.id + it.prompt), R = rng(seed), FM: Planned | null = a.environment.terrain === "interior" ? null : it.script ? plannedOf(it.script) : planFormat(`${it.prompt} | ${a.environment.landmarks.join(" ")} ${a.environment.water}`, a.environment.terrain, seed, { sizeM: it.sizeM }), size = FM ? FM.size : it.sizeM ? Math.round(Math.max(120, Math.min(900, it.sizeM))) : it.size === "small" ? 160 : it.size === "large" ? 360 : 240, half = size / 2, env = a.environment, winter = winterWorld(it.prompt, a), P = dayPalette(winter ? winterPalette(lock.palette) : lock.palette, a.lighting.time), looks = looksOf(a), T = TIERS[it.tier];
  const interior = env.terrain === "interior", seen = (re: RegExp) => a.spatial.elements.some((e) => e.provenance === "observed" && re.test(e.what));
  const prov = (re: RegExp): Provenance => (seen(re) ? "observed" : "inferred");
  const style: Blueprint["style"] = { art: lock.engineArt, time: "day" /* every world starts in daylight; night, dusk or a turning day are added by asking for them */, sky: [P.sky, P.skyLow], fog: P.fog, fogDensity: +(0.0012 + a.lighting.scattering * 0.0025 + (env.weather === "fog" ? 0.006 : 0)).toFixed(4), sun: { az: a.lighting.sunAzimuth, el: a.lighting.sunElevation, color: P.sun, strength: r2(1.2 + (1 - a.lighting.softness) * 1.4) }, bloom: r2(0.25 + a.lighting.emissive * 0.6 + (a.mood.magical ?? 0) * 0.3), exposure: r2(0.85 + a.color.brightness * 0.5), saturation: r2(0.8 + a.color.saturation * 0.6), outline: a.shape.edges === "outlined" || (a.style.attributes["cel-shaded"] ?? 0) > 0.5 };
  const relief = { flat: 0.05, hills: 0.3, mountains: 0.55, valley: 0.4, island: 0.3, coast: 0.25, canyon: 0.5, urban: 0.05, interior: 0 }[env.terrain] ?? 0.3;
  if (FM && winter) FM.f.snow = 1.5; /* a snowy world is white down to the shore, not only on the peaks */
  const terrain: Blueprint["terrain"] = { form: env.terrain, relief, ...(FM ? { format: FM.f } : {}), ring: !FM && (env.terrain === "mountains" || env.terrain === "valley" || has(env.landmarks, /mountain|peak|cliff/i)) ? 1 : 0, seed, colors: { low: P.grass ?? P.ground, high: mixHex(P.grass ?? P.ground, P.foliage, 0.5), rock: P.rock, path: mixHex(P.ground, "#ffffff", 0.18) } };
  let water: Blueprint["water"] = null; const wk = env.water; if (wk !== "none" || env.terrain === "island" || env.terrain === "coast") { const k = wk === "none" ? "sea" : wk; water = k === "sea" ? { kind: "sea", level: -0.6, x: 0, z: 0, r: half, color: P.water } : k === "river" ? { kind: "river", level: -0.5, x: 0, z: 0, r: 7, color: P.water, points: [[-half * 0.9, -half * 0.3], [-half * 0.3, -half * 0.05], [half * 0.2, half * 0.15], [half * 0.9, half * 0.35]] } : { kind: k === "waterfall" ? "lake" : k, level: -0.5, x: r2(-half * 0.3), z: r2(-half * 0.25), r: k === "pond" ? 12 : 24, color: P.water }; }
  /* water by the world's form: the sea round a coast and islands, none under floating islands (cloud), a river down a canyon, no sea in a valley */
  if (FM) { const k = FM.f.kind; if (k === "coast" || k === "archipelago") water = { kind: "sea", level: -0.6, x: 0, z: 0, r: half, color: P.water }; else if (k === "sky") water = null; else if (water?.kind === "sea") water = null; else if (water && k === "canyon") water = { kind: "river", level: -0.5, x: 0, z: 0, r: 5, color: P.water, points: FM.f.canyon!.map((q) => [q[0], q[1]] as Vec2) }; else if (water && water.kind !== "river") { for (let t = 0; t < 40; t++) { const q: Vec2 = [FM.village[0] + (R() - 0.5) * half * 0.8, FM.village[1] + (R() - 0.5) * half * 0.8]; if (FM.land(q[0], q[1]) && Math.hypot(q[0] - FM.village[0], q[1] - FM.village[1]) > 70) { water.x = r2(q[0]); water.z = r2(q[1]); break; } } } }
  /* every kind of thing the reference shows becomes a family with one asset: reused if Promis has a fitting model, built by the engine if it
     is one of its own (trees, bushes, rocks, lanterns, mountains, water), otherwise made: drawn in the reference's style and turned into 3D */
  const families = familiesFrom(a, T, looks, it.library ?? [], lock);
  const buildingFams = families.filter((f) => f.kind === "building");
  const regions: Blueprint["regions"] = []; const kinds = structureKinds(env.architecture), village = kinds.length > 0 || buildingFams.length > 0 || env.terrain === "urban";
  if (village) regions.push({ id: "village", kind: "village", x: FM ? FM.village[0] : 0, z: FM ? FM.village[1] : r2(half * 0.08), r: r2(Math.min(48, half * 0.35)), provenance: prov(/house|village|building|shrine|temple|town/i) });
  regions.push({ id: "wilds", kind: "forest", x: FM ? FM.spots[0]?.x ?? 0 : r2(half * 0.45), z: FM ? FM.spots[0]?.z ?? 0 : r2(-half * 0.35), r: FM ? FM.spots[0]?.r ?? 30 : r2(half * 0.4), provenance: env.vegetation.length ? prov(/tree|forest|wood/i) : "expansion" });
  regions.push({ id: "meadow", kind: "meadow", x: FM ? FM.spots[1]?.x ?? 0 : r2(-half * 0.45), z: FM ? FM.spots[1]?.z ?? 0 : r2(half * 0.45), r: FM ? FM.spots[1]?.r ?? 30 : r2(half * 0.3), provenance: "expansion" });
  /* structures round a plaza, facing it, along the paths out of it */
  /* a river runs beside the village, not through it: its course is moved off the village by the village's width and a bank */
  if (water && water.kind === "river" && water.points && regions[0]?.kind === "village" && FM?.f.kind !== "canyon") { const v = regions[0], need = v.r + 12, d = nearPath(water.points, v.x, v.z);
    if (d < need) { const [a, b] = [water.points[0], water.points[water.points.length - 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; let nx = -dz / L, nz = dx / L;
      const mid = water.points[Math.floor(water.points.length / 2)]; if ((v.x - mid[0]) * nx + (v.z - mid[1]) * nz > 0) { nx = -nx; nz = -nz; } const k = need - d + 2; water.points = water.points.map(([x, z]) => [r2(x + nx * k), r2(z + nz * k)] as Vec2); } }
  /* a river divides the land: one of the other places lies across it, so the way there crosses it (by a bridge) */
  if (FM && water?.kind === "river" && water.points && regions.length > 2) { const [a0, b0] = [water.points[0], water.points[water.points.length - 1]], side = (x: number, z: number) => Math.sign((b0[0] - a0[0]) * (z - a0[1]) - (b0[1] - a0[1]) * (x - a0[0])), v = regions[0], m = regions[2];
    if (side(v.x, v.z) === side(m.x, m.z)) { const dx = b0[0] - a0[0], dz = b0[1] - a0[1], L2 = dx * dx + dz * dz || 1, t = ((m.x - a0[0]) * dx + (m.z - a0[1]) * dz) / L2, px = a0[0] + dx * t, pz = a0[1] + dz * t, nx = r2(2 * px - m.x), nz = r2(2 * pz - m.z); if (FM.land(nx, nz) && Math.abs(nx) < half - 10 && Math.abs(nz) < half - 10) { m.x = nx; m.z = nz; } else for (let t = 0; t < 80; t++) { const a2 = R() * 6.28, d = 70 + R() * half * 0.35, qx = r2(v.x + Math.cos(a2) * d), qz = r2(v.z + Math.sin(a2) * d); if (FM.land(qx, qz) && side(qx, qz) !== side(v.x, v.z) && nearPath(water.points, qx, qz) > m.r * 0.6 + 10) { m.x = qx; m.z = qz; break; } } } }
  /* front W12: a gate, a shrine, a tower or a bridge the analysis names is a landmark of the place, not a kind of home: the houses round the
     square take only kinds people live and trade in (a "red torii gate" in the analysis made every third house a gate, so 8 to 12 gates and
     shrines stood in every world). Each landmark kind stands once, at the square's edge, and a shrine or a torii only where the words ask for one. */
  const homes = kinds.filter((k) => !LANDMARK_KINDS.includes(k)), wordsOf = `${it.prompt}`.toLowerCase(), lmKinds = kinds.filter((k) => LANDMARK_KINDS.includes(k) && k !== "bridge" && landmarkAsked(k, wordsOf));
  const structures: Blueprint["structures"] = []; const vil = regions[0]; const count = village ? (buildingFams.length ? Math.max(4, Math.min(16, buildingFams.reduce((n, f) => n + f.count, 0))) : Math.round(6 + env.density * 10)) : 0; let uniq = 0;
  /* front W12: a family of landmarks the analysis lists ("red torii gate" x4) stands once, and only where the words ask for it; the houses round the square are drawn from the families people live in */
  const famKind = (f: (typeof buildingFams)[number]) => structureKinds([f.name])[0] ?? "house", homeFams = buildingFams.filter((f) => !LANDMARK_KINDS.includes(famKind(f))), lmFams = buildingFams.filter((f, k, a) => LANDMARK_KINDS.includes(famKind(f)) && famKind(f) !== "bridge" && landmarkAsked(famKind(f), wordsOf) && a.findIndex((g) => famKind(g) === famKind(f)) === k), useFams = homeFams.length ? homeFams : [];
  for (let i = 0; i < count; i++) { const bf = useFams.length ? pickByCount(useFams, i) : null, kind = bf ? structureKinds([bf.name])[0] ?? "house" : i === 0 && kinds.includes("hall") ? "hall" : homes[i % homes.length] ?? "house", ring = i < 6 ? 0.45 : 0.85, ang = (i / Math.min(count, 6)) * Math.PI * 2 + (i >= 6 ? 0.4 : 0) + (R() - 0.5) * 0.3, rr = vil.r * ring + R() * 4; const x = r2(vil.x + Math.cos(ang) * rr), z = r2(vil.z + Math.sin(ang) * rr);
    if (water && water.kind !== "sea" && water.kind !== "river" && Math.hypot(x - water.x, z - water.z) < water.r + 6) continue;
    const lib = bf ? null : libraryFor(kind, looks), genOK = !bf && T.structures !== "procedural" && uniq < T.uniques && !lib; if (genOK) uniq++;
    const asset: AssetRoute = bf ? bf.asset : lib ? { route: "library", ref: lib } : genOK ? { route: "generate", prompt: `${kind} in this world's style`, provider: T.structures, status: "planned" } : { route: "procedural", builder: kind };
    structures.push({ id: `s${i + 1}`, kind, family: bf ? bf.id : kind, x, z, yaw: r2(Math.atan2(vil.x - x, vil.z - z)), size: bf ? Math.max(4, Math.min(16, bf.size)) : kind === "hall" ? 14 : kind === "tower" ? 6 : kind === "gate" ? 7 : kind === "stall" ? 5 : 9, colors: { wall: P.wall, roof: P.roof, trim: P.wood }, asset, provenance: i < 4 ? prov(new RegExp(kind, "i")) : "expansion" }); }
  if (vil) lmFams.forEach((f, k) => { const ang = 0.4 + k * 2.3, rr = vil.r * 0.95 + 4, x = r2(vil.x + Math.cos(ang) * rr), z = r2(vil.z + Math.sin(ang) * rr); structures.push({ id: `lm-f${k + 1}`, kind: famKind(f), family: f.id, x, z, yaw: r2(Math.atan2(vil.x - x, vil.z - z)), size: Math.max(4, Math.min(16, f.size)), colors: { wall: P.wall, roof: P.roof, trim: P.wood }, asset: f.asset, provenance: prov(new RegExp(famKind(f), "i")) }); });
  if (vil && !lmFams.length) lmKinds.forEach((kind, k) => { const ang = 0.9 + k * 2.1, rr = vil.r * 0.95 + 4, x = r2(vil.x + Math.cos(ang) * rr), z = r2(vil.z + Math.sin(ang) * rr), lib = libraryFor(kind, looks); structures.push({ id: `lm-${kind}`, kind, family: kind, x, z, yaw: r2(Math.atan2(vil.x - x, vil.z - z)), size: kind === "tower" ? 6 : kind === "gate" ? 7 : 6, colors: { wall: P.wall, roof: P.roof, trim: P.wood }, asset: lib ? { route: "library", ref: lib } : { route: "procedural", builder: kind }, provenance: prov(new RegExp(kind, "i")) }); });
  /* paths: from the plaza to each edge region and to the water */
  const paths: Blueprint["paths"] = []; if (village || env.paths) { for (const rg of regions.slice(1)) paths.push({ id: `p-${rg.id}`, points: bend([vil?.x ?? 0, vil?.z ?? 0], [rg.x, rg.z], R), width: 3.2, provenance: env.paths ? "observed" : "expansion" }); if (water && water.kind !== "sea") paths.push({ id: "p-water", points: bend([vil?.x ?? 0, vil?.z ?? 0], [water.x + water.r * 0.8, water.z + water.r * 0.8], R), width: 2.6, provenance: "inferred" }); }
  /* islands: no path runs over the water; a bridge spans each gap, a path leads to it on each side */
  if (FM && FM.links.length) { paths.splice(0, paths.length); const v0: Vec2 = [vil?.x ?? FM.village[0], vil?.z ?? FM.village[1]]; FM.links.forEach((l, k) => { paths.push({ id: `p-isle${k + 1}`, points: [v0, l.from], width: 3.2, provenance: "expansion" }, { id: `p-isle${k + 1}b`, points: [l.to, l.end], width: 3, provenance: "expansion" });
    structures.push({ id: `fb${k + 1}`, kind: "bridge", family: "bridge", x: l.at[0], z: l.at[1], yaw: l.yaw, size: r2(l.span / 1.6), span: l.span, colors: { wall: P.wall, roof: P.roof, trim: P.wood }, asset: { route: "procedural", builder: "bridge" }, provenance: "expansion" }); }); }
  /* bridges: wherever a path crosses the river, one bridge laid along the path from bank to bank. A bridge the words ask for is never put
     among the houses: it goes to a crossing, and if no path crosses the river yet, a path is made from the plaza over the nearest bend. */
  if (water && water.kind === "river" && water.points) { const rp = water.points, span = r2(water.r * 2.4 + 7), asked = structures.filter((q) => q.kind === "bridge");
    for (const q of asked) structures.splice(structures.indexOf(q), 1);
    let cross = crossings(paths, rp); if (!cross.length && asked.length && vil) { const [nx, nz] = nearestOn(rp, vil.x, vil.z), dx = nx - vil.x, dz = nz - vil.z, L = Math.hypot(dx, dz) || 1, far: Vec2 = [r2(nx + (dx / L) * (span * 0.5 + 10)), r2(nz + (dz / L) * (span * 0.5 + 10))];
      paths.push({ id: "p-bridge", points: [[vil.x, vil.z], [r2(nx), r2(nz)], far], width: 3, provenance: "inferred" }); cross = crossings(paths, rp); }
    cross.slice(0, Math.max(1, asked.length || 1, Math.min(3, cross.length))).forEach((c, k) => structures.push({ id: `b${k + 1}`, kind: "bridge", family: asked[0]?.family ?? "bridge", x: r2(c.x), z: r2(c.z), yaw: r2(c.yaw), size: r2(span / 1.6), span, colors: { wall: P.wall, roof: P.roof, trim: P.wood }, asset: { route: "procedural", builder: "bridge" }, provenance: asked.length ? asked[0].provenance : "inferred" })); }
  /* a bridge with nothing to cross (no river, no gap between islands) is not built: live it stood giant on dry ground among the houses */
  if (!(water && water.kind === "river" && water.points)) for (const q of structures.filter((s) => s.kind === "bridge" && !s.span)) structures.splice(structures.indexOf(q), 1);
  /* vegetation families from the words, placed off paths, out of water and buildings */
  const veg = env.vegetation.length ? env.vegetation : ["trees"]; const fams: Blueprint["vegetation"] = [];
  const AK = FM ? Math.min(4, ((size * size) / (240 * 240)) * 0.45) : 1;
  const fam = (family: string, kind: Blueprint["vegetation"][0]["kind"], leaf: string, n: number, where: (i: number) => Vec2, pv: Provenance) => { n = Math.round(n * AK); const spots: [number, number, number, number][] = []; for (let i = 0; i < n * 3 && spots.length < n; i++) { const [x, z] = where(i); if (Math.abs(x) > half - 4 || Math.abs(z) > half - 4) continue; if (FM && !FM.land(x, z)) continue; if (water && (water.kind === "sea" ? Math.hypot(x, z) > half * 0.5 : water.kind === "river" ? (water.points ? nearPath(water.points, x, z) < water.r * 1.7 + 1.5 : false) : Math.hypot(x - water.x, z - water.z) < water.r + 3)) continue; if (structures.some((s) => Math.hypot(s.x - x, s.z - z) < s.size * 0.8)) continue; if (paths.some((p) => nearPath(p.points, x, z) < p.width + 1.2)) continue; spots.push([r2(x), r2(z), r2(0.8 + R() * 0.5), r2(R() * 6.28)]); } fams.push({ family, kind, leaf, spots, provenance: pv }); };
  const dens = 0.4 + env.density * 0.9, around = (rg: Blueprint["regions"][0], spread = 1) => () => { const a2 = R() * 6.28, d = Math.sqrt(R()) * rg.r * spread; return [rg.x + Math.cos(a2) * d, rg.z + Math.sin(a2) * d] as Vec2; }, anywhere = () => { let q: Vec2 = [0, 0]; for (let t = 0; t < 40; t++) { q = [(R() - 0.5) * size * 0.95, (R() - 0.5) * size * 0.95]; if (!FM || FM.land(q[0], q[1])) break; } return q; };
  const wilds = regions.find((r) => r.id === "wilds")!; const blossom = !winter && has(veg, /cherry|sakura|blossom|pink/i), pine = has(veg, /pine|conifer|fir|spruce/i), bush = has(veg, /bush|shrub|hedge/i) || env.density > 0.4;
  fam("trees", pine && !has(veg, /round|oak|leaf/i) ? "pine" : "round", P.foliage, Math.round(60 * dens), around(wilds, 1.1), prov(/tree|forest/i));
  fam("far trees", pine ? "pine" : "tall", P.foliageDark, Math.round(90 * dens), anywhere, "expansion");
  if (blossom) fam("blossom", "round", P.blossom ?? "#f5b6cf", Math.round(14 * dens), around(vil ?? wilds, 1.6), prov(/cherry|blossom|sakura/i));
  /* every island of an archipelago is wooded, not only the one the village is on */
  if (FM?.f.islands && FM.f.islands.length > 1) { const isl = FM.f.islands.slice(1); fam("island trees", pine ? "pine" : "round", P.foliage, Math.round((isl.length * 30) / AK), () => { const is = isl[Math.floor(R() * isl.length)], a2 = R() * 6.28, d = Math.sqrt(R()) * is.r * 0.8; return [is.x + Math.cos(a2) * d, is.z + Math.sin(a2) * d] as Vec2; }, "expansion"); }
  if (bush) fam("bushes", "bush", P.foliage, Math.round(70 * dens), anywhere, prov(/bush|shrub/i));
  if (has(env.landmarks, /ancient|giant|great tree|sacred tree|world tree/i)) fam("ancient", "giant", P.foliage, 1, () => [vil ? vil.x + vil.r * 1.3 : 0, vil ? vil.z - vil.r * 0.4 : 0], "observed");
  /* landmarks: the skyline (mountains, spires) and named landmarks */
  const landmarks: Blueprint["landmarks"] = []; if (terrain.ring) for (let i = 0; i < 9; i++) { const ang = (i / 9) * Math.PI * 2 + R() * 0.3; const flat = has(env.landmarks, /mesa|plateau|butte|table/i) || env.terrain === "canyon"; landmarks.push({ id: `m${i + 1}`, kind: flat && R() < 0.6 ? "mesa" : "spire", family: "skyline", x: r2(Math.cos(ang) * half * 0.94), z: r2(Math.sin(ang) * half * 0.94), h: r2(45 + R() * 45), /* on the rim of the land: a spire past its edge would stand on nothing */ provenance: has(env.landmarks, /mountain|peak|cliff|spire/i) ? "inferred" : "expansion" }); }
  const props: Blueprint["props"] = []; if (village) { const lantern = has([...env.props, ...env.architecture], /lantern|lamp|light/i); for (let i = 0; i < (lantern ? 10 : 4); i++) { const ang = (i / 10) * Math.PI * 2, x = r2(vil.x + Math.cos(ang) * vil.r * 0.2), z = r2(vil.z + Math.sin(ang) * vil.r * 0.2); const lib = libraryFor("lantern", looks); props.push({ id: `l${i + 1}`, kind: "lantern", family: "lantern", x, z, asset: lib ? { route: "library", ref: lib } : { route: "procedural", builder: "lantern" }, provenance: lantern ? "observed" : "expansion" }); }
    const rocks = libraryFor("rocks", looks); for (let i = 0; i < 12; i++) { const [x, z] = anywhere(); props.push({ id: `r${i + 1}`, kind: "rocks", family: "rocks", x: r2(x), z: r2(z), s: r2(0.8 + R() * 1.6), yaw: r2(R() * 6.28), asset: rocks ? { route: "library", ref: rocks } : { route: "procedural", builder: "rock" }, provenance: "expansion" }); } }
  /* the families that are not buildings: each copy placed by its rule */
  for (const f of families) { if (f.kind === "building" || f.kind === "vegetation" || f.kind === "character") continue; for (let i = 0; i < f.count; i++) { const at = placeBy(f.placement, R, { half, water, vil: regions[0]?.kind === "village" ? regions[0] : null, paths, regions, landmarks: [], fm: FM }); if (!at) continue;
    props.push({ id: `${f.id}-${i + 1}`, kind: f.kind, family: f.id, x: r2(at[0]), z: r2(at[1]), yaw: r2(at[2] ?? R() * 6.28), s: 1, asset: f.asset, place: f.placement, size: f.size, provenance: i === 0 ? f.provenance : "expansion" }); } }
  /* a made plant (palms on a tropical coast) takes the place of most of the engine's generic trees, so the world reads as the reference */
  if (families.some((f) => f.kind === "vegetation" && f.asset.route !== "procedural")) for (const v of fams) if (v.kind !== "bush" && !v.model) v.spots = v.spots.filter((_, i) => i % 4 === 0);
  /* distinctive plants (palms, bamboo, mushrooms) are made once and planted like the engine's own trees */
  for (const f of families) { if (f.kind !== "vegetation" || f.asset.route === "procedural") continue; const spots: [number, number, number, number][] = [], want = Math.max(f.count, 24); for (let i = 0; i < want * 3 && spots.length < want; i++) { const at = placeBy(f.placement, R, { half, water, vil: regions[0]?.kind === "village" ? regions[0] : null, paths, regions, landmarks: [], fm: FM }); if (at) spots.push([r2(at[0]), r2(at[1]), r2(0.85 + R() * 0.35), r2(R() * 6.28)]); } fams.push({ family: f.id, kind: "round", leaf: P.foliage, spots, provenance: f.provenance, model: f.asset, height: f.size }); }
  const mood = a.mood, particles: Blueprint["effects"]["particles"] = winter ? "snow" : blossom ? "petals" : (mood.magical ?? 0) > 0.5 || (mood.dreamlike ?? 0) > 0.5 ? "petals" : env.weather === "snow" || winter ? "snow" : (mood.dangerous ?? 0) > 0.6 ? "embers" : env.terrain === "canyon" ? "dust" : "leaves";
  const effects: Blueprint["effects"] = { clouds: env.weather !== "fog" && !interior, wind: r2(0.3 + (env.weather === "storm" ? 0.6 : 0) + (mood.peaceful ?? 0) * -0.1), particles, weather: env.weather, grass: !interior && env.terrain !== "urban" && !winter }; /* no green blades poking through snow */
  const heroLib = libraryFor("hero", looks), hero: Blueprint["hero"] = { asset: T.hero === "library" ? (heroLib ? { route: "library", ref: heroLib } : { route: "procedural", builder: "default-hero" }) : { route: "generate", prompt: a.characters[0] ? `${a.characters[0].silhouette}, ${a.characters[0].clothing}` : "the hero of this world", provider: T.hero, status: "planned" }, height: 1.8 };
  const spawn = { x: r2(vil ? vil.x : 0), z: r2(vil ? vil.z - vil.r * 0.6 : 0), yaw: 0 };
  const cam = a.spatial.camera, ch = cam.height === "aerial" ? 60 : cam.height === "elevated" ? 22 : cam.height === "ground" ? 1.2 : 3;
  const objectives = it.gameplay ? structures.slice(0, 3).map((s, i) => ({ id: `o${i + 1}`, text: `Visit the ${s.kind}`, x: s.x, z: s.z })) : [];
  /* an interior: rooms laid out in two rows joined by doors, things put along the walls, in the corners, on the floor and under the ceiling */
  let inside: Blueprint["interior"]; if (interior) { const I = a.interior ?? { rooms: 4, kind: "industrial" as const, ceiling: 4.5, floor: "", walls: "" }, n = Math.max(1, Math.min(8, I.rooms)), cols = Math.ceil(n / 2), rooms: NonNullable<Blueprint["interior"]>["rooms"] = [], doors: NonNullable<Blueprint["interior"]>["doors"] = [];
    let x0 = 0; for (let c = 0; c < cols; c++) { const w = n === 1 ? r2(10 + I.ceiling * 1.1) : r2(10 + R() * 6); for (let rw = 0; rw < 2 && rooms.length < n; rw++) { const d = n === 1 ? r2(16 + I.ceiling * 1.2) : 12; /* one big room is a hall: deeper than it is wide, so it reads from the door */ rooms.push({ id: `room${rooms.length + 1}`, x: r2(x0 + w / 2), z: r2(rw === 0 ? -d / 2 : d / 2), w, d }); } x0 += w; }
    for (const r of rooms) { const other = rooms.find((q) => q !== r && Math.abs(q.x - r.x) < 0.01 && q.z > r.z); if (other) doors.push({ x: r.x, z: 0, along: "x", w: 2.4 }); const right = rooms.find((q) => q.z === r.z && Math.abs(q.x - q.w / 2 - (r.x + r.w / 2)) < 0.01); if (right) doors.push({ x: r2(r.x + r.w / 2), z: r.z, along: "z", w: 2.4 }); }
    const cx = x0 / 2; for (const r of rooms) r.x = r2(r.x - cx); for (const dd of doors) dd.x = r2(dd.x - cx);
    const said = (re: RegExp) => a.objects.some((o) => re.test(o.name)) || re.test(`${I.floor} ${I.walls}`);
    inside = { kind: I.kind, height: I.ceiling, rooms, doors, floor: P.ground, wall: P.wall, trim: P.wood, light: P.sun, extras: { pipes: said(/pipe|cable|tray|duct|conduit/i), strips: said(/strip ?light|light ?strip|neon|led/i), hazard: said(/hazard|stripe|warning/i) } };
    props.length = 0; structures.length = 0; fams.length = 0; landmarks.length = 0; paths.length = 0; water = null;
    /* composition: the picture is read as seen from the front wall (+z) looking at the back wall (-z). Each family goes where the picture
       has it (at), or where things of its sort usually stand: the most prominent floor machine in the middle, a big wall piece (a door, a
       screen) centred on the back wall, many wall pieces in mirrored rows along the side walls, corner pieces in the corners. */
    const taken: [number, number, number][] = [[rooms[0].x, rooms[0].z + rooms[0].d / 2 - 5.5, 1.6]], free = (x: number, z: number, r: number) => !taken.some(([a2, b2, c2]) => Math.hypot(a2 - x, b2 - z) < c2 + r) && !doors.some((dd) => Math.hypot(dd.x - x, dd.z - z) < 2.2);
    const spotOf = (f: Family) => { if (f.at && f.at !== "anywhere") return f.at; if (f.placement === "ceiling") return "grid"; if (f.placement === "corner") return "corners"; if (f.placement === "wall") return f.size >= 3.5 && f.count <= 2 ? "back" : f.count >= 3 ? "sides" : "around"; if ((f.prominence ?? 0) >= 0.7 && f.count <= 2 && (f.kind === "machine" || f.kind === "furniture" || f.kind === "landmark")) return "center"; return "around"; };
    const order = families.filter((f) => f.kind !== "character").sort((p, q) => (q.prominence ?? 0.5) * q.size - (p.prominence ?? 0.5) * p.size);
    for (const f of order) { const spot = spotOf(f), n = Math.min(f.count, rooms.length * (rooms.length === 1 ? 12 : 4)), sz = Math.min(f.size, I.ceiling - 0.3), rad = Math.max(0.4, sz * 0.45);
      for (let i = 0; i < n; i++) { const rm = rooms[i % rooms.length], k = Math.floor(i / rooms.length), hw = rm.w / 2, hd = rm.d / 2, inset = 0.6 + sz * 0.2; let x = rm.x, z = rm.z, yaw = 0, y: number | undefined;
        if (spot === "center") { x = rm.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (sz + 1); z = rm.z; yaw = 0; }
        else if (spot === "back") { x = rm.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (sz + 1.5); z = rm.z - hd + inset * 0.5; yaw = 0; }
        else if (spot === "front") { x = rm.x + (k % 2 ? 1 : -1) * (2 + Math.ceil(k / 2) * (sz + 1)); z = rm.z + hd - inset; yaw = Math.PI; }
        else if (spot === "sides" || spot === "left" || spot === "right") { const side = spot === "left" ? -1 : spot === "right" ? 1 : k % 2 ? 1 : -1, j = spot === "sides" ? Math.floor(k / 2) : k, per = Math.max(1, Math.ceil(n / (spot === "sides" ? 2 : 1))), span = rm.d - 4, step = span / per; /* spread along the whole wall */ x = rm.x + side * (hw - inset); z = rm.z - hd + 2 + step * (j + 0.5) + (span - step * per) / 2; yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2; }
        else if (spot === "corners") { const c = k % 4, sx = c & 1 ? 1 : -1, sz2 = c & 2 ? 1 : -1, ring = Math.floor(k / 4); x = rm.x + sx * (hw - 1.1 - ring * 0.9); z = rm.z + sz2 * (hd - 1.1); yaw = R() * 6.28; }
        else if (spot === "grid") { const cols2 = Math.max(1, Math.round(Math.sqrt(n * rm.w / rm.d))), rows2 = Math.max(1, Math.ceil(n / cols2)); x = rm.x - hw + (((k % cols2) + 0.5) * rm.w) / cols2; z = rm.z - hd + ((Math.floor(k / cols2) + 0.5) * rm.d) / rows2; y = I.ceiling - sz; }
        else { /* around: clusters of two or three near the walls, leaving the middle lane open */ const side = Math.floor(R() * 4); for (let t2 = 0; t2 < 12; t2++) { const along = (R() - 0.5) * 0.8; [x, z] = side === 0 ? [rm.x + along * rm.w, rm.z - hd + 1.6 + R() * 1.5] : side === 1 ? [rm.x + hw - 1.6 - R() * 1.5, rm.z + along * rm.d] : side === 2 ? [rm.x + along * rm.w, rm.z + hd - 1.6 - R() * 1.5] : [rm.x - hw + 1.6 + R() * 1.5, rm.z + along * rm.d]; if (Math.abs(x - rm.x) > 3 && free(x, z, rad)) break; } yaw = (Math.floor(R() * 4) * Math.PI) / 2 + (R() - 0.5) * 0.3; }
        if (f.placement === "ceiling" && y == null) y = I.ceiling - sz;
        if (y == null && (spot === "center" || spot === "back" || spot === "front") && !free(x, z, rad * 0.8)) continue; /* rows and corners are packed on purpose */ if (doors.some((dd) => Math.hypot(dd.x - x, dd.z - z) < 2.2)) continue;
        if (y == null) taken.push([x, z, rad]);
        props.push({ id: `${f.id}-${i + 1}`, kind: f.kind, family: f.id, x: r2(x), z: r2(z), yaw: r2(yaw), s: 1, asset: f.asset, place: f.placement, size: sz, y, provenance: i === 0 ? f.provenance : "expansion" }); } }
    /* the hero starts at the front, between the rows, facing the back wall */
    spawn.x = rooms[0].x; spawn.z = r2(rooms[0].z + rooms[0].d / 2 - 5.5); spawn.yaw = r2(Math.PI); }
  const heroFam = families.find((f) => f.kind === "character" && f.asset.route !== "procedural"); if (heroFam && hero.asset.route !== "generate") hero.asset = heroFam.asset;
  /* villagers: a village gets one villager made in its own style, in every look (an anime village too: its own people, with Promis's
     cast standing in until they are made); not in the Budget tier, which makes nothing; not when the reference already shows people of its own. Indoors and without a village, nobody. */
  if (!inside && village && T.structures !== "procedural" && !families.some((f) => f.kind === "character" && f.asset !== hero.asset && f.asset.route === "generate"))
    families.push({ id: "f-villager", name: "villager", kind: "character", placement: "village", size: 1.8, count: 0, look: "a villager of this world", asset: { route: "generate", prompt: "a villager who lives in this world, everyday clothes, in this world's style", provider: "hunyuan3d", status: "planned" }, provenance: "inferred" });
  return { version: BLUEPRINT_VERSION, n: 1, seed, size, mode: interior ? "interior" : "outdoor", style, palette: P, terrain, water, regions, paths, vegetation: fams, structures, props, families, landmarks, effects, ...(inside ? { interior: inside } : {}), spawn, gameplay: { mode: it.gameplay ? "adventure" : "explore", objectives }, hero, referenceShot: water?.kind === "sea" && vil ? (() => { const a = Math.atan2(vil.z, vil.x) || Math.PI / 2; return { x: r2(vil.x - Math.cos(a) * 12), y: Math.max(8, ch), z: r2(vil.z - Math.sin(a) * 12), tx: r2(Math.cos(a) * half * 0.7), ty: 0, tz: r2(Math.sin(a) * half * 0.7), fov: 60 }; })() : { x: spawn.x, y: ch, z: r2(spawn.z - (cam.height === "aerial" ? 90 : 30)), tx: vil ? vil.x : 0, ty: cam.height === "aerial" ? 0 : 4, tz: vil ? vil.z : 0, fov: cam.fov === "wide" ? 70 : cam.fov === "narrow" ? 38 : 52 } }; /* by the sea the picture looks out from the village to where the ships and the dock are */
}

export const hashStr = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** A world the creator asked to be snowy or wintry (not one that only has frost powers or a frost giant in it). */
export function winterWorld(prompt: string, a?: { environment?: { weather?: string } }): boolean {
  const t = String(prompt || "").toLowerCase().replace(/frost[\s-]*(giant|troll|wolf|wolves|magic|power|powers|bolt|spell|spells|attack|attacks|breath|nova|blade)|ice[\s-]*(power|powers|magic|spell|spells|attack|attacks|bolt|blast|cream)|frostjätte|ismagi/g, " ");
  return /\b(snow|winter|wintry|arctic|frozen|tundra|glacier|icy\b|blizzard|polar\b|yule|christmas|ice ?(age|land|fields?|world|kingdom|village))/.test(t) || /(^|[^a-zåäö])(snö|vinter|frusen|frusna|isvärld)/.test(t) || a?.environment?.weather === "snow";
}
/** A world always starts in daylight: a palette read from a night or dusk picture gets a day sky, sun and haze (its other colours stay). */
export function dayPalette(P: StyleLock["palette"], time: string): StyleLock["palette"] {
  if (time === "day" || time === "golden") return P; return { ...P, sky: "#7fb8ea", skyLow: "#d3e6f5", sun: "#fff3df", fog: mixHex(P.fog ?? "#9fb4c8", "#dbe7f1", 0.65) };
}
/** Snow on the ground: the palette's greens become snow and dark pine, nothing pink blooms. */
export function winterPalette(P: StyleLock["palette"]): StyleLock["palette"] {
  return { ...P, grass: "#e6edf3", ground: "#c9d5df", foliage: mixHex(P.foliage ?? "#3d6b55", "#1f3a33", 0.55), foliageDark: "#1b302c", blossom: "#e6edf3", fog: mixHex(P.fog ?? "#9fb4c8", "#dfe8f0", 0.5) };
}
function mixHex(a: string, b: string, t: number) { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), c = (s: number) => Math.round(((p >> s) & 255) + (((q >> s) & 255) - ((p >> s) & 255)) * t); return "#" + [16, 8, 0].map((s) => c(s).toString(16).padStart(2, "0")).join(""); }
function bend(a: Vec2, b: Vec2, R: () => number): Vec2[] { const m: Vec2 = [(a[0] + b[0]) / 2 + (R() - 0.5) * 18, (a[1] + b[1]) / 2 + (R() - 0.5) * 18]; return [a, m, b].map(([x, z]) => [r2(x), r2(z)] as Vec2); }
/** Where paths cross a polyline (the river): the point and the yaw that lays a bridge's length along the path. Close crossings count once. */
export function crossings(paths: { points: Vec2[] }[], river: Vec2[]): { x: number; z: number; yaw: number }[] { const out: { x: number; z: number; yaw: number }[] = [];
  for (const p of paths) for (let i = 0; i < p.points.length - 1; i++) { const [ax, az] = p.points[i], [bx, bz] = p.points[i + 1];
    for (let j = 0; j < river.length - 1; j++) { const [cx, cz] = river[j], [dx, dz] = river[j + 1], den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(den) < 1e-9) continue;
      const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den; if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = ax + t * (bx - ax), z = az + t * (bz - az); if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue; out.push({ x, z, yaw: Math.atan2(-(bz - az), bx - ax) }); } }
  return out; }
/** The nearest point on a polyline. */
export function nearestOn(pts: Vec2[], x: number, z: number): Vec2 { let best: Vec2 = pts[0], bd = Infinity; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), px = ax + t * dx, pz = az + t * dz, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = [px, pz]; } } return best; }
export function nearPath(pts: Vec2[], x: number, z: number) { let best = Infinity; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t))); } return best; }

export interface ManifestItem { family: string; count: number; route: AssetRoute["route"]; provider: string | null; costUsd: number; note: string }
/** The asset manifest of a blueprint: one line per family, with its route and cost. */
export function manifestOf(bp: Blueprint): ManifestItem[] {
  /* one generation per distinct asset, however many copies stand in the world */
  const out = new Map<string, ManifestItem>(), unit = (a: AssetRoute) => (a.route === "generate" ? PROVIDER_COST.picture + ((PROVIDER_COST as Record<string, number>)[a.provider] ?? 0) : 0);
  const add = (family: string, a: AssetRoute, label?: string) => { const key = a.route === "generate" ? "gen:" + a.prompt : a.route === "library" ? "lib:" + a.ref + ":" + family : "proc:" + family, prev = out.get(key);
    if (prev) { prev.count++; return; } out.set(key, { family: label ?? family, count: 1, route: a.route, provider: a.route === "generate" ? a.provider : a.route === "library" ? "promis library" : null, costUsd: +unit(a).toFixed(3), note: a.route === "procedural" ? "built by the engine in the lock's palette (a placeholder until made)" : a.route === "library" ? `reused: ${a.ref.split("/").slice(-2).join("/")}${a.recolor ? ", recoloured to the lock" : ""}` : `drawn in the reference's style, then made in 3D (${a.provider})` }); };
  const name = (id: string) => bp.families?.find((f) => f.id === id)?.name ?? id;
  for (const s of bp.structures) add(s.family, s.asset, name(s.family)); for (const p of bp.props) add(p.family, p.asset, name(p.family)); add("hero", bp.hero.asset);
  for (const v of bp.vegetation) { if (v.model) { add(v.family, v.model, name(v.family)); const m = [...out.values()].find((x) => x.family === name(v.family)); if (m) m.count = v.spots.length; } else out.set("veg:" + v.family, { family: v.family, count: v.spots.length, route: "procedural", provider: null, costUsd: 0, note: `engine ${v.kind} trees, instanced` }); }
  out.set("terrain", { family: "terrain", count: 1, route: "procedural", provider: null, costUsd: 0, note: `${bp.terrain.form}, relief ${bp.terrain.relief}` }); if (bp.water) out.set("water", { family: "water", count: 1, route: "procedural", provider: null, costUsd: 0, note: `${bp.water.kind}, runtime shader` });
  return [...out.values()];
}

/** Gross margin target: price = cost / (1 - margin). Card fees (2.9% of what is paid for credits) are covered by dividing once more, not added twice. */
export const MARGIN = 0.6, CARD_FEE = 0.029;
export function estimate(bp: Blueprint, tier: QualityTier, o: { analysisUsd?: number; usdPerCredit?: number } = {}): { directUsd: number; priceUsd: number; credits: number; lines: { what: string; usd: number }[] } {
  const lines = [{ what: "reading the references", usd: o.analysisUsd ?? PROVIDER_COST.analysisCall }, ...manifestOf(bp).filter((m) => m.costUsd > 0).map((m) => ({ what: `${m.count} × ${m.family} (${m.provider})`, usd: m.costUsd })), { what: `${TIERS[tier].refine} refinement pass${TIERS[tier].refine > 1 ? "es" : ""} (captures compared with the reference)`, usd: TIERS[tier].refine * PROVIDER_COST.compareCall }];
  const directUsd = +lines.reduce((n, l) => n + l.usd, 0).toFixed(3), priceUsd = +(directUsd / (1 - MARGIN) / (1 - CARD_FEE)).toFixed(2);
  return { directUsd, priceUsd, credits: Math.max(1, Math.ceil(priceUsd / (o.usdPerCredit || 1))), lines };
}

/* what the engine already makes itself, so it is never generated: trees, bushes, small rocks, lanterns, mountains, water, sky, ground */
const ENGINE_OWN: [RegExp, string][] = [[/marking|stripe|decal|graffiti|crack|stain|floor pattern|tiles?$/i, "surface"], [/pipe|cable|tray|duct|conduit|wiring/i, "pipes"], [/strip ?lights?|light ?strips?|neon (tube|strip)|led strip/i, "strips"], [/^(trees?|forest|woods?|oak|broadleaf|round trees?|deciduous|canopy|tall trees?|pines?|firs?|conifers?|spruce)s?$|\b(forest|canopy)\b/i, "trees"], [/bush|shrub|hedge|undergrowth/i, "bushes"], [/^(rocks?|boulders?|stones?|pebbles?)$/i, "rocks"], [/lantern|lamp ?post/i, "lantern"], [/mountain|peak|spire|cliff face|ridge|range/i, "skyline"], [/lake|river|sea|ocean|water|pond|waterfall|cloud|sky|grass|meadow|path|road|ground|terrain|hill/i, "terrain"]];
export const engineOwn = (name: string) => ENGINE_OWN.find(([re]) => re.test(name.trim()))?.[1] ?? null;
const words = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
/** A reusable model for a thing: a Promis model or one made before, when its name and look are close enough. */
export function reuseFor(name: string, kind: string, looks: string[], library: LibraryEntry[]): string | null { const nw = words(name); let best: { ref: string; s: number } | null = null;
  for (const e of library) { const ew = words(e.name), sameName = nw.filter((w) => ew.includes(w)).length / Math.max(1, nw.length), look = e.tags.filter((t) => looks.some((l) => l.includes(t) || t.includes(l))).length; const sc = sameName * 2 + Math.min(2, look) * 0.5 + (e.kind === kind ? 0.5 : 0); if (sameName >= 0.6 && look >= 1 && (!best || sc > best.s)) best = { ref: e.ref, s: sc }; }
  return best?.ref ?? null; }
/** The families of a world from the analysis's object list (or, for an older analysis, its word lists). */
export function familiesFrom(a: VisualAnalysis, T: (typeof TIERS)[QualityTier], looks: string[], library: LibraryEntry[], lock: StyleLock): Family[] {
  const src = a.objects.length ? a.objects : [...a.environment.architecture.map((n) => ({ name: n, kind: "building" as const, placement: "village" as const, count: 4, size: 8, prominence: 0.6, look: "", provenance: "observed" as const })), ...a.environment.props.map((n) => ({ name: n, kind: "prop" as const, placement: "village" as const, count: 3, size: 1.2, prominence: 0.3, look: "", provenance: "observed" as const }))];
  const out: Family[] = []; let made = 0; const budgetMade = T.structures === "procedural" ? 0 : 4 + T.uniques * 2;
  for (const o of [...src].sort((x, y) => y.prominence - x.prominence)) { const own = engineOwn(o.name); if (own && o.kind !== "building" && o.kind !== "vehicle") continue; if (out.some((f) => f.name.toLowerCase() === o.name.toLowerCase())) continue;
    const id = "f-" + o.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28), libKind = o.kind === "building" ? structureKinds([o.name])[0] ?? "house" : o.kind;
    const lib = reuseFor(o.name, o.kind, looks, library) ?? (o.kind === "building" ? libraryFor(libKind, looks) : libraryFor(o.name.toLowerCase().includes("lantern") ? "lantern" : o.name.toLowerCase(), looks));
    const provider = o.kind === "character" || o.kind === "creature" ? (T.hero === "library" ? "trellis2" : T.hero) : o.prominence >= 0.6 || o.size >= 8 ? (T.structures === "hunyuan3d" ? "hunyuan3d" : "trellis") : "trellis";
    const asset: AssetRoute = lib ? { route: "library", ref: lib } : made < budgetMade && T.structures !== "procedural" ? { route: "generate", prompt: `${o.name}${o.look ? `: ${o.look}` : ""}`.slice(0, 280), provider, status: "planned" } : { route: "procedural", builder: o.kind === "building" ? libKind : "crate" };
    if (asset.route === "generate") made++;
    const cap = o.placement === "water" ? 3 : o.kind === "building" ? 14 : o.kind === "landmark" ? 2 : o.kind === "vegetation" ? 40 : 12;
    out.push({ id, name: o.name, kind: o.kind, placement: o.placement, at: (o as { at?: string }).at ?? "anywhere", prominence: o.prominence, size: +Math.max(0.3, Math.min(o.kind === "vehicle" ? 40 : 30, o.size)).toFixed(1), count: Math.max(1, Math.min(cap, Math.round(o.count))), look: o.look, asset, provenance: o.provenance });
  }
  void lock; return out;
}
const pickByCount = (fams: Family[], i: number) => { const total = fams.reduce((n, f) => n + f.count, 0); let k = i % Math.max(1, total); for (const f of fams) { if (k < f.count) return f; k -= f.count; } return fams[0]; };
/** Where one copy of a thing goes, by its placement rule. Returns [x, z, yaw] or null when the world has no such place. */
export function placeBy(pl: Placement, R: () => number, w: { half: number; water: Blueprint["water"]; vil: { x: number; z: number; r: number } | null; paths: Blueprint["paths"]; regions: Blueprint["regions"]; landmarks: unknown[]; fm?: Planned | null }): [number, number, number?] | null {
  /* in a world with a form, a thing lands on land (or, for ships and docks, on the water just off it) */
  const fm = w.fm; if (fm) { if (pl === "water" && w.water?.kind === "sea") { const q = offShore(fm, R, 18 + R() * 30); return q ? [q[0], q[1], q[2] + Math.PI / 2] : null; } if (pl === "cliff") { const q = offShore(fm, R, -10); return q ? [q[0], q[1], q[2] + Math.PI] : null; } if (pl === "shore" && w.water?.kind === "sea") { const q = offShore(fm, R, -5); return q ? [q[0], q[1], q[2]] : null; }
    for (let t = 0; t < 16; t++) { const q = placeIn(pl, R, w); if (!q || pl === "water" || fm.land(q[0], q[1])) return q; } return null; }
  return placeIn(pl, R, w);
}
function placeIn(pl: Placement, R: () => number, w: { half: number; water: Blueprint["water"]; vil: { x: number; z: number; r: number } | null; paths: Blueprint["paths"]; regions: Blueprint["regions"]; landmarks: unknown[] }): [number, number, number?] | null {
  const W = w.water, half = w.half, ring = (cx: number, cz: number, r0: number, r1: number) => { const a = R() * 6.28, d = r0 + R() * (r1 - r0); return [cx + Math.cos(a) * d, cz + Math.sin(a) * d, a] as [number, number, number]; };
  switch (pl) {
    case "water": if (!W) return null; if (W.kind === "sea") { const a = (w.vil ? Math.atan2(w.vil.z, w.vil.x) : 0) + (R() - 0.5) * 1.2, d = half * (0.68 + R() * 0.12); return [Math.cos(a) * d, Math.sin(a) * d, a + Math.PI / 2]; } if (W.kind === "river" && W.points) { const p = W.points[1 + Math.floor(R() * (W.points.length - 2))]; return [p[0], p[1], R() * 6.28]; } return ring(W.x, W.z, 0, W.r * 0.6);
    case "shore": if (!W) return w.vil ? ring(w.vil.x, w.vil.z, w.vil.r, w.vil.r * 1.3) : null; if (W.kind === "sea") { const a = (w.vil ? Math.atan2(w.vil.z, w.vil.x) : 0) + (R() - 0.5) * 0.9, d = half * 0.6; return [Math.cos(a) * d, Math.sin(a) * d, a]; } { const r = ring(W.x, W.z, W.r * 1.05, W.r * 1.2); return [r[0], r[1], r[2] + Math.PI]; }
    case "cliff": return ring(0, 0, half * 0.72, half * 0.85);
    case "plaza": case "village": return w.vil ? ring(w.vil.x, w.vil.z, pl === "plaza" ? 0 : w.vil.r * 0.3, pl === "plaza" ? w.vil.r * 0.35 : w.vil.r * 1.05) : ring(0, 0, 0, half * 0.3);
    case "path": { const p = w.paths[Math.floor(R() * w.paths.length)]; if (!p) return ring(0, 0, 0, half * 0.5); const i = Math.floor(R() * (p.points.length - 1)), t = R(), [ax, az] = p.points[i], [bx, bz] = p.points[i + 1], side = R() < 0.5 ? -1 : 1, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1; return [ax + dx * t - (dz / L) * side * (p.width + 1.2), az + dz * t + (dx / L) * side * (p.width + 1.2), Math.atan2(dx, dz)]; }
    case "forest": { const f = w.regions.find((r) => r.kind === "forest"); return f ? ring(f.x, f.z, 0, f.r) : ring(0, 0, half * 0.3, half * 0.7); }
    case "field": { const f = w.regions.find((r) => r.kind === "meadow"); return f ? ring(f.x, f.z, 0, f.r) : ring(0, 0, half * 0.3, half * 0.7); }
    default: return ring(0, 0, half * 0.1, half * 0.75);
  }
}
/** 12 Dec 2026, the owner: placing a model from "From Promis" made a new 3D model. A thing named as Promis's own library names it (the
 *  Asset panel shows them by file name) is that model, never made again. */
export function libraryByName(subject: string): { ref: string; h: number; name: string } | null {
  const want = String(subject).toLowerCase().replace(/\b(place|put|add|a|an|the|here|there|this|my|new)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); if (!want) return null;
  for (const e of LIBRARY) { const name = e.ref.split("/").pop()!.replace(/\.glb$/, "").replace(/[-_]+/g, " ").toLowerCase().trim(); if (name === want || name.replace(/ /g, "") === want.replace(/ /g, "")) return { ref: e.ref, h: e.h, name }; }
  return null;
}

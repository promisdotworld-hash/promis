/**
 * CORE-2: the SPACE builder. The game design document decides what the world IS (the inside of a four-storey factory, the open slopes
 * of a stormy bamboo hill, the back of a walking creature, a race circuit, a duel ring), and this step turns that into the space the
 * player stands in. A level architect model reads the whole GDD and answers with tools from the engine's toolbox, combined freely:
 * an interior (floors, a hall per floor, the design's own rooms with their furniture roles, stairs and lifts, things made for each room),
 * open terrain (relief, peaks, ridges, valleys, plateaus, cliffs, water, ground, what grows, the light and the weather), the back of a
 * walking creature, and the stage blocks (track, arena, tower, planet, level). Nothing here reads keywords from the player's words: when
 * no model answers, the GDD's own structure is carried over as it is (its framing, its spaces as rooms or open ground, its size).
 * The old worldscript planner runs only in the emergency fallback (no GDD).
 */
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import type { GDD } from "@/lib/creation/gdd";
import type { Blueprint, Family } from "@/lib/visual/blueprint";
import { repairScript, SURFACE_NAMES, PLANT_NAMES, type WorldScript } from "@/lib/visual/worldscript";
import { applyBlocks } from "@/lib/stage";
import { buildTrack, trackTheme, TRACK_LOOK, lookFromColours } from "@/lib/stage/track";
import { pickSurfaces, surfaceRoles } from "@/lib/assets/surfaces";
import type { GameSpec, StageKind } from "@/lib/stage/types";

export const SPACE_USD = 0.04;
export const SPACE_TOOLS = ["interior", "city", "terrain", "creature", "track", "arena", "tower", "planet", "level"] as const;
export type SpaceToolName = (typeof SPACE_TOOLS)[number];
export const BLOCK_TOOLS: SpaceToolName[] = ["track", "arena", "tower", "planet", "level"];
/** The furniture roles the engine draws in a room (engine/src/99997c-place-forms.js bpwFurnish). */
export const ROOM_ROLES = ["hub", "corridor", "command", "reactor", "hangar", "cargo", "bunks", "garden", "med", "workshop", "archive", "shrine", "airlock", "living", "kitchen", "bedroom", "bathroom", "dining", "reception", "throne", "classroom", "gallery"] as const;
/** The engine's interior kinds (how floors, walls and lights are drawn). */
export const INTERIOR_KINDS = ["house", "lab", "shop", "station", "castle"] as const;
export const FEATURE_KINDS = ["peak", "ridge", "plateau", "basin", "crater", "cliff", "valley", "mesa"] as const;
export const GRADES = ["sunny", "overcast", "golden", "storm", "space", "deep", "cavern", "tropic", "dusty", "crisp", "mars"] as const;
export const WEATHERS = ["clear", "rain", "snow", "fog", "storm"] as const;

export interface SpaceRoom { name: string; role: (typeof ROOM_ROLES)[number]; floor: number; size: "s" | "m" | "l" }
export interface SpaceThing { room?: string; name: string; description: string; count: number; size: number }
export interface SpaceFeature { kind: (typeof FEATURE_KINDS)[number]; x: number; z: number; r: number; h: number; toX?: number; toZ?: number }
export interface SpacePlan {
  by: "model" | "gdd"; tools: SpaceToolName[]; describe: string; size: number;
  interior?: { kind: (typeof INTERIOR_KINDS)[number]; floors: number; height: number; hall: string; wayUp: "stairs" | "lift" | "both"; colors: { floor: string; wall: string; trim: string; light: string }; extras: { pipes: boolean; strips: boolean; hazard: boolean }; rooms: SpaceRoom[]; things: SpaceThing[] };
  /** FIXIN: a city: streets in a grid between blocks of tall buildings, an urban ground, the design's own places on it (a plaza, a bank tower in the middle). */
  city?: { blocks: number; street: number; towerMin: number; towerMax: number; neon: boolean; wet: boolean; ground: "asphalt" | "pavement" | "concrete" | "cobble"; places: { name: string; x: number; z: number; r: number; tall: boolean }[] };
  terrain?: { relief: number; features: SpaceFeature[]; ground: (typeof SURFACE_NAMES)[number]; plants: (typeof PLANT_NAMES)[number]; density: number; grade: (typeof GRADES)[number]; weather?: (typeof WEATHERS)[number]; water: { kind: "lake" | "river" | "pool" | "lava"; x: number; z: number; r: number; toX?: number; toZ?: number }[]; /** FIX-CODER: land masses in a sea (an island, an archipelago), or floating in the sky when floating */ islands?: { x: number; z: number; r: number; h: number }[]; floating?: boolean; creature?: { name: string; length: number; speed: number } };
}

export const SPACE_SYSTEM = `You are the level architect of a small, very good game studio. You build the SPACE of one 3D browser game from its game design document: the ground, the walls, the floors and the shape of the place the player stands in. You never use a default: no island, no village, no open meadow unless the design asks for it.
You build with the engine's tools, combined freely and listed in order in "tools":
- interior: the inside of one building or vessel. Floors (1 to 6), a hall on every floor with rooms off both sides, stairs and or lifts between floors. Every space of the design that is indoors becomes a room (or several) with the design's own name, on the floor the design puts it, with a furniture role from the list and a size (s, m, l). "things" are the objects that make each room THIS room (a stamping press, a chart wall, a launch ramp): one to three per important room, each described for a 3D artist, with a count and a size in metres.
- terrain: open ground. relief 0 (flat) to 1 (steep mountains), height features at coordinates in metres (centre 0, inside +-size/2): peaks, ridges (from x,z to to_x,to_z), plateaus, basins, craters, cliffs, valleys (a cut from x,z to to_x,to_z), mesas; water (lake, pool, lava, river from x,z to to_x,to_z); the ground surface, what grows and how densely, the light grade and the weather. Lay the features so the design's spaces have the ground they need (a duel clearing is flat, a shrine sits on a height, a storm valley is cut between ridges). An island or an archipelago is islands (land masses at coordinates, a radius and a height) standing in the sea; floating:true makes them float over nothing.
- city: streets and blocks of a city (any era: a neon megacity, a modern downtown, an old stone town): blocks per side (2 to 6), street width in metres, the height range of its buildings, neon signs or not, wet streets or not, the ground (asphalt, pavement, concrete, cobble), and the design's own places in it at coordinates (a plaza, a bank tower, a market square), tall:true for a place that is one tall building. Use terrain fields for the light and the weather.
- creature: the world is the back of a giant creature walking over the land below (give its kind, length in metres and walking speed); use terrain fields for the land below.
- engine blocks, each a ready-made kind of place with its own look and play: track (a closed race circuit with kerbs, barriers and grandstands, for racing), arena (a stylised fighting-game ring: a raised stone ring with breakable pillars, made for flying energy-blast fighters, with a far backdrop), tower (a tall hollow tower climbed on the inside: galleries, bridges, gears, steam vents), planet (alien ground of craters, dunes, crystal or ice under a sky with planets), level (a shooter level of rooms, corridors and cover). Describe what they should be in "describe".
Use interior ONLY when the design's world is indoors (its framing is interior): a building that stands in a city or a landscape is a place of that city or terrain, never the whole world. Build the design's OWN place with interior, city or terrain whenever those can make it (a sword duel in a forest clearing is terrain with a flat clearing, not the fighting ring). Use a block only when the design needs exactly what that block is. The size is the design's.
The hall of an interior is the corridor joining the rooms: name it apart from every room.
Original content only, no names of other works. Write in English (the room names as the design writes them). Keep text short. Never use a long dash. Return the world_space tool.`;

const S = { type: "string" } as const, N = { type: "number" } as const;
export const SPACE_TOOL = { name: "world_space", description: "The space of this one game, built with the engine's tools.", input_schema: { type: "object", required: ["tools", "describe", "size"], properties: {
  tools: { type: "array", items: { type: "string", enum: [...SPACE_TOOLS] }, description: "the tools, in order" }, describe: { type: "string", description: "the space in one or two sentences" }, size: { type: "number", description: "metres across" },
  interior_kind: { type: "string", enum: [...INTERIOR_KINDS] }, floors: N, storey_height: { type: "number", description: "metres per floor, 2.8 to 8" }, hall_name: S, way_up: { type: "string", enum: ["stairs", "lift", "both"] },
  floor_color: S, wall_color: S, trim_color: S, light_color: S, pipes: { type: "boolean" }, light_strips: { type: "boolean" }, hazard_stripes: { type: "boolean" },
  rooms: { type: "array", items: { type: "object", required: ["name", "role", "floor", "size"], properties: { name: S, role: { type: "string", enum: [...ROOM_ROLES] }, floor: { type: "number", description: "0 is the ground floor" }, size: { type: "string", enum: ["s", "m", "l"] } } } },
  things: { type: "array", items: { type: "object", required: ["room", "name", "description", "count", "size"], properties: { room: S, name: S, description: S, count: N, size: N } } },
  relief: N, features: { type: "array", items: { type: "object", required: ["kind", "x", "z", "r", "h"], properties: { kind: { type: "string", enum: [...FEATURE_KINDS] }, x: N, z: N, r: N, h: N, to_x: N, to_z: N } } },
  ground: { type: "string", enum: [...SURFACE_NAMES] }, plants: { type: "string", enum: [...PLANT_NAMES] }, plant_density: N, light_grade: { type: "string", enum: [...GRADES] }, weather: { type: "string", enum: [...WEATHERS] },
  water: { type: "array", items: { type: "object", required: ["kind", "x", "z", "r"], properties: { kind: { type: "string", enum: ["lake", "river", "pool", "lava"] }, x: N, z: N, r: N, to_x: N, to_z: N } } },
  islands: { type: "array", description: "land masses standing in a sea (an island or an archipelago); with floating true they float in the sky over nothing", items: { type: "object", required: ["x", "z", "r", "h"], properties: { x: N, z: N, r: N, h: N } } }, floating: { type: "boolean" },
  creature: S, creature_length: N, creature_speed: N,
  city_blocks: N, street_width: N, building_min: { type: "number", description: "metres" }, building_max: { type: "number", description: "metres" }, neon_signs: { type: "boolean" }, wet_streets: { type: "boolean" }, city_ground: { type: "string", enum: ["asphalt", "pavement", "concrete", "cobble"] },
  city_places: { type: "array", items: { type: "object", required: ["name", "x", "z", "r"], properties: { name: S, x: N, z: N, r: N, tall: { type: "boolean" } } } } } } };

const noDash = (t: unknown, n = 300) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").trim().slice(0, n);
const clamp = (v: unknown, a: number, b: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : d; };
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const hex = (v: unknown, d: string) => (/^#[0-9a-f]{6}$/i.test(String(v ?? "")) ? String(v) : d);
const r1 = (v: number) => Math.round(v * 10) / 10;
/** FIXIN: a colour lifted to at least this luminance (keeping its hue), so a "dark concrete" room is dark but readable, never a black box. */
export function liftHex(h: string, min: number): string { const n = parseInt(h.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255), lin = c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))), L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]; if (L >= min) return h; const k = min / Math.max(L, 1e-4), out = lin.map((v) => Math.min(1, Math.max(v, 0.004) * k)).map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); return "#" + out.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join(""); }
const lc = (t: string) => t.toLowerCase();

/** The model's answer made safe, and what is wrong with it (for one repair). Shape checks and the GDD's own spaces only: never content by keywords. */
export function checkSpace(raw: unknown, g: GDD): { plan: SpacePlan; faults: string[] } {
  const p = (raw ?? {}) as Record<string, any>, faults: string[] = [], size = clamp(p.size, 30, 800, g.world.size), half = size / 2 - 6;
  let tools = [...new Set((Array.isArray(p.tools) ? p.tools : []).filter((t: unknown) => SPACE_TOOLS.includes(t as SpaceToolName)))] as SpaceToolName[];
  if (!tools.length) { faults.push("name at least one tool"); tools = [g.world.framing === "interior" ? "interior" : "terrain"]; }
  const plan: SpacePlan = { by: "model", tools, describe: noDash(p.describe, 400) || g.world.layout, size };
  if (tools.includes("interior")) {
    const floors = Math.round(clamp(p.floors, 1, 6, 1));
    const rooms: SpaceRoom[] = (Array.isArray(p.rooms) ? p.rooms : []).slice(0, 36).map((r: any) => ({ name: noDash(r?.name, 50), role: oneOf(r?.role, ROOM_ROLES, "hub"), floor: Math.round(clamp(r?.floor, 0, floors - 1, 0)), size: oneOf(r?.size, ["s", "m", "l"] as const, "m") })).filter((r: SpaceRoom) => r.name);
    const things: SpaceThing[] = (Array.isArray(p.things) ? p.things : []).slice(0, 16).map((t: any) => ({ room: noDash(t?.room, 50) || undefined, name: noDash(t?.name, 50), description: noDash(t?.description, 300), count: Math.round(clamp(t?.count, 1, 8, 1)), size: clamp(t?.size, 0.3, 5, 1.2) })).filter((t: SpaceThing) => t.name);
    const hall0 = noDash(p.hall_name, 40) || "hall", hall = rooms.some((r) => lc(r.name) === lc(hall0)) ? "main corridor" : hall0; /* live: the model named the hall after one of its rooms */
    plan.interior = { kind: oneOf(p.interior_kind, INTERIOR_KINDS, "lab"), floors, height: clamp(p.storey_height, 2.8, 8, 3.4), hall, wayUp: oneOf(p.way_up, ["stairs", "lift", "both"] as const, "stairs"),
      colors: { floor: liftHex(hex(p.floor_color, "#6f7680"), 0.035), wall: liftHex(hex(p.wall_color, "#d9dde2"), 0.06), trim: hex(p.trim_color, "#3a4048"), light: liftHex(hex(p.light_color, "#f4f8ff"), 0.35) }, extras: { pipes: !!p.pipes, strips: !!p.light_strips, hazard: !!p.hazard_stripes }, rooms, things };
    if (rooms.length < 2) faults.push("an interior needs at least 2 rooms");
    if (g.world.framing !== "interior" && !tools.some((t) => t !== "interior")) faults.push(`the design's world is ${g.world.framing}, not indoors: build its place with city or terrain (a building in it is one of its places)`);
    const missing = g.world.spaces.filter((s) => !rooms.some((r) => lc(r.name).includes(lc(s.name)) || lc(s.name).includes(lc(r.name))));
    if (missing.length && g.world.framing === "interior") faults.push(`every space of the design is a room: missing ${missing.map((s) => s.name).join(", ")}`);
    for (let f = 0; f < floors; f++) if (!rooms.some((r) => r.floor === f)) { faults.push(`floor ${f} has no rooms`); break; }
  }
  if (tools.includes("city")) {
    const blocks = Math.round(clamp(p.city_blocks, 2, 6, 4)), street = clamp(p.street_width, 6, 24, 12), bmin = clamp(p.building_min, 6, 200, 18), bmax = clamp(p.building_max, bmin, 260, Math.max(bmin, 70));
    const places = (Array.isArray(p.city_places) ? p.city_places : []).slice(0, 10).map((q: any) => ({ name: noDash(q?.name, 50), x: clamp(q?.x, -half, half, 0), z: clamp(q?.z, -half, half, 0), r: clamp(q?.r, 4, size * 0.3, 14), tall: !!q?.tall })).filter((q: { name: string }) => q.name);
    plan.city = { blocks, street, towerMin: bmin, towerMax: bmax, neon: !!p.neon_signs, wet: !!p.wet_streets, ground: oneOf(p.city_ground, ["asphalt", "pavement", "concrete", "cobble"] as const, "asphalt"), places };
    if (!tools.includes("terrain")) tools.push("terrain");
  }
  if (tools.some((t) => t === "terrain" || t === "creature" || BLOCK_TOOLS.includes(t))) {
    const feat = (Array.isArray(p.features) ? p.features : []).slice(0, 16).map((f: any) => ({ kind: oneOf(f?.kind, FEATURE_KINDS, "peak"), x: clamp(f?.x, -half, half, 0), z: clamp(f?.z, -half, half, 0), r: clamp(f?.r, 4, size * 0.6, 30), h: clamp(f?.h, 0.5, 120, 10), ...(f?.to_x != null ? { toX: clamp(f.to_x, -half, half, 0), toZ: clamp(f.to_z, -half, half, 0) } : {}) }));
    const water = (Array.isArray(p.water) ? p.water : []).slice(0, 4).map((w: any) => ({ kind: oneOf(w?.kind, ["lake", "river", "pool", "lava"] as const, "lake"), x: clamp(w?.x, -half, half, 0), z: clamp(w?.z, -half, half, 0), r: clamp(w?.r, 2, size * 0.3, 12), ...(w?.to_x != null ? { toX: clamp(w.to_x, -half, half, 0), toZ: clamp(w.to_z, -half, half, 0) } : {}) }));
    const islands = (Array.isArray(p.islands) ? p.islands : []).slice(0, 12).map((q: any) => ({ x: clamp(q?.x, -half, half, 0), z: clamp(q?.z, -half, half, 0), r: clamp(q?.r, 6, size * 0.45, 30), h: clamp(q?.h, 1, 60, 4) }));
    const town = !!plan.city; /* a city stands on flat paved ground: no meadow under its streets */
    plan.terrain = { relief: town ? Math.min(0.05, clamp(p.relief, 0, 1, 0)) : clamp(p.relief, 0, 1, 0.3), features: town ? [] : feat, ground: town ? oneOf(plan.city!.ground, SURFACE_NAMES, "pavement") : oneOf(p.ground, SURFACE_NAMES, "grass"), plants: town ? oneOf("none", PLANT_NAMES, "none") : oneOf(p.plants, PLANT_NAMES, "none"), density: clamp(p.plant_density, 0, 1, 0.4), grade: oneOf(p.light_grade, GRADES, "sunny"), weather: WEATHERS.includes(p.weather) ? p.weather : undefined, water, ...(islands.length && !town ? { islands, ...(p.floating ? { floating: true } : {}) } : {}),
      ...(tools.includes("creature") ? { creature: { name: noDash(p.creature, 40) || "creature", length: clamp(p.creature_length, 30, 300, 90), speed: clamp(p.creature_speed, 0.2, 6, 1.5) } } : {}) };
    if (tools.includes("terrain") && plan.terrain.relief > 0.25 && !feat.length) faults.push("a terrain with relief needs its height features at coordinates");
    /* FIX-COMP: live, a design of floating cloud islands became one rolling basin of plateaus (a candy land): a floating world floats, an island world stands in a sea */
    if (g.world.framing === "floating" && !(plan.terrain.islands?.length && plan.terrain.floating)) faults.push("the design's world floats: give its places as islands (x, z, r, h) with floating true, sky below, the start on the biggest");
    if (g.world.framing === "island" && !plan.terrain.islands?.length) faults.push("the design's world is an island or islands: give them as islands standing in the sea");
  }
  return { plan, faults };
}

/** DETEMPLATE-2: the design's land field as the engine's ground surface (a technical mapping of one field, not a reading of words) */
const LAND_GROUND: Record<string, string> = { ground: "dirt", rock: "rock", sand: "sand", snow: "snow", ice: "ice", cloud: "snow", water: "coral", pavement: "pavement", metal: "deck", crystal: "ice", organic: "moss", lava: "lavarock" };
/** No model answered: the GDD's own structure carried over as it is (its framing, its spaces, its size). Never reads the player's words. */
/** 12 Dec 2026, the owner ("oavsett prompt blir det nästan samma"): the climate of a world read from all its design's words (layout, places,
 *  time, weather, look), so a volcano is black rock with dead trees under a red grade, a tundra snow with pines, a haunted valley foggy
 *  with dead trees, a candy land sugar with blossom. Only what the words name; anything unnamed keeps the plain defaults. */
/** 12 Dec 2026: the time of day, the sky and the leaves the words name (a moonlit valley is night, an autumn village has orange leaves, a
 *  crypto world is a neon night). Only what is named; the rest keeps the plan's own. */
export function moodOf(text: string): { time?: "night" | "dusk"; sky?: [string, string]; foliage?: [string, string]; theme?: "crypto" | "japan" | "volcano" } {
  const t = lc(text), out: ReturnType<typeof moodOf> = {}, neon = /\b(neon|cyber\w*|crypto|degen|meme ?coins?|memecoin|blockchain|synthwave|vaporwave)\b/.test(t);
  if (/\b(night|nights|moonlit|moonlight|midnight|nocturnal|starlit|starry|after dark)\b/.test(t) || (neon && !/\b(day|daytime|sunny|noon)\b/.test(t))) { out.time = "night"; out.sky = neon ? ["#0a0822", "#4a1470"] : ["#0b1030", "#2b3366"]; }
  else if (/\b(dusk|sunset|twilight|golden hour|evening|sundown)\b/.test(t)) { out.time = "dusk"; out.sky = ["#3a3f7a", "#ff9a5a"]; }
  if (/\b(lava|magma|volcan\w*|hellscape|hell|inferno|brimstone|ash ?fall)\b/.test(t) && !neon) { if (out.time === "night") out.sky = ["#1a0505", "#7a1a0a"]; else { out.time = "dusk"; out.sky = ["#2a0a06", "#ff4a1a"]; } } /* a volcanic sky glows red, by day too */
  if (/\b(lava|magma|volcan\w*|hellscape|inferno|brimstone|ash ?fall|scorched)\b/.test(t) && !neon) out.foliage = ["#4a3a30", "#241a14"]; /* charred leaves */
  else if (/\b(autumn|fall foliage|harvest|october|maple)\b/.test(t)) out.foliage = ["#d9762e", "#a8461f"];
  else if (/\b(cherry|sakura|blossom)\b/.test(t)) out.foliage = ["#f5b6cf", "#d98aa8"];
  else if (neon) out.foliage = ["#3dff9a", "#1f9a6a"];
  if (/\b(crypto|degen|meme ?coins?|memecoin|blockchain|candle ?charts?|green candles|to the moon|defi|token)\b/.test(t)) out.theme = "crypto";
  else if (/\b(bamboo|japan\w*|shrines?|samurai|zen|torii|shogun|ninja village|edo)\b/.test(t)) out.theme = "japan";
  else if (/\b(lava|magma|volcan\w*|hellscape|inferno|brimstone|ash ?fall)\b/.test(t)) out.theme = "volcano";
  return out;
}
export function climateOf(text: string): { ground?: (typeof SURFACE_NAMES)[number]; plants?: (typeof PLANT_NAMES)[number]; density?: number; grade?: (typeof GRADES)[number]; weather?: (typeof WEATHERS)[number]; relief?: number } {
  const t = lc(text), has = (re: RegExp) => re.test(t), out: ReturnType<typeof climateOf> = {};
  if (has(/\b(crypto|degen|meme ?coins?|memecoin|blockchain|candle ?charts?|green candles|to the moon|whale|token|defi|nft)\b/)) Object.assign(out, { ground: "marble", plants: "crystals", density: 0.45, grade: "overcast" });
  else if (has(/\b(lava|magma|volcan\w*|basalt|hellscape|hell|inferno|brimstone|ash ?fall|scorched)\b/)) Object.assign(out, { ground: "lavarock", plants: "dead", density: 0.15, grade: "mars", relief: 0.55 });
  else if (has(/\b(candy|sweets?|sugar|lollipop|gumdrop|chocolate|cupcake|dessert)\b/)) Object.assign(out, { ground: "sugar", plants: "blossom", density: 0.45, grade: "sunny" });
  else if (has(/\b(tundra|arctic|frozen|glacier|icy|snowy|snowfields?|winter|blizzard|frost\w*|polar)\b/)) Object.assign(out, { ground: "snow", plants: "pine", density: 0.3, grade: "crisp", weather: "snow" });
  else if (has(/\b(canyon|mesa|badlands|red rock|sandstone|western|wild west|frontier|saloon)\b/)) Object.assign(out, { ground: "redrock", plants: "cacti", density: 0.18, grade: "dusty", relief: 0.55 });
  else if (has(/\b(desert|dunes?|sahara|oasis|arid)\b/)) Object.assign(out, { ground: "sand", plants: "cacti", density: 0.15, grade: "dusty", relief: 0.3 });
  else if (has(/\b(wasteland|post[- ]apocalyptic|apocalypse|ruined world|dust ?bowl)\b/)) Object.assign(out, { ground: "dust", plants: "dead", density: 0.15, grade: "dusty" });
  else if (has(/\b(haunted|gothic|vampire|cursed|graveyard|cemetery|undead|necro\w*|spooky|horror)\b/)) Object.assign(out, { ground: "heath", plants: "dead", density: 0.35, grade: "overcast", weather: "fog" });
  else if (has(/\b(swamp|bog|marsh|bayou|mire)\b/)) Object.assign(out, { ground: "mud", plants: "dead", density: 0.4, grade: "overcast", weather: "fog" });
  else if (has(/\b(tropic\w*|beach|palm|coast|lagoon|caribbean|paradise)\b/)) Object.assign(out, { ground: "sand", plants: "palms", density: 0.4, grade: "tropic" });
  else if (has(/\b(jungle|rainforest)\b/)) Object.assign(out, { ground: "moss", plants: "palms", density: 0.75, grade: "tropic" });
  else if (has(/\b(bamboo|japan\w*|shrine|samurai|zen|torii)\b/)) Object.assign(out, { ground: "moss", plants: "bamboo", density: 0.6, grade: "crisp", weather: has(/mist|fog/) ? "fog" : undefined });
  else if (has(/\b(cherry|sakura|blossom|spring)\b/)) Object.assign(out, { ground: "meadow", plants: "blossom", density: 0.5, grade: "sunny" });
  else if (has(/\b(mushroom|fungal|fungus|toadstool)\b/)) Object.assign(out, { ground: "moss", plants: "mushrooms", density: 0.55, grade: "golden" });
  else if (has(/\b(crystal|gem|geode)\b/)) Object.assign(out, { ground: "rock", plants: "crystals", density: 0.4, grade: "crisp" });
  else if (has(/\b(alpine|mountains?|peaks?|highlands?|nordic|norse|viking|fjord)\b/)) Object.assign(out, { ground: "heath", plants: "pine", density: 0.45, grade: "crisp", relief: 0.65 });
  else if (has(/\b(autumn|fall foliage|harvest|october)\b/)) Object.assign(out, { ground: "meadow", plants: "round", density: 0.5, grade: "golden" });
  else if (has(/\b(dark forest|pine forest|taiga|boreal|evergreen)\b/)) Object.assign(out, { ground: "moss", plants: "pine", density: 0.7, grade: "overcast" });
  else if (has(/\b(forest|woods?|woodland|grove)\b/)) Object.assign(out, { ground: "moss", plants: "round", density: 0.7 });
  else if (has(/\b(farm\w*|village|countryside|meadow|pasture|cozy|cosy)\b/)) Object.assign(out, { ground: "meadow", plants: "round", density: 0.3, grade: "golden" });
  if (has(/\b(storm|thunder|lightning)\b/)) Object.assign(out, { weather: "storm", grade: "storm" }); else if (has(/\b(rain\w*|downpour|monsoon)\b/)) Object.assign(out, { weather: "rain", grade: out.grade && out.grade !== "sunny" ? out.grade : "overcast" }); else if (!out.weather && has(/\b(mist\w*|fog\w*|haze)\b/)) out.weather = "fog";
  return out;
}
export function spaceByGdd(g: GDD): SpacePlan {
  /* FIX-CODER: live, with no model answering, an archipelago design became an empty plain (and one world a black void with a few models).
     With no model the space is still built from the design's own structure: its framing, its spaces, its layout, its time and weather.
     The design's text is the designer's, never the player's words. Run through checkSpace like a model's answer, so it is the same shape. */
  const W = g.world, size = W.size, half = size / 2 - 10, L = lc(`${W.layout} ${W.scale} ${W.spaces.map((x) => `${x.name} ${x.look ?? ""}`).join(" ")}`), w = lc(W.weather), tm = lc(W.time), sp = W.spaces.slice(0, 10);
  const weather = WEATHERS.find((x) => w.includes(x)) ?? (/thunder/.test(w) ? "storm" : /mist|haze/.test(w) ? "fog" : undefined);
  const grade = W.framing === "underwater" ? "deep" : W.framing === "underground" ? "cavern" : W.framing === "space" ? "space" : weather === "storm" ? "storm" : weather === "rain" || weather === "fog" ? "overcast" : /dusk|sunset|dawn|golden/.test(tm) ? "golden" : /desert|dust/.test(L) ? "dusty" : /tropic|jungle|reef/.test(L) ? "tropic" : "sunny";
  const ring = (i: number, n: number, r: number) => { const a = (i / Math.max(1, n)) * Math.PI * 2; return { x: Math.round(Math.cos(a) * r), z: Math.round(Math.sin(a) * r) }; };
  const common = { light_grade: grade, weather, describe: W.layout };
  let raw: Record<string, unknown>;
  if (W.framing === "interior") raw = { tools: ["interior"], interior_kind: /house|home|flat|apartment/.test(L) ? "house" : /shop|store|bar|cafe/.test(L) ? "shop" : /ship|station|deck/.test(L) ? "station" : /castle|keep|hall of/.test(L) ? "castle" : "lab", floors: Math.min(4, Math.max(1, Math.ceil(sp.length / 4))), rooms: sp.map((x, i) => ({ name: x.name, role: "hub", floor: Math.floor(i / 4), size: "m" })), ...common };
  else if (W.framing === "floating") { const n = Math.min(6, Math.max(3, sp.length)); raw = { tools: ["terrain"], floating: true, islands: Array.from({ length: n }, (_, i) => (i === 0 ? { x: 0, z: 0, r: size * 0.14, h: 20 } : { ...ring(i - 1, n - 1, half * 0.6), r: size * 0.09, h: 14 + (i % 3) * 8 })), ground: W.land ? LAND_GROUND[W.land] ?? "grass" : "grass", plants: W.land ? "none" : "round", plant_density: 0.3, relief: 0.1, ...common }; }
  else if (W.framing === "island" || (!W.land && /archipelago|islands?\b|atoll|islets?/.test(L))) { const many = /archipelago|islands\b|islets|atoll/.test(L) || sp.length >= 3, n = many ? Math.min(6, Math.max(3, sp.length)) : 1; raw = { tools: ["terrain"], islands: Array.from({ length: n }, (_, i) => (i === 0 ? { x: 0, z: 0, r: many ? size * 0.16 : size * 0.32, h: 4 } : { ...ring(i - 1, n - 1, half * 0.62), r: size * 0.1, h: 3 })), ground: "sand", plants: /tropic|palm|beach/.test(L) ? "palms" : "round", plant_density: 0.35, relief: 0.15, ...common }; }
  /* a track, an arena, a climb or a planet with no architect: open ground the world designer lays its own stage on (core-pipeline) */
  else if (["track", "arena", "vertical", "space"].includes(W.framing)) raw = { tools: ["terrain"], relief: W.framing === "arena" ? 0 : 0.1, ground: W.framing === "space" ? "rock" : W.framing === "arena" ? "rock" : "grass", plants: "none", ...common };
  else if (W.land ? W.land === "pavement" : /\b(city|cities|street|streets|downtown|metropolis|megacity|city block|district|urban|skyscrapers?|towers? of glass)\b/.test(L)) raw = { tools: ["city"], city_blocks: 4, street_width: 12, building_min: 20, building_max: /mega|skyscraper|tower/.test(L) ? 140 : 60, neon_signs: /neon|cyber|night/.test(`${L} ${tm}`), wet_streets: weather === "rain" || weather === "storm", city_ground: /cobble|old town|medieval/.test(L) ? "cobble" : "asphalt", city_places: sp.map((x, i) => ({ name: x.name, ...ring(i, sp.length, half * 0.45), r: 12, tall: /tower|bank|hq|skyscraper|spire/.test(lc(`${x.name} ${x.look ?? ""}`)) })), ...common };
  else raw = { tools: ["terrain"], relief: /mountain|peak|cliff|canyon|ridge/.test(L) ? 0.6 : /hill|valley/.test(L) ? 0.4 : 0.2, features: sp.map((x, i) => ({ kind: /peak|summit|mountain/.test(lc(x.name)) ? "peak" : /valley|gorge/.test(lc(x.name)) ? "valley" : "plateau", ...ring(i, sp.length, half * 0.55), r: Math.max(10, size * 0.08), h: 4 })),
    ground: W.land ? LAND_GROUND[W.land] ?? "grass" : W.framing === "underground" ? "rock" : /desert|dune/.test(L) ? "sand" : /snow|ice|tundra/.test(L) ? "snow" : /swamp|bog|marsh/.test(L) ? "mud" : "grass", plants: /bamboo/.test(L) ? "bamboo" : /forest|wood|jungle/.test(L) ? "pine" : /desert/.test(L) ? "cacti" : W.framing === "underground" ? "mushrooms" : "round", plant_density: /forest|jungle|bamboo/.test(L) ? 0.7 : 0.35, water: /lake|pond/.test(L) ? [{ kind: "lake", x: 0, z: Math.round(half * 0.3), r: 14 }] : /river|stream/.test(L) ? [{ kind: "river", x: -half, z: 0, r: 6, to_x: half, to_z: 0 }] : [], ...common };
  /* the climate the design's words name (not for interiors, cities, tracks, arenas or space) */
  if (Array.isArray(raw.tools) && (raw.tools as string[])[0] === "terrain" && !W.land && !["track", "arena", "vertical", "space", "underground", "underwater"].includes(W.framing)) { const c = climateOf(`${L} ${tm} ${w} ${lc(g.art?.lighting ?? "")} ${lc(g.art?.reference ?? "")}`), isl = !!raw.islands;
    if (c.ground && !(isl && !["snow", "lavarock", "sugar", "marble"].includes(c.ground))) raw.ground = c.ground; if (c.plants) raw.plants = c.plants; if (c.density != null) raw.plant_density = c.density; if (c.grade && raw.light_grade === "sunny") raw.light_grade = c.grade; if (c.weather && !raw.weather) raw.weather = c.weather; if (c.relief != null && !isl && !raw.floating) raw.relief = Math.max(Number(raw.relief) || 0, c.relief);
    if (c.ground === "lavarock" && !isl && !(Array.isArray(raw.water) && (raw.water as unknown[]).length)) raw.water = [{ kind: "lava", x: -half * 0.85, z: half * 0.42, r: 5, to_x: half * 0.85, to_z: half * 0.55 }, { kind: "lava", x: half * 0.45, z: -half * 0.45, r: 13 }, { kind: "lava", x: half * 0.3, z: half * 0.32, r: 9 }]; /* a volcanic land has lava you can see from the start, never at it */ }
  return { ...checkSpace({ size, ...raw }, g).plan, by: "gdd" };
}

export function spaceUser(g: GDD, gddLines: string[], visual: string[] = []): string {
  return `THE GAME DESIGN DOCUMENT:\n${gddLines.join("\n").slice(0, 6000)}\n` + (visual.length ? `\nVISUAL RESEARCH: ${visual.join("; ").slice(0, 800)}\n` : "") + `\nThe design's framing is ${g.world.framing}, about ${g.world.size} m. Build its space. Return the world_space tool.`;
}

export type SpaceWriter = (system: string, user: string) => Promise<unknown>;
const writerOf = (sink: ModelCall[], signal?: AbortSignal): SpaceWriter => async (system, user) => (await callTool<unknown>({ system, user, tool: SPACE_TOOL, maxTokens: 5000, signal, meter: { label: "Level architect", sink } })).input;
/** The space: one writing and one repair. With no model the GDD's own structure is used (never the player's words). Never throws. */
export async function designSpace(g: GDD, lines: string[], o: { sink: ModelCall[]; write?: SpaceWriter; signal?: AbortSignal; visual?: string[] }): Promise<{ plan: SpacePlan; faults: string[]; error?: string }> {
  const write = o.write ?? (globalThis as { __PROMIS_SPACE_WRITE?: SpaceWriter }).__PROMIS_SPACE_WRITE /* tests only */ ?? (hasModel() ? writerOf(o.sink, o.signal) : null);
  if (!write) return { plan: spaceByGdd(g), faults: [], error: "no model" };
  const user = spaceUser(g, lines, o.visual); let best: { plan: SpacePlan; faults: string[] } | null = null, error: string | undefined;
  for (let round = 0; round < 2; round++) {
    try { const r = checkSpace(await write(SPACE_SYSTEM, round === 0 || !best ? user : `${user}\n\nYour first space had these faults, fix them and return the whole space again:\n- ${best.faults.join("\n- ")}`), g); if (!best || r.faults.length <= best.faults.length) best = r; if (!best.faults.length) break; }
    catch (e) { error = String((e as { detail?: string }).detail ?? (e as Error).message).slice(0, 200); }
  }
  if (!best) return { plan: spaceByGdd(g), faults: [], error: error ?? "no answer" };
  /* FIX-COMP: still no floating or sea islands after the repair round: the design's own structure wins over a wrong land */
  if (best.faults.some((f) => /floats:|island or islands/.test(f))) { const own = spaceByGdd(g); if (own.terrain?.islands?.length) best = { plan: { ...best.plan, tools: own.tools, terrain: { ...(best.plan.terrain ?? own.terrain!), islands: own.terrain!.islands, ...(own.terrain!.floating ? { floating: true } : {}), features: [] } }, faults: best.faults.filter((f) => !/floats:|island or islands/.test(f)) }; }
  /* a design space the model left out is still in the world: an indoor design's missing spaces become rooms on the emptiest floor */
  const I = best.plan.interior; if (I && g.world.framing === "interior") for (const s of g.world.spaces) if (!I.rooms.some((r) => lc(r.name).includes(lc(s.name)) || lc(s.name).includes(lc(r.name)))) { const counts = Array.from({ length: I.floors }, (_, f) => I.rooms.filter((r) => r.floor === f).length); I.rooms.push({ name: s.name, role: "hub", floor: counts.indexOf(Math.min(...counts)), size: "m" }); }
  return { ...best, error };
}

/* ---------- builders ---------- */

const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "thing";
const SIZE_W = { s: 6, m: 9, l: 13 } as const;
type Room = NonNullable<Blueprint["interior"]>["rooms"][number];
/** the engine's interior, with the stairs it walks (engine/src/99997c-place-forms.js) */
export type Inside = NonNullable<Blueprint["interior"]> & { stairs?: { x0: number; x1: number; z: number; w: number; from: number; to: number }[] };

/** The interior from the plan: per floor a hall along x with the design's rooms off both sides (the same outline on every floor), a
    stairwell at the west end joining each floor to the next (and lifts at the east end when asked), doors from every room into its hall,
    and the things of each room inside it, on its own floor. */
export function buildSpaceInterior(I: NonNullable<SpacePlan["interior"]>, seed = 1) {
  const R = rng(seed ^ 0x5bace), floors = I.floors, H = I.height, gap = H + 0.4, hallD = H >= 5 ? 6 : 3.4, stairs = floors > 1 && I.wayUp !== "lift", liftsOn = floors > 1 && I.wayUp !== "stairs";
  const stairLen = r1(Math.ceil(gap / 0.28) * 0.36), stairW = r1(stairLen + 1.6), deep = I.rooms.some((r) => r.size === "l") ? 10 : 8;
  /* each floor's rooms, the stairwell first on the north side, the rest balanced between the two sides by width */
  const sides: { n: (SpaceRoom & { w: number; stair?: boolean })[]; s: (SpaceRoom & { w: number })[] }[] = [];
  for (let f = 0; f < floors; f++) {
    const mine = I.rooms.filter((r) => r.floor === f), n: (SpaceRoom & { w: number; stair?: boolean })[] = [], s: (SpaceRoom & { w: number })[] = [];
    if (stairs) n.push({ name: f ? `stairwell, floor ${f + 1}` : "stairwell", role: "hub", floor: f, size: "s", w: stairW, stair: true });
    for (const r of (mine.length ? mine : [{ name: `floor ${f + 1}`, role: "hub", floor: f, size: "l" } as SpaceRoom])) { const w = SIZE_W[r.size], sn = n.reduce((a, b) => a + b.w, 0), ss = s.reduce((a, b) => a + b.w, 0); (sn <= ss ? n : s).push({ ...r, w }); }
    sides.push({ n, s });
  }
  const W = Math.max(14, ...sides.flatMap((q) => [q.n.reduce((a, b) => a + b.w, 0), q.s.reduce((a, b) => a + b.w, 0)]));
  const rooms: Room[] = [], doors: NonNullable<Blueprint["interior"]>["doors"] = [], stairList: { x0: number; x1: number; z: number; w: number; from: number; to: number }[] = [];
  for (let f = 0; f < floors; f++) {
    const dk = f ? { deck: f } : {};
    rooms.push({ id: `hall-${f}`, x: 0, z: 0, w: r1(W), d: hallD, name: f ? `${I.hall}, floor ${f + 1}` : I.hall, role: H >= 5 ? "hub" : "corridor", ...dk });
    for (const [side, list] of [[-1, sides[f].n], [1, sides[f].s]] as const) {
      if (!list.length) continue; const sum = list.reduce((a, b) => a + b.w, 0), fixed = list.filter((r) => (r as { stair?: boolean }).stair).reduce((a, b) => a + b.w, 0), k = sum > fixed ? (W - fixed) / (sum - fixed) : W / sum; let x = -W / 2; /* the stairwell keeps its size; the rooms share the rest */
      list.forEach((r, i) => { const w = r1((r as { stair?: boolean }).stair && sum > fixed ? r.w : r.w * k), cx = r1(x + w / 2), z = r1(side * (hallD / 2 + deep / 2)); x += w;
        const id = `f${f}-${side < 0 ? "n" : "s"}${i}`; rooms.push({ id, x: cx, z, w, d: deep, name: r.name, role: r.role, ...dk });
        doors.push({ x: (r as { stair?: boolean }).stair ? r1(cx + w / 2 - 1.2) : r1(cx + (R() - 0.5) * Math.max(0, w - 3.4)), z: r1(side * hallD / 2), along: "x", w: r.size === "l" ? 2.4 : 1.4, ...dk });
        if ((r as { stair?: boolean }).stair && f < floors - 1) { const zz = r1(z + side * (deep / 2 - 0.7)); stairList.push({ x0: r1(cx - stairLen / 2), x1: r1(cx + stairLen / 2), z: zz, w: 1.2, from: f, to: f + 1 }); } });
    }
  }
  const lifts = liftsOn ? Array.from({ length: floors - 1 }, (_, k) => ({ x: r1(W / 2 - 1.6), z: 0, from: k, to: k + 1 })) : [];
  const interior = { kind: I.kind, height: H, rooms, doors, ...(lifts.length ? { lifts } : {}), ...(stairList.length ? { stairs: stairList } : {}), floor: I.colors.floor, wall: I.colors.wall, trim: I.colors.trim, light: I.colors.light, extras: I.extras } as Inside;
  return { interior, spawn: { x: r1(-W / 2 + 1.8), z: 0, yaw: Math.PI / 2 }, gap, W };
}

/** The things of each room as made models, inside their room on its own floor, clear of the door strip. */
export function roomThings(interior: NonNullable<Blueprint["interior"]>, things: SpaceThing[], gap: number, o: { look?: string; provider?: string; seed?: number } = {}) {
  const R = rng((o.seed ?? 1) ^ 0x7417), fams: Family[] = [], props: Blueprint["props"] = [], prov = o.provider ?? "trellis", rooms = interior.rooms.filter((r) => !/^hall-/.test(r.id) && !/stairwell/i.test(r.name ?? ""));
  if (!rooms.length) return { fams, props };
  let rr = 0;
  for (const [k, t] of things.slice(0, 10).entries()) {
    const want = t.room ? lc(t.room) : "", room = (want ? rooms.find((r) => lc(r.name ?? "") === want) ?? rooms.find((r) => lc(r.name ?? "").includes(want) || want.includes(lc(r.name ?? "") || "\u0000")) : undefined) ?? rooms[rr++ % rooms.length];
    const id = `space-t${k}-${slug(t.name)}`, asset = { route: "generate", prompt: `${t.description || t.name}${o.look ? `, ${o.look}` : ""}`.slice(0, 600), provider: prov } as Blueprint["props"][number]["asset"];
    fams.push({ id, name: t.name, kind: "prop", placement: "anywhere", size: t.size, count: t.count, look: t.description.slice(0, 200), asset, provenance: "inferred" } as Family);
    const sz = Math.min(t.size, Math.max(0.5, Math.min(room.w, room.d) / 2 - 1)), hallSide = room.z > 0 ? -1 : 1;
    for (let c = 0, tries = 0; c < t.count && tries < 40; tries++) {
      const x = room.x + (R() - 0.5) * Math.max(0, room.w - sz - 2), z = room.z + (R() - 0.5) * Math.max(0, room.d - sz - 2);
      if (Math.abs(z - (room.z + hallSide * room.d / 2)) < 2.2) continue; /* the door strip on the hall side stays free */
      if (props.some((p) => Math.hypot(p.x - x, p.z - z) < (sz + ((p as { size?: number }).size ?? 1)) / 2 + 0.4 && ((p as { y?: number }).y ?? 0) === (room.deck ?? 0) * gap)) continue;
      props.push({ id: `${id}-${c}`, kind: "prop", x: r1(x), z: r1(z), ...(room.deck ? { y: r1(room.deck * gap) } : {}), yaw: r1(R() * 6.28), s: 1, provenance: "inferred", family: id, asset, size: sz, room: room.id, place: "floor" } as unknown as Blueprint["props"][number]); c++;
    }
  }
  return { fams, props };
}

/** Open ground (or the back of a walking creature over it) as a world script: the plan's relief, features, water, surface, plants and light. */
export function terrainScript(T: NonNullable<SpacePlan["terrain"]>, size: number, seed = 1): WorldScript {
  const ops: Record<string, unknown>[] = [];
  for (const f of T.features) {
    const to: [number, number] = [f.toX ?? f.x + f.r, f.toZ ?? f.z];
    if (f.kind === "peak") ops.push({ op: "peak", x: f.x, z: f.z, r: f.r, h: f.h });
    else if (f.kind === "ridge") ops.push({ op: "ridge", pts: [[f.x, f.z], to], w: f.r, h: f.h });
    else if (f.kind === "plateau" || f.kind === "mesa") ops.push({ op: "plateau", x: f.x, z: f.z, r: f.r, h: f.h, edge: f.kind === "mesa" ? Math.max(2, f.r * 0.12) : f.r * 0.3 });
    else if (f.kind === "basin") ops.push({ op: "basin", x: f.x, z: f.z, r: f.r, depth: f.h });
    else if (f.kind === "crater") ops.push({ op: "crater", x: f.x, z: f.z, r: f.r, depth: f.h });
    else if (f.kind === "cliff") ops.push({ op: "cliff", x: f.x, z: f.z, dir: Math.atan2(to[1] - f.z, to[0] - f.x), h: f.h, soft: 3 });
    else if (f.kind === "valley") ops.push({ op: "cut", pts: [[f.x, f.z], to], w: f.r, depth: f.h });
  }
  if (T.relief > 0.02) ops.push({ op: "noise", scale: Math.round(40 + (1 - T.relief) * 60), amp: +(0.4 + T.relief * 6).toFixed(2) });
  const water = T.water.map((w) => (w.kind === "river" ? { kind: "river", pts: [[w.x, w.z], [w.toX ?? w.x + w.r * 4, w.toZ ?? w.z]], w: w.r } : { kind: w.kind, x: w.x, z: w.z, r: w.r }));
  const look = { ground: T.ground, plants: T.plants, density: T.density, grade: T.grade, ...(T.weather ? { weather: T.weather } : {}) };
  let s: Record<string, unknown> = { v: 1, size, seed, ground: 0, masses: [], ops, water, links: [], settle: [], zones: [], spawn: { x: 0, z: 0 }, look };
  /* FIX-CODER: islands are land masses in a sea (or, floating, pieces over nothing); the start is on the first, the biggest */
  if (T.islands?.length) { const isl = [...T.islands].sort((a, b) => b.r - a.r); s = { ...s, masses: isl.map((q, i) => ({ id: `isle${i}`, shape: "blob", x: q.x, z: q.z, r: q.r, y: q.h, edge: T.floating ? Math.min(4, Math.max(3, q.r * 0.3)) /* NO-CANDY + C31: a floating island has a short rounded rim; the cloud puffs (99997b3-cloud-isles.js) hide its sides, so the land itself stays a crisp mass (LIVE-BUILD: a soft wide rim read as pink plateaus) */ : Math.max(4, q.r * 0.25) })), ...(T.floating ? { void: true } : { base: -6, sea: 0 }), spawn: { x: isl[0].x, z: isl[0].z },
    /* FIX-COMP: islands are joined: a bridge from each island to its nearest neighbour nearer the start, rim to rim (a floating world's bridges cross the sky) */
    links: isl.slice(1).map((q, k) => { const prev = isl.slice(0, k + 1).reduce((b, c) => (Math.hypot(c.x - q.x, c.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? c : b)), d = Math.hypot(q.x - prev.x, q.z - prev.z) || 1, ux = (q.x - prev.x) / d, uz = (q.z - prev.z) / d; return { a: [r1(prev.x + ux * prev.r * 0.85), r1(prev.z + uz * prev.r * 0.85)], b: [r1(q.x - ux * q.r * 0.85), r1(q.z - uz * q.r * 0.85)], kind: "bridge" }; }) }; }
  if (T.creature) { /* the back of a walking creature: its body raised over the land below, the head forward, four legs under the rim; the land below drifts past */
    const L = Math.min(T.creature.length, size * 0.7), at = (a: number, b: number): [number, number] => [r1(a * L * 0.5), r1(b * L * 0.35)];
    s = { ...s, base: 0, walking: { dir: 0, speed: T.creature.speed }, masses: [{ id: "body", shape: "ellipse", x: 0, z: 0, rx: r1(L / 2), rz: r1(L * 0.35), y: 18, edge: 4 }, { id: "head", shape: "blob", x: at(1.15, 0)[0], z: 0, r: r1(L * 0.13), y: 17 }, ...[[0.55, 0.62], [0.55, -0.62], [-0.55, 0.62], [-0.55, -0.62]].map(([a, b], i) => ({ id: `leg${i}`, shape: "blob", x: at(a, b)[0], z: at(a, b)[1], r: r1(L * 0.11), y: 15 }))],
      ops: [{ op: "peak", x: 0, z: 0, r: r1(L * 0.4), h: 6 }, ...ops] };
  }
  return repairScript(s);
}

/** A GameSpec for the engine blocks, written from the GDD (the blocks' own builders read the architect's description, never the player's words). */
export function blockSpec(g: GDD, plan: SpacePlan): GameSpec {
  const blocks = plan.tools.filter((t) => BLOCK_TOOLS.includes(t)) as StageKind[];
  return { genre: g.title, stage: blocks[0] ?? "open", camera: g.camera as GameSpec["camera"], move: g.move, verbs: g.verbs, place: plan.describe, style: null, styleNotes: [], feel: [], never: g.never, kit: null, players: g.players, blocks, by: "model", sources: [] };
}

/** The space into the blueprint: an interior replaces the land with the design's building; engine blocks replace it with their stage;
    open terrain and the creature's back are already the land (their script was given to the planner, which laid nothing of its own). */
/** SURFACE: the space built from the design, then every surface it has (ground, streets, floors, walls, facades, roofs) gets a real PBR
    surface from the CC0 library picked from the design's own words (src/lib/assets/surfaces.ts; drawn by engine/src/99997b-surface.js). */
export function applySpace(bp0: Blueprint, plan: SpacePlan, g: GDD, o: { seed?: number; look?: string; provider?: string } = {}): { bp: Blueprint; line: string; built: string[] } {
  const r0 = applySpaceCore(bp0, plan, g, o), ci = withCloudIsles(r0.bp, plan, g), r = ci ? { ...r0, bp: ci.bp, line: `${r0.line}; ${ci.line}` } : r0;
  try { const b = r.bp as Blueprint & { assetLib?: { look?: string }; art?: { mood?: string }; effects?: { weather?: string }; surfaces?: unknown };
    /* DETEMPLATE: the design's own materials and the looks of its spaces choose the surfaces; a place word never picks a material by a fixed map */
    const GA = (g as unknown as { art?: { materials?: string[] }; world?: { spaces?: { look?: string }[]; weather?: string } }), text = [...(GA.art?.materials ?? []), ...(GA.world?.spaces ?? []).map((q) => q?.look ?? ""), GA.world?.weather ?? ""].join(". ").slice(0, 4000) || [plan.describe, o.look ?? "", b.art?.mood ?? ""].join(" ");
    const S = pickSurfaces({ designed: true, text, roles: surfaceRoles(b as never), palette: (b.palette as unknown as Record<string, unknown>) ?? null, look: b.assetLib?.look ?? null, weather: b.effects?.weather ?? null });
    if (S) return { ...r, bp: { ...b, surfaces: S } as Blueprint, line: `${r.line}; surfaces: ${(["street", "ground", "floor", "wall", "facade", "roof"] as const).map((k) => S[k] ? `${k} ${S[k]!.id}` : "").filter(Boolean).join(", ")}${S.wet ? ", wet" : ""}` }; } catch { /* the space stands without */ }
  return r;
}
function applySpaceCore(bp0: Blueprint, plan: SpacePlan, g: GDD, o: { seed?: number; look?: string; provider?: string } = {}): { bp: Blueprint; line: string; built: string[] } {
  const seed = o.seed ?? 1; let bp = bp0;
  if (plan.tools.includes("interior") && plan.interior) {
    const I = buildSpaceInterior(plan.interior, seed), t = roomThings(I.interior, plan.interior.things, I.gap, { look: o.look, provider: o.provider, seed });
    const out = { ...bp, mode: "interior", interior: I.interior, structures: [], props: t.props, landmarks: [], paths: [], water: null, vegetation: [], regions: [],
      families: [...t.fams, ...(bp.families ?? []).filter((f) => f.kind === "character")], spawn: { ...(bp.spawn ?? {}), x: I.spawn.x, z: I.spawn.z, yaw: I.spawn.yaw },
      named: I.interior.rooms.map((r) => ({ name: r.name ?? r.id, x: r.x, z: r.z, r: Math.max(r.w, r.d) / 2, kind: "zone" as const })),
      effects: { ...bp.effects, clouds: false, grass: false }, frame: { kind: "interior", edge: "none" }, rooms: spaceRooms(I.interior, I.gap), bounds: interiorBounds(I.interior, I.gap), stage: { kind: "interior", provides: ["inside", "rooms", "doors", "furniture", "ceiling", ...(plan.interior.floors > 1 ? ["upstairs", `${plan.interior.floors} floors`] : []), ...(I.interior.stairs?.length ? ["stairs"] : []), ...(I.interior.lifts?.length ? ["lift"] : [])], by: "space" } } as unknown as Blueprint;
    const rooms = I.interior.rooms.filter((r) => !/^hall-/.test(r.id)).length;
    return { bp: out, built: ["interior"], line: `Space built from the design: the inside of one building, ${plan.interior.floors} floor${plan.interior.floors > 1 ? "s" : ""}, ${rooms} rooms (${plan.interior.rooms.slice(0, 6).map((r) => r.name).join(", ")})${I.interior.stairs?.length ? ", stairs" : ""}${I.interior.lifts?.length ? ", lifts" : ""}${t.props.length ? `, ${t.props.length} things made for its rooms` : ""}.` };
  }
  if (plan.tools.includes("city") && plan.city) { const c = applyCity(bp, plan, seed); bp = c.bp; return { bp, built: ["city"], line: c.line }; }
  const blocks = plan.tools.filter((t) => BLOCK_TOOLS.includes(t));
  if (blocks.length) { try { const st = applyBlocks(bp, blockSpec(g, plan), plan.describe, seed); if (st.built.length) { bp = st.bp; if (st.built.some((r) => r.stage === "track")) { bp = trackInDesignColours(bp, g); const cu = withCup(bp, g, seed); if (cu) { bp = cu.bp; return { bp, built: [...st.built.map((r) => r.stage), "cup"], line: cu.line }; } } return { bp, built: st.built.map((r) => r.stage), line: `Space built from the design with the engine's ${st.built.map((r) => r.stage).join(" and ")} block${st.built.length > 1 ? "s" : ""}: ${plan.describe.slice(0, 160)}` }; } } catch { /* the terrain stands */ } }
  const T = plan.terrain;
  return { bp, built: [T?.creature ? "creature" : "terrain"], line: T ? `Space built from the design: ${T.creature ? `the back of a walking ${T.creature.name}, ${Math.round(T.creature.length)} m long, over the land below` : "open ground"}, relief ${T.relief.toFixed(2)}${T.features.length ? ` (${T.features.map((f) => f.kind).join(", ")})` : ""}, ${T.ground}${T.plants !== "none" ? `, ${T.plants}` : ""}${T.water.length ? `, ${T.water.map((w) => w.kind).join(", ")}` : ""}, ${T.grade}${T.weather ? `, ${T.weather}` : ""}.` : "Space: the design's open ground." };
}

/** FIXIN: the rooms of an inside world by name, with their bounds and floor height, for the world script, the coder and G.room(name). */
export function spaceRooms(interior: NonNullable<Blueprint["interior"]>, gap: number) {
  return interior.rooms.map((r) => { const d = (r as { deck?: number }).deck ?? 0, y = r1(d * gap); return { name: r.name ?? r.id, id: r.id, x: r.x, z: r.z, w: r.w, d: r.d, floor: d, y, x0: r1(r.x - r.w / 2 + 0.6), x1: r1(r.x + r.w / 2 - 0.6), z0: r1(r.z - r.d / 2 + 0.6), z1: r1(r.z + r.d / 2 - 0.6) }; });
}
/** FIXIN: the walkable box of an inside world (inside its outer walls), every floor's height. */
export function interiorBounds(interior: NonNullable<Blueprint["interior"]>, gap: number) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0; for (const r of interior.rooms) { x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2); z0 = Math.min(z0, r.z - r.d / 2); z1 = Math.max(z1, r.z + r.d / 2); top = Math.max(top, (r as { deck?: number }).deck ?? 0); }
  return { x0: r1(x0 + 0.6), x1: r1(x1 - 0.6), z0: r1(z0 + 0.6), z1: r1(z1 - 0.6), floors: Array.from({ length: top + 1 }, (_, k) => r1(k * gap)) };
}

/** FIXIN: a city from the plan: a grid of streets (painted asphalt ways), a tall building on every block that is not one of the design's
    open places, the design's tall places as one tower each, an urban ground, signs when the design has neon, wet streets in rain, the city's
    far blocks to the horizon. The hero starts on a street. Never a village, a lawn, a fence or a tree. */
export function applyCity(bp0: Blueprint, plan: SpacePlan, seed = 1): { bp: Blueprint; line: string } {
  const C = plan.city!, size = Math.max(80, plan.size), half = size / 2 - 4, n = C.blocks, R = rng(seed ^ 0xc17e);
  const pitch = r1((size * 0.8) / n), lot = Math.max(8, pitch - C.street), span = r1(pitch * n), x0 = -span / 2;
  const open = C.places.filter((q) => !q.tall), tall = C.places.filter((q) => q.tall);
  const towers: [number, number][] = [], lots: { x: number; z: number; w: number }[] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const x = r1(x0 + pitch * (i + 0.5)), z = r1(x0 + pitch * (k + 0.5)); if (open.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + lot / 2)) continue; if (tall.some((q) => Math.hypot(q.x - x, q.z - z) < lot * 0.7)) continue; lots.push({ x, z, w: lot }); const m = Math.max(1, Math.floor(lot / 12)); for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) towers.push([r1(x - lot / 2 + (lot / m) * (a + 0.5)), r1(z - lot / 2 + (lot / m) * (b + 0.5))]); }
  for (const q of tall) towers.unshift([q.x, q.z]);
  /* the far edge: one ring of towers just outside the grid, so every street ends in buildings, not in nothing */
  const ring = Math.min(half, span / 2 + lot * 0.6); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + R() * 0.1; towers.push([r1(Math.cos(a) * ring), r1(Math.sin(a) * ring)]); }
  const ways: Blueprint["paths"] = []; for (let i = 0; i <= n; i++) { const v = r1(x0 + pitch * i); ways.push({ id: `st-x${i}`, points: [[x0 - C.street, v], [-x0 + C.street, v]], width: C.street, provenance: "inferred", kind: "main" } as unknown as Blueprint["paths"][number]); ways.push({ id: `st-z${i}`, points: [[v, x0 - C.street], [v, -x0 + C.street]], width: C.street, provenance: "inferred", kind: "main" } as unknown as Blueprint["paths"][number]); }
  const st = r1(x0 + pitch * Math.round(n / 2)), spawn = { x: st, z: r1(x0 + pitch * 0.5), yaw: 0 }; /* on a street, between two blocks, looking up it */
  const bp = JSON.parse(JSON.stringify(bp0)) as Blueprint & Record<string, unknown>;
  const sf = ((bp.terrain as { surface?: Record<string, unknown> }).surface ?? {}) as Record<string, unknown>;
  (bp.terrain as { surface?: Record<string, unknown> }).surface = { ...sf, ground: plan.terrain?.ground ?? "pavement", street: "asphalt", plants: "none", glow: C.neon, wet: C.wet, standIn: "massing" };
  /* FIX-LOOK: a city stands on level ground. The land under it was the planner's (a valley with 60 m ridges in one render), which lifted the start
     onto a hillside 35 m up among the towers; its ridges, peaks and masses go, the ground keeps its colour and surface */
  { const T = bp.terrain as unknown as { form?: string; relief?: number; format?: { kind?: string; script?: { ops?: unknown[]; masses?: unknown[]; water?: unknown[] } } }; T.form = "plains"; T.relief = 0; if (T.format) { T.format.kind = "plains"; if (T.format.script) { T.format.script.ops = []; T.format.script.masses = []; T.format.script.water = []; } } }
  const tone = C.ground === "cobble" ? ["#5a5650", "#6a655d"] : C.ground === "concrete" || C.ground === "pavement" ? ["#4a4d54", "#5a5e66"] : ["#2a2d36", "#3a3e4a"];
  (bp.terrain.colors as { low: string; high: string }).low = tone[0]; (bp.terrain.colors as { low: string; high: string }).high = tone[1]; (bp.terrain.colors as { path?: string }).path = C.wet ? "#16181d" : "#23252b";
  const P = bp.palette as unknown as Record<string, string>; P.ground = tone[0]; if (P.grass) P.grass = tone[0];
  Object.assign(bp, { structures: (bp.structures ?? []).filter((s) => !/house|cottage|hut|barn|farm|fence|hedge|well|mill/i.test(`${s.kind ?? ""} ${s.family ?? ""}`)), vegetation: [], regions: [], water: null, paths: ways, spawn,
    named: [...C.places.map((q) => ({ name: q.name, x: q.x, z: q.z, r: q.r, kind: "zone" as const })), ...lots.slice(0, 6).map((l, i) => ({ name: `block ${i + 1}`, x: l.x, z: l.z, r: l.w / 2, kind: "zone" as const }))],
    bounds: { x0: r1(-span / 2 - C.street), x1: r1(span / 2 + C.street), z0: r1(-span / 2 - C.street), z1: r1(span / 2 + C.street), floors: [0] },
    city: { future: true, towers: towers.slice(0, 64), signs: C.neon, traffic: C.neon, seed: (bp.seed || 7) >>> 0, min: C.towerMin, max: C.towerMax, by: "space" },
    frame: { kind: "city", edge: "land", low: tone[0], high: tone[1] },
    effects: { ...bp.effects, grass: false, clouds: bp.effects?.clouds ?? false },
    stage: { kind: "open", provides: ["streets", "city blocks", "towers", ...(C.neon ? ["neon signs"] : []), ...(C.wet ? ["wet streets"] : [])], by: "space" } });
  return { bp: bp as Blueprint, line: `Space built from the design: a city of ${n} by ${n} blocks, streets ${Math.round(C.street)} m wide, buildings ${Math.round(C.towerMin)} to ${Math.round(C.towerMax)} m${C.neon ? ", neon signs" : ""}${C.wet ? ", wet streets" : ""}${C.places.length ? `, places: ${C.places.map((q) => q.name).join(", ")}` : ""}.` };
}

/** The script the land planner is given in the main path: the plan's terrain, or a quiet flat floor under an interior or a block (the planner then lays nothing of its own and calls no model). */
export function spaceScript(plan: SpacePlan, seed = 1): WorldScript {
  if (plan.terrain && !plan.tools.includes("interior")) return terrainScript(plan.terrain, plan.size, seed);
  return repairScript({ v: 1, size: Math.max(60, plan.size), seed, ground: 0, masses: [], ops: [], water: [], links: [], settle: [], zones: [], spawn: { x: 0, z: 0 }, look: { ground: "tiles", plants: "none", density: 0, grade: "sunny" } });
}

/** The space in lines, for the job log and the Lab plan. */
export function spaceLines(p: SpacePlan): string[] {
  const I = p.interior, T = p.terrain;
  return [`Space (${p.by}): ${p.tools.join(" + ")}, about ${Math.round(p.size)} m. ${p.describe}`,
    ...(I ? [`Interior: ${I.floors} floors of ${I.height} m, ${I.wayUp}; rooms ${I.rooms.map((r) => `${r.name} (floor ${r.floor + 1}, ${r.role}, ${r.size})`).join("; ")}`, ...(I.things.length ? [`Room things: ${I.things.map((t) => `${t.name} x${t.count} in ${t.room ?? "a room"}`).join("; ")}`] : [])] : []),
    ...(T ? [`Terrain: relief ${T.relief}, ${T.features.map((f) => `${f.kind} at ${Math.round(f.x)},${Math.round(f.z)} r${Math.round(f.r)} h${Math.round(f.h)}`).join("; ") || "no features"}; ground ${T.ground}, plants ${T.plants} ${T.density}, ${T.grade}${T.weather ? `, ${T.weather}` : ""}${T.water.length ? `; water ${T.water.map((w) => w.kind).join(", ")}` : ""}${T.creature ? `; on a walking ${T.creature.name} ${T.creature.length} m` : ""}`] : [])];
}

/** FIX-PLAY: the start stays clear. Live, a big white dome stood right beside the hero and filled a third of the first view. Things standing
    on the spawn, or in the strip behind it where the third person camera hangs (about 5.5 m), are moved just out of the way. */
export function clearStart(bp: Blueprint): Blueprint {
  const B = bp as unknown as { spawn?: { x: number; z: number; yaw?: number }; props?: { x: number; z: number; s?: number; size?: number }[] };
  const s = B.spawn; if (!s || !Array.isArray(B.props)) return bp;
  const yaw = +(s.yaw ?? 0) || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const props = B.props.map((p0) => { const p = { ...p0 }; const half = Math.max(0.5, ((+(p.size ?? 0) || 1.6) * (+(p.s ?? 1) || 1)) / 2), R = 2.2 + half;
    let dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
    if (d < R) { if (d < 0.01) { dx = -fz; dz = fx; d = 1; } p.x = s.x + (dx / d) * R; p.z = s.z + (dz / d) * R; dx = p.x - s.x; dz = p.z - s.z; }
    const back = -(dx * fx + dz * fz), side = dx * fz - dz * fx, w = 1.3 + half;
    if (back > 0 && back < 5.5 && Math.abs(side) < w) { const k = (side >= 0 ? 1 : -1) * w; p.x = s.x - fx * back + fz * k; p.z = s.z - fz * back - fx * k; }
    p.x = +p.x.toFixed(2); p.z = +p.z.toFixed(2); return p; });
  return { ...(bp as object), props } as unknown as Blueprint; }


/** DETEMPLATE-2: a circuit built from a design takes the design's own colours for its land, sky and fog (the scenery shapes stay a technique). */
export function trackInDesignColours(bp0: Blueprint, g: GDD): Blueprint {
  const st = (bp0 as unknown as { stage?: unknown }).stage as { terrainColors?: { low: string; high: string }; sky?: [string, string]; fog?: string; time?: "dusk" | "night" } | undefined, own = lookFromColours(g.art?.palette, st?.time ?? null);
  if (!st || !own) return bp0;
  const bp = JSON.parse(JSON.stringify(bp0)) as Blueprint, s2 = (bp as unknown as { stage: Record<string, unknown> }).stage;
  Object.assign(s2, { terrainColors: { low: own.low, high: own.high }, sky: own.sky, fog: own.fog });
  const tc = bp.terrain.colors as { low: string; high: string }; tc.low = own.low; tc.high = own.high;
  return bp;
}

/** NO-CANDY: a design with several worlds, tracks or levels to race through ("flera olika världar", a cup) is a cup of circuits, one per
    world of the design, each with its own look read from that world's own lines (never one default theme for all). They are laid side by
    side on one land; the first is raced first, and the game's code moves the race to the next with G.cup.go(name). Live, a kart game
    "through several different worlds" was one candy circuit. */
export const MANY_WORLDS = /\b(worlds?|tracks?|cups?|circuits?|courses?|levels?|stages?|zones?|realms?|biomes?|v\u00e4rld(ar|arna)?|banor|banorna|niv\u00e5er|zoner)\b/i;
export function cupWorlds(g: GDD): { name: string; words: string; colours?: string[] }[] {
  const sp = (g.world?.spaces ?? []).filter((q) => q && q.name), text = [g.pitch, g.fantasy, g.world?.layout, ...(g.progression ?? []), ...(g.coreLoop ?? [])].join(" ");
  /* DETEMPLATE-2: a design that lists its worlds or levels decides by that list alone (two or more is a cup); the word test is only for older designs without the field */
  const lv = g.world?.levels;
  if (Array.isArray(lv)) { const L = lv.filter((l) => l && l.name); if (L.length < 2) return []; return L.slice(0, 4).map((l) => { const q = sp.find((x) => x.name.toLowerCase() === l.name.toLowerCase()); const hx = (l.look.match(/#[0-9a-f]{6}\b/gi) ?? []); return { name: l.name.slice(0, 40), words: `${l.name}. ${l.look}${q ? `. ${q.purpose}. ${q.look}` : ""}`, ...(hx.length >= 3 ? { colours: hx } : {}) }; }); }
  if (sp.length < 2 || !MANY_WORLDS.test(text)) return [];
  const raceable = sp.filter((q) => !/\b(garage|menu|lobby|hub|shop|podium|pit|meny|butik)\b/i.test(`${q.name} ${q.purpose}`));
  return raceable.slice(0, 4).map((q) => ({ name: q.name.slice(0, 40), words: `${q.name}. ${q.purpose}. ${q.look}` }));
}
export function withCup(bp0: Blueprint, g: GDD, seed = 1): { bp: Blueprint; line: string } | null {
  const W = cupWorlds(g); if (W.length < 2) return null;
  const bp = JSON.parse(JSON.stringify(bp0)) as Blueprint & Record<string, unknown>, st0 = (bp.stage ?? {}) as { points?: { x: number; z: number }[] } & Record<string, unknown>;
  if (!st0.points?.length) return null;
  const R = 82, gap = Math.round(R * 2.9), cup: { name: string; theme: string; points: { x: number; z: number }[]; spawn: { x: number; z: number; yaw: number }; sky: [string, string]; fog: string; low: string; high: string }[] = [];
  const extraOps: unknown[] = [], zones: unknown[] = [];
  W.forEach((w, i) => {
    const theme = trackTheme(w.words), own = lookFromColours(w.colours ?? g.art?.palette, null), at = { x: i * gap, z: 0 }, tr = i === 0 ? null : buildTrack({ words: w.words, theme, seed: seed + i * 7, at, sections: [w.name], colours: w.colours ?? g.art?.palette });
    const pts = i === 0 ? st0.points! : (tr!.parts as { stage: { points: { x: number; z: number }[] } }).stage.points, sp = i === 0 ? { x: bp.spawn.x, z: bp.spawn.z, yaw: (bp.spawn as { yaw?: number }).yaw ?? 0 } : { x: tr!.spawn.x, z: tr!.spawn.z, yaw: tr!.spawn.yaw ?? 0 };
    const look = own ?? TRACK_LOOK[theme as keyof typeof TRACK_LOOK];
    if (i === 0) { const L0 = look; Object.assign(st0, { theme, terrainColors: { low: L0.low, high: L0.high }, sky: L0.sky, fog: L0.fog, grass: false }); (bp.terrain.colors as { low: string; high: string }).low = L0.low; (bp.terrain.colors as { low: string; high: string }).high = L0.high; } /* the first circuit takes its own world's look too (it was drawn from the cup's one line) */
    cup.push({ name: w.name, theme, points: pts, spawn: sp, sky: look.sky, fog: look.fog, low: look.low, high: look.high });
    if (tr) { const sc = (tr.parts as { script: { ops: unknown[]; zones: unknown[] } }).script; extraOps.push(...sc.ops); zones.push(...sc.zones); }
  });
  const T = bp.terrain as unknown as { format?: { script?: { ops?: unknown[]; zones?: unknown[]; size?: number } } }, sc = T.format?.script;
  const span = gap * (W.length - 1), size = Math.max(bp.size, Math.round((span + R * 3.2) / 20) * 20 * 2);
  if (sc) { sc.ops = [...(sc.ops ?? []), ...extraOps]; sc.zones = [...(sc.zones ?? []), ...zones]; sc.size = size; }
  bp.size = size;
  (bp as Record<string, unknown>).cup = cup;
  bp.named = [...(bp.named ?? []), ...cup.map((c) => ({ name: c.name, x: c.points[0].x, z: c.points[0].z, r: 30, kind: "zone" as const }))] as Blueprint["named"];
  const st = bp.stage as { provides?: string[] }; st.provides = [...new Set([...(st.provides ?? []), "several worlds", "a cup of tracks", ...cup.map((c) => c.name.toLowerCase())])];
  return { bp: bp as Blueprint, line: `Space built from the design: a cup of ${cup.length} circuits, one per world of the design (${cup.map((c) => `${c.name}: ${c.theme}`).join(", ")}), raced one after another` };
}


/** NO-CANDY: a design in the clouds (floating islands of cloud, a sky kingdom) reads as clouds from the first frame. Live, cloud islands were
    pink sand cylinders with purple mushroom trees. The islands get a soft white cloud top, puffs round their rims and under them, a sea of
    cloud below, and the bridges between them are arching bridges (rainbow-coloured when the design says rainbow); the engine draws it
    (engine/src/99997b3-cloud-isles.js). Plants stay only when the design itself names them. */
const CLOUDY = /\b(clouds?|cloudy|cumulus|nimbus|sky ?(island|kingdom|city|realm)s?|moln\w*|himlaö\w*)\b/i;
export function withCloudIsles(bp0: Blueprint, plan: SpacePlan, g: GDD): { bp: Blueprint; line: string } | null {
  const T = plan.terrain; if (!T?.floating || !T.islands?.length) return null;
  const text = [g.pitch, g.fantasy, g.world?.layout, ...(g.world?.landmarks ?? []), ...(g.world?.spaces ?? []).map((q) => `${q.name} ${q.purpose} ${q.look}`), ...(g.art?.materials ?? []), g.art?.shapes].join(" ");
  /* DETEMPLATE-2: the design's own land field decides (cloud land is cloud); the word test is only for older designs without it */
  if (g.world?.land ? g.world.land !== "cloud" : !CLOUDY.test(text)) return null;
  const lc0 = g.world?.linkColours, bands = Array.isArray(lc0) && lc0.length ? lc0.slice(0, 8) : undefined;
  const bp = JSON.parse(JSON.stringify(bp0)) as Blueprint & Record<string, unknown>, rainbow = bands ? bands.length >= 3 : Array.isArray(g.world?.links) ? false : /\b(rainbow|regnb\u00e5g\w*|prism\w*)\b/i.test(text);
  const isl = [...T.islands].sort((a, b) => b.r - a.r), bridges = isl.slice(1).map((q, k) => { const prev = isl.slice(0, k + 1).reduce((b, c) => (Math.hypot(c.x - q.x, c.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? c : b)); return { a: { x: prev.x, z: prev.z, r: prev.r, y: prev.h }, b: { x: q.x, z: q.z, r: q.r, y: q.h } }; });
  const P = bp.palette as unknown as Record<string, string>, warm = /\b(sunset|dusk|golden|solnedg\u00e5ng\w*|evening)\b/i.test(`${g.world?.time} ${g.art?.lighting}`);
  (bp as Record<string, unknown>).cloudIsles = { islands: isl.map((q) => ({ x: q.x, z: q.z, r: q.r, y: q.h })), bridges, rainbow, ...(bands ? { bands } : {}), warm, tint: warm ? "#ffe6d6" : "#ffffff", shade: warm ? "#e8a7b8" : "#c9d6ea" };
  const tc = bp.terrain.colors as { low: string; high: string }; tc.low = warm ? "#fbe9e2" : "#f2f5fa"; tc.high = "#ffffff"; if (P) { P.ground = tc.low; if (P.grass) P.grass = tc.low; }
  const sf = ((bp.terrain as { surface?: Record<string, unknown> }).surface ?? {}) as Record<string, unknown>; (bp.terrain as { surface?: Record<string, unknown> }).surface = { ...sf, ground: "snow", plants: "none" }; { const fs0 = (bp.terrain as { format?: { script?: { look?: Record<string, unknown> } } }).format?.script; if (fs0) fs0.look = { ...(fs0.look ?? {}), ground: "snow", plants: "none", density: 0 }; } /* the islands' own ground is a soft white top, not sand or tiles */
  const named = (w: string) => w.split(/[^a-z]+/i).filter((x) => x.length > 3).some((x) => new RegExp(`\\b${x.replace(/s$/, "")}`, "i").test(text));
  bp.vegetation = (bp.vegetation ?? []).filter((v) => named(`${(v as { family?: string }).family ?? ""} ${(v as { kind?: string }).kind ?? ""}`));
  bp.effects = { ...bp.effects, clouds: true, grass: false } as Blueprint["effects"];
  return { bp: bp as Blueprint, line: `cloud islands: ${isl.length} soft cloud masses, ${bridges.length} ${rainbow ? "rainbow " : ""}bridges, a sea of cloud below` };
}

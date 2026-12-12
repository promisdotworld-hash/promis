/**
 * CORE: the game design document step of the AI Creative Director. The model writes a GDD for THIS request from the player's words
 * and the research notes. The world designer, the asset step, the coder and the art critic all work from it. No templates, no keyword
 * rules: the only checks here are shape checks (fields present, numbers in range), and one repair round when the shape is wrong.
 */
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import { researchLines, type Research } from "@/lib/creation/research";
import { CAMERAS, MOVES } from "@/lib/creation/modes";

import { FIGHT_SAID } from "@/lib/stage/spec";
export const FRAMINGS = ["open", "interior", "island", "floating", "space", "track", "arena", "vertical", "underground", "underwater"] as const;
export type GddFraming = (typeof FRAMINGS)[number];
export const PLAYERS = ["solo", "pvp", "coop", "multi"] as const;
/** DETEMPLATE: the engine's rendering techniques the design may pick from by look (src/lib/visual/style.ts STYLES) */
export const RENDERERS = ["painted", "toon", "lowpoly", "realistic", "cyberpunk", "pixel", "voxel", "watercolor", "clay", "gothic", "candy", "scifi", "alien", "anime", "comic", "retro"] as const;
export interface GddSpace { name: string; purpose: string; look: string }
/** DETEMPLATE-2: what the walkable land itself is made of, chosen by the model from the idea (the space builder reads this field, never words) */
export const LANDS = ["ground", "rock", "sand", "snow", "ice", "cloud", "water", "pavement", "metal", "crystal", "organic", "lava"] as const;
export interface GddLevel { name: string; look: string }
export interface GddLink { kind: string; look: string }
export interface GddPerson { role: string; look: string; behaviour: string }
export interface GDD {
  title: string; pitch: string; fantasy: string; coreLoop: string[]; verbs: string[]; progression: string[];
  engagement: { first10s: string; firstMinute: string; first5Minutes: string; keepsPlaying: string[] };
  camera: (typeof CAMERAS)[number]; /** how the hero moves: on foot, driving, flying... */ move: (typeof MOVES)[number]; controls: string[];
  world: { framing: GddFraming; spaces: GddSpace[]; layout: string; landmarks: string[]; scale: string; size: number; time: string; weather: string;
    /** DETEMPLATE-2: the distinct worlds, levels or tracks played one after another (empty: one place) */ levels?: GddLevel[];
    /** DETEMPLATE-2: what the land is made of */ land?: (typeof LANDS)[number];
    /** DETEMPLATE-2: how places connect (bridges, paths, rails, portals) and the colours of those connections */ links?: GddLink[]; linkColours?: string[] };
  hero: GddPerson; characters: GddPerson[]; enemies: GddPerson[];
  art: { palette: string[]; materials: string[]; shapes: string; lighting: string; reference: string; /** DETEMPLATE: the rendering technique the look asks for, chosen by the model from the look itself (never from a genre) */ renderer?: string };
  ui: string; audio: string; win: string; lose: string; players: (typeof PLAYERS)[number]; never: string[];
  /** optional engine tools the design asks for by name (a stage block such as a race track); never chosen by keywords */ tools: string[];
}

export const GDD_SYSTEM = `You are the creative director of a small, very good game studio. You write the game design document for ONE 3D browser game: the player's own idea, made specific, unique and fun. Never a template: no default village, no generic fantasy, no wizards, farms or quest givers unless the idea itself asks for them. Every choice grows from the idea and the research.
The game runs in a browser 3D engine: one hero the player controls (walks, runs, jumps, drives, flies or swims as the design says), a world built from your spaces, NPCs, enemies and props, a HUD, sounds and particles. Design for that.
Decide the world's framing from the idea: indoors (interior) when the idea happens in a room or a building, a track for a race, an arena only when the player asks for a fighting game or a duel (an anime, shonen or action adventure is an adventure to roam with missions, powers, enemies and a boss, never a one on one ring with health bars and a round timer), vertical for a climb, open only when the idea needs open ground. Size in metres fits the framing (a room or office 30 to 80, an arena 60 to 150, a city 300 to 600).
The hero is the character the idea makes the player; when the idea names someone else's character, use the original stand-in from the research (the same generic kind of character, a new identity) and describe it so a picture model can draw it, never the original.
People are described by role, job and attitude. A nationality, ethnicity or religion in the request never becomes a caricature or stereotype: keep the role, give people mixed, ordinary appearances.
Engagement: something to do in the first 10 seconds, the first success in the first minute, a twist and rising stakes by 5 minutes, and a reason to play again.
Humour, satire, absurdity and memes are welcome when the idea asks for them: keep it playful, never hateful.
Original content only: no names, logos or exact designs of other works anywhere in the document (not in the title, the hero's role or the art reference: describe a feel in words, never by naming a work). Nothing on the never-list appears outside the never field.
Write the document in English (the picture and 3D models read it); the game's on-screen text and the title use the player's own language. Keep every field short (one or two sentences, lists of short items): the whole document fits in about 1500 words. Never use a long dash.`;

const S = { type: "string" } as const, A = { type: "array", items: { type: "string" } } as const;
/* A flat schema (strings and lists of strings only): live, the model wrote nested objects as broken text, so every field is top level. */
export const GDD_TOOL = { name: "game_design", description: "The game design document for this one game.", input_schema: { type: "object", additionalProperties: false,
  required: ["title", "pitch", "fantasy", "hero_role", "hero_look", "hero_behaviour", "world_framing", "world_size", "world_spaces", "world_layout", "world_landmarks", "world_scale", "world_time", "world_weather", "world_levels", "world_land", "world_links", "world_link_colours",
    "art_palette", "art_materials", "art_shapes", "art_lighting", "art_reference", "camera", "move", "core_loop", "verbs", "first_10_seconds", "first_minute", "first_5_minutes", "keeps_playing", "win", "lose", "controls",
    "characters", "enemies", "ui", "audio", "players", "progression", "never", "tools"], properties: {
  title: S, pitch: { type: "string", description: "one sentence" }, fantasy: S,
  hero_role: { type: "string", description: "who the player is, a short role" }, hero_look: { type: "string", description: "what the hero looks like, for a picture model" }, hero_behaviour: S,
  world_framing: { type: "string", enum: [...FRAMINGS] }, world_size: { type: "number", description: "metres across" },
  world_spaces: { type: "array", items: { type: "string" }, description: "2 to 8 spaces, each as 'Name: what happens there. Looks: what it looks like'" },
  world_layout: S, world_landmarks: A, world_scale: S, world_time: S, world_weather: S,
  world_levels: { type: "array", items: { type: "string" }, description: "the distinct worlds, levels or tracks the player goes through one after another, each as 'Name: what it looks like'; an empty list when the whole game happens in one place" },
  world_land: { type: "string", enum: [...LANDS], description: "what the walkable land itself is made of in this idea (cloud for land made of cloud, pavement for streets, water for a sea world)" },
  world_links: { type: "array", items: { type: "string" }, description: "how the places connect, each as 'kind: look' (a bridge, path, rail, rope, portal); empty when they simply touch" },
  world_link_colours: { type: "array", items: { type: "string" }, description: "the colours of those connections as hex, as many as their look has (many colours for a striped or rainbow look); empty when no links" },
  art_palette: { type: "array", items: { type: "string" }, description: "3 to 8 colours, each as hex first then a name, for example '#f2a65a warm sunset orange'" }, art_materials: A, art_shapes: S, art_lighting: S, art_reference: { type: "string", description: "the feel in words, never a named work" },
  art_renderer: { type: "string", enum: [...RENDERERS], description: "the rendering technique that best draws THIS look (by its light, shapes and materials, never by genre): painted (soft hand-painted), toon (cel-shaded outlines), lowpoly (flat facets), realistic (real materials), cyberpunk (neon night glow), pixel, voxel, watercolor, clay (soft toy), gothic (dark grim), candy (only for a world literally made of sweets), scifi (clean future), alien (alien planet), anime, comic (ink), retro (late-90s console)" },
  camera: { type: "string", enum: [...CAMERAS] }, move: { type: "string", enum: [...MOVES] },
  core_loop: A, verbs: A, first_10_seconds: S, first_minute: S, first_5_minutes: S, keeps_playing: A, win: S, lose: S, controls: A,
  characters: { type: "array", items: { type: "string" }, description: "each as 'role: look; behaviour'" }, enemies: { type: "array", items: { type: "string" }, description: "each as 'role: look; behaviour'" },
  ui: S, audio: S, players: { type: "string", enum: [...PLAYERS] }, progression: A, never: A,
  tools: { type: "array", items: { type: "string" }, description: "optional engine blocks this design needs by name (for example a race track or a tower climb); empty when the design builds its own world" } } } };

const noDash = (t: unknown, n = 400) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").trim().slice(0, n);
const list = (v: unknown, n: number, len = 200) => (Array.isArray(v) ? v : []).map((x) => noDash(x, len)).filter(Boolean).slice(0, n);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const person = (p: unknown): GddPerson => { const q = (p ?? {}) as Partial<GddPerson>; return { role: noDash(q.role, 120), look: noDash(q.look, 400), behaviour: noDash(q.behaviour, 300) }; };

/** The flat tool answer in the GDD's shape: "Name: purpose. Looks: look" spaces and "role: look; behaviour" people are split. */
function unflat(g: Record<string, any>): Record<string, any> {
  if (!("hero_role" in g) && !("world_framing" in g) && !("core_loop" in g)) return g;
  const str = (v: unknown) => String(v ?? "");
  const space = (t: unknown) => { const x = str(t), m = x.match(/^([^:]{1,60}):\s*(.*)$/s), rest = m ? m[2] : x, k = rest.search(/\bLooks?:/i); return { name: m ? m[1].trim() : x.slice(0, 40), purpose: (k >= 0 ? rest.slice(0, k) : rest).trim().replace(/[.;]\s*$/, ""), look: k >= 0 ? rest.slice(k).replace(/^Looks?:\s*/i, "").trim() : "" }; };
  const person = (t: unknown) => { const x = str(t), m = x.match(/^([^:]{1,80}):\s*(.*)$/s), rest = m ? m[2] : "", k = rest.indexOf(";"); return { role: m ? m[1].trim() : x.slice(0, 80), look: k >= 0 ? rest.slice(0, k).trim() : rest.trim(), behaviour: k >= 0 ? rest.slice(k + 1).trim() : "" }; };
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  return { title: g.title, pitch: g.pitch, fantasy: g.fantasy, coreLoop: g.core_loop, verbs: g.verbs, progression: g.progression,
    engagement: { first10s: g.first_10_seconds, firstMinute: g.first_minute, first5Minutes: g.first_5_minutes, keepsPlaying: g.keeps_playing }, camera: g.camera, move: g.move, controls: g.controls,
    world: { framing: g.world_framing, spaces: list(g.world_spaces).map(space), layout: g.world_layout, landmarks: g.world_landmarks, scale: g.world_scale, size: g.world_size, time: g.world_time, weather: g.world_weather, levels: g.world_levels === undefined ? undefined : list(g.world_levels).map((t: unknown) => { const x = str(t), m = x.match(/^([^:]{1,60}):\s*(.*)$/s); return { name: m ? m[1].trim() : x.slice(0, 40), look: m ? m[2].trim() : '' }; }), land: g.world_land, links: g.world_links === undefined ? undefined : list(g.world_links).map((t: unknown) => { const x = str(t), m = x.match(/^([^:]{1,40}):\s*(.*)$/s); return { kind: m ? m[1].trim() : x.slice(0, 40), look: m ? m[2].trim() : '' }; }), linkColours: g.world_link_colours },
    hero: { role: g.hero_role, look: g.hero_look, behaviour: g.hero_behaviour }, characters: list(g.characters).map(person), enemies: list(g.enemies).map(person),
    art: { palette: g.art_palette, materials: g.art_materials, shapes: g.art_shapes, lighting: g.art_lighting, reference: g.art_reference, renderer: g.art_renderer },
    ui: g.ui, audio: g.audio, win: g.win, lose: g.lose, players: g.players, never: g.never, tools: g.tools };
}

/** The GDD made safe, and what is missing (for one repair round). Shape checks only: never decides content. */
export function checkGdd(raw: unknown): { gdd: GDD; faults: string[] } {
  const g = unflat((raw ?? {}) as Record<string, any>), w = (g.world ?? {}) as Record<string, any>, e = (g.engagement ?? {}) as Record<string, any>, a = (g.art ?? {}) as Record<string, any>, faults: string[] = [];
  const framing = oneOf(w.framing, FRAMINGS, "open");
  const gdd: GDD = {
    title: noDash(g.title, 80), pitch: noDash(g.pitch, 300), fantasy: noDash(g.fantasy), coreLoop: list(g.coreLoop, 8), verbs: list(g.verbs, 10, 60), progression: list(g.progression, 8),
    engagement: { first10s: noDash(e.first10s), firstMinute: noDash(e.firstMinute), first5Minutes: noDash(e.first5Minutes), keepsPlaying: list(e.keepsPlaying, 6) },
    camera: oneOf(g.camera, CAMERAS, "third"), move: oneOf(g.move, MOVES, "walk"), controls: list(g.controls, 10, 80),
    world: { framing, spaces: (Array.isArray(w.spaces) ? w.spaces : []).slice(0, 12).map((s: any) => ({ name: noDash(s?.name, 60), purpose: noDash(s?.purpose, 200), look: noDash(s?.look, 400) })).filter((s: GddSpace) => s.name),
      layout: noDash(w.layout, 600), landmarks: list(w.landmarks, 8), scale: noDash(w.scale, 200), size: Math.max(30, Math.min(800, Number(w.size) || (framing === "interior" ? 60 : 400))), time: noDash(w.time, 60) || "day", weather: noDash(w.weather, 60) || "clear" ,
      ...(Array.isArray(w.levels) ? { levels: w.levels.slice(0, 6).map((l: any) => ({ name: noDash(l?.name, 60), look: noDash(l?.look, 300) })).filter((l: GddLevel) => l.name) } : {}),
      ...((LANDS as readonly string[]).includes(String(w.land)) ? { land: w.land as (typeof LANDS)[number] } : {}),
      ...(Array.isArray(w.links) ? { links: w.links.slice(0, 6).map((l: any) => ({ kind: noDash(l?.kind, 40), look: noDash(l?.look, 200) })).filter((l: GddLink) => l.kind) } : {}),
      ...(Array.isArray(w.linkColours) ? { linkColours: w.linkColours.map((c: unknown) => (String(c ?? '').match(/#[0-9a-f]{6}\b/i) ?? [''])[0]).filter(Boolean).slice(0, 8) } : {}) },
    hero: person(g.hero), characters: (Array.isArray(g.characters) ? g.characters : []).slice(0, 8).map(person).filter((p: GddPerson) => p.role), enemies: (Array.isArray(g.enemies) ? g.enemies : []).slice(0, 6).map(person).filter((p: GddPerson) => p.role),
    art: { palette: list(a.palette, 8, 60), materials: list(a.materials, 8, 80), shapes: noDash(a.shapes), lighting: noDash(a.lighting), reference: noDash(a.reference, 600), ...((RENDERERS as readonly string[]).includes(String(a.renderer)) ? { renderer: String(a.renderer) } : {}) },
    ui: noDash(g.ui), audio: noDash(g.audio), win: noDash(g.win), lose: noDash(g.lose), players: oneOf(g.players, PLAYERS, "solo"), never: list(g.never, 16, 80), tools: list(g.tools, 4, 60),
  };
  if (!gdd.title) faults.push("no title");
  if (gdd.coreLoop.length < 2) faults.push("the core loop needs at least 2 steps");
  if (gdd.verbs.length < 2) faults.push("give at least 2 verbs");
  if (!gdd.engagement.first10s || !gdd.engagement.firstMinute || !gdd.engagement.first5Minutes) faults.push("the engagement plan needs the first 10 s, the first minute and the first 5 minutes");
  if (gdd.world.spaces.length < 2) faults.push("the world needs at least 2 spaces");
  if (!gdd.hero.role || !gdd.hero.look) faults.push("the hero needs a role and a look a picture model can draw");
  if (gdd.art.palette.length < 3) faults.push("the palette needs at least 3 colours");
  if (!gdd.win || !gdd.lose) faults.push("say how the player wins and loses");
  return { gdd, faults };
}

export function gddUser(words: string, r: Research | null): string {
  const notes = r ? researchLines(r) : [];
  return `THE PLAYER'S IDEA (their own words): ${words.slice(0, 2000)}\n\n` + (notes.length ? `RESEARCH NOTES:\n${notes.join("\n").slice(0, 4000)}\n\n` : "") + `Write the game design document. Return the game_design tool.`;
}

/** The GDD in short lines: for the coder, the world designer, the art critic and the Lab plan. */
export function gddLines(g: GDD): string[] {
  const P = (p: GddPerson) => `${p.role}: ${p.look}${p.behaviour ? `; ${p.behaviour}` : ""}`;
  return [`Title: ${g.title}`, `Pitch: ${g.pitch}`, `Fantasy: ${g.fantasy}`, `Core loop: ${g.coreLoop.join(" > ")}`, `Verbs: ${g.verbs.join(", ")}`, g.progression.length ? `Progression: ${g.progression.join("; ")}` : "",
    `First 10 s: ${g.engagement.first10s}`, `First minute: ${g.engagement.firstMinute}`, `First 5 minutes: ${g.engagement.first5Minutes}`, g.engagement.keepsPlaying.length ? `Keeps playing: ${g.engagement.keepsPlaying.join("; ")}` : "",
    `Camera: ${g.camera}; moves by: ${g.move}; controls: ${g.controls.join("; ")}`, `World: ${g.world.framing}, about ${g.world.size} m, ${g.world.time}, ${g.world.weather}. ${g.world.layout}`,
    ...g.world.spaces.map((s) => `Space ${s.name}: ${s.purpose}. Looks: ${s.look}`), ...(g.world.levels ?? []).map((l) => `Level ${l.name}: ${l.look}`), g.world.land ? `Land made of: ${g.world.land}` : "", (g.world.links ?? []).length ? `Links: ${g.world.links!.map((l) => `${l.kind}: ${l.look}`).join("; ")}${(g.world.linkColours ?? []).length ? ` (colours ${g.world.linkColours!.join(", ")})` : ""}` : "", g.world.landmarks.length ? `Landmarks: ${g.world.landmarks.join("; ")}` : "", g.world.scale ? `Scale: ${g.world.scale}` : "",
    `Hero ${P(g.hero)}`, ...g.characters.map((p) => `Character ${P(p)}`), ...g.enemies.map((p) => `Enemy ${P(p)}`),
    `Art: palette ${g.art.palette.join(", ")}; materials ${g.art.materials.join(", ")}; shapes ${g.art.shapes}; lighting ${g.art.lighting}; feel ${g.art.reference}`,
    `UI: ${g.ui}`, `Audio: ${g.audio}`, `Win: ${g.win}`, `Lose: ${g.lose}`, `Players: ${g.players}`, g.never.length ? `Never: ${g.never.join(", ")}` : "", g.tools.length ? `Engine tools asked for: ${g.tools.join(", ")}` : ""].filter(Boolean);
}

/** Generic: a protected name the research put on the never-list (its short names) must not appear in the design outside its never field. */
export function protectedFaults(g: GDD, r: Research): string[] {
  const names = [...new Set([...r.originals.map((o) => o.instead), ...r.never].map((n) => n.trim()).filter((n) => n.length >= 3 && n.length <= 30))];
  const text = JSON.stringify({ ...g, never: [] }).toLowerCase(), esc = (t: string) => t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return names.filter((n) => new RegExp(`(^|[^a-z0-9])${esc(n)}([^a-z0-9]|$)`).test(text)).slice(0, 4).map((n) => {
    const o = r.originals.find((x) => x.instead === n); return `the protected name "${n}" is used; use ${o ? `the original stand-in (${o.original.slice(0, 120)})` : "an original of your own"} everywhere instead`; });
}

export type GddWriter = (system: string, user: string) => Promise<unknown>;
const writerOf = (sink: ModelCall[], signal?: AbortSignal): GddWriter => async (system, user) => (await callTool<unknown>({ system, user, tool: GDD_TOOL, maxTokens: 12000, signal, meter: { label: "Write the game design", sink } })).input;

/** Write the GDD: one writing and, when its shape is wrong, one repair. Returns null only when no model answered (the caller then falls back, visibly). */
export async function writeGdd(words: string, r: Research | null, o: { sink: ModelCall[]; write?: GddWriter; signal?: AbortSignal; /** a repair is tried only while this much time is left of the step (ms) */ budgetMs?: number }): Promise<{ gdd: GDD | null; faults: string[]; error?: string }> {
  const write = o.write ?? (globalThis as { __PROMIS_GDD_WRITE?: GddWriter }).__PROMIS_GDD_WRITE /* tests only */ ?? (hasModel() ? writerOf(o.sink, o.signal) : null);
  if (!write) return { gdd: null, faults: [], error: "no model" };
  const user = gddUser(words, r), t0 = Date.now(), budget = o.budgetMs ?? 100000; let last: { gdd: GDD; faults: string[] } | null = null, error: string | undefined;
  for (let round = 0; round < 2; round++) {
    try {
      last = checkGdd(await write(GDD_SYSTEM, round === 0 || !last ? user : `${user}\n\nYour first document had these faults, fix them and return the whole document again:\n- ${last.faults.join("\n- ")}`));
      if (r) last.faults.push(...protectedFaults(last.gdd, r));
      if (!last.faults.length || Date.now() - t0 > budget / 2) break; /* no repair that could run past the step's time */
    } catch (e) { error = String((e as { detail?: string }).detail ?? (e as Error).message).slice(0, 240); }
  }
  if (!last) return { gdd: null, faults: [], error: error ?? "no answer" };
  /* 12 Dec 2026, the owner: an anime adventure came out as a one on one fight scene. A ring is made only when the words ask for a fight game */
  if (!FIGHT_SAID.test(words)) { if (last.gdd.world.framing === "arena") last.gdd.world.framing = "open"; last.gdd.tools = last.gdd.tools.filter((t) => t !== "arena"); }
  /* the research never-list and the originals always reach the design, whatever the model wrote */
  if (r) last.gdd.never = [...new Set([...last.gdd.never, ...r.never])].slice(0, 16);
  return { gdd: last.gdd, faults: last.faults, error };
}

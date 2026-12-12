/**
 * Front AI: the "understand" step. One model call reads the creator's request (any language), may look up what it does not
 * know (a reference work, a niche style, an unknown word) with web search, and writes a brief: the kind of game, how it is
 * played, the style, the place, what the land is shaped as, the game's goal, and what references feel like (never what they
 * are called). Everything after it reads the brief first. The keyword rules only check it, and step in when the call fails.
 * PROMIS_UNDERSTAND=off and PROMIS_WEB_SEARCH=off turn each part off. Design: docs/loop/AI1.md.
 */
import { callToolSearch, hasModel, type ModelCall } from "@/lib/anthropic";
import { modePieces, ownWords, normMode, type PlayMode } from "@/lib/creation/modes";
import { STYLES, STYLE_BY_ID, styleFromChat, type StyleId } from "@/lib/visual/style";
import { specOf, STAGE_KINDS } from "@/lib/stage/spec";
import type { GameSpec } from "@/lib/stage/types";

type Env = Record<string, string | undefined>;
export const KITS = ["kart", "adventure", "anime-arena", "platformer", "survivors", "western", "cozy-farm", "tower-defence", "battle-royale", "moba", "dungeon-rpg", "horror", "stealth", "sports-soccer", "city-builder", "flight-course", "survival-crafting", "puzzle-rooms", "rhythm-music", "foot-race", "fishing-cozy", "open-world", "other"] as const;
export type Kit = (typeof KITS)[number];
export type Intent = "build" | "change" | "feel" | "style" | "question" | "other";
export type Framing = "open" | "island" | "floating" | "interior" | "space";
export interface Reference { work: string; feel: string[]; never: string[] }
export interface Brief {
  by: "model" | "rules";
  language: string;
  intent: Intent;
  kit: Kit;
  kitNote?: string;
  /** only the pieces of how it is played that the request asks for or the kit needs; empty = third person on foot */
  mode: Partial<PlayMode>;
  style: StyleId | null;
  styleNotes: string[];
  place: { kind: string; culture?: string; era?: string; framing: Framing; visible: string[] };
  subject?: string;
  game: { goal: string; stages: string[] };
  references: Reference[];
  confidence: number;
  question?: { text: string; choices: string[] };
  sources: string[];
  searches: number;
  /** what the rules changed when they checked the brief, in plain words (for the job log) */
  checked: string[];
  /** STAGE-A: the kind of game and the world it needs (stage, camera, move, verbs); the game decides the world */
  spec?: GameSpec;
}

export const UNDERSTAND_SYSTEM = `You read what a creator asks Promis for and say what to build, before anything is built. Promis makes 3D browser games from a sentence.
Read the request in whatever language it is written; answer in English in the brief.
If the request names something you do not confidently know (a game, film, anime, book, a niche style, a slang word, a place), use web search, at most a few times, to learn what it is and what makes it fun or recognisable. Never search for ordinary words.
A named work is a reference for FEEL only: write what makes it fun, its pacing and its visual language as feel notes, and put every name, character, place, track, item design and logo from it in "never". Promis builds an original game in that spirit, never the work itself.
Pick the kit (kind of game) from what the creator wants to do, not from place nouns: a "mining colony" is a place, not a strategy game. Promis has many kinds of game: prefer the one that fits what the player does over "open-world": sneaking past guards, a heist or a spy mission is "stealth"; football, soccer or a ball sport match is "sports-soccer"; building and growing a town, city, colony or kingdom is "city-builder"; flying a plane, jet, glider or dragon through the sky is "flight-course"; gathering, crafting, hunger and surviving nights in the wild is "survival-crafting"; pushing stones or blocks to solve puzzles is "puzzle-rooms"; dancing or hitting notes to music is "rhythm-music"; running a race on foot is "foot-race"; fishing at a pond or lake is "fishing-cozy"; waves of enemies to outlast is "survivors"; climbing, gliding and exploring ruins is "adventure". "open-world" only when the request is to roam a big world with no one main activity. The kit is the main thing the player does; the look, era and mood come from the rest of the words, so mixes are welcome: a haunted farm is "cozy-farm" in a haunted world, a western heist is "stealth" in a frontier town, football on the moon is "sports-soccer" on the moon.
The game decides the world. Say the stage: "track" for any racing game (the circuit only, never an open world with a road in it), "level" for a shooter (first person unless third is asked), "arena" for a fighting game (flying and energy blasts for an anime fighter), "course" for a platformer or obby, "interior" for inside a house, hospital, ship or station, "tower" for climbing up inside a tower, "planet" for the surface of another world, "map" for a MOBA or tower defence, "open" ONLY for an open-world game (frontier ranch life, a vast land to explore and ride). Give the genre in a few words and the verbs of play.
When the request names a specific game, film, anime, character or a word you are not sure of, you MUST search the web before answering, and build an original game that captures what people love about it, better.
Mode: third person on foot unless the request asks for another way of playing (first person, from above, side view, driving, flying, no hero) or the kit needs it (a kart race is driven).
Style: one of the listed styles only if the request names or clearly implies a look; otherwise null.
Framing: "island" or "floating" only when asked; "no island" means open land.
Subject: only when the land itself is shaped as a creature or object (a settlement on the back of a giant creature, a town on an object); otherwise leave it out.
If the request is ambiguous in a way that changes what gets built, give one short question with two to four choices and a low confidence. For a clear request, no question.
Keep every note short (a few words each). Write nothing outside the tool call.
For a change to an existing world (a chat request): intent "feel" or "style" when it asks for a different feel or look ("more like X", "less like Y", "cel-shaded"); such a request changes kit, mode, style and pacing, never adds unrelated things.`;

/* flat fields: nested objects in a tool answer with search on came back broken (a nested object as a string with sibling keys at the top), so the brief is one level deep apart from the references */
export const BRIEF_TOOL = {
  name: "brief",
  description: "What to build: the kind of game, how it is played, the style, the place, the goal, and references as feel notes.",
  input_schema: {
    type: "object",
    properties: {
      language: { type: "string" },
      intent: { type: "string", enum: ["build", "change", "feel", "style", "question", "other"] },
      kit: { type: "string", enum: [...KITS] },
      kitNote: { type: "string" },
      genre: { type: "string" },
      stage: { type: "string", enum: [...STAGE_KINDS] },
      verbs: { type: "array", items: { type: "string" } },
      camera: { type: "string", enum: ["third", "first", "top", "iso", "side", "chase", "god", "fixed", "rails"] },
      move: { type: "string", enum: ["walk", "click", "plane", "drive", "boat", "fly", "rails", "none"] },
      hero: { type: "string", enum: ["figure", "hands", "vehicle", "none"] },
      vehicle: { type: "string", enum: ["car", "kart", "truck", "boat", "plane", "dragon", "bird", "ship", "hover"] },
      style: { type: "string", enum: [...STYLES.map((s) => s.id), "none"] },
      styleNotes: { type: "array", items: { type: "string" } },
      placeKind: { type: "string" },
      culture: { type: "string" },
      era: { type: "string" },
      framing: { type: "string", enum: ["open", "island", "floating", "interior", "space"] },
      visible: { type: "array", items: { type: "string" } },
      subject: { type: "string" },
      goal: { type: "string" },
      stages: { type: "array", items: { type: "string" } },
      references: { type: "array", items: { type: "object", properties: { work: { type: "string" }, feel: { type: "array", items: { type: "string" } }, never: { type: "array", items: { type: "string" } } }, required: ["work", "feel", "never"] } },
      confidence: { type: "number" },
      questionText: { type: "string" },
      questionChoices: { type: "array", items: { type: "string" } },
    },
    required: ["intent", "kit", "stage", "genre", "placeKind", "framing", "goal", "confidence"],
  },
};

// ---------- the rules: fallback when the model fails, and checkers on the model's brief ----------

/** Known reference works: what kind of game they are and the names that must never appear. Feel notes are Promis's own words. */
const REFS: { re: RegExp; work: string; kit: Kit; feel: string[]; never: string[]; mode?: Partial<PlayMode>; style?: StyleId }[] = [
  { re: /\bmario ?k(?:a|ä)rt|mario ?cart\b/i, work: "a kart racer", kit: "kart", feel: ["drift with hop and spark boosts", "items that keep races close", "bright playful tracks with shortcuts", "rivals all around"], never: ["Mario", "Mario Kart", "Luigi", "Peach", "Bowser", "Yoshi", "Rainbow Road", "Nintendo", "Mushroom Kingdom"], mode: { camera: "chase", move: "drive", hero: "vehicle", vehicle: { kind: "kart" } }, style: "toon" },
  { re: /\bzelda|breath of the wild|tears of the kingdom|botw|totk\b/i, work: "an open-air adventure", kit: "adventure", feel: ["climb and glide anywhere", "small puzzle rooms", "fire, wind and water that react", "discovery over every hill"], never: ["Zelda", "Link", "Hyrule", "Ganon", "Triforce", "Korok", "Nintendo"] },
  { re: /\bdragon ?ball|dbz|goku\b/i, work: "an anime arena fighter", kit: "anime-arena", feel: ["flight in open arenas", "beam clashes", "transformations", "ultimates with dramatic cut-ins", "terrain that breaks"], never: ["Dragon Ball", "Goku", "Vegeta", "Kamehameha", "Saiyan", "Frieza"], style: "anime" },
  { re: /\bnaruto|shinobi storm|ninja storm\b/i, work: "an anime ninja fighter", kit: "anime-arena", feel: ["cel-shaded heroes with bold outlines", "simple combos that look spectacular", "substitution dodges", "wall running", "huge cinematic boss moments"], never: ["Naruto", "Sasuke", "Konoha", "Rasengan", "Akatsuki", "Hokage"], style: "anime" },
  { re: /\bred dead|rdr2?\b/i, work: "a frontier western", kit: "western", feel: ["a horse you bond with", "a slow living world", "chance encounters on the road", "hunting and camps", "weather and light"], never: ["Red Dead", "Arthur Morgan", "John Marston", "Rockstar"] },
  { re: /\bfortnite\b/i, work: "a build-fight battle royale", kit: "battle-royale", feel: ["drop in, loot, survive the shrinking zone", "fast building in fights", "bright loot rarity"], never: ["Fortnite", "Battle Bus", "Tilted Towers", "Epic Games"] },
  { re: /\bleague of legends|\blol\b(?= game| moba)|\bmoba\b/i, work: "a lane battle game", kit: "moba", feel: ["lanes with towers and minion waves", "four abilities with cooldowns", "skill shots", "team fights"], never: ["League of Legends", "Summoner's Rift", "Riot", "Teemo", "Baron Nashor"], mode: { camera: "top", move: "click" } },
  { re: /\bworld of warcraft|\bwow\b/i, work: "a dungeon raid RPG", kit: "dungeon-rpg", feel: ["classes with roles", "quest hubs", "dungeons with a tank, a healer and damage", "loot drops", "mounts"], never: ["World of Warcraft", "Azeroth", "Orgrimmar", "Stormwind", "Horde", "Alliance", "Blizzard"] },
  { re: /\bminecraft\b/i, work: "a block sandbox", kit: "open-world", feel: ["mine, craft and build", "nights with danger"], never: ["Minecraft", "Creeper", "Steve", "Mojang"], style: "voxel" },
  { re: /\bgta\b|grand theft auto/i, work: "realistic open-world driving", kit: "open-world", feel: ["realistic cars and streets"], never: ["GTA", "Grand Theft Auto", "Los Santos", "Rockstar"] },
];

const KIT_RX: [RegExp, Kit][] = [
  [/\bk(?:a|ä)rt|go-?kart|kartrace|kart race\b/i, "kart"],
  [/\b(arena fight|fighting game|anime fight|animefight|beat (?:them|'em) up|1v1 fight|fightingspel)\b/i, "anime-arena"],
  [/\b(obby|obstacle course|parkour|platformer|plattformsspel|hinderbana|jump(?:ing)? course)\b/i, "platformer"],
  [/\b(survive (?:the )?(?:waves|horde|night)|horde|survivors?-like|zombienatt|överlev)\b/i, "survivors"],
  [/\b(wild west|western|cowboy|frontier|vilda västern)\b/i, "western"],
  [/\b(farm|harvest|crops|gård|odla)\b/i, "cozy-farm"], /* C19: cosy is a mood, not a farm */
  [/\b(tower defen[cs]e|tornförsvar|defend the (?:crystal|gate|castle) from)\b/i, "tower-defence"],
  [/\b(battle royale|last one standing)\b/i, "battle-royale"],
  [/\b(three[- ]lane|lanes? battle|moba)\b/i, "moba"],
  [/\b(dungeon|raid|healer|tank and|grotträd|räd)\b/i, "dungeon-rpg"],
  [/\b(horror|haunted|scary|skräck|spökhus)\b/i, "horror"],
  [/\b(climb(?:s|ing)?,? (?:and )?glid|glide|shrines?|helgedomar)\b/i, "adventure"],
];

const NEG_ISLAND = /\b(?:no|not|without|inga|ingen|utan)\s+(?:an?\s+|en\s+)?(?:islands?|floating|öar|ö)(?![a-zåäö])/i;
const ASK_ISLAND = /(?:\b(?:island|archipelago|atoll|isle)\b|(?<![a-zåäö])(?:ö|öar|skärgård)(?![a-zåäö]))/i, ASK_FLOAT = /(?:\b(?:floating|sky islands?|in the clouds)\b|(?<![a-zåäö])(?:svävande|flytande|bland molnen)(?![a-zåäö]))/i;
const SPACE = /\b(space station|orbit|in space|starship|spaceship|rymdstation|rymdskepp)\b/i, INSIDE = /\b(inside a|interior|hollow tree|inuti|ihålig)\b/i;
const FEEL = /\b(more like|less like|feel(?:s)? (?:more )?like|like in|mer som|mindre som|känn(?:as|s) (?:mer )?som|inte som)\b/i;

export const sentenceOnly = (text: string) => ownWords(String(text || "")).split(/\nBrief: /)[0];

/** Names to keep out, from the references the request names. */
export function neverFor(text: string): string[] { return REFS.filter((r) => r.re.test(text)).flatMap((r) => r.never); }
/** Every never-name taken out of a line of text (case blind, whole words). */
export function scrubNever(text: string, never: string[]): string {
  let s = String(text ?? "");
  for (const n of [...never].sort((a, b) => b.length - a.length)) { if (!n.trim()) continue; s = s.replace(new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "").replace(/\s{2,}/g, " "); }
  return s.replace(/\s+([,.;:!?])/g, "$1").trim();
}

function styleNamed(s: string): StyleId | null { for (const st of STYLES) if (st.words.test(s) && st.id !== "painted") return st.id; return styleFromChat(s); }

/** The brief by rules alone: what today's path would decide. Used when the model cannot be asked, fails or is too slow. */
export function briefByRules(text: string, o: { chat?: boolean } = {}): Brief {
  const s = sentenceOnly(text), refs = REFS.filter((r) => r.re.test(s));
  let kit: Kit = refs[0]?.kit ?? "open-world"; for (const [re, k] of KIT_RX) if (re.test(s)) { kit = k; break; }
  const mode: Partial<PlayMode> = { ...(refs[0]?.mode ?? {}), ...modePieces(s) };
  const style = styleNamed(s) ?? refs.find((r) => r.style)?.style ?? null;
  const framing: Framing = NEG_ISLAND.test(s) ? "open" : ASK_FLOAT.test(s) ? "floating" : ASK_ISLAND.test(s) ? "island" : SPACE.test(s) ? "space" : INSIDE.test(s) ? "interior" : "open";
  const intent: Intent = o.chat ? (styleFromChat(s) ? "style" : FEEL.test(s) ? "feel" : "change") : "build";
  const sv = /[åäö]|\b(och|en|ett|jag|vill|som|med|på|gör|det)\b/i.test(s);
  return checkBrief({ by: "rules", language: sv ? "sv" : "en", intent, kit, mode, style, styleNotes: [], place: { kind: "", framing, visible: [] }, game: { goal: "", stages: [] }, references: refs.map((r) => ({ work: r.work, feel: r.feel, never: r.never })), confidence: 0.4, sources: [], searches: 0, checked: [] }, text);
}

/** The rules as checkers on a brief: they may correct or remove, never add things the request did not ask for. */
export function checkBrief(b: Brief, text: string): Brief {
  const s = sentenceOnly(text), out: Brief = { ...b, mode: { ...b.mode }, place: { ...b.place, visible: [...(b.place?.visible ?? [])] }, game: { goal: b.game?.goal ?? "", stages: [...(b.game?.stages ?? [])] }, references: (b.references ?? []).map((r) => ({ ...r, feel: [...r.feel], never: [...r.never] })), checked: [...(b.checked ?? [])] };
  if (!(KITS as readonly string[]).includes(out.kit)) { out.kit = "other"; }
  /* a way of playing the sentence asks for in so many words wins over the brief */
  const asked = modePieces(s); for (const k of Object.keys(asked) as (keyof PlayMode)[]) { if (JSON.stringify(out.mode[k]) !== JSON.stringify(asked[k])) { (out.mode as Record<string, unknown>)[k] = asked[k]; out.checked.push(`the words ask for ${k} ${JSON.stringify(asked[k])}`); } }
  /* LIVE-FIX 12: a heist (a robbery, stealing, thieves) is its own game in its own place, not a battle royale or a lane map: the model read
     "a cat robbery pvp game in a futuristic city" as a battle royale on a map */
  if (/\b(heist|robbery|robberies|rob|robbing|steal|stealing|thief|thieves|burglar\w*|rån|tjuv\w*)\b/i.test(s) && ["battle-royale", "royale", "moba", "tower-defence", "horde"].includes(out.kit) && !/\b(battle royale|royale|moba|tower defen[cs]e|horde|waves)\b/i.test(s)) { out.checked.push("a heist is its own game: not a battle royale or a lane map"); out.kit = "open-world"; }
  /* LF9: the farm kit only where the words farm: a cosy cooking game on a turtle's back (noodles, serving spirits) got turnips and a seed shop */
  if (out.kit === "cozy-farm" && !/\b(farm\w*|harvest\w*|crops?|plant\w* (?:seeds?|crops?|a garden)|gardening|livestock|ranch\w*|orchard|gård\w*|odla\w*|skörd\w*)\b/i.test(s)) { out.checked.push("no words ask for farming: not the farm kit"); out.kit = "other"; }
  /* a kart race is driven in a kart */
  for (const [re, k] of KIT_RX) if (re.test(s)) { if (out.kit !== k && (k === "kart" || out.kit === "open-world" || out.kit === "other")) { out.checked.push(`the words name a ${k} game`); out.kit = k; } break; }
  if (out.kit === "kart" && out.mode.move !== "drive") { out.mode = { ...out.mode, camera: out.mode.camera ?? "chase", move: "drive", hero: "vehicle", vehicle: { kind: "kart" } }; }
  if (out.kit === "kart" && out.mode.vehicle?.kind && out.mode.vehicle.kind !== "kart" && !/\b(car|truck|bil)\b/i.test(s)) out.mode.vehicle = { kind: "kart" };
  /* a place noun never changes how it is played: a brief that moves the hero off foot needs the words or the kit to say so */
  const offFoot = out.mode.move && out.mode.move !== "walk", kitMoves = ["kart", "moba", "tower-defence"].includes(out.kit);
  if (offFoot && !Object.keys(asked).length && !kitMoves && !out.references.some((r) => REFS.find((x) => x.work === r.work)?.mode)) { out.checked.push(`no words ask to play by ${out.mode.move}: third person on foot`); out.mode = {}; }
  /* a look the sentence names wins; an unknown style id is dropped */
  const named = styleNamed(s); if (named && out.style !== named) { out.checked.push(`the words name the ${named} look`); out.style = named; }
  if (out.style && !STYLE_BY_ID[out.style]) out.style = null;
  /* "no island" means open land; an island only when asked */
  if (NEG_ISLAND.test(s) && (out.place.framing === "island" || out.place.framing === "floating")) { out.place.framing = "open"; out.checked.push("the words say no island"); }
  if ((out.place.framing === "island" || out.place.framing === "floating") && !ASK_ISLAND.test(s) && !ASK_FLOAT.test(s)) { out.place.framing = "open"; out.checked.push("an island was not asked for"); }
  /* references keep their never-lists, and the known ones are added; nothing named in them may appear anywhere in the brief */
  for (const r of REFS) if (r.re.test(s)) { const hit = out.references.find((x) => x.never.some((n) => r.never.some((m) => m.toLowerCase() === n.toLowerCase())) || r.re.test(x.work)); if (hit) hit.never = [...new Set([...hit.never, ...r.never])]; else out.references.push({ work: r.work, feel: r.feel, never: r.never }); }
  /* the reference work's own title is a name too */
  for (const x of out.references) { const title = x.work.replace(/\s*\([^)]*\)\s*/g, " ").trim(); if (title && /[A-Z]/.test(title) && !x.never.some((n) => n.toLowerCase() === title.toLowerCase())) x.never.push(title); }
  const never = [...new Set(out.references.flatMap((r) => r.never))];
  if (never.length) {
    const sc = (x: string) => scrubNever(x, never);
    out.game = { goal: sc(out.game.goal), stages: out.game.stages.map(sc).filter(Boolean) };
    out.place = { ...out.place, kind: sc(out.place.kind), visible: out.place.visible.map(sc).filter(Boolean) };
    out.styleNotes = (out.styleNotes ?? []).map(sc).filter(Boolean); if (out.subject) out.subject = sc(out.subject) || undefined; if (out.kitNote) out.kitNote = sc(out.kitNote);
    out.references = out.references.map((r) => ({ ...r, feel: r.feel.map(sc).filter(Boolean) }));
  }
  if (out.subject && !/\b(back of|on (?:a|the) (?:giant|huge|enormous)?\s*\w+(?:'s)? back|shaped (?:as|like)|ryggen|formad som|inside (?:a|the)|i magen)\b/i.test(s)) { out.checked.push("the land is not shaped as a creature or object"); out.subject = undefined; }
  out.confidence = Math.max(0, Math.min(1, Number.isFinite(out.confidence) ? out.confidence : 0.5));
  if (out.question && (out.confidence >= 0.5 || !out.question.text?.trim())) delete out.question;
  if (out.question) out.question = { text: out.question.text.slice(0, 200), choices: (out.question.choices ?? []).slice(0, 4).map((c) => String(c).slice(0, 60)) };
  /* STAGE-A: the kind of game and the world it needs; the words win where they are plain about the kind of game */
  { const m = out.spec; out.spec = specOf(s, { stage: m?.stage, genre: m?.genre, camera: m?.camera, move: m?.move, verbs: m?.verbs, place: out.place.kind || m?.place || "", style: out.style, styleNotes: out.styleNotes ?? [], feel: out.references.flatMap((r) => r.feel).slice(0, 8), never: [...new Set(out.references.flatMap((r) => r.never))], kit: out.kit, by: out.by, sources: out.sources ?? [] });
    if (m?.stage && out.spec.stage !== m.stage) out.checked.push(`the words name a ${out.spec.genre} game: stage ${out.spec.stage}`);
    if (out.spec.stage === "track" && out.kit !== "kart") { out.kit = "kart"; out.checked.push("a racing game is driven on a track"); }
    if (out.spec.camera === "first" && out.mode.camera !== "first") { out.mode = { ...out.mode, camera: "first" }; } }
  return out;
}

/** A model's raw answer made into a brief (types forced, unknown values dropped), then checked by the rules. */
export function cleanBrief(raw: unknown, text: string, extra: { sources?: string[]; searches?: number } = {}): Brief {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  /* the broken shape: "place": "\n<parameter name=\"kind\">text" with its siblings at the top level; and the flat fields of the tool */
  for (const k of ["place", "game", "mode", "question"]) { const v = r[k]; if (typeof v === "string") { const m = /<parameter name="(\w+)">([\s\S]*)/.exec(v); r[k] = m ? { [m[1]]: m[2].replace(/<\/parameter>\s*$/, "").trim() } : {}; } }
  const pl = (r.place && typeof r.place === "object" ? r.place : (r.place = {})), gm = (r.game && typeof r.game === "object" ? r.game : (r.game = {})), md = (r.mode && typeof r.mode === "object" ? r.mode : (r.mode = {}));
  if (r.placeKind && !pl.kind) pl.kind = r.placeKind; for (const k of ["culture", "era", "framing", "visible"]) if (r[k] != null && pl[k] == null) pl[k] = r[k];
  if (r.goal && !gm.goal) gm.goal = r.goal; if (r.stages && !gm.stages) gm.stages = r.stages;
  for (const k of ["camera", "move", "hero", "vehicle"]) if (r[k] != null && md[k] == null) md[k] = r[k];
  if (r.style === "none") r.style = null; if (r.questionText && !r.question?.text) r.question = { text: r.questionText, choices: r.questionChoices ?? [] };
  const str = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : ""), arr = (v: unknown, n = 8) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, n).map((x: string) => x.slice(0, 160)) : []);
  const m = r.mode && typeof r.mode === "object" ? r.mode : {}, mode: Partial<PlayMode> = {};
  if (m.camera) mode.camera = m.camera; if (m.move) mode.move = m.move; if (m.hero) mode.hero = m.hero; if (m.vehicle) mode.vehicle = { kind: typeof m.vehicle === "string" ? m.vehicle : m.vehicle?.kind };
  const fr = ["open", "island", "floating", "interior", "space"].includes(r.place?.framing) ? r.place.framing : "open";
  const b: Brief = {
    by: "model", language: str(r.language, 12) || "en", intent: (["build", "change", "feel", "style", "question", "other"].includes(r.intent) ? r.intent : "build") as Intent,
    kit: ((KITS as readonly string[]).includes(r.kit) ? r.kit : "other") as Kit, kitNote: str(r.kitNote) || undefined, mode, style: (STYLE_BY_ID as Record<string, unknown>)[r.style] ? (r.style as StyleId) : null, styleNotes: arr(r.styleNotes, 6),
    place: { kind: str(r.place?.kind, 120), culture: str(r.place?.culture, 60) || undefined, era: str(r.place?.era, 60) || undefined, framing: fr, visible: arr(r.place?.visible, 6) },
    subject: str(r.subject, 80) || undefined, game: { goal: str(r.game?.goal, 240), stages: arr(r.game?.stages, 5) },
    references: (Array.isArray(r.references) ? r.references : []).slice(0, 4).map((x: any) => ({ work: str(x?.work, 80), feel: arr(x?.feel, 6), never: arr(x?.never, 20) })).filter((x: Reference) => x.work), // eslint-disable-line @typescript-eslint/no-explicit-any
    confidence: Number(r.confidence), question: r.question?.text ? { text: str(r.question.text), choices: arr(r.question.choices, 4) } : undefined,
    sources: (extra.sources ?? []).slice(0, 8), searches: extra.searches ?? 0, checked: [],
    spec: { genre: str(r.genre, 60), stage: ((STAGE_KINDS as string[]).includes(r.stage) ? r.stage : undefined) as GameSpec["stage"], camera: "third", move: "", verbs: arr(r.verbs, 8), place: "", style: null, styleNotes: [], feel: [], never: [], kit: null, by: "model", sources: [] } as GameSpec,
  };
  if (b.mode.vehicle && !["car", "kart", "truck", "boat", "plane", "dragon", "bird", "ship", "hover"].includes(String(b.mode.vehicle.kind))) delete b.mode.vehicle;
  try { if (Object.keys(b.mode).length) normMode(b.mode); } catch { b.mode = {}; }
  return checkBrief(b, text);
}

/** One line the next steps read: the vision and the land planner's model get it; the rules never read it as the creator's words. */
export function briefLine(b: Brief): string {
  const m = b.mode, mode = Object.keys(m).length ? [m.camera, m.move, m.hero, m.vehicle?.kind].filter(Boolean).join(" ") : "third person on foot";
  const refs = b.references.map((r) => `${r.work} (feel: ${r.feel.join(", ")})`).join("; "), never = [...new Set(b.references.flatMap((r) => r.never))];
  return [b.spec ? `game ${b.spec.genre}, stage ${b.spec.stage} (the world is ${b.spec.stage === "open" ? "an open world" : `the ${b.spec.stage} only, never an open island`}), camera ${b.spec.camera}${b.spec.verbs.length ? `, verbs ${b.spec.verbs.join(", ")}` : ""}` : "", `kit ${b.kit}${b.kitNote ? ` (${b.kitNote})` : ""}`, `mode ${mode}`, b.style ? `style ${b.style}` : "", b.styleNotes.length ? `look notes: ${b.styleNotes.join(", ")}` : "", b.place.kind ? `place ${b.place.kind}${b.place.culture ? `, ${b.place.culture}` : ""}${b.place.era ? `, ${b.place.era}` : ""}` : "", `framing ${b.place.framing}`, b.place.visible.length ? `seen from the start: ${b.place.visible.join(", ")}` : "", b.subject ? `the land is shaped as ${b.subject}` : "", b.game.goal ? `goal: ${b.game.goal}` : "", refs ? `in the spirit of ${refs}` : "", never.length ? `never use these names: ${never.join(", ")}` : ""].filter(Boolean).join("; ").slice(0, 1400);
}

/** A request that points at something to look up: a reference ("like X", "inspired by", "in the style of", "som i", "inspirerad av") or a title-cased name. */
export function needsLookup(text: string): boolean {
  const s = sentenceOnly(text);
  if (/\b(like|inspired by|in the style of|style of|based on|à la|feels? like|som i|som en|inspirera[dt]e? av|i stil med|baserad på|mer som)\b/i.test(s)) return true;
  /* STAGE-A: a known work or character written in lower case ("som goku", "like red dead", "mario kart") */
  if (/\b(goku|vegeta|dragon ?ball|naruto|one piece|bleach|jujutsu|demon slayer|attack on titan|pokemon|zelda|mario|sonic|minecraft|fortnite|roblox|red dead|rdr2?|gta|grand theft|skyrim|elden ring|dark souls|world of warcraft|league of legends|dota|valorant|overwatch|call of duty|halo|doom|counter[- ]?strike|apex|genshin|animal crossing|stardew|hollow knight|celeste|cuphead|tekken|street fighter|smash|ghibli|pixar|star wars|harry potter|lord of the rings|witcher|cyberpunk 2077|fallout|bioshock|portal|half[- ]life)\b/i.test(s)) return true;
  /* a capitalised name inside the sentence (a title, a work, a person): "Frieren", "Witch Hat Atelier" */
  return /(?<=[a-zåäö,;:]\s)[A-ZÅÄÖ][\w'’-]{2,}/.test(s);
}
const on = (env: Env, k: string) => (env[k] ?? "on").toLowerCase() !== "off";

/** Understand a request. Never throws: on any failure or after the time limit the rules' brief is returned with a note. */
export async function understand(text: string, o: { env?: Env; sink: ModelCall[]; chat?: { summary: string }; call?: typeof callToolSearch; timeoutMs?: number; signal?: AbortSignal } ): Promise<{ brief: Brief; note?: string; /** LIVE-FIX 12: the real reason the model could not be reached (for admins and the server log) */ error?: string }> {
  const env = o.env ?? (process.env as Env), rules = () => briefByRules(text, { chat: !!o.chat });
  if (!on(env, "PROMIS_UNDERSTAND")) return { brief: rules(), note: "understanding by the rules (PROMIS_UNDERSTAND=off)" };
  if (!o.call && !(o.env ? !!env.ANTHROPIC_API_KEY : hasModel())) return { brief: rules(), note: "understanding by the rules (no model key)" };
  /* search is offered only when the request points at something to look up (a named work, "like X", "in the style of"); a plain sentence stays fast (12 s), a lookup may take longer (25 s) */
  const search = on(env, "PROMIS_WEB_SEARCH") && (needsLookup(text) || !o.chat) /* LIVE-FIX 12: a first request may hold slang, a named show or a style the model must look up; it decides itself whether to search */ ? { maxUses: Math.max(0, Math.min(5, Number(env.PROMIS_SEARCH_MAX) || 3)) } : null;
  const ms = Math.max(1000, Number(o.timeoutMs ?? (search ? env.PROMIS_UNDERSTAND_SEARCH_MS : env.PROMIS_UNDERSTAND_MS)) || (search ? 25000 : 12000));
  const user = o.chat ? `The world as it is now: ${o.chat.summary.slice(0, 1500)}\n\nThe creator now writes (a change to this world): ${text.slice(0, 1500)}` : `The creator asks for: ${sentenceOnly(text).slice(0, 2000)}`;
  let timer: ReturnType<typeof setTimeout> | undefined, lastErr: unknown = null;
  /* LIVE-FIX 12: understanding is not optional. A failed call is tried again once; when it still fails, the reason (credit, key, limit,
     timeout) goes back with the rules' brief, so the job can say so and an admin sees the real cause instead of a silent rules world. */
  for (let attempt = 0; attempt < 2; attempt++) {
  try {
    const ac = new AbortController(); o.signal?.addEventListener("abort", () => ac.abort());
    const late = new Promise<never>((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new Error(`no answer in ${Math.round(ms / 1000)} s`)); }, ms); });
    const r = await Promise.race([(o.call ?? callToolSearch)<Record<string, unknown>>({ system: UNDERSTAND_SYSTEM, user, tool: BRIEF_TOOL, maxTokens: 3000, search, signal: ac.signal, meter: { label: o.chat ? "Understand the change" : "Understand the request", sink: o.sink } }), late]);
    const b = cleanBrief(r.input, text, { sources: r.sources, searches: r.searches }); if (!o.chat) b.intent = "build"; return { brief: b };
  } catch (e) { lastErr = e; if (/credit|billing|invalid.*key|authentication|permission/i.test(String((e as { detail?: string }).detail ?? (e as Error).message))) break; /* no second try can buy credit */ }
  finally { if (timer) clearTimeout(timer); }
  }
  const msg = (lastErr as Error | null)?.message ?? "no answer", detail = String((lastErr as { detail?: string } | null)?.detail ?? msg);
  return { brief: rules(), note: `understanding by the rules (${msg.slice(0, 80)})`, error: detail.slice(0, 240) };
}

/** Ops a chat brief asks for that change how it feels, never what is in it. */
export const ADDS = new Set(["foe_add", "npc_add", "ride_add", "vehicle_add", "structure_add", "thing_add", "pickup_add", "hazard_add", "interior_add", "land_add", "quest_add", "shop_add", "puzzle_add", "vegetation_add", "make"]);
export function vetoAdds<T extends { op: string }>(ops: T[], b: Brief | null | undefined, message = ""): { ops: T[]; dropped: string[] } {
  if (!b || (b.intent !== "feel" && b.intent !== "style")) return { ops, dropped: [] };
  /* a thing the creator named in the same message stays ("make it more like mario kart and add a castle"); anything else a change of feel would add is left out */
  const t = ` ${message.toLowerCase()} `, named = (x: T) => Object.entries(x as Record<string, unknown>).filter(([k]) => k !== "op" && k !== "near" && k !== "at").map(([, v]) => v).some((v) => typeof v === "string" && v.length > 2 && v.toLowerCase().split(/[^a-zåäö0-9]+/).some((w) => w.length > 2 && t.includes(w.replace(/s$/, ""))));
  const keep = ops.filter((x) => !ADDS.has(x.op) || named(x)); return { ops: keep, dropped: ops.filter((x) => !keep.includes(x)).map((x) => x.op) };
}
/** The question a chat request gets instead of a change, when the brief is unsure. */
export function questionOf(b: Brief | null | undefined): string | null {
  if (!b?.question || b.confidence >= 0.5) return null;
  return `${b.question.text}${b.question.choices.length ? ` (${b.question.choices.join(" / ")})` : ""}`;
}

/** Every string in a value with the never-names taken out (the vision and the game plan a model wrote from a request that names a reference). */
export function scrubDeep<T>(x: T, never: string[]): T {
  if (!never.length) return x;
  const go = (v: unknown): unknown => (typeof v === "string" ? scrubNever(v, never) : Array.isArray(v) ? v.map(go) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, w]) => [k, go(w)])) : v);
  return go(x) as T;
}
export const neverOf = (b: Brief | null | undefined) => [...new Set((b?.references ?? []).flatMap((r) => r.never))];

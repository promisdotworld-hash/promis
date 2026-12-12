/* The vision: before a world is made, Promis tells the creator what it is about to create, as one whole idea they can say yes to or
   change. It is written from the creator's own words (a model call when there is a key, plain rules otherwise), in their language. What
   it lists as built first is only what a first world really makes; the rest of the idea comes after, as chapters the creator starts. */
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import { langOf } from "./coder";
import { cleanText, looksRaw, repairList } from "./tool-repair";

export interface Vision {
  title: string; logline: string; world: string;
  places: { name: string; what: string }[]; hero: { name: string; who: string };
  play: string[]; look: string; sound: string;
  first: string[]; chapters: { title: string; ask: string }[];
  /** the world's voice (front L1): the people of the first world, the one hook that becomes its game, rumours and signs, written in the same call */
  voice?: Voice;
  by: "model" | "rules";
}
/** The world's voice: who the hero meets first and what they say, in the world's own idiom. Written with the vision (no extra call) and bound to
    the one game plan afterwards (game-plan.ts bindVoice): the hook is told as the plan's goal, places that the land does not hold are dropped. */
export interface Voice {
  hook: string;
  people: { name: string; role: string; want: string; place: string; lines: string[]; gives: boolean }[];
  rumours: { line: string; place: string }[];
  signs: { text: string; place: string }[];
}
type Env = Record<string, string | undefined>;

const SYSTEM = `You are Promis, a creator of game worlds. A creator has just described the game they want. Before anything is built, tell them what you are about to create: one whole, vivid, concrete vision they can say yes to.
Write in the creator's own language (the language of their message). Short lines, no filler, no marketing words. Keep the whole vision under 700 words, and always fill every part: places, play, first and chapters too. Keep their names, places and ideas; fill the gaps with your own original ideas that fit. Original work only: no real brands, games, films or characters.
first: only what Promis builds in the first world, in the order it appears: the land and its shape, water, paths, bridges, buildings, plants and trees, the sky and light, the hero (a playable character that walks, runs, jumps and fights), people living there, creatures. Nothing else.
chapters: the rest of their idea (special powers, enemies and fights, quests, a day and night cycle, a boss, progression, UI), as 2 to 5 follow-up requests in build order. Each ask is a clear instruction to the studio, in English, under 600 characters, that changes the world already built.
voice: the people the hero meets in the first world, so it feels lived in from the first minute. hook: the one thing the hero must do first, one sentence in the world's own words (it becomes the first game). people: 2 to 4, each with a name that fits the place's culture and era, a role, what they want, the place they are found (one of your places by its name), and 2 to 4 short lines in the world's idiom that say something true of this place; exactly one of them gives the hook (gives: true) and their lines lead to it. rumours: 1 to 3 short lines people say that point to one of your places by name. signs: up to 4 short texts painted or carved at your places. No modern slang in an old world, no names from real games, films or books.`;
const s = { type: "string" } as const;
const TOOL = { name: "world_vision", description: "The vision of the world Promis is about to create.", input_schema: { type: "object", required: ["title", "logline", "world", "places", "hero", "play", "look", "sound", "first", "chapters"], properties: {
  title: { type: "string", description: "the world's own name, as a game title: it names the place or the idea, never the genre and never a prefix with a colon (a name born from this world itself, not \"Kart\" and not \"Kart: <place>\")" }, logline: { type: "string", description: "one sentence: who you are and what you must do" }, world: { type: "string", description: "two or three sentences: the place, its mood, what is wrong in it" },
  places: { type: "array", maxItems: 6, items: { type: "object", required: ["name", "what"], properties: { name: s, what: s } } },
  hero: { type: "object", required: ["name", "who"], properties: { name: s, who: s } },
  play: { type: "array", maxItems: 6, description: "how a play session goes, step by step", items: s }, look: s, sound: s,
  first: { type: "array", maxItems: 9, items: s }, chapters: { type: "array", maxItems: 5, items: { type: "object", required: ["title", "ask"], properties: { title: s, ask: s } } },
  voice: { type: "object", required: ["hook", "people"], properties: { hook: s,
    people: { type: "array", maxItems: 4, items: { type: "object", required: ["name", "role", "place", "lines"], properties: { name: s, role: s, want: s, place: s, lines: { type: "array", maxItems: 4, items: s }, gives: { type: "boolean" } } } },
    rumours: { type: "array", maxItems: 3, items: { type: "object", required: ["line", "place"], properties: { line: s, place: s } } },
    signs: { type: "array", maxItems: 4, items: { type: "object", required: ["text", "place"], properties: { text: s, place: s } } } } } } } };

const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/\s+/g, " ").trim().slice(0, n);
/** The voice as the model wrote it, made safe: lists read from text too, lines clipped, at most one giver (the first that says so, else the first person). */
export function cleanVoice(v: unknown): Voice | undefined {
  const o = (v && typeof v === "object" ? v : null) as Partial<Voice> | null; if (!o) return undefined;
  const list = <T,>(a: unknown, n: number): T[] => (Array.isArray(a) ? (a as T[]).slice(0, n) : []);
  const people = list<Partial<Voice["people"][number]>>(o.people, 4).map((p) => ({ name: clip(p?.name, 40), role: clip(p?.role, 60), want: clip(p?.want, 160), place: clip(p?.place, 60),
    lines: list<unknown>(p?.lines, 4).map((l) => clip(l, 200)).filter(Boolean), gives: p?.gives === true })).filter((p) => p.name && p.lines.length);
  if (!people.length) return undefined;
  let giver = people.findIndex((p) => p.gives); if (giver < 0) giver = 0; people.forEach((p, i) => { p.gives = i === giver; });
  return { hook: clip(o.hook, 200), people,
    rumours: list<Partial<Voice["rumours"][number]>>(o.rumours, 3).map((r) => ({ line: clip(r?.line, 200), place: clip(r?.place, 60) })).filter((r) => r.line),
    signs: list<Partial<Voice["signs"][number]>>(o.signs, 4).map((r) => ({ text: clip(r?.text, 80), place: clip(r?.place, 60) })).filter((r) => r.text) };
}
/* LF2: a title that is only a genre or a kit ("Anime", "Kart", "Fighting game") names no place; live, an arena on a floating rock came back as just "Anime". It gets the first place's name after it, as "Anime: The Cracked Ring". */
const GENRE_TITLE = /^(?:an? |the )?(?:anime|anime fight(?:er|ing)?|kart(?:s| racing| racer)?|racing|race|racer|fight(?:er|ing)?|arena(?: fight(?:er|ing)?)?|duel|horror|western|farm(?:ing)?|moba|lane battle|(?:battle )?royale|obby|parkour|dungeon(?: crawler)?|horde|survivors?|tower defen[cs]e|towers?|adventure|platformer|rpg|shooter|sci-?fi|fantasy|open world|sandbox|game|world|my world|your world)(?: game| world)?$/i;
/* LF6: live, titles came back as "First: Station Kestrel-9, Dead Ring" and "Dragon: The Spire Wastes": the model was told the project's
   auto name (the prompt's first word) and copied the "Kart: Candy Mountain" pattern. A one-word lead before a colon is dropped: the title is the
   place or game name only. A genre-only title becomes the first place's name. */
export const titleLead = (t: string): string => { const m = /^\s*([A-Za-z][\w'-]{1,23})\s*:\s+(.{3,})$/.exec(t); return m && m[2].trim().split(/\s+/).length >= 1 ? m[2].trim() : t.trim(); };
export function placeTitle(title: string, places: { name: string }[]): string { const t = titleLead(title), p = places.find((q) => q.name && q.name.trim())?.name.trim(); if (!t) return p ?? "Your world"; if (!p || !GENRE_TITLE.test(t)) return t; return p.slice(0, 80); }
/** One recovered list item: a string stays a line (and a "Name: what" line also reads as a place or chapter); an object stays as it is. */
function lineItem(x: unknown): unknown {
  if (typeof x !== "string") return x;
  const t = cleanText(x); const m = /^([^:]{2,60}):\s*(.+)$/.exec(t);
  return m ? { name: m[1], what: m[2], title: m[1], ask: m[2], line: t } : { line: t };
}
/** True when a vision still holds raw markup or JSON in a field a person reads, or lost the lists the tool requires. */
export function visionBroken(raw: unknown, v: Vision): boolean {
  const r = (raw ?? {}) as Record<string, unknown>;
  const anyRaw = ["places", "play", "first", "chapters"].some((k) => typeof r[k] === "string") || [v.title, v.logline, v.world, v.look, v.sound, v.hero.name, v.hero.who, ...v.play, ...v.first, ...v.places.flatMap((p) => [p.name, p.what]), ...v.chapters.map((c) => c.title)].some(looksRaw);
  return anyRaw || v.places.length === 0 || v.play.length === 0 || placesShort(v);
}
/** FIX-PLAY: live, the plan listed one place ("Mint-hallen") while its steps went to Raketdäcket and the kiosk: the list came back short.
    Names the steps use (capitalised words past the first, not the hero and not already a place) when fewer than 3 places are listed. */
export function unlistedPlaces(v: Vision): string[] {
  const known = [...v.places.map((p) => p.name), v.hero.name, v.title].join(" ").toLowerCase();
  const out = new Set<string>();
  for (const line of v.play) { const words = String(line).normalize("NFC").split(/\s+/).slice(1); for (const w0 of words) { const w = w0.replace(/[^\p{L}-]/gu, ""); if (w.length >= 4 && /^\p{Lu}/u.test(w) && !known.includes(w.toLowerCase())) out.add(w); } }
  return [...out]; }
export function placesShort(v: Vision): boolean { return v.places.length < 3 && unlistedPlaces(v).length > 0; }
export function cleanVision(v: Partial<Vision>, by: Vision["by"]): Vision {
  /* a list the model wrote as text (JSON in a string, or lines and bullets) is still read as a list */
  /* FIXPLAN: the model's own tool-call wrappers (<parameter name="0">...) or JSON written as text are taken apart into items first */
  const arr = <T,>(a: unknown, n: number): T[] => { const fixed = repairList(a); if (Array.isArray(a) || fixed.length) return (fixed.map(lineItem) as T[]).slice(0, n); if (typeof a !== "string" || !a.trim()) return [];
    const t = a.trim();
    return t.split(/\n+|(?:^|\s)[•·]\s+/).map((x) => x.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim()).filter(Boolean).slice(0, n).map((x) => { const m = /^([^:]{2,60}):\s*(.+)$/.exec(x); return (m ? { name: m[1], what: m[2], title: m[1], ask: m[2], line: x } : { line: x }) as unknown as T; }); };
  const str = (x: unknown) => cleanText(typeof x === "string" ? x : x && typeof x === "object" && "line" in (x as object) ? String((x as { line: string }).line) : "");
  const places = arr<{ name: string; what: string }>(v.places, 6).map((p) => ({ name: clip(cleanText(p?.name), 60), what: clip(cleanText(p?.what), 220) })).filter((p) => p.name);
  return { by, title: placeTitle(clip(cleanText(v.title), 80), places), logline: clip(cleanText(v.logline), 300), world: clip(cleanText(v.world), 700),
    places,
    hero: { name: clip(cleanText(v.hero?.name), 60), who: clip(cleanText(v.hero?.who), 300) }, play: arr<unknown>(v.play, 6).map((x) => clip(str(x), 220)).filter(Boolean),
    look: clip(cleanText(v.look), 400), sound: clip(cleanText(v.sound), 300), first: arr<unknown>(v.first, 9).map((x) => clip(str(x), 200)).filter(Boolean),
    chapters: arr<{ title: string; ask: string }>(v.chapters, 5).map((c) => ({ title: clip(cleanText(c?.title), 80), ask: clip(cleanText(c?.ask), 600) })).filter((c) => c.title && c.ask),
    ...(cleanVoice(v.voice) ? { voice: cleanVoice(v.voice) } : {}) };
}

/** Without a model: the creator's own sentences, laid out as the vision. Nothing invented. */
export function visionByRules(message: string): Vision {
  const lines = message.split(/\n+/).map((l) => l.trim()).filter((l) => l && !/^[A-Z0-9 ()=/.,&-]{2,48}$/.test(l)) /* section headings like WORLD or CORE LOOP */, head = lines[0] ?? message;
  const named = /^([^:.!?]{2,60}):\s*(.+)$/.exec(head), title = named ? named[1] : head.split(/[.!?,]/)[0].split(/\s+/).slice(0, 6).join(" ");
  const sentences = lines.join(" ").split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 3);
  const words = message.toLowerCase(), has = (re: RegExp) => re.test(words);
  const first = ["The land and its shape", has(/river|lake|sea|ocean|water|flod|sjö|hav|vatten/) ? "The water" : "", has(/bridge|bro/) ? "Bridges" : "", has(/village|town|city|house|by|stad|hus/) ? "The buildings" : "", has(/forest|tree|skog|träd/) ? "Forest and trees" : "Plants and trees", "The sky and the light", "Your hero, ready to play", has(/villager|people|folk|bybor|npc/) ? "People living there" : ""].filter(Boolean);
  return cleanVision({ title, logline: (named ? named[2] : sentences[0] ?? message).slice(0, 300), world: sentences.slice(1, 3).join(" "), places: [], hero: { name: "", who: "" }, play: [], look: "", sound: "", first, chapters: [] }, "rules");
}

/** The vision of a world from the creator's words. `before` is the vision they asked to change, `change` what they want different. */
export async function envision(message: string, o: { name?: string; sink: ModelCall[]; env?: Env; call?: typeof callTool; before?: Vision; change?: string; /** front AI: what the understand step read from the request (briefLine) */ brief?: string }): Promise<Vision> {
  if (!(o.env ? !!o.env.ANTHROPIC_API_KEY : hasModel())) return visionByRules(o.change ? `${message}\n${o.change}` : message);
  const user = `${o.name ? `The project is called ${o.name}.\n` : ""}The creator's game:\n${message.slice(0, 8000)}${o.brief ? `\n\nWhat to build, read from the request (follow it; never use the names it lists): ${o.brief.slice(0, 1400)}` : ""}\n\nLANGUAGE: the creator wrote in ${langOf(o.before ? String(o.change ?? message) : message)}. Write every word of the vision in ${langOf(o.before ? String(o.change ?? message) : message)}, whatever language the place, its names or its mood suggest (a mountain lake that sounds Italian or Alpine is still written in the creator's language).${o.before ? `\n\nYour vision so far:\n${JSON.stringify(o.before).slice(0, 6000)}\n\nThe creator wants this changed (keep everything else): ${String(o.change ?? "").slice(0, 2000)}` : ""}`;
  try {
    const call = o.call ?? callTool;
    const r = await call<Partial<Vision>>({ system: SYSTEM, user, tool: TOOL, maxTokens: 6000, meter: { label: "Envision the world", sink: o.sink } });
    const v = cleanVision(r.input, "model");
    if (!visionBroken(r.input, v)) return v;
    /* FIXPLAN: lists came back as text with tool markup in them: one retry with a short note, then keep whichever reads better */
    try {
      const r2 = await call<Partial<Vision>>({ system: SYSTEM, user: `${user}\n\n${placesShort(v) && !["places", "play", "first", "chapters"].some((k) => typeof (r.input as Record<string, unknown>)?.[k] === "string") ? `Your last answer listed ${v.places.length} place(s) while the play steps go to ${unlistedPlaces(v).slice(0, 4).join(", ")}. List 3 to 6 places, every place the steps use among them.` : "Your last answer wrote lists as text with markup in them."} Give places, play, first and chapters as real JSON arrays of items, with no tags or JSON inside any text.`, tool: TOOL, maxTokens: 6000, meter: { label: "Envision the world (retry)", sink: o.sink } });
      const v2 = cleanVision(r2.input, "model");
      if (!visionBroken(r2.input, v2) || v2.places.length > v.places.length || v2.places.length + v2.play.length > v.places.length + v.play.length) return v2;
    } catch { /* keep the repaired first answer */ }
    return v;
  }
  catch { return visionByRules(message); }
}

/** What the world planner reads: the creator's words, then the vision they said yes to. */
export function worldBrief(message: string, v?: Vision | null, brief?: string): string {
  if (!v) return brief ? `${message.slice(0, 4000)}\nVision: (none)\nBrief: ${brief.slice(0, 1400)}`.slice(0, 6000) : message.slice(0, 6000);
  const parts = [message.slice(0, 4000), `Vision: ${v.title}. ${v.logline} ${v.world}`, v.places.length ? `Places: ${v.places.map((p) => `${p.name} (${p.what})`).join("; ")}.` : "", v.hero.name || v.hero.who ? `Hero: ${v.hero.name} ${v.hero.who}`.trim() : "", v.look ? `Look: ${v.look}` : "", v.first.length ? `Build first: ${v.first.join(", ")}.` : "", brief ? `Brief: ${brief.slice(0, 1400)}` : ""];
  return parts.filter(Boolean).join("\n").slice(0, 6000);
}

/** LF6: the name a project gets once its vision exists. A name Promis made from the prompt's first word ("First", "Dragon", "Steampunk") is
    replaced by the vision's title; a name the creator gave (a heading, quotes, "called X") is kept. Null keeps the name as it is. */
export function nameAfterVision(name: string, auto: boolean, title: string): string | null { const t = titleLead(String(title || "")).slice(0, 48).trim(); if (!auto || !t || t === name) return null; return t; }


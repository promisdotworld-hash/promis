/* LIVE-FIX 12 (2026-12-02): a futuristic city is a city of towers, and a game about a cat is played as the cat.
   Live, "a multiplayer cat robbery pvp game in a futuristic city called degen land with massive signs feeling like altered carbon" became a
   snowy medieval village: timber houses, igloo domes, black boulders on the streets, the anime stand-in hero and the generic heist rules.
   The rules read "city" as a place where people live, so the land got rings of hamlets and farms; the houses were the default timber
   house; nothing made the hero a cat. This file is the one place that turns such words into the world they ask for. */
import type { Blueprint } from "./blueprint";
import type { WorldScript as WS } from "./worldscript";

/** words that make a place of the future (named works are read as feel only; they never reach the world's text) */
export const FUTURE_RX = /\b(futuristic|future|cyberpunk|cyber|sci-?fi|science fiction|neon|holograms?|holographic|megacity|mega ?city|dystopi\w*|androids?|replicants?|synths?|altered carbon|blade runner|ghost in the shell|night city|2077|chrome|high[- ]tech|hi[- ]tech|space ?age)\b/i;
/** words that make it a city (not a lone outpost on a plain) */
export const CITY_RX = /\b(city|cities|metropolis|downtown|district|streets?|urban|skyline|megacity|mega ?city|town|stad|staden)\b/i;
export const futureCity = (words: string): boolean => FUTURE_RX.test(String(words || "")) && CITY_RX.test(String(words || ""));

/** The land of a future city: every settlement is a street grid of blocks; no farms, hamlets, ribbons of cottages or harbour villages; paved ground, no meadow plants. */
export function futureCityScript(s: WS): WS {
  const settle = (s.settle ?? []).map((t) => ({ ...t, kind: "grid" as const }));
  const g0 = String((s.look as { ground?: string } | undefined)?.ground ?? ""), look = { ...(s.look ?? {}), ground: g0 && !/grass|meadow|moss|dirt|soil|mud|snow|sand|farm/i.test(g0) ? g0 : "pavement" /* C22: a built ground the planner chose (tiles, metal, glass) is kept; only natural ground becomes pavement */, street: "asphalt", plants: "none", density: Math.max(0.6, Number((s.look as { density?: number } | undefined)?.density ?? 0)) } as WS["look"];
  return { ...s, settle, ...(look ? { look } : {}) } as WS;
}

/** the village things a future city never has unless the words ask */
const OLD_HOME = /\b(house|cottage|hut|inn|tavern|barn|farm|farmhouse|mill|manor|chapel|shrine|temple|pagoda|torii|igloo|yurt|tent|cabin|lodge|longhouse|stable|smithy|windmill|well|haystack|hay)\b/i;
const NATURE_CLUTTER = /\b(rock|rocks|boulder|boulders|stone circle|standing stones?|cairn|log|logs|stump|mushroom|fence|hedge|haybale|woodpile|cart)\b/i;
const DOME = /\b(dome|domes|igloo)\b/i;
const txt = (t: { kind?: string; family?: string }) => `${t.kind ?? ""} ${t.family ?? ""}`;

/** The blueprint of a future city: the village houses become tower lots for the engine's city block (one skyline of lit towers, signs and
    billboards, drawn in a few draws), domes and nature clutter go unless asked, the ground is wet dark pavement, no meadow grass, the made
    buildings that stay are asked for as towers of the future, and a sky of flying traffic. Snow only when the words say so. */
export function futureCityBlueprint(bp: Blueprint, words: string): Blueprint {
  if (!futureCity(words)) return bp;
  const w = String(words), snow = /\b(snow|snowy|winter|frozen|ice|blizzard|snö|vinter)\b/i.test(w), domes = DOME.test(w), rain = /\b(rain|rainy|storm|wet|regn)\b/i.test(w);
  const out = JSON.parse(JSON.stringify(bp)) as Blueprint & { city?: unknown; effects: Blueprint["effects"] };
  const towers: [number, number][] = [];
  out.structures = (out.structures ?? []).filter((s) => { if (OLD_HOME.test(txt(s)) || (!domes && DOME.test(txt(s)))) { towers.push([s.x, s.z]); return false; } return true; });
  for (const s of out.structures) { const a = s.asset as { route?: string; prompt?: string }; if (a && a.route === "generate" && a.prompt && !FUTURE_RX.test(a.prompt)) a.prompt = `futuristic neon city ${s.kind}, sleek glass and steel, holographic signs, ${a.prompt}`.slice(0, 600); }
  const keepProp = (t: { kind?: string; family?: string }) => !(OLD_HOME.test(txt(t)) || NATURE_CLUTTER.test(txt(t)) || (!domes && DOME.test(txt(t))));
  out.props = (out.props ?? []).filter(keepProp);
  out.landmarks = (out.landmarks ?? []).filter(keepProp);
  out.vegetation = (out.vegetation ?? []).map((v) => ({ ...v, spots: [] }));
  const fam = new Set([...out.structures, ...out.props, ...out.landmarks].map((t) => t.family));
  out.families = (out.families ?? []).filter((f) => fam.has(f.id) || f.kind === "character" || !(OLD_HOME.test(`${f.kind} ${f.id} ${f.name}`) || NATURE_CLUTTER.test(`${f.kind} ${f.id} ${f.name}`)));
  /* more towers on the edge of the land, so the streets are walled by the city and the horizon is a skyline */
  const half = (out.size || 400) / 2, n = Math.max(0, 28 - towers.length);
  for (let i = 0; i < n; i++) { const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.3, r = half * (0.72 + ((i * 37) % 10) / 60); towers.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]); }
  (out as { city?: unknown }).city = { future: true, towers: towers.slice(0, 64), signs: true, traffic: true, seed: (out.seed || 7) >>> 0 };
  const sf = ((out.terrain as { surface?: Record<string, unknown> }).surface ?? {}) as Record<string, unknown>;
  (out.terrain as { surface?: Record<string, unknown> }).surface = { ...sf, ground: snow ? "snow" : "pavement", street: "asphalt", plants: "none", glow: true, wet: rain || !snow, standIn: "massing" };
  if (!snow) { const P = out.palette as unknown as Record<string, string>; P.ground = "#2a2d36"; if (P.grass) P.grass = "#2a2d36"; (out.terrain.colors as { low: string; high: string }).low = "#2a2d36"; (out.terrain.colors as { low: string; high: string }).high = "#3a3e4a"; }
  out.effects = { ...out.effects, grass: false, particles: snow ? "snow" : rain ? out.effects.particles : (out.effects.particles === "snow" ? "none" : out.effects.particles) };
  return out;
}

/** animals a player can be */
const ANIMALS = "cat|kitten|dog|puppy|fox|raccoon|rabbit|bunny|mouse|rat|hamster|bird|owl|crow|frog|toad|bear|wolf|monkey|penguin|turtle|duck|goose|pig|goat|lizard|gecko|panda|otter|squirrel|hedgehog|ferret|capybara|shark|octopus";
const PLAY_AS = new RegExp(`\\b(?:play(?:ing)?\\s+(?:as\\s+)?(?:a|an|the)\\s+|you\\s+are\\s+(?:a|an|the)\\s+|as\\s+(?:a|an)\\s+)(?:\\w+\\s+){0,2}?(${ANIMALS})s?\\b`, "i");
const ANIMAL_GAME = new RegExp(`\\b(${ANIMALS})s?\\s+(robbery|heist|thie(?:f|ves)|burglar\\w*|ninja|knight|hero|racer|racing|adventure|pvp|battle|royale|platformer|simulator|game)\\b`, "i");
/** The animal the player is, from the words ("you play a cat", "a cat robbery game"), or null. */
export function heroAnimal(words: string): string | null {
  const w = String(words || ""); const m = PLAY_AS.exec(w) ?? ANIMAL_GAME.exec(w); return m ? m[1].toLowerCase().replace(/^kitten$/, "cat").replace(/^puppy$/, "dog").replace(/^bunny$/, "rabbit") : null;
}
/** The hero as the animal the words name: a made figure (an upright animal in the world's style, dressed for the game), never the anime stand-in. */
export function heroFromWords(bp: Blueprint, words: string): Blueprint {
  const a = heroAnimal(words); if (!a) return bp;
  const role = /\b(robbery|heist|thie(?:f|ves)|burglar\w*|steal)\b/i.test(words) ? "thief in a sleek dark jacket with a loot bag" : /\b(ninja)\b/i.test(words) ? "ninja" : /\b(knight)\b/i.test(words) ? "knight" : /\b(rac(e|er|ing)|kart)\b/i.test(words) ? "racer in a helmet" : "hero";
  const look = futureCity(words) ? ", futuristic neon city outfit with glowing trim" : "";
  const cur = bp.hero.asset as { route?: string; provider?: string };
  const prompt = `anthropomorphic ${a} ${role}${look}, full body, standing upright, original character, clean game character design`;
  return { ...bp, hero: { ...bp.hero, asset: { route: "generate", prompt, provider: cur && cur.route === "generate" && cur.provider ? cur.provider : "tripoV31" } as Blueprint["hero"]["asset"] }, ...({ heroAnimal: a } as object) } as Blueprint;
}

import { landAt } from "./format";
import { TRIPO_PICTURE_USD } from "@/lib/creation/fal3d";
import CATALOG from "./library-catalog.json";
import { type AssetRoute, type Blueprint, type Finish, type Recolor, type LibraryEntry } from "./blueprint";
import { applyKit, kitByRules, type KitPlan } from "@/lib/assets/kit";
import { generationsOf } from "./world";
import type { StyleLock } from "./schema";

/**
 * A world built from Promis's own library first. Every kind of thing a world needs (its trees, bushes, rocks, buildings) is looked for in the
 * library (scripts/library-catalog.mjs) and recoloured to the world's palette, with a finish (a rainbow, black with a glow, gold, pastel,
 * frost) when the idea asks for one. The same pine is a candy pine in one world and a black glowing pine in the next, for nothing.
 * Only what the library has no kind of is made new.
 */
export interface LibModel { id: string; url: string; name: string; kind: string; look: string; lite: boolean; size: number[]; tris: number; colors: { group: string; share: number; hex: string }[] }
export const LIBRARY: LibModel[] = (CATALOG as { models: LibModel[] }).models
  /* a model whose colours could not be read (all black) cannot be recoloured with any sense */
  .filter((m) => !(m.colors[0] && m.colors[0].group === "dark" && m.colors[0].share >= 0.9));
const HOST = "https://promis.world";

/* which models stand for a kind the blueprint asks for, best first */
const WANT: Record<string, RegExp> = {
  "plant:round": /^(tree-round|tree$|tree-a|tree-b|palm)/, "plant:tall": /^(tree-tall|pine|snowpine)/, "plant:pine": /^(pine|snowpine|tree-tall)/, "plant:giant": /^(tree-ancient|bloomtree|treehouse)/, "plant:bush": /^(bush|flowers|mushrooms?|bramble|thornbush|thorn)$/,
  "building:house": /^(house\d?|cottage|townhouse|cabin)$/, "building:hall": /^(tavern|dojo|chapel|keep|frostkeep)$/, "building:tower": /^(tower|watchtower|lookout|lighthouse|spire-)/, "building:shrine": /^(shrine|moon-shrine|moth-shrine|altar)$/,
  "building:gate": /^(gate|gatehouse|clock-gate|stone-arch|ruinarch)$/, "building:stall": /^(stall|market-stall)$/, "building:bridge": /^bridge$/, "building:warehouse": /^(forge|blacksmith|general-store|potion-shop|shop)$/,
  "prop:rocks": /^(rocks?|boulder|crystals)$/, "prop:crystals": /^(crystals|moonshard)$/, "prop:cliff": /^(cliff|cliff-sand|mesa|spire)$/,
};
const LOOKS: Record<string, string[]> = { anime: ["anime", "storybook", "stylized"], toon: ["anime", "storybook", "stylized"], cartoon: ["anime", "storybook", "stylized"], realistic: ["fantasy", "storybook", "arena"], cinematic: ["fantasy", "storybook", "arena"], fantasy: ["fantasy", "storybook", "anime"], neon: ["neon", "scifi", "arena"], scifi: ["scifi", "neon", "arena"] };
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const tokens = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** The library model for a kind of thing in a world of this look, varied by the world (seed), or null. */
/** What a world is about, from its words: which of the library's models belong in it and which never do (a pirate harbour gets a tavern,
 *  a lighthouse, barrels and palms, never a fairy's mushroom cottage or a Japanese dojo). Each theme names models by id. */
const THEMES: { re: RegExp; prefer: RegExp; avoid?: RegExp }[] = [
  /* the sets as they look: Kaizen's is the plain stylised village (timber houses, stalls, round trees) and fits most ideas; Shattermoon's is
     a wizard town (purple pointed hats, crystal trees); promis3d/world is dark and haunted; the fairy village's houses are mushrooms */
  { re: /pirate|harbou?r|port\b|dock|ship|sailor|fishing|seaside|coast|beach|tropical|caribbean|lagoon|bay\b|hamn|kust/, prefer: /kaizen\/(house|shop|stall|lookout|tent|chest|fence|noticeboard|bush|rocks|tree-round)$|spellshot\/world\/(crate|dock)$|\/barrels$/, avoid: /kaizen\/(dojo|shrine|gate|lantern|bell|totem)$/ },
  { re: /tropical|palm|caribbean|lagoon|jungle|beach/, prefer: /\/palm$/ }, { re: /tropical|palm|caribbean|lagoon|jungle|beach/, prefer: /\/palm$/ }, /* twice: on a tropical shore the palm wins over any round tree */
  { re: /samurai|ninja|japan|dojo|shrine|sakura|cherry|torii|onsen|shogun/, prefer: /\/kaizen\// },
  { re: /wizard|witch|mage|magic|sorcer|arcane|potion|spell|moon|fairy|fae|enchanted|candy|gnome/, prefer: /\/shattermoon\// },
  { re: /spooky|haunted|ghost|gothic|halloween|graveyard|cursed|vampire|swamp|necro|undead|dark forest/, prefer: /promis3d\/world\// },
  { re: /mushroom|toadstool|smurf/, prefer: /promis3d\/village\/|mushroom/ },
  { re: /cyber|neon|sci-?fi|future|space|robot|mech|\btech/, prefer: /village-sf|spellshot|casino/ },
  { re: /medieval|castle|kingdom|knight|siege|fortress|viking|arena|battle/, prefer: /spirebreak|spellshot|kaizen\/(house|shop|stall|lookout)$/ },
];
/* a set that has its own look is only used where the idea asks for it */
/* LF4: the Japanese pieces of the Kaizen set (stone lantern, totem pole, bell, shrine, torii gate, dojo) only where the words ask for Japan: a candy kart world got stone lanterns and totem poles round its start */
const JAPAN_WORDS = /samurai|shogun|ninja|japan\w*|dojo|shrine|torii|sakura|cherry blossom|onsen|ronin|pagoda|kyoto|edo\b|zen\b|japansk/;
const JAPAN_PIECES = /kaizen\/(dojo|shrine|gate|lantern|bell|totem)$/;
const SPECIAL: [RegExp, RegExp][] = [[JAPAN_PIECES, JAPAN_WORDS], [/\/shattermoon\//, /wizard|witch|mage|magic|sorcer|arcane|potion|spell|moon|fairy|fae|enchanted|candy|gnome/], [/promis3d\/world\//, /spooky|haunted|ghost|gothic|halloween|graveyard|cursed|vampire|swamp|necro|undead|dark forest/], [/promis3d\/village\/|mushroom/, /mushroom|toadstool|smurf|fairy|fae|candy/], [/casino|village-sf/, /cyber|neon|sci-?fi|future|space|robot|casino|vegas|tropical|palm|caribbean|lagoon|jungle|beach/]];
export const themeOf = (words: string) => { const w = words.toLowerCase(), t = THEMES.filter((x) => x.re.test(w)); return { prefer: t.map((x) => x.prefer), avoid: [...t.flatMap((x) => (x.avoid ? [x.avoid] : [])), ...SPECIAL.filter(([, asks]) => !asks.test(w)).map(([set]) => set)], /* LF4: never, not even as a last resort */ hard: JAPAN_WORDS.test(w) ? [] : [JAPAN_PIECES] }; };
export function pickModel(key: string, look: string, seed: string, o: { lite?: boolean; theme?: ReturnType<typeof themeOf> } = {}): LibModel | null {
  const [cls, kind] = key.split(":"), want = WANT[key] ?? new RegExp(`^${kind.replace(/[^a-z-]/g, "")}`), order = LOOKS[look] ?? ["storybook", "anime", "fantasy"];
  const hard = (o.theme as { hard?: RegExp[] } | undefined)?.hard ?? [], allowed = (m: LibModel) => !hard.some((r) => r.test(m.id)); /* LF4 */
  let cands = LIBRARY.filter((m) => want.test(m.name) && allowed(m));
  if (!cands.length && cls === "prop") cands = LIBRARY.filter((m) => tokens(kind).some((t) => t.length > 3 && m.name.includes(t)) && allowed(m));
  if (!cands.length) return null;
  /* the closest look first; within it the lighter copy for what is drawn by the hundred (plants), the full one for the rest */
  const th = o.theme, score = (m: LibModel) => { const i = order.indexOf(m.look); return (i < 0 ? 0 : 6 - i * 2) + (o.lite ? (m.lite ? 1 : 0) : m.lite ? -1 : 0) + (m.tris > 20000 ? -2 : 0) + (th ? th.prefer.filter((r) => r.test(m.id)).length * 9 : 0) + (th && th.avoid.some((r) => r.test(m.id)) ? -30 : 0); }; /* what belongs to the idea outweighs the look; what never belongs is only a last resort */
  /* the choice is wide enough that two worlds of different ideas do not get the same houses and towers: everything within one look of the best */
  const best = Math.max(...cands.map(score)), top = cands.filter((m) => score(m) >= best - 3);
  return top[hash(seed + key) % top.length];
}

const hueOf = (hex: string) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 1e-6) return 0; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; return h < 0 ? h + 360 : h; };
const valueOf = (hex: string) => { const n = parseInt(hex.slice(1), 16); return Math.max(n >> 16, (n >> 8) & 255, n & 255) / 255; };
const CHROMA = new Set(["red", "orange", "yellow", "lime", "green", "teal", "cyan", "blue", "indigo", "violet", "magenta", "pink"]);
const woody = (c: { group: string; hex: string }) => (c.group === "orange" || c.group === "red") && parseInt(c.hex.slice(1, 3), 16) < 0x9a; /* a dull, dark orange is bark or timber */

/** The colour rules that lay a model's own colours onto the world's palette, by what each colour is on that kind of thing. */
export function recolorFor(m: LibModel, p: StyleLock["palette"]): Recolor[] {
  const out: Recolor[] = [], rule = (c: { hex: string }, to: string) => out.push({ fromHue: Math.round(hueOf(c.hex)), range: 22, to, v: +Math.max(0.08, valueOf(c.hex)).toFixed(3) }), chroma = m.colors.filter((c) => CHROMA.has(c.group) && c.share >= 0.06), grey = m.colors.find((c) => c.group === "grey" && c.share >= 0.15);
  if (m.kind === "tree" || m.kind === "bush") { let leaf = 0; for (const c of chroma) { if (woody(c)) rule(c, p.wood); else rule(c, leaf++ === 0 ? p.foliage : c.group === "pink" || c.group === "magenta" || c.group === "red" ? p.blossom : p.foliageDark); } }
  else if (m.kind === "rock" || m.kind === "cliff") { let body = 0; for (const c of chroma) rule(c, c.group === "lime" || c.group === "green" ? p.grass : body++ === 0 ? p.rock : p.ground); if (grey) out.push({ grey: true, to: p.rock }); }
  else { let wall = 0; for (const c of chroma) rule(c, woody(c) ? p.wood : wall++ === 0 ? p.wall : p.roof); }
  return out.slice(0, 5);
}

/** The finish a world's idea asks for, from its own words and style, or none. */
export function finishFor(words: string): Finish | null {
  const w = words.toLowerCase();
  if (/rainbow|regnb|colou?rful|candy|prism|technicolou?r/.test(w)) return "rainbow";
  if (/\b(gold|golden|guld|royal|treasure)\b/.test(w)) return "gold";
  if (/\b(noir|black|svart|shadow|gothic|void|obsidian|dark ?magic)\b/.test(w)) return "noir";
  if (/\b(frost|frozen|ice|icy|snow|winter|is|vinter)\b/.test(w)) return "frost";
  if (/\b(pastel|soft|cute|kawaii|dreamy|cotton)\b/.test(w)) return "pastel";
  return null;
}
/** The finish for a world: the creator's own words first; the look's description only when they name none, and never its light ("golden hour" is light, not gold). */
export const finishOf = (words: string, lock: StyleLock): Finish | null => finishFor(words) ?? finishFor(`${lock.brief ?? ""} ${lock.styleId}`.replace(/golden[ -]?(hour|light|sun\w*|glow)|warm gold(en)? light/gi, ""));
/* the finish goes on what stands out: the horizon and the landmarks */
const FINISHED = new Set(["cliff", "landmark"]); /* the finish marks the horizon and the landmarks; plants, rocks and houses keep the palette, or a rainbow world is a rainbow smear */

/* a library model keeps its own painted colours, always: houses, furniture, rocks and mountains are never recoloured or given a finish (what must look different is made again) */
const asLibrary = (m: LibModel, _lock: StyleLock, _finish: Finish | null): AssetRoute => ({ route: "library", ref: HOST + m.url });

/** Gives every kind of thing in a world a library model where the library has one. Returns the keys it could not fill (made new, or by the engine). */
export function kitFromLibrary(bp: Blueprint, lock: StyleLock, words: string): { bp: Blueprint; used: string[]; missing: string[] } {
  /* fixer F3: what the creator wrote says what the place is; the vision written from it (worldBrief) is prose and one word of it must not pick a set */ const sentence = words.split(/\n(?:Vision|Places|Hero|Look|Build first|Brief): /)[0], standIn = (bp.terrain as { surface?: { standIn?: string } }).surface?.standIn;
  const tropical = /tropical|palm|caribbean|lagoon|jungle|beach|pirate/i.test(sentence), own = themeOf(sentence), /* a place the library has no set for (a desert canyon, a moon base) shows plain massing until its own buildings are made, never a cottage, a keep and stone lanterns from another world */ plain = (standIn === "massing" && !own.prefer.length) || !!(bp as { render?: { massing?: boolean } }).render?.massing /* front S: a style with no storybook village (sci-fi, alien, candy, gothic, cyberpunk) shows massing until its own buildings are made */, theme = own.prefer.length ? own : themeOf(`${words} ${lock.brief ?? ""}`), finish = finishOf(words, lock), look = lock.engineArt, seed = lock.id || words, used: string[] = [], missing = new Set<string>(), cache = new Map<string, AssetRoute | null>();
  const get = (key: string, lite = false) => { if (!cache.has(key)) { const m = pickModel(key, look, seed, { lite, theme }); cache.set(key, m ? asLibrary(m, lock, finish) : null); if (m) used.push(`${key} ${m.id}`); else missing.add(key); } return cache.get(key) ?? null; };
  for (const v of (bp as { render?: { noLibraryPlants?: boolean } }).render?.noLibraryPlants ? [] : bp.vegetation) { if (!v.spots.length || (v as { model?: AssetRoute }).model) continue; const a = get(tropical && v.kind !== "bush" ? "plant:round" : `plant:${v.kind}`, true); /* on a tropical shore the tall trees are palms too, never pines */ if (a) (v as { model?: AssetRoute }).model = a; }
  for (const s of bp.structures) { if (s.asset.route === "generate" && s.asset.status === "made") continue; if (plain || (s.kind === "bridge" && standIn && standIn !== "japan" && standIn !== "village")) continue; const a = get(`building:${s.kind}`); if (a) s.asset = a; }
  for (const p of bp.props) { if (p.asset.route === "generate" && p.asset.status === "made") continue; if (plain && /lantern|stall|lamp/.test(p.kind)) continue; const a = get(`prop:${p.kind === "rock" ? "rocks" : p.kind}`); if (a) p.asset = a; }
  return { bp, used, missing: [...missing] };
}

/* what a world's skyline is made of, by its look: cliffs and mesas, spires, floating islands for the strange ones */
const SKY: Record<string, RegExp> = { anime: /^(cliff|cliff-sand|mesa|spire)$/, storybook: /^(cliff|mesa|spire|island)$/, fantasy: /^(cliff|island|spire|mesa)$/, arena: /^(cliff|mesa|cliff-sand)$/, neon: /^(cliff|spire|island)$/, scifi: /^(cliff|spire|island)$/, cinematic: /^(cliff|mesa|cliff-sand)$/ };
/** The mountains and cliffs round a world: two or three of the library's big rock forms, in the world's rock and grass, with its finish. */
export function skylineFor(lock: StyleLock, words: string, seed = lock.id || words): NonNullable<Blueprint["skyline"]> {
  const look = (LOOKS[lock.engineArt] ?? ["storybook"])[0], want = SKY[look] ?? SKY.storybook, finish = finishOf(words, lock);
  const cands = LIBRARY.filter((m) => want.test(m.name) && !m.lite), pick: LibModel[] = []; let h = hash(seed + "sky");
  while (pick.length < Math.min(3, cands.length)) { const m = cands[h % cands.length]; if (!pick.includes(m)) pick.push(m); h = Math.imul(h ^ 0x9e3779b9, 16777619) >>> 0; }
  void finish; return { pieces: pick.map((m, i) => ({ ref: HOST + m.url, share: i === 0 ? 0.5 : 0.25 })) }; /* the mountains keep their own colours too */
}

/** How a world moves on its own, from its idea, finish and look, varied by the world: so two forests never breathe alike. Sets bp.motion and, for a finish, the air (glitter, gold dust, wisps, snow, petals). */
export function applyMotion(bp: Blueprint, lock: StyleLock, words: string, seed = lock.id || words): NonNullable<Blueprint["motion"]> {
  const w = `${words} ${lock.brief ?? ""}`.toLowerCase(), fin = finishOf(words, lock), r = (k: string) => (hash(seed + k) % 1000) / 1000;
  const windy = /wind|storm|gale|breez|blåst|storm/.test(w), still = /still|calm|underwater|cave|indoor/.test(w) || bp.mode === "interior";
  const sway = still ? 0 : +Math.min(2, 0.55 + (bp.effects.wind || 0) * 0.9 + (windy ? 0.8 : 0) + r("sw") * 0.35).toFixed(2);
  const magic = /float|sky|island|cloud|magic|dream|fantasy|heaven|myst|arcane|ether|space|svä/.test(w) || ["rainbow", "noir", "pastel"].includes(fin ?? "") || lock.engineArt === "fantasy";
  const islands = magic ? +(0.3 + r("is") * 0.3).toFixed(2) : r("is") < 0.2 ? 0.2 : 0;
  const motion = { sway, islands, bob: islands > 0 || !!fin || /crystal|rune|arcane|magic/.test(w) };
  const air: Partial<Record<string, Blueprint["effects"]["particles"]>> = { rainbow: "sparkles", gold: "motes", noir: "wisps", frost: "snow", pastel: "petals" };
  if (/underwater|ocean floor|under the sea|coral/.test(w)) bp.effects.particles = "bubbles"; else if (fin && air[fin]) bp.effects.particles = air[fin]!;
  bp.motion = motion; return motion;
}

/** What the first generation of a world may cost us at most (Promis gives it): its hero, the hero's weapon and the landmark that makes it its
    own are made new (and join the library); everything else comes from the library. A creator who buys credits can make as much as they like. */
export const FIRST_GEN_USD = 1.5; /* a new creator's free first world. Admins and creators who bought credits have no cap (budgetFor). What is made for any world (a palm, a pirate tavern) joins the shared library, so every world like it after costs nothing */
/** Claude's part of a first generation: reading the idea, planning the world, designing its first play (measured runs are 0.15 to 0.3). */
export const FIRST_GEN_CLAUDE_USD = 0.25;
const unitUsd = (_provider: string) => 0.3; /* every model is Tripo from words now, about 30 credits; no picture, no cut-out */
/** What a world's models cost to make, plus Claude's part. */
/** The hero is rigged by Tripo (a real skeleton for the motion library): 25 credits on top of making it. */
export const HERO_RIG_USD = 0.25;
/** A figure (hero, villager, foe) is drawn first, made from the picture and rigged by Tripo: the same total as produce.ts makeUsd. */
export const figureUsd = (kind3d: string) => (kind3d === "character" || kind3d === "creature" ? TRIPO_PICTURE_USD + HERO_RIG_USD : 0);
export const firstGenUsd = (bp: Blueprint) => +(FIRST_GEN_CLAUDE_USD + generationsOf(bp).reduce((t, g) => t + unitUsd(g.provider) + figureUsd(g.kind3d), 0)).toFixed(3);

/** Makes a world's first generation personal and within budget: the hero, its weapon and its landmark made with the best maker, the foe and the
    thing to gather made cheaply, the landmark stood where the hero first looks, the villagers Promis's own cast, nothing else made new.
    When it would still cost more than the budget, the cheapest-to-lose things give way first. Returns what it will cost. */
/* the buildings an idea needs that the library has no set for: made once in the world's own look, kept in the shared library, reused by every
   world of the same kind after it. Each names the kinds of building it makes and how each one reads. */
const THEME_BUILD: { id: string; re: RegExp; kinds: Record<string, string> }[] = [
  { id: "pirate", re: /pirate|harbou?r|port\b|dock|seaside|fishing village|caribbean|buccaneer|hamn/, kinds: { house: "a weathered timber harbour house of a pirate town, plank walls, a shingle roof, a rope coil and a lantern by the door", hall: "a lively pirate tavern of dark timber with a hanging sign, barrels by the door and a balcony", tower: "a tall striped stone lighthouse on a rocky base" } },
  { id: "western", re: /western|wild west|cowboy|saloon|frontier|desert town|outlaw/, kinds: { house: "a wooden wild west house with a porch and a false front", hall: "a wild west saloon with swinging doors, a balcony and a painted sign", tower: "a wooden water tower on stilts" } },
  { id: "viking", re: /viking|norse|fjord|longhouse/, kinds: { house: "a viking turf-roofed timber house", hall: "a great viking longhouse with carved dragon heads on the gables", tower: "a wooden viking watchtower" } },
  { id: "arctic", re: /arctic|snow village|frozen|ice village|tundra|winter village/, kinds: { house: "a snowy wooden cabin with a steep roof heavy with snow", hall: "a large snowy lodge with a stone chimney and lit windows", tower: "a frozen stone watchtower with icicles" } },
  { id: "egypt", re: /egypt|pharaoh|pyramid|desert kingdom|oasis/, kinds: { house: "a sandstone desert house with a flat roof and an awning", hall: "a desert temple of sandstone columns with painted reliefs", tower: "a tall sandstone obelisk tower" } },
];
const shared = (lib: LibraryEntry[] | undefined, tag: string) => (lib ?? []).find((e) => e.tags.includes(tag));
/** A world whose idea is none of the known themes still gets buildings of its own: its house and its tower are made once in its look from its own
    words ("wind-chime towers", "brass machines"), so two different ideas never stand in the same blue towers and timber houses. Budget-guarded
    like every theme: a capped first world falls back to the library. */
export function ownTheme(words: string): { id: string; re: RegExp; kinds: Record<string, string> } {
  const w = words.toLowerCase(), gist = words.split(/[:.]/)[0].trim().slice(0, 120), STOP = /^(a|an|the|with|and|of|by|to|its|their|some|many|few|two|three|four|big|tall|small|old|new|giant|huge)$/;
  const named = (k: string) => { const m = new RegExp(`([a-z-]+) (?:${k})s?\\b`).exec(w)?.[1]; return m && !STOP.test(m) ? m : ""; }, tw = named("tower|spire|pylon"), ho = named("house|hut|home|cottage|cabin|dwelling");
  return { id: "x" + (Math.abs(hash(w)) % 2176782336).toString(36), re: /./, kinds: { house: `a small ${ho ? ho + " " : ""}house as the people of this place build it: ${gist}`, tower: `a ${tw ? tw + " " : ""}tower of this place: ${gist}` } };
}
export function firstGeneration(bp: Blueprint, best: string, budget = FIRST_GEN_USD, o: { words?: string; library?: LibraryEntry[]; /** the world's own kit (kit.ts): written by the model when given, read from the words otherwise; false leaves the world to the library */ kit?: KitPlan | false } = {}): { usd: number; made: string[]; kit?: { assigned: string[]; extra: string[] } } {
  /* the buildings this idea needs: from the shared library when a world like it made them before, otherwise made now (the best maker) */
  const th = o.words ? THEME_BUILD.find((t) => t.re.test(o.words!.toLowerCase())) ?? (o.kit === false ? ownTheme(o.words) : null) /* an idea of no known theme gets its whole kit of its own below, not only a house and a tower */ : null, was: [Blueprint["structures"][0], AssetRoute, string][] = [];
  if (th) { const asset = new Map<string, AssetRoute>(); for (const s of bp.structures) { const d = th.kinds[s.kind]; if (!d) continue; const tag = `th-${th.id}-${s.kind}`;
      if (!asset.has(s.kind)) { const had = shared(o.library, tag); asset.set(s.kind, had ? { route: "library", ref: had.ref } : { route: "generate", prompt: d, provider: best, status: "planned" }); }
      was.push([s, s.asset, s.family]); s.asset = asset.get(s.kind)!; s.family = tag; } }
  const play = bp.play, cheap = "trellis", set = (a: AssetRoute | undefined, p: string) => { if (a && a.route === "generate") a.provider = p; };
  if (bp.hero.asset.route === "generate") set(bp.hero.asset, best);
  if (play) { set(play.weapon?.asset, best); set(play.signature?.asset, best); set(play.collect.asset, cheap); set(play.foe.asset, cheap); }
  /* the people who live here walk as Promis's own cast: the hero is the one made for this world */
  for (const f of bp.families ?? []) if (f.kind === "character" && f.asset !== bp.hero.asset && f.asset.route === "generate") f.asset = { route: "procedural", builder: "villager" };
  /* the landmark stands where the hero first looks, 16 m ahead, stepped aside from any building there */
  if (play?.signature && !bp.props.some((p) => p.id === "signature")) { const yaw = bp.spawn.yaw || 0; let x = bp.spawn.x + Math.sin(yaw) * 16, z = bp.spawn.z + Math.cos(yaw) * 16;
    for (let k = 0; k < 6 && bp.structures.some((st) => Math.hypot(st.x - x, st.z - z) < st.size * 0.7 + play.signature!.height * 0.4); k++) { x += Math.cos(yaw) * 6; z -= Math.sin(yaw) * 6; }
    /* a ship, a boat or a raft lies on the water just off the shore nearest the start, never on the grass */
    let onWater = false; const F = bp.terrain.format; if (F && bp.water?.kind === "sea" && /ship|boat|galleon|raft|barge|canoe|schooner|frigate|vessel|sloop|brig\b/i.test(`${play.signature.name} ${play.signature.prompt ?? ""}`)) { let best: [number, number, number] | null = null;
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; for (let d = 0; d < bp.size * 0.6; d += 3) { const px = bp.spawn.x + Math.cos(a) * d, pz = bp.spawn.z + Math.sin(a) * d; if (!landAt(F, bp.size / 2, px, pz)) { const t = d + 12 + play.signature.height * 0.4; if (!best || t < best[2]) best = [bp.spawn.x + Math.cos(a) * t, bp.spawn.z + Math.sin(a) * t, t]; break; } } }
      if (best) { x = best[0]; z = best[1]; onWater = true; } }
    /* a world built on something (a whale, a turtle): the made thing is the world's centrepiece, at landmark scale, at the head of the land looking
       out the way the land does; never a statue among the houses. The land itself has the thing's outline (format.ts); the model is its face. */
    let yawS = yaw + Math.PI, sizeS = play.signature.height; const hd = F?.layout?.head; if (hd && !onWater) { const fx = Math.sin(hd.yaw), fz = Math.cos(hd.yaw); x = hd.x + fx * hd.r * 0.5; z = hd.z + fz * hd.r * 0.5; yawS = hd.yaw; sizeS = +Math.max(sizeS, Math.min(48, hd.r * 0.9)).toFixed(1); for (let k = 0; k < 8 && bp.structures.some((st) => st.kind !== "bridge" && Math.hypot(st.x - x, st.z - z) < st.size * 0.7 + sizeS * 0.45); k++) { x += fx * 4; z += fz * 4; } }
    bp.props.push({ id: "signature", kind: "signature", family: "signature", x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yawS.toFixed(3), size: sizeS, asset: play.signature.asset, provenance: "expansion", note: play.signature.name, ...(onWater ? { place: "water" as const } : {}) }); }
  /* a tropical world has palms: the library has none that fit, so one is made (cheaply) and planted along the shore in place of most round trees */
  const palmModel = (): AssetRoute => { const had = shared(o.library, "palms"); return had ? { route: "library", ref: had.ref } : { route: "generate", prompt: "a single tall tropical palm tree, a gently curved ringed trunk and a full crown of long green fronds, a few coconuts, stylized game asset", provider: best, status: "planned" }; };
  /* a palm the idea named (the plan has a palm family) but nothing made for it: it gets the made palm, not the engine's round tree */
  let pm: AssetRoute | null = null; const casino = (v: Blueprint["vegetation"][0]) => v.model?.route === "library" && /casino\/world\/palm/.test(v.model.ref ?? "");
  for (const v of bp.vegetation) if ((/palm/i.test(v.family) && !v.model) || casino(v)) { pm ??= palmModel(); v.model = pm; v.height = v.height ?? 9; if (/palm/i.test(v.family)) v.family = "palms"; } /* one made palm for every palm in the world, the kasino's gaudy one never */
  if (o.words && /tropical|palm|caribbean|lagoon|jungle|island paradise|beach|pirate/i.test(o.words) && !bp.vegetation.some((v) => /palm/i.test(v.family))) { const hadPalm = shared(o.library, "palms"); const src = bp.vegetation.filter((v) => v.kind === "round" && v.spots.length); const spots: [number, number, number, number][] = []; for (const v of src) { const keep: typeof v.spots = []; v.spots.forEach((sp, i) => (i % 3 === 2 ? keep : spots).push(sp)); v.spots = keep; }
    if (spots.length) bp.vegetation.push({ family: "palms", kind: "round", leaf: bp.palette.foliage, spots: spots.slice(0, 400), provenance: "inferred", model: hadPalm ? { route: "library", ref: hadPalm.ref } : { route: "generate", prompt: "a single tall tropical palm tree, a gently curved ringed trunk and a full crown of long green fronds, a few coconuts, stylized game asset", provider: best, status: "planned" }, height: 9 } as Blueprint["vegetation"][0]); }
  /* within budget: the thing to gather and the foe are drawn by the engine before the hero's own things are made more cheaply */
  const give: (() => boolean)[] = [() => { if (!play || play.collect.asset.route !== "generate") return false; play.collect.asset = { route: "procedural", builder: "crystal" }; return true; }, () => { if (!play || play.foe.asset.route !== "generate") return false; play.foe.asset = { route: "procedural", builder: "slime" }; return true; }, () => { const vs = bp.vegetation.filter((x) => x.model?.route === "generate" && /palm tree/i.test(x.model.prompt ?? "")); if (!vs.length) return false; const lp = LIBRARY.find((m) => m.name === "palm"); for (const v of vs) { if (lp) v.model = { route: "library", ref: HOST + lp.url, recolor: recolorFor(lp, bp.palette as StyleLock["palette"]) }; else delete (v as { model?: unknown }).model; } return true; }, /* the made palm goes before the hero's own things: the library's palm stands in */ () => { const back = was.filter(([st]) => st.asset.route === "generate"); if (!back.length) return false; for (const [st, a, fam] of back) { st.asset = a; st.family = fam; } return true; }, /* then the buildings made for the idea: the library's stand in */
    () => { const a = play?.signature?.asset; if (!a || a.route !== "generate" || a.provider === cheap) return false; a.provider = cheap; return true; }, () => { const sig = play?.signature; if (!sig || sig.asset?.route !== "generate") return false; sig.asset = standInFor(sig.name, "building"); const pr = bp.props.find((p) => p.id === "signature"); if (pr) pr.asset = sig.asset; return true; } /* a free first world: the hero drawn first with a real face matters more than its landmark, which the library stands in for */, () => { let did = false; for (const st of bp.structures) if (st.asset.route === "generate" && !(st.asset as { ref?: string }).ref) { st.asset = standInFor(st.family, "building"); did = true; } for (const p of bp.props) if (p.id !== "signature" && p.asset.route === "generate" && !(p.asset as { ref?: string }).ref) { p.asset = standInFor(p.note ?? p.family); did = true; } for (const v of bp.vegetation) if (v.model?.route === "generate") { delete (v as { model?: unknown }).model; did = true; } return did; } /* last, anything else to be made: the library's own stand in */, () => { const a = play?.weapon?.asset; if (!a || a.route !== "generate" || a.provider === cheap) return false; a.provider = cheap; return true; }];
  for (const g of give) { if (firstGenUsd(bp) <= budget) break; g(); }
  /* the world's own kit: its buildings, props and plants as its words name them, in place of the shared defaults. They are things round about
     (made on object sheets); what they cost is the first world's plan to decide (plan.ts), not this trimming: one plan, one price. */
  const usd = firstGenUsd(bp); /* the key things' price, as trimmed above; the kit's things are the plan's to price */
  let kit: { assigned: string[]; extra: string[] } | undefined; if (o.words && o.kit !== false && bp.mode !== "interior") kit = applyKit(bp, o.kit ?? kitByRules(o.words), { look: bp.style.art });
  return { usd, made: generationsOf(bp).map((g) => `${g.id} ${g.provider}`), ...(kit ? { kit } : {}) };
}

/** A thing from the library to stand in for one that will not be made (a capped free account): the closest by name, else one of Promis's own
    of the same sort (a timber house for a building, a crate or barrels for a thing), never nothing. */
export function standInFor(subject: string, kind: "building" | "prop" = "prop"): AssetRoute {
  const words = subject.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3), own = LIBRARY.filter((m) => !/casino|village-sf/.test(m.id));
  const hit = own.find((m) => words.some((w) => m.name.includes(w) || w.includes(m.name))) ?? (kind === "building" ? own.find((m) => m.id === "games/kaizen/house") : own.find((m) => m.id === "games/spellshot/world/crate") ?? own.find((m) => m.name === "barrels"));
  return hit ? { route: "library", ref: HOST + hit.url } : { route: "procedural", builder: kind === "building" ? "house" : "rock" };
}

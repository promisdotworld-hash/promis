/**
 * Front S: render styles as a real system. A style is a bundle of how the world is DRAWN: the stage's post art (32-art.js knows ten),
 * the hour, sky, fog, exposure, bloom, saturation, outline and flat shading, the colours of the engine's OWN forms (terrain, its plants,
 * its stand-in massing), which plant forms may grow, which library stand-ins may stand, and the brief every NEW model is made with.
 * It never recolours a made model: made models keep their colours, the style only changes the light and post around them.
 * A style is chosen from the creator's words (English and Swedish): a named style first ("cel-shaded", "pixelstil"), then the theme
 * (sci-fi, candy, gothic, desert), then a fitting one by the sentence's hash, so two plain sentences do not get the same look.
 * Pure, no model call. restyle() changes the style of a saved blueprint (the chat's style.set op).
 */
import type { Blueprint } from "./blueprint";
import type { StyleLock } from "./schema";
import { withoutNegated } from "./worldscript-plan";
import { worldChoice, type LibChoice } from "../assets/library";

export type StyleId = "painted" | "toon" | "lowpoly" | "realistic" | "cyberpunk" | "pixel" | "voxel" | "watercolor" | "clay" | "gothic" | "candy" | "scifi" | "alien" | "anime" | "comic" | "retro";
/** The plant forms the engine draws itself (9997-anime-nature.js), plus the alien ones front S adds (9999s-forms.js). */
export type PlantForm = "round" | "tall" | "pine" | "giant" | "bush" | "palm" | "cactus" | "crystal" | "stalk" | "lolly" | "gumdrop" | "cane" | "deadtree" | "none";

export interface RenderStyle {
  id: StyleId; name: string;
  /** words that name the style itself, English and Swedish */
  words: RegExp;
  /** the stage's post art (ART_IDS in 32-art.js) and whether the sun-drawn cinematic sky is used */
  art: "toon" | "pixel" | "ink" | "noir" | "psx" | "synth" | "painted" | "clean" | "anime" | "cinematic";
  time: "day" | "dusk" | "night" | "overcast";
  sky?: [string, string]; fog?: string; fogMul: number; exposure: number; bloom: number; saturation: number; outline: boolean; flat: boolean;
  /** extra screen treatment the engine applies (9999s-style.js) */
  screen: { pixel?: number; contrast?: number; grain?: number; tint?: string; vignette?: number; posterize?: number };
  /** the colours of the engine's own forms (never of a made model) */
  ground?: { grass?: string; ground?: string; rock?: string; foliage?: string; trunk?: string; wall?: string; roof?: string; path?: string };
  plants: PlantForm[];
  /** the drifting particles this style allows; any other kind the words analysis chose becomes `drift` ("none" for none). Unset: all allowed */
  air?: { allow: string[]; drift: string };
  /** the engine's grass blades: off for worlds with no grass (alien regolith, metal, neon streets) */
  grass?: boolean;
  /** library stand-ins of a storybook village (cottages, ivy, lanterns) may stand in this style */
  village: boolean;
  /** what every new model is made like, and what it must never be */
  brief: string; never: string[];
}

const S = (s: RenderStyle) => s;
export const STYLES: RenderStyle[] = [
  S({ id: "pixel", name: "Pixel art", words: /\b(pixel\w*|8[- ]?bit|16[- ]?bit|retro ?pixel|pixelstil|pixlig\w*)\b/i, art: "pixel", time: "day", fogMul: 0.6, exposure: 1.05, bloom: 0, saturation: 1.15, outline: false, flat: true, screen: { pixel: 0.28, posterize: 24 }, plants: ["round", "pine", "bush"], village: true, brief: "Chunky pixel-art game look: simple blocky forms, few large flat colour areas, crisp edges, no fine detail, no photo texture.", never: ["photorealistic texture", "soft gradients", "fine noise"] }),
  S({ id: "voxel", name: "Voxel", words: /\b(voxel\w*|minecraft|blocky|kloss\w*|kubig\w*)\b/i, art: "clean", time: "day", fogMul: 0.7, exposure: 1.05, bloom: 0.15, saturation: 1.1, outline: false, flat: true, screen: { posterize: 40 }, plants: ["round", "pine", "bush"], village: false, brief: "Voxel look: everything built of visible cubes, flat colours per cube, square silhouettes.", never: ["rounded organic shapes", "photo texture"] }),
  S({ id: "comic", name: "Comic ink", words: /\b(comic\w*|ink(ed)?|graphic novel|borderlands|serietidning|tecknad serie)\b/i, art: "ink", time: "day", fogMul: 0.5, exposure: 1.0, bloom: 0.05, saturation: 1.2, outline: true, flat: false, screen: { contrast: 1.12 }, plants: ["round", "tall", "bush"], village: true, brief: "Comic book look: bold black ink outlines, flat bright colour fills, hard shadow shapes.", never: ["photorealism", "soft painterly blur"] }),
  S({ id: "toon", name: "Cel-shaded toon", words: /\b(cel[- ]?shad\w*|toon\w*|outlined|cartoon\w*|pixar|disney|gullig\w*|tecknad|tecknat)\b/i, art: "toon", time: "day", fogMul: 0.55, exposure: 1.08, bloom: 0.3, saturation: 1.15, outline: true, flat: false, screen: {}, plants: ["round", "tall", "bush"], village: true, brief: "Bright cel-shaded cartoon 3D: clean rounded forms, two or three tone shading, clear outlines, friendly proportions.", never: ["photorealistic texture", "gritty grime"] }),
  S({ id: "lowpoly", name: "Flat low-poly", words: /\b(low[- ]?poly|flat[- ]?shaded|faceted|polygon art|lågpoly)\b/i, art: "clean", time: "day", fogMul: 0.6, exposure: 1.05, bloom: 0.2, saturation: 1.05, outline: false, flat: true, screen: {}, plants: ["pine", "round", "bush"], village: true, brief: "Flat-shaded low-poly: few large facets, one colour per face, no texture detail.", never: ["high-detail sculpted surfaces", "photo texture"] }),
  S({ id: "watercolor", name: "Watercolour", words: /\b(water ?colou?r\w*|aquarelle|akvarell\w*|paper|papper|storybook|sagobok)\b/i, art: "painted", time: "day", fogMul: 1.1, exposure: 1.1, bloom: 0.25, saturation: 0.85, outline: false, flat: false, screen: { grain: 0.04, tint: "#fff6e6" }, plants: ["round", "tall", "bush"], village: true, brief: "Soft watercolour storybook painting: washed colour, light paper texture, gentle edges.", never: ["hard neon", "chrome", "photorealism"] }),
  S({ id: "clay", name: "Claymation toy", words: /\b(clay\w*|plasticine|stop[- ]?motion|toy|plastic|leksak\w*|lera)\b/i, art: "clean", time: "day", fogMul: 0.5, exposure: 1.1, bloom: 0.2, saturation: 1.2, outline: false, flat: false, screen: { vignette: 0.25 }, plants: ["round", "bush", "lolly"], village: true, brief: "Claymation toy look: soft rounded hand-made clay forms, slightly lumpy, saturated plain colours.", never: ["sharp metal detail", "photo texture"] }),
  S({ id: "gothic", air: { allow: ["none", "wisps", "leaves", "dust", "snow"], drift: "leaves" }, name: "Dark gothic", words: /\b(gothic|goth\w*|dark fantasy|grimdark|haunted|spooky|horror|creepy|dark(er)?|mörk\w*|läskig\w*|gotisk\w*|spök\w*)\b/i, art: "cinematic", time: "overcast", sky: ["#4a4f63", "#9a9aa8"], fog: "#8a8c99", fogMul: 1.6, exposure: 0.88, bloom: 0.3, saturation: 0.62, outline: false, flat: false, screen: { contrast: 1.1, vignette: 0.45 }, ground: { grass: "#5d6450", ground: "#5a5148", rock: "#5b5a60", foliage: "#3f4a3a", trunk: "#2f2a28" }, plants: ["deadtree", "pine"], village: false, brief: "Dark gothic: weathered stone, black iron, pointed arches, dim desaturated colours.", never: ["bright cartoon colours", "candy pastels", "cute rounded cottages"] }),
  S({ id: "candy", air: { allow: ["sparkles", "bubbles", "petals", "none", "snow"], drift: "sparkles" }, name: "Candy pastel", words: /\b(candy|candies|lollipops?|godis\w*|sockerv\w*|marshmallows?|gingerbread|pepparkak\w*)\b/i /* NO-CANDY: "pastel", "sweet" or "sugar" is a feel, never a world of sweets */, art: "toon", time: "day", sky: ["#ffb3d9", "#fff0f8"], fog: "#ffe1f0", fogMul: 0.5, exposure: 1.12, bloom: 0.45, saturation: 1.25, outline: true, flat: false, screen: {}, ground: { grass: "#ffc7e2", ground: "#f7d9a8", rock: "#f2a6c8", foliage: "#ff8fc8", trunk: "#fff2f8", path: "#8a4e2a" }, plants: ["lolly", "gumdrop", "cane"], village: false, brief: "Candy land: forms made of sweets (frosting, chocolate, biscuit, gumdrops, candy canes), glossy pastel colours.", never: ["realistic houses", "stone cottages", "green grass", "dark grime"] }),
  S({ id: "cyberpunk", air: { allow: ["none", "embers", "dust"], drift: "none" }, grass: false, name: "Neon cyberpunk", words: /\b(cyber\w*|neon|blade ?runner|synthwave|night ?city|rain[- ]?slick\w*)\b/i, art: "synth", time: "dusk", sky: ["#1b1440", "#e0569a"], fog: "#5a3d7a", fogMul: 1.3, exposure: 1.0, bloom: 0.85, saturation: 1.25, outline: false, flat: false, screen: { contrast: 1.08 }, ground: { grass: "#2b2d38", ground: "#24262f", rock: "#3a3d4a", foliage: "#2f6a6a", trunk: "#20222a", path: "#30323d" }, plants: ["none"], village: false, brief: "Neon cyberpunk: dark wet concrete and steel, glowing neon signs, cables, holograms, chrome trim.", never: ["thatched roofs", "storybook cottages", "ivy", "medieval timber"] }),
  S({ id: "alien", air: { allow: ["dust", "none"], drift: "dust" }, grass: false, name: "Alien planet", words: /\b(alien\w*|mars|martian|red planet|exoplanet|främmande planet|utomjord\w*)\b/i, art: "cinematic", time: "day", sky: ["#e7a46f", "#f6d8b8"], fog: "#e9c4a0", fogMul: 0.7, exposure: 1.02, bloom: 0.35, saturation: 1.0, outline: false, flat: false, screen: {}, ground: { grass: "#b4553a", ground: "#c46a45", rock: "#7e3b2b", foliage: "#7a4fa8", trunk: "#5a3b6e", path: "#a35a3c", wall: "#d9d6cf", roof: "#9aa4ad" }, plants: ["crystal", "stalk"], village: false, brief: "Alien planet colony: pressurised white and grey domes, metal modules, airlocks, antennas, solar panels, on red rocky regolith.", never: ["European cottages", "orange tiled roofs", "ivy", "green bushes", "grass", "red cross clinic", "timber houses"] }),
  S({ id: "scifi", air: { allow: ["none", "dust", "snow"], drift: "none" }, grass: false, name: "Clean sci-fi", words: /\b(sci[- ]?fi\w*|science fiction|futuristic|future|space ?station|spaceship|starship|orbital|moon ?base|rymd\w*|framtid\w*|futuristisk\w*)\b/i, art: "clean", time: "day", sky: ["#9fb6d6", "#e8eef6"], fog: "#dfe6ee", fogMul: 0.6, exposure: 1.05, bloom: 0.5, saturation: 0.9, outline: false, flat: false, screen: {}, ground: { grass: "#9aa1a8", ground: "#b8bec4", rock: "#6f767d", foliage: "#5fb7c9", trunk: "#d7dde2", path: "#e9edf0", wall: "#eef1f4", roof: "#8f9aa5" }, plants: ["crystal", "none"], village: false, brief: "Clean sci-fi: white and chrome panels, glass, blue light strips, smooth hard-surface forms.", never: ["storybook cottages", "thatch", "ivy", "medieval timber", "rustic wood"] }),
  S({ id: "realistic", name: "Realistic", words: /\b(photo[- ]?real\w*|realistic\w*|realism|lifelike|naturalistic|realistisk\w*|verklighetstrogen|ue5|unreal)\b/i, art: "cinematic", time: "day", fogMul: 0.8, exposure: 1.0, bloom: 0.2, saturation: 0.92, outline: false, flat: false, screen: {}, plants: ["tall", "pine", "round", "bush"], village: true, brief: "Realistic materials and proportions: real stone, wood, metal and soil, natural colours.", never: ["cartoon proportions", "flat toon shading"] }),
  S({ id: "retro", name: "Retro PS1", words: /\b(ps1|psx|playstation 1|retro 3d|n64|lo[- ]?fi 3d)\b/i, art: "psx", time: "day", fogMul: 1.4, exposure: 0.95, bloom: 0.05, saturation: 0.95, outline: false, flat: true, screen: { pixel: 0.45 }, plants: ["pine", "round"], village: true, brief: "Late-90s console 3D: low polygon count, small blurry textures, simple shapes.", never: ["high-detail sculpting"] }),
  S({ id: "anime", name: "Anime", words: /\b(anime|manga|ghibli|shonen|shounen|japansk tecknad)\b/i, art: "anime", time: "day", fogMul: 0.8, exposure: 1.05, bloom: 0.35, saturation: 1.1, outline: false, flat: false, screen: {}, plants: ["round", "tall", "bush"], village: true, brief: "Anime look: clean shapes, cel shading, painted skies, bright saturated colour.", never: ["photorealism", "western grimdark grime"] }),
  S({ id: "painted", name: "Hand-painted", words: /\b(hand[- ]?painted|painterly|handmålad\w*|målad)\b/i, art: "cinematic", time: "day", fogMul: 1.0, exposure: 1.0, bloom: 0.3, saturation: 1.0, outline: false, flat: false, screen: {}, plants: ["round", "tall", "pine", "bush"], village: true, brief: "Stylised hand-painted game look: soft painted textures, gentle colour variation.", never: ["photo texture"] }),
];
export const STYLE_BY_ID = Object.fromEntries(STYLES.map((s) => [s.id, s])) as Record<StyleId, RenderStyle>;

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** The creator's own sentence: the vision written from it is prose and one of its words must not pick the look (the lesson of fixer 3). */
export const sentenceOf = (words: string) => withoutNegated(String(words || "").split(/\n(?:Vision|Places|Hero|Look|Build first|Brief): /)[0]); /* S1c: "no island" asks for no island (the sci-fi colony stood in a sea) */

/** A theme the sentence speaks of, with the styles that fit it (the first fits best). */
const THEMES: [RegExp, StyleId[]][] = [
  [/\b(mars|martian|red planet|alien|exoplanet|crater colony|främmande|utomjord)/i, ["alien"]],
  [/\b(cyber|neon|megacity|night city)/i, ["cyberpunk"]],
  [/\b(sci[- ]?fi|science fiction|space|station|starship|spaceship|orbit|moon|lunar|futur|robot|android|rymd|framtid)/i, ["scifi", "alien", "cyberpunk"]],
  [/\b(candy|candies|lollipops?|gingerbread|godis|pepparkak\w*)\b/i, ["candy"]] /* NO-CANDY */,
  [/\b(haunt|ghost|vampire|graveyard|cemetery|gothic|spooky|horror|curse|spök|kyrkogård|vampyr)/i, ["gothic"]],
  [/\b(desert|dune|canyon|wasteland|oasis|öken|kanjon)/i, ["realistic", "painted", "lowpoly"]],
  [/\b(snow|ice|frozen|arctic|tundra|winter|snö|is|vinter)/i, ["lowpoly", "realistic", "watercolor"]],
  [/\b(samurai|ninja|japan|shrine|torii|pagoda|sakura|japansk)/i, ["anime", "painted"]],
  [/\b(kart|race|racing|arcade|party)/i, ["toon", "clay"]],
  [/\b(pirate|tropical|island|lagoon|beach|pirat|strand)/i, ["toon", "painted"]],
  [/\b(city|metropolis|street|downtown|stad|gata)/i, ["realistic", "lowpoly"]],
  [/\b(kid|child|cute|toy|baby|barn|gullig)/i, ["clay", "toon"]],
  [/\b(medieval|castle|knight|kingdom|village|medeltid|borg|riddare|by)/i, ["painted", "watercolor", "toon"]],
  [/\b(forest|woods|jungle|grove|skog|djungel)/i, ["painted", "watercolor", "realistic"]],
];

/** The style for a sentence: a style the words name, else the theme's (by hash among those that fit), else a varied default by hash. */
export function pickStyle(words: string, o: { scifiPlace?: boolean } = {}): StyleId {
  const s = sentenceOf(words), h = hash(s.toLowerCase().trim());
  for (const st of STYLES) if (st.words.test(s) && !["painted"].includes(st.id)) return themeOverride(s, st.id);
  /* front AI: the look the understand step read from the request (a "Brief:" line after the vision), when the sentence names none */
  { const bm = /\nBrief: [^\n]*?\bstyle (\w+)/.exec(String(words || "")); if (bm && STYLE_BY_ID[bm[1] as StyleId]) return bm[1] as StyleId; }
  for (const [re, ids] of THEMES) if (re.test(s)) return ids[h % ids.length];
  if (o.scifiPlace) return "scifi";
  const plain: StyleId[] = ["painted", "toon", "watercolor", "lowpoly", "realistic", "anime"]; return plain[h % plain.length];
}
/** DETEMPLATE: the style of a world built from a design: the renderer the design picked by its look, else a technique its art lines name
    outright ("cel-shaded", "pixel", "watercolour"), else the plain hand-painted look. Never a genre map (a kart cup is not forced to toon,
    a city is not forced to realistic). */
export function styleFromDesign(renderer: string | undefined, artLines: string): StyleId {
  if (renderer && STYLE_BY_ID[renderer as StyleId]) return renderer as StyleId;
  const s = String(artLines || ""); for (const st of STYLES) if (st.words.test(s) && st.id !== "candy" && st.id !== "gothic") return st.id;
  return "painted";
}
/* "dark" alone names a mood: in a sci-fi sentence it is a darker sci-fi, not gothic stone */
const themeOverride = (s: string, id: StyleId): StyleId => (id === "gothic" && /\b(sci[- ]?fi|space|station|cyber|neon)/i.test(s) && !/\b(gothic|haunt|horror|spök)/i.test(s) ? (/cyber|neon/i.test(s) ? "cyberpunk" : "scifi") : id);

/** A style the chat names ("make it cel-shaded", "gör det i pixelstil", "like a Pixar film", "mer realistiskt"), or null. */
export function styleFromChat(text: string): StyleId | null {
  const t = String(text || "");
  if (/\blike a pixar|pixar[- ]?(film|movie|style)|som en pixar/i.test(t)) return "clay";
  if (/\b(darker|more dark|mörkare|gotisk)/i.test(t) && /\b(goth|gothic|gotisk)/i.test(t)) return "gothic";
  for (const st of STYLES) if (st.words.test(t)) return st.id;
  return null;
}

/** DETEMPLATE-2: the sky, fog and land of a designed world from its own palette, sorted by lightness (a technique on the design's colours). null below 3 colours. */
export function designColours(cols: string[] | undefined): { low: string; high: string; sky: [string, string]; fog: string } | null {
  const hex = (cols ?? []).map((c) => (String(c).match(/#[0-9a-f]{6}\b/i) ?? [""])[0]).filter(Boolean); if (hex.length < 3) return null;
  const lum = (c: string) => { const n = parseInt(c.slice(1), 16); return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
  const s = [...hex].sort((a, b) => lum(a) - lum(b)), mid = Math.floor(s.length / 2);
  return { low: s[Math.max(0, mid - 1)], high: s[mid], sky: [s[s.length - 2], s[s.length - 1]], fog: s[s.length - 1] };
}
const mixHex = (a: string, b: string, t: number) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), c = (s: number) => [(p >> s) & 255, (q >> s) & 255]; const ch = [16, 8, 0].map((s) => { const [x, y] = c(s); return Math.round(x + (y - x) * t); }); return "#" + ch.map((v) => v.toString(16).padStart(2, "0")).join(""); };
const NIGHT = /\b(night|midnight|natt|nattetid|starry night)\b/i;

export interface RenderOut { style: StyleId; art: RenderStyle["art"]; screen: RenderStyle["screen"]; flat: boolean; outline: boolean; plants: PlantForm[]; massing: boolean; noLibraryPlants: boolean }

/**
 * The blueprint drawn in a style. Changes only how it is drawn and the engine's own forms: the stage art, hour, sky, fog, light, the
 * terrain and plant colours, which plant forms grow (vegetation kinds are mapped to the style's forms), and whether library stand-ins of a
 * storybook village may stand. Never touches made models (their asset routes and colours stay).
 */
export function applyStyle(bp: Blueprint, id: StyleId, words = "", opt: { keepPlants?: boolean; /** DETEMPLATE-2: a designed world: its own palette colours the sky, fog and land, not the style preset */ design?: { palette?: string[] } } = {}): Blueprint {
  const st = STYLE_BY_ID[id] ?? STYLE_BY_ID.painted, out = JSON.parse(JSON.stringify(bp)) as Blueprint & { render?: RenderOut };
  const night = NIGHT.test(sentenceOf(words)) && !/\bno night|inte natt/i.test(words);
  out.style.time = night ? "night" : st.time === "overcast" ? "day" : st.time;
  const own = opt.design ? designColours(opt.design.palette) : null;
  if (own) { out.style.sky = own.sky; out.style.fog = own.fog; } else { if (st.sky) out.style.sky = [...st.sky] as [string, string];
  if (st.fog) out.style.fog = st.fog; }
  out.style.fogDensity = +Math.max(0.0004, Math.min(0.012, (bp.style.fogDensity || 0.002) * st.fogMul)).toFixed(4);
  out.style.exposure = st.exposure; out.style.bloom = st.bloom; out.style.saturation = st.saturation; out.style.outline = st.outline;
  if (own) { const P = out.palette as unknown as Record<string, string>; P.sky = own.sky[0]; P.skyLow = own.sky[1]; P.fog = own.fog; P.ground = own.low; P.grass = own.low; out.terrain.colors = { ...out.terrain.colors, low: own.low, high: own.high }; }
  else if (st.ground) { const g = st.ground, P = out.palette as unknown as Record<string, string>;
    if (g.grass) P.grass = g.grass; if (g.ground) P.ground = g.ground; if (g.rock) P.rock = g.rock; if (g.foliage) { P.foliage = g.foliage; P.foliageDark = mixHex(g.foliage, "#0b0b14", 0.35); } if (g.trunk) P.wood = g.trunk; if (g.wall) P.wall = g.wall; if (g.roof) P.roof = g.roof;
    if (st.sky) { P.sky = st.sky[0]; P.skyLow = st.sky[1]; } if (st.fog) P.fog = st.fog;
    out.terrain.colors = { low: g.grass ?? out.terrain.colors.low, high: mixHex(g.grass ?? out.terrain.colors.low, g.foliage ?? g.rock ?? out.terrain.colors.high, 0.5), rock: g.rock ?? out.terrain.colors.rock, path: g.path ?? out.terrain.colors.path }; }
  /* drifting air: a white sparkle in an alien day sky reads as stars in daylight, so a style keeps only the kinds that belong to it */
  if (st.air && out.effects && !st.air.allow.includes(out.effects.particles)) out.effects.particles = st.air.drift as Blueprint["effects"]["particles"];
  if (st.grass === false && out.effects) out.effects.grass = false;
  /* plant forms: the world's engine plants take the style's forms; a style with "none" grows nothing of the engine's own */
  const forms: PlantForm[] = st.plants.filter((f) => f !== "none"), keep = (k: string) => forms.includes(k as PlantForm);
  /* FIX-COMP: a world built from its design keeps the plants the design and its space chose; a style only draws (live: a cloud world became lollipops from the "candy" look) */
  if (!opt.keepPlants) out.vegetation = (out.vegetation || []).flatMap((v, i) => { if ((v as { model?: { route?: string; status?: string } }).model?.status === "made") return [v]; if (!forms.length) return []; if (keep(v.kind)) return [v]; const k = forms[i % forms.length]; return [{ ...v, kind: k as typeof v.kind, leaf: st.ground?.foliage ?? v.leaf }]; });
  /* ASSET-LIB: how the CC0 library's models are drawn here (engine/src/9-asset-lib.js), and in a realistic world its sky and ground */
  (out as { assetLib?: LibChoice }).assetLib = worldChoice({ style: st.id, words, designed: !!opt.design, art: (bp as { art?: { time?: string; mood?: string; materials?: { ground?: string } } }).art ?? { time: out.style.time } });
  out.render = { style: st.id, art: st.art, screen: { ...st.screen }, flat: st.flat, outline: st.outline, plants: st.plants, massing: !st.village, noLibraryPlants: !st.village || st.plants.every((p) => (["crystal", "stalk", "lolly", "gumdrop", "cane", "deadtree", "none"] as PlantForm[]).includes(p)) };
  /* S1c: a style with no storybook village never stands the library's timber village house: its buildings are the engine's own forms in the style (9999s-forms.js pksStyleBuilding) until their own models are made */
  if (!st.village) for (const t of (out.structures || []) as { asset?: { route?: string; ref?: string; status?: string } }[]) if (t.asset && t.asset.route === "library" && t.asset.status !== "made" && /\/games\/kaizen\/|\/library\//.test(String(t.asset.ref || ""))) t.asset = { ...t.asset, route: "procedural", ref: undefined };
  if (!st.village) { const surf = ((out.terrain as unknown as { surface?: Record<string, unknown> }).surface ??= {}); if (!surf.standIn || surf.standIn === "village") surf.standIn = "massing"; }
  return out;
}

/** The lock's rules with the style's brief and its "never" list: assetBrief() hands these to every NEW model, so a made building in an alien
    colony is a dome with an airlock, never an orange-roofed cottage with ivy. */
export function lockWithStyle(lock: StyleLock, id: StyleId): StyleLock {
  const st = STYLE_BY_ID[id] ?? STYLE_BY_ID.painted, rules = lock.rules.filter((r) => !/^(Render style|Never in this style):/.test(r));
  rules.push(`Render style: ${st.name}. ${st.brief}`); if (st.never.length) rules.push(`Never in this style: ${st.never.join(", ")}.`);
  const brief = `Render style: ${st.name}. ${st.brief} ${st.never.length ? `Never: ${st.never.join(", ")}. ` : ""}${lock.brief}`.slice(0, 1400);
  return { ...lock, rules, brief };
}

/** A saved world in another style (the chat's style.set op): the same world, drawn differently; the land, things and game are untouched. */
export function restyle(bp: Blueprint, id: StyleId, words = ""): Blueprint { return applyStyle(bp, id, words); }

/** The features of a world's look the sameness gate compares (on the plan, not on pixels). */
export function lookFeatures(bp: Blueprint & { render?: RenderOut; frame?: { kind: string; edge: string } }) {
  const hex = (h: string) => { const v = parseInt(String(h || "#888888").slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => x / 255); };
  return { art: bp.render?.art ?? (bp.style.art === "toon" || bp.style.art === "anime" ? "anime" : "cinematic"), sky: [...hex(bp.style.sky?.[0]), ...hex(bp.style.sky?.[1])], ground: [...hex(bp.terrain.colors.low), ...hex(bp.terrain.colors.rock)], plants: [...new Set((bp.vegetation || []).map((v) => v.kind))].sort().join(","), edge: bp.frame?.edge ?? "void", frame: bp.frame?.kind ?? "island", outline: !!bp.style.outline, flat: !!bp.render?.flat, time: bp.style.time };
}
/** How different two looks are, 0 (the same) to 1. */
export function lookDistance(a: ReturnType<typeof lookFeatures>, b: ReturnType<typeof lookFeatures>): number {
  const col = (x: number[], y: number[]) => Math.min(1, Math.hypot(...x.map((v, i) => v - y[i])) / 1.2);
  const plantsA = new Set(a.plants.split(",")), plantsB = new Set(b.plants.split(",")), inter = [...plantsA].filter((x) => plantsB.has(x)).length, uni = new Set([...plantsA, ...plantsB]).size || 1;
  return +(0.25 * (a.art === b.art ? 0 : 1) + 0.2 * col(a.sky, b.sky) + 0.2 * col(a.ground, b.ground) + 0.1 * (1 - inter / uni) + 0.15 * (a.frame === b.frame ? 0 : 1) + 0.05 * (a.outline === b.outline && a.flat === b.flat ? 0 : 1) + 0.05 * (a.time === b.time ? 0 : 1)).toFixed(3);
}

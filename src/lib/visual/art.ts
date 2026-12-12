/* LOOK-C (1 Dec 2026): art direction. Owner, live: "vi maste oka kvaliten ... dehar kanns valdigt billigt".
   Every world gets an art bible before it is built: a palette of 5 to 7 colours with a role each, the time of day (day unless the words ask
   otherwise), the lighting mood, a material for each kind of surface, a shape language, the silhouettes that should read from far away and how
   dense the dressing is. It is written by the rules from the words (always) and refined by a model when one is there; it rides on the
   blueprint as bp.art, so the land, the blocks, the renderer (LOOK-A), the materials (LOOK-B), the critic and the game coder all read the
   same intent. One concept key-art picture is drawn from it per world (src/lib/visual/key-art.ts) and the art critic
   (src/lib/quality/art-critic.ts) compares the built world against both. */
import type { Blueprint } from "./blueprint";

export type ArtTime = "day" | "golden" | "dusk" | "night" | "overcast";
export type ArtDensity = "sparse" | "medium" | "dense";
export interface ArtColour { role: "ground" | "structure" | "accent" | "foliage" | "sky" | "highlight" | "shadow"; hex: string }
export interface ArtBible {
  v: 1; by: "rules" | "model"; theme: string;
  palette: ArtColour[];
  time: ArtTime; mood: string;
  light: { sky: [string, string]; fog: string; fogDensity: number; sunColor: string; sunEl: number; exposure: number; saturation: number };
  materials: { ground: string; path: string; wall: string; roof: string; accent: string; metal: string };
  shapes: string; landmarks: string[]; density: ArtDensity;
  /** the one concept picture of this world, once drawn: kept in the store (doc), never sent to the browser as data */
  keyArt?: { prompt: string; doc?: string; url?: string; model: string; usd: number; cached?: boolean; state: "wanted" | "drawing" | "done" | "failed"; job?: string };
}

/** The surface materials an art bible may name. The engine (LOOK-B) maps each to a texture; unknown words are never written. */
export const MATERIALS = ["grass", "moss", "sand", "dune", "snow", "ice", "rock", "cobble", "flagstone", "planks", "brass", "copper", "iron", "steel", "panel", "glass", "neon", "marble", "plaster", "brick", "thatch", "tile", "candy", "frosting", "crystal", "lava", "basalt", "mud", "clay", "bone", "obsidian", "asphalt", "concrete", "carpet", "cloth"] as const;
export type Material = (typeof MATERIALS)[number];
const MAT_COLOUR: Record<Material, string> = { grass: "#6fa356", moss: "#5f8a4a", sand: "#d9c08c", dune: "#d79a5e", snow: "#eef3f8", ice: "#bfe3f2", rock: "#8d877c", cobble: "#9a958c", flagstone: "#a8a399", planks: "#9a6b43", brass: "#b8923c", copper: "#b8734a", iron: "#5d6168", steel: "#8f98a3", panel: "#c9d1da", glass: "#9fd6e8", neon: "#38e1ff", marble: "#ece8e1", plaster: "#e6dccb", brick: "#a5523b", thatch: "#c9a85c", tile: "#b5533c", candy: "#ff9ec4", frosting: "#fff1f6", crystal: "#b9a7ff", lava: "#ff5a14", basalt: "#3b3a3d", mud: "#6b5038", clay: "#c27b54", bone: "#e8e0cc", obsidian: "#1f1b24", asphalt: "#4a4c50", concrete: "#a7a8a6", carpet: "#8a3b3b", cloth: "#c9b48a" };
export const materialColour = (m: string): string | null => (MATERIALS as readonly string[]).includes(m) ? MAT_COLOUR[m as Material] : null;

type Theme = { id: string; re: RegExp; palette: [string, string, string, string, string, string]; sky: [string, string]; fog: string; sun: string; materials: ArtBible["materials"]; shapes: string; mood: string; density: ArtDensity; landmarks: string[] };
/* palette order: ground, structure, accent, foliage, highlight, shadow */
const THEMES: Theme[] = [
  { id: "candy", re: /\b(candy|candies|lollipops?|gumdrops?|candy ?canes?|gingerbread|godis|polkagris\w*|klubbor)\b/i /* NO-CANDY: only a plain ask for candy; "sweet", "cake", "sugar", "pastel" or a sunset never make a world of sweets */, palette: ["#ffc6dc", "#fff1f6", "#ff5d8f", "#7ee0b8", "#ffe066", "#b85c8a"], sky: ["#6ec3ff", "#d8f1ff"], fog: "#ffe3ef", sun: "#fff2d6", materials: { ground: "frosting", path: "candy", wall: "candy", roof: "frosting", accent: "candy", metal: "brass" }, shapes: "round, swollen, glossy forms; no sharp corners; stripes and swirls", mood: "bright, playful, saturated", density: "dense", landmarks: ["a giant swirl lollipop", "a candy cane arch", "a chocolate mountain"] },
  { id: "steampunk", re: /steampunk|clockwork|clock ?tower|brass|gear|cog|victorian|airship/i, palette: ["#6b4e33", "#b8923c", "#d9603a", "#5f8a4a", "#fff1c9", "#2e2620"], sky: ["#8fb3d9", "#ffd9a0"], fog: "#e9c99a", sun: "#ffd98a", materials: { ground: "flagstone", path: "cobble", wall: "brick", roof: "copper", accent: "brass", metal: "brass" }, shapes: "riveted plates, big round gears, pipes and chimneys, arched windows, tall vertical stacks", mood: "warm lamplight, drifting steam, busy and mechanical", density: "dense", landmarks: ["a great clock face", "turning gears", "a steam stack"] },
  { id: "scifi", re: /sci-?fi|space ?station|spaceship|starship|futur|robot|laser|cyborg|mech\b|colony|orbital/i, palette: ["#c9d1da", "#5d6b7a", "#38e1ff", "#7fd1a4", "#ffffff", "#1b2330"], sky: ["#3a6fb0", "#b9d7f0"], fog: "#c9dcef", sun: "#f2f6ff", materials: { ground: "panel", path: "steel", wall: "panel", roof: "steel", accent: "neon", metal: "steel" }, shapes: "clean bevels, long horizontals, light strips on edges, modules and antennas", mood: "crisp, cool, clean", density: "medium", landmarks: ["a tall antenna mast", "a domed hub", "a docking ring"] },
  { id: "alien", re: /\bmars\b|alien|planet|moon\b|crater|exoplanet|xeno/i, palette: ["#c2623f", "#7a3b2a", "#7fe0d0", "#9b6bd8", "#ffd2a8", "#3a1f1a"], sky: ["#d9875f", "#f6c9a0"], fog: "#e0a07c", sun: "#fff0dc", materials: { ground: "dune", path: "rock", wall: "panel", roof: "steel", accent: "crystal", metal: "steel" }, shapes: "wind-cut rock, round craters, tall thin spires, smooth domes", mood: "vast, quiet, otherworldly", density: "sparse", landmarks: ["a giant planet in the sky", "rock spires", "a crater rim"] },
  { id: "desert", re: /desert|dune|wasteland|canyon|mesa|oasis|sahara|badlands|western|wild west|cowboy|frontier/i, palette: ["#d9b27c", "#a8643c", "#3fa7a0", "#7b8a45", "#fff0c9", "#5a3622"], sky: ["#5aa0e0", "#f6dcb0"], fog: "#f1d2a6", sun: "#ffe6b0", materials: { ground: "sand", path: "clay", wall: "plaster", roof: "planks", accent: "cloth", metal: "iron" }, shapes: "flat tops, layered rock bands, wide horizons, long shadows", mood: "hot, dry, golden", density: "sparse", landmarks: ["a mesa", "a lone rock arch", "a water tower"] },
  { id: "snow", re: /snow|ice|frozen|arctic|winter|glacier|viking|fjord|tundra|frost/i, palette: ["#eef3f8", "#5b6f86", "#d94f3a", "#3f6b5a", "#ffffff", "#24303d"], sky: ["#7fb3e8", "#e6f2ff"], fog: "#e6eef6", sun: "#fff6ea", materials: { ground: "snow", path: "flagstone", wall: "planks", roof: "snow", accent: "cloth", metal: "iron" }, shapes: "steep roofs, rounded drifts, jagged peaks, pine silhouettes", mood: "cold, clear, quiet", density: "medium", landmarks: ["a snow peak", "a frozen waterfall", "a longhouse"] },
  { id: "lava", re: /lava|volcano|volcanic|magma|inferno|hell|ember|fire mountain/i, palette: ["#3b3a3d", "#1f1b24", "#ff5a14", "#6b5a4a", "#ffd27a", "#120e10"], sky: ["#c25a3a", "#f2a36b"], fog: "#9a5a44", sun: "#ffb27a", materials: { ground: "basalt", path: "obsidian", wall: "basalt", roof: "iron", accent: "lava", metal: "iron" }, shapes: "jagged, cracked, sharp; glowing seams", mood: "hot, dangerous, dramatic", density: "medium", landmarks: ["a smoking volcano", "a lava fall", "an obsidian spire"] },
  { id: "jungle", re: /jungle|rainforest|tropical|ruins|temple|aztec|maya|swamp|bayou/i, palette: ["#4f7a3a", "#8a7a5a", "#e0b83a", "#2f6b3a", "#c8f07a", "#1d2f1d"], sky: ["#6fb6e8", "#d6f0d8"], fog: "#cfe6c6", sun: "#fff4cc", materials: { ground: "moss", path: "flagstone", wall: "rock", roof: "thatch", accent: "cloth", metal: "brass" }, shapes: "overgrown stone, vines, huge leaves, stepped pyramids", mood: "lush, humid, mysterious", density: "dense", landmarks: ["a stepped temple", "a giant tree", "a waterfall"] },
  { id: "ocean", re: /ocean|beach|island|pirate|harbou?r|coast|sea|lagoon|underwater|reef/i, palette: ["#e8d6a8", "#8a5a3a", "#e05a4a", "#4f9a5a", "#ffffff", "#1d4a6a"], sky: ["#4fa3e8", "#d8f0ff"], fog: "#d6ecf6", sun: "#fff6dc", materials: { ground: "sand", path: "planks", wall: "planks", roof: "thatch", accent: "cloth", metal: "brass" }, shapes: "curved hulls, palms, piers on stilts, rounded rocks", mood: "sunny, breezy, open", density: "medium", landmarks: ["a lighthouse", "a ship", "a sea arch"] },
  { id: "horror", re: /horror|haunted|ghost|zombie|creepy|graveyard|crypt|asylum|spooky/i, palette: ["#4a4a3f", "#3a3340", "#c2e04a", "#3f4a3a", "#e8e0cc", "#141218"], sky: ["#5b6b80", "#a9b3c0"], fog: "#8f98a3", sun: "#d8dde6", materials: { ground: "mud", path: "flagstone", wall: "plaster", roof: "tile", accent: "bone", metal: "iron" }, shapes: "crooked, leaning, broken edges, tall narrow windows", mood: "overcast, uneasy, quiet", density: "medium", landmarks: ["a crooked manor", "a dead tree", "a bell tower"] },
  { id: "neon", re: /neon|cyberpunk|synthwave|night city|arcade|tokyo|megacity/i, palette: ["#2a2d3a", "#3d4250", "#ff3fa4", "#38e1ff", "#fff36b", "#0f1018"], sky: ["#3a4f8a", "#b0a0d8"], fog: "#6f6a9a", sun: "#e8e4ff", materials: { ground: "asphalt", path: "concrete", wall: "concrete", roof: "steel", accent: "neon", metal: "steel" }, shapes: "tall blocks, stacked signs, cables, vertical light strips", mood: "dense, electric, layered", density: "dense", landmarks: ["a giant sign tower", "an elevated rail", "a skyscraper"] },
  { id: "fantasy", re: /.*/, palette: ["#6fa356", "#e6dccb", "#c0503c", "#3f7a3a", "#fff1c9", "#2e3a2a"], sky: ["#5fa8e8", "#dff1ff"], fog: "#e4eef0", sun: "#fff3d6", materials: { ground: "grass", path: "cobble", wall: "plaster", roof: "tile", accent: "cloth", metal: "iron" }, shapes: "soft hills, timber and stone, round towers, clear silhouettes", mood: "warm, inviting, storybook", density: "medium", landmarks: ["a castle on a hill", "a windmill", "an old tree"] },
];
const ROLES: ArtColour["role"][] = ["ground", "structure", "accent", "foliage", "highlight", "shadow"];
const HEX = /^#[0-9a-f]{6}$/i;

/** The time of day the words ask for: day unless they plainly ask otherwise (owner rule: night only when asked). */
export function timeOf(words: string): ArtTime {
  const w = String(words || "").toLowerCase();
  if (/(^|[^a-zåäö])(at night|night ?time|night|nights|midnight|moonlit|moon ?light|starry|nocturnal|neo-?noir|natt|natten|nattlig\w*|nattetid|på natten|midnatt)([^a-zåäö]|$)/.test(w)) return "night"; /* FIX-LOOK: a plain "night" (a rainy neo-noir night) is night; it wins over the rain */
  if (/\b(dusk|twilight|skymning)\b/.test(w)) return "dusk";
  if (/\b(sunset|sunrise|golden hour|dawn|solnedgång|gryning)\b/.test(w)) return "golden";
  if (/\b(storm|rainy|overcast|gloomy|fog(gy)?|mist(y)?|haunted|horror)\b/.test(w)) return "overcast";
  return "day";
}
export const themeOf = (words: string): Theme => THEMES.find((t) => t.re.test(String(words || ""))) ?? THEMES[THEMES.length - 1];

/** FIX-LOOK: the light of an hour, for a theme. Night is dark: a deep sky, a dim blue moon, dark fog, so neon and lamps carry the scene. */
export function lightFor(t: { sky: string[]; fog: string; sun: string; density: string }, time: ArtTime): ArtBible["light"] {
  const light = { sky: [t.sky[0], t.sky[1]], fog: t.fog, fogDensity: t.density === "sparse" ? 0.0016 : 0.0024, sunColor: t.sun, sunEl: 48, exposure: 1.05, saturation: 1.1 } as ArtBible["light"];
  if (time === "golden") Object.assign(light, { sky: ["#f29a5a", "#ffd9a0"], sunColor: "#ffc27a", sunEl: 14, exposure: 1.1 });
  else if (time === "dusk") Object.assign(light, { sky: ["#3f4f8a", "#e89a7a"], fog: "#4a4660", sunColor: "#ff9a6a", sunEl: 6, exposure: 1.0 });
  else if (time === "night") Object.assign(light, { sky: ["#0b1024", "#232c52"], fog: "#141a2e", sunColor: "#8fa2e8", sunEl: 30, exposure: 0.92, fogDensity: 0.004 });
  else if (time === "overcast") Object.assign(light, { sky: ["#7d8a99", "#c3ccd6"], fog: "#9aa4b0", sunColor: "#e6eaf0", sunEl: 40, exposure: 1.0, fogDensity: 0.0045, saturation: 0.95 });
  return light;
}
/** How light a colour is, 0 to 1. */
export const lumOf = (hex: string) => { const n = parseInt(String(hex).replace("#", "").slice(0, 6), 16); if (!Number.isFinite(n)) return 0.5; return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };

/** The art bible by the rules: from the words (and the research notes, which only colour the mood), always available, no model. */
/** NO-CANDY: a design's own art (free text from the GDD): its landmarks, shapes, materials, colours and light are the bible; a theme's fixed list never adds its own. */
export interface DesignArt { landmarks?: string[]; shapes?: string; materials?: string[]; palette?: string[]; lighting?: string }
const COLOUR_WORDS: [RegExp, string][] = [[/\b(white|cream|ivory|vit)\b/, "#f4f1ea"], [/\bblack|svart\b/, "#1c1c22"], [/\b(red|crimson|röd)\b/, "#c8443a"], [/\b(orange|amber|tangerine)\b/, "#e8873a"], [/\b(gold|golden|yellow|gul)\b/, "#e8c25a"], [/\b(green|grön|emerald|lime)\b/, "#5a9a52"], [/\b(teal|turquoise|cyan|aqua)\b/, "#3fb3b8"], [/\b(blue|azure|sky blue|blå)\b/, "#4f86c8"], [/\b(navy|indigo|midnight)\b/, "#2a3566"], [/\b(purple|violet|lilac|lavender|lila)\b/, "#8a6ac8"], [/\b(pink|rose|rosa|blush)\b/, "#e89ab8"], [/\b(peach|coral|apricot)\b/, "#f0a582"], [/\b(brown|bronze|copper|brun)\b/, "#8a5a3a"], [/\b(grey|gray|silver|steel|grå)\b/, "#9aa0a8"]];
const hexOf = (w: string): string | null => { const t = String(w || "").toLowerCase(), h = t.match(/#[0-9a-f]{6}/); if (h) return h[0]; for (const [re, hex] of COLOUR_WORDS) if (re.test(t)) return hex; return null; };
/** DETEMPLATE-2: the neutral base of a designed world: its sky, fog and sun from its own palette (sorted by lightness), no theme's list. */
function designTheme(own: string[]): Theme {
  const sorted = [...own].sort((a, b) => lumOf(a) - lumOf(b)), lightest = sorted[sorted.length - 1] ?? "#dfe6ee", second = sorted[sorted.length - 2] ?? "#a9b8c8";
  const pal = (own.length >= 3 ? ROLES.map((_, i) => own[i % own.length]) : ["#8c8a86", "#b7b2aa", "#c9a86a", "#7c8a78", "#efeae2", "#2a2a30"]) as Theme["palette"];
  return { id: "design", re: /$^/, palette: pal, sky: own.length >= 2 ? [second, lightest] : ["#9fb6cc", "#e2e9f0"], fog: lightest, sun: "#fff6ea", materials: { ground: "rock", path: "flagstone", wall: "plaster", roof: "tile", accent: "cloth", metal: "steel" }, shapes: "", mood: "", density: "medium", landmarks: [] };
}
export function artBible(words: string, o: { feel?: string[]; place?: string; design?: DesignArt } = {}): ArtBible {
  const D = o.design, all = `${words} ${o.place ?? ""}`, time = timeOf(words);
  /* DETEMPLATE-2: a designed world never takes a theme's colours, materials or light: a neutral base that the design's own palette and materials fill */
  const ownHex = D?.palette?.length ? D.palette.map(hexOf).filter((x): x is string => !!x) : [];
  const t = D ? designTheme(ownHex) : themeOf(all);
  const light = lightFor(t, time);
  const mood = [D?.lighting ? String(D.lighting).slice(0, 120) : t.mood, ...(o.feel ?? []).slice(0, 2)].join("; ").slice(0, 200);
  let palette = t.palette.map((hex, i) => ({ role: ROLES[i], hex }));
  if (D?.palette?.length) { const own = D.palette.map(hexOf).filter((x): x is string => !!x); if (own.length >= 3) palette = ROLES.map((role, i) => ({ role, hex: own[i % own.length] })); }
  const materials = { ...t.materials }; if (D?.materials?.length) { const found = D.materials.map((m) => MATERIALS.find((k) => new RegExp(`\\b${k}`, "i").test(m))).filter((x): x is Material => !!x); if (found.length) { materials.ground = found[0]; materials.path = found[1] ?? found[0]; materials.wall = found[1] ?? found[0]; materials.roof = found[2] ?? materials.wall; materials.accent = found[found.length - 1]; } }
  return { v: 1, by: "rules", theme: D ? "design" : t.id, palette: palette.concat([{ role: "sky", hex: light.sky[0] }]), time, mood, light, materials, shapes: D?.shapes ? String(D.shapes).slice(0, 200) : t.shapes, landmarks: D ? (D.landmarks ?? []).slice(0, 4).map((x) => String(x).slice(0, 120)) : [...t.landmarks], density: t.density };
}

/** What a model may send back for the bible (src/lib/creation/vision.ts or a small call): checked and clamped; anything unreadable keeps the rules' value. */
export function checkArt(raw: unknown, base: ArtBible, words = ""): ArtBible {
  const r = (raw ?? {}) as Record<string, unknown>, out: ArtBible = JSON.parse(JSON.stringify(base));
  const pal = Array.isArray(r.palette) ? (r.palette as { role?: string; hex?: string }[]).filter((c) => c && HEX.test(String(c.hex)) && (ROLES as string[]).concat("sky").includes(String(c.role))).map((c) => ({ role: c.role as ArtColour["role"], hex: String(c.hex).toLowerCase() })) : [];
  if (pal.length >= 5) out.palette = pal.slice(0, 7);
  const asked = timeOf(words), t = String(r.time ?? ""); if (["day", "golden", "dusk", "night", "overcast"].includes(t)) out.time = asked === "day" && (t === "night" || t === "dusk") ? "day" : (t as ArtTime); /* never night unless the words ask */
  if (typeof r.mood === "string" && r.mood.trim()) out.mood = r.mood.replace(/\u2014/g, ",").slice(0, 200);
  if (typeof r.shapes === "string" && r.shapes.trim()) out.shapes = r.shapes.replace(/\u2014/g, ",").slice(0, 200);
  if (Array.isArray(r.landmarks)) { const l = (r.landmarks as unknown[]).map((x) => String(x).replace(/\u2014/g, ",").slice(0, 60)).filter(Boolean).slice(0, 4); if (l.length) out.landmarks = l; }
  if (["sparse", "medium", "dense"].includes(String(r.density))) out.density = r.density as ArtDensity;
  if (r.materials && typeof r.materials === "object") for (const [k, v] of Object.entries(r.materials as Record<string, unknown>)) if (k in out.materials && (MATERIALS as readonly string[]).includes(String(v))) (out.materials as Record<string, string>)[k] = String(v);
  const L = (r.light ?? {}) as Record<string, unknown>;
  if (out.time !== base.time) out.light = lightFor(themeOf(words), out.time); /* FIX-LOOK: a new hour brings its own light; a night with an overcast day's grey sky was the washed-out street the owner saw */
  if (Array.isArray(L.sky) && L.sky.length === 2 && L.sky.every((x) => HEX.test(String(x)))) out.light.sky = [String(L.sky[0]), String(L.sky[1])];
  if (HEX.test(String(L.fog))) out.light.fog = String(L.fog); if (HEX.test(String(L.sunColor))) out.light.sunColor = String(L.sunColor);
  if (Number.isFinite(+(L.exposure as number))) out.light.exposure = Math.max(0.8, Math.min(1.35, +(L.exposure as number)));
  if (Number.isFinite(+(L.fogDensity as number))) out.light.fogDensity = Math.max(0.0004, Math.min(0.012, +(L.fogDensity as number)));
  if (out.time === "night" && (lumOf(out.light.sky[0]) > 0.3 || lumOf(out.light.fog) > 0.35)) { const n = lightFor(themeOf(words), "night"); out.light.sky = n.sky; out.light.fog = n.fog; out.light.exposure = Math.min(out.light.exposure, 0.95); } /* FIX-LOOK: a night never takes a pale sky or pale fog */
  if (out.time === "day" && /^#(0|1|2)/.test(out.light.sky[0])) out.light.sky = base.time === "day" ? base.light.sky : themeOf(words).sky; /* a dark sky on a day world is the cheap look the owner saw */
  out.by = "model"; return out;
}

/** The tool a model fills for the bible: small and cheap (one call, about 400 output tokens). */
export const ART_TOOL = { name: "art_bible", description: "The art direction of this one game world.", input_schema: { type: "object", required: ["palette", "time", "mood", "materials", "shapes", "landmarks", "density"], properties: {
  palette: { type: "array", minItems: 5, maxItems: 7, items: { type: "object", required: ["role", "hex"], properties: { role: { type: "string", enum: [...ROLES, "sky"] }, hex: { type: "string", description: "#rrggbb" } } } },
  time: { type: "string", enum: ["day", "golden", "dusk", "night", "overcast"], description: "day unless the words ask for another time" },
  mood: { type: "string", description: "the lighting mood in one short line" },
  light: { type: "object", properties: { sky: { type: "array", items: { type: "string" }, description: "two hex colours, top and horizon" }, fog: { type: "string" }, sunColor: { type: "string" }, exposure: { type: "number" }, fogDensity: { type: "number" } } },
  materials: { type: "object", properties: Object.fromEntries(["ground", "path", "wall", "roof", "accent", "metal"].map((k) => [k, { type: "string", enum: [...MATERIALS] }])) },
  shapes: { type: "string", description: "the shape language in one line" },
  landmarks: { type: "array", maxItems: 4, items: { type: "string" }, description: "silhouettes that must read from far away" },
  density: { type: "string", enum: ["sparse", "medium", "dense"] } } } } as const;
export const ART_SYSTEM = "You are the art director of a small, very good game studio. Write the art bible of ONE 3D game world so that every part of it looks intentional, rich and of one piece: a strong palette with clear roles and contrast, a lighting mood, a material for each surface, a shape language and the silhouettes a player sees from far away. Day unless the words ask for another time. Original look only: take the FEEL of any work the creator names, never its characters, logos or exact designs.";
export const artUser = (words: string, base: ArtBible, notes: string[] = []) => `The creator wrote: "${String(words).slice(0, 800)}"${notes.length ? `\nResearch notes (feel only): ${notes.slice(0, 6).join("; ")}` : ""}\nA starting point you may improve: ${JSON.stringify({ theme: base.theme, palette: base.palette, time: base.time, materials: base.materials, shapes: base.shapes })}`;

/** Who gets the art direction: PROMIS_ART=on for everyone, off for no one; by default an admin's test world first. */
export function artOn(o: { env?: Record<string, string | undefined>; testTier?: boolean }): boolean { const v = (o.env ?? process.env).PROMIS_ART; if (v === "off") return false; if (v === "on") return true; return !!o.testTier; }

/** The world takes its bible: bp.art for every part to read, and the light it asks for (sky, fog, sun, exposure). Never turns a day world dark. */
export function withArt<T extends Blueprint>(bp: T, art: ArtBible): T {
  const out = { ...bp, art } as T & { art: ArtBible }, st = { ...bp.style }, L = art.light;
  st.sky = [L.sky[0], L.sky[1]]; st.fog = L.fog; st.fogDensity = +L.fogDensity.toFixed(5); st.exposure = +L.exposure.toFixed(3); st.saturation = +L.saturation.toFixed(3);
  st.sun = { ...st.sun, color: L.sunColor, el: L.sunEl }; st.time = art.time === "golden" ? "golden" : art.time === "dusk" ? "dusk" : art.time === "night" ? "night" : "day";
  /* FIX-LOOK: a world its style drew dark (neon, gothic: a deep sky) keeps that sky and fog when the bible's light is pale, and a night is never lit like a day */
  const darkBefore = lumOf(bp.style.sky?.[0] ?? "#888") < 0.2, paleNow = lumOf(st.sky[0]) > 0.35 || lumOf(st.fog) > 0.45;
  if (paleNow && ((darkBefore && art.time !== "day" && art.time !== "golden") || st.time === "night")) { /* a bright day the bible asks for still wins */ if (darkBefore) { st.sky = [...bp.style.sky] as [string, string]; st.fog = bp.style.fog; } else { const n = lightFor({ sky: ["#0b1024", "#232c52"], fog: "#141a2e", sun: "#8fa2e8", density: "medium" }, "night"); st.sky = [n.sky[0], n.sky[1]]; st.fog = n.fog; }
    st.exposure = Math.min(st.exposure, 0.95); st.sun = { ...st.sun, strength: Math.min(st.sun?.strength ?? 1, 0.6) }; if (st.time === "day") st.time = "dusk"; }
  if (st.time === "night") st.sun = { ...st.sun, strength: Math.min(st.sun?.strength ?? 1, 0.6) };
  out.style = st; return out;
}

/** The bible in a few lines, for the land planner, the blocks and the game coder. */
export function artLines(art: ArtBible | null | undefined): string {
  if (!art) return ""; const p = art.palette.map((c) => `${c.role} ${c.hex}`).join(", ");
  return [`Art bible (${art.theme}, ${art.time}): ${art.mood}.`, `Palette: ${p}.`, `Materials: ground ${art.materials.ground}, paths ${art.materials.path}, walls ${art.materials.wall}, roofs ${art.materials.roof}, accents ${art.materials.accent}, metal ${art.materials.metal}.`, `Shapes: ${art.shapes}.`, `Silhouettes to read from far away: ${art.landmarks.join("; ")}.`, `Dressing: ${art.density}.`].join("\n");
}

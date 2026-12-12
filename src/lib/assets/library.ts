import catalogue from "./library-catalog.json";

/**
 * ASSET-LIB (2 Dec 2026, docs/loop/ASSETLIB.md): the CC0 library. Owner: "we must be able to make everything, manga, anime, cat robbery,
 * sci-fi like Altered Carbon, meme games ... NO TEMPLATES". The library is material, never a template: a world still gets its own hero
 * and its own look; a thing the designer or the coder asks for by description is taken from here when one fits it closely (free and at
 * once), otherwise it is made at fal as before. Every item is CC0 from its official source (Poly Haven, ambientCG, Quaternius, Kenney),
 * packed by scripts/assetlib-pack.mjs into public/assetlib/ and listed in library-catalog.json. The engine draws a library model in the
 * world's look (engine/src/9-asset-lib.js: toon and outline for anime and manga, flat bold for meme, gritty for realistic, neon for
 * cyberpunk), so the same cat can be a cel-shaded anime cat or a neon one.
 */
export type LibKind = "model" | "texture" | "sky";
export interface LibItem {
  id: string; kind: LibKind; type: string; source: string; license: string; licenseUrl: string; origin: string; styles: string[]; subject: string; bytes: number;
  url?: string; maps?: { c?: string; n?: string; r?: string }; file?: string; pack?: string; tris?: number; bbox?: number[]; rig?: boolean; animations?: string[];
}
export const LIBRARY: LibItem[] = (catalogue as { items: LibItem[] }).items;
export const libraryItem = (kind: LibKind, id: string) => LIBRARY.find((x) => x.kind === kind && x.id === id) ?? null;
/** "cc0:<id>": how a blueprint or the game code names a library model; the engine loads it from /assetlib/m/<id>.glb */
export const libraryRef = (id: string) => `cc0:${id}`;
export const LIB_HOST = "https://promis.world";

/** The engine looks a library model can be drawn in (engine/src/9-asset-lib.js) */
export type Look = "toon" | "flat" | "meme" | "gritty" | "neon" | "keep";
const MEME = /\b(meme\w*|brainrot|skibidi|shitpost\w*|sigma|rizz|ohio|absurd\w*|goofy|derp\w*|troll\w*|funny|silly|cursed|knasig\w*|töntig\w*)\b/i;
/** The look a library model wears in a world of this render style (src/lib/visual/style.ts StyleId), the world's words deciding meme. */
export function lookFor(style: string | null | undefined, words = "", designed = false): Look {
  /* DETEMPLATE-2: a designed world's look comes from the renderer its design picked; no word decides it */
  if (designed) { switch (style) { case "anime": case "toon": case "comic": case "candy": case "clay": return "toon"; case "lowpoly": case "voxel": case "pixel": case "retro": return "flat"; case "cyberpunk": return "neon"; case "realistic": case "gothic": return "gritty"; default: return "keep"; } }
  if (MEME.test(words)) return "meme";
  switch (style) {
    case "anime": case "toon": case "comic": case "candy": case "clay": return "toon";
    case "lowpoly": case "voxel": case "pixel": case "retro": return "flat";
    case "cyberpunk": return "neon";
    case "realistic": case "gothic": return "gritty";
    default: return /\b(manga|anime|cel[- ]?shad\w*|ghibli)\b/i.test(words) ? "toon" : /\b(cyber\w*|neon|altered carbon|blade ?runner)\b/i.test(words) ? "neon" : "keep";
  }
}
/** Which library style tags suit a render style or a world's words. Empty: nothing said, anything stylized fits. */
export function styleTags(style: string | null | undefined, words = ""): string[] {
  const t = new Set<string>(), w = `${style ?? ""} ${words}`.toLowerCase();
  const on = (re: RegExp, ...tags: string[]) => { if (re.test(w)) tags.forEach((x) => t.add(x)); };
  on(/\b(realistic|photo[- ]?real\w*|realism|lifelike|gritty|gothic|grimdark)\b/, "realistic");
  on(/\b(anime|manga|ghibli|toon|cel)\b/, "anime-friendly", "toon", "stylized");
  on(/\b(cartoon\w*|comic|candy|clay|cute|chibi|kawaii)\b/, "cartoon", "toon");
  on(/\b(low[- ]?poly|voxel|pixel|retro|ps1|flat)\b/, "lowpoly");
  on(/\b(cyber\w*|neon|altered carbon|blade ?runner|synth\w*)\b/, "cyberpunk", "scifi");
  on(/\b(sci[- ]?fi|space|futur\w*|alien|robot|mech)\b/, "scifi");
  on(/\b(fantasy|magic|dragon|wizard|medieval|knight|elf)\b/, "fantasy");
  on(MEME, "meme-friendly", "cartoon");
  on(/\b(horror|spooky|haunted|zombie|creepy|dark)\b/, "horror");
  on(/\b(cozy|cosy|farm|cottage|cafe|kawaii)\b/, "cozy");
  on(/\b(stylized|stylised|painted|hand[- ]?painted|watercolou?r)\b/, "stylized");
  return [...t];
}

/* words that say how big, how many or what mood, not what the thing is */
const SOFT = new Set("a an the of with and or in on at to for from by my our your big huge massive giant large small tiny little mini cute old new young evil good dark bright glowing shiny cool epic scary creepy funny weird strange very really super one two three some many lots pair set kind type sort its this that like who which has have is are be being made built style looking look".split(" "));
const fold = (w: string) => w.replace(/(ies)$/, "y").replace(/(ses|xes|ches|shes)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, "$1");
export const words = (s: string) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 1).map(fold);
const subjectSet = new Map<string, Set<string>>();
const subj = (x: LibItem) => { let s = subjectSet.get(x.id + x.kind); if (!s) { s = new Set([...words(x.subject), ...words(x.id)]); subjectSet.set(x.id + x.kind, s); } return s; };

export interface LibMatch { item: LibItem; score: number; covered: number; style: boolean }
/**
 * The library model that fits a description, or null. Strict on purpose: every word that says what the thing is must be in the item's
 * subject (a "cat thief" is a cat that sneaks, a "dragon knight" is not a knight), the kind must agree when it is given, and in a world
 * with a stated style the item must carry that style. A miss is not a failure: the thing is made at fal as before.
 */
export function matchAsset(description: string, o: { kind?: string; style?: string | null; words?: string; tags?: string[]; min?: number } = {}): LibMatch | null {
  const want = [...new Set(words(description).filter((w) => !SOFT.has(w)))]; if (!want.length) return null;
  const tags = o.tags ?? styleTags(o.style, o.words ?? ""), kindOk = (x: LibItem) => !o.kind || x.type === o.kind || (o.kind === "creature" && x.type === "character") || (o.kind === "character" && x.type === "creature");
  let best: LibMatch | null = null;
  for (const x of LIBRARY) {
    if (x.kind !== "model" || !kindOk(x)) continue;
    const s = subj(x), hit = want.filter((w) => s.has(w)).length, covered = hit / want.length; if (covered < (o.min ?? 1)) continue;
    const style = !tags.length ? x.styles.includes("stylized") || x.styles.includes("lowpoly") : x.styles.some((t) => tags.includes(t)); if (tags.length && !style) continue;
    const named = want.filter((w) => words(x.id).includes(w)).length; /* the item named for it wins over one that only mentions it */
    const score = covered * 10 + hit + named * 1.5 + (style ? 3 : 0) + (o.kind && x.type === o.kind ? 2 : 0) + x.styles.filter((t) => tags.includes(t)).length * 0.5 + (x.rig ? 0.3 : 0);
    if (!best || score > best.score) best = { item: x, score, covered, style };
  }
  return best;
}

/** A ground, wall or floor texture for a material word (src/lib/visual/art.ts MATERIALS) in a style; null when none is close. */
export function pickTexture(material: string, o: { use?: string; style?: string | null; words?: string } = {}): LibItem | null {
  const want = words(material), tags = styleTags(o.style, o.words ?? ""); let best: { x: LibItem; s: number } | null = null;
  for (const x of LIBRARY) { if (x.kind !== "texture" || (o.use && x.type !== o.use && !(o.use === "ground" && x.type === "floor"))) continue; const s0 = subj(x), hit = want.filter((w) => s0.has(w) || (w.length >= 4 && [...s0].some((v) => v.startsWith(w)))).length; if (!hit) continue; /* "cobble" finds cobblestone */
    const s = hit * 3 + x.styles.filter((t) => tags.includes(t)).length; if (!best || s > best.s) best = { x, s }; }
  return best?.x ?? null;
}
/** A sky for the art bible's time of day and mood; the style decides between equals. Studio skies only when asked. */
export function pickSky(o: { time?: string; mood?: string; style?: string | null; words?: string }): LibItem | null {
  const want = words(`${o.time ?? ""} ${o.mood ?? ""} ${o.words ?? ""}`), tags = styleTags(o.style, o.words ?? ""), time = o.time ?? "day";
  const timeWord: Record<string, string[]> = { day: ["day", "sunny"], golden: ["sunset", "golden"], dusk: ["dusk", "sunset", "evening"], night: ["night"], overcast: ["overcast", "cloudy"] };
  let best: { x: LibItem; s: number } | null = null;
  for (const x of LIBRARY) { if (x.kind !== "sky") continue; const s0 = subj(x); if (s0.has("studio") && !want.includes("studio")) continue;
    const s = (timeWord[time] ?? []).filter((w) => s0.has(w)).length * 5 + want.filter((w) => s0.has(w)).length + x.styles.filter((t) => tags.includes(t)).length * 0.5; if (!best || s > best.s) best = { x, s }; }
  return best && best.s >= 5 ? best.x : null;
}
/** What the engine reads from the blueprint (bp.assetLib): the look for library models and, in a realistic world, a sky picture and a ground texture. */
export interface LibChoice { look: Look; sky?: string; ground?: { c: string; n?: string; r?: string; id: string } }
export function worldChoice(o: { style?: string | null; words?: string; designed?: boolean; art?: { time?: string; mood?: string; materials?: { ground?: string } } | null }): LibChoice {
  const look = lookFor(o.style, o.words ?? "", !!o.designed); if (look !== "gritty") return { look }; /* a photo sky and a scanned ground only in a realistic world: a toon or neon world keeps its painted sky */
  const sky = pickSky({ time: o.art?.time, mood: o.art?.mood, style: o.style, words: o.words }), g = o.art?.materials?.ground ? pickTexture(o.art.materials.ground, { use: "ground", style: o.style, words: o.words }) : null;
  return { look, ...(sky?.url ? { sky: sky.url } : {}), ...(g?.maps?.c ? { ground: { id: g.id, c: g.maps.c, ...(g.maps.n ? { n: g.maps.n } : {}), ...(g.maps.r ? { r: g.maps.r } : {}) } } : {}) };
}
/** A few library models that fit an idea, as a line for the coder's brief: it may place them with G.spawn.model("cc0:<id>"). */
export function libraryHints(idea: string, o: { style?: string | null; max?: number } = {}): string[] {
  const tags = styleTags(o.style, idea), want = new Set(words(idea).filter((w) => !SOFT.has(w))), out: { x: LibItem; s: number }[] = [];
  for (const x of LIBRARY) { if (x.kind !== "model") continue; const s0 = subj(x), hit = [...want].filter((w) => s0.has(w)).length; if (!hit) continue; if (tags.length && !x.styles.some((t) => tags.includes(t))) continue; out.push({ x, s: hit * 2 + x.styles.filter((t) => tags.includes(t)).length * 0.3 }); }
  return out.sort((a, b) => b.s - a.s).slice(0, o.max ?? 12).map(({ x }) => `cc0:${x.id} (${x.subject.split(" ").slice(0, 4).join(" ")}${x.rig ? ", animated" : ""})`);
}

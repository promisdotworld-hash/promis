/**
 * Front S: how a world meets the horizon. Until now every outdoor land was a square that ended in a cliff or a drop into a pale void, so
 * every world read as the same raised island. Now only a sentence that asks for an island, a floating place or a sky place hangs over a
 * void (or stands in the sea). Everything else goes on to the horizon in its own way, drawn cheaply by the engine (9999s-frame.js):
 * plains and dunes to the horizon, far hills or ranges, a city fading into far blocks, a forest thickening into far trees, the sea to the
 * horizon, space with stars and planets and no ground. The playable area ends softly (the engine turns the hero back with a line), never
 * at a cliff edge into nothing. Pure, no model call.
 */
import type { Blueprint } from "./blueprint";
import { sentenceOf } from "./style";

export type FrameKind = "void" | "sea" | "space" | "interior" | "city" | "forest" | "mountains" | "dunes" | "snow" | "hills" | "plain" | "candy" | "regolith";
export interface Frame { kind: FrameKind; /** "void": the land hangs over nothing (asked for); "sea": water to the horizon; "far": land goes on to the horizon; "none": an inside */ edge: "void" | "sea" | "far" | "none"; /** the far scenery's colours (the engine's own, never a made model's) */ low: string; high: string; /** stars and a planet in the sky (space, and an alien world's faint moon) */ stars?: boolean; planet?: boolean }

const ASKS_VOID = /\b(floating|float\w*|sky ?island|islands? in the (sky|clouds)|in the clouds|in the sky|above the clouds|no ground|i himlen|i luften|ovanför molnen|cloud\w* (island|kingdom|city)|flying island|hanging|sky ?city|svävande|flytande|i molnen|himlaö)/i;
const ASKS_SEA = /\b(island|isle|archipelago|atoll|coast\w*|harbou?r|port|pirate|beach|lagoon|cove|bay|whale|turtle|sea|ocean|fjord|ö\b|öar|skärgård|hamn|strand|hav|val\b|sköldpadda)/i;

/** The frame a sentence and its plan ask for. */
export function frameOf(words: string, bp: Pick<Blueprint, "mode" | "water" | "terrain" | "palette"> & { render?: { style?: string } }, o: { framing?: string } = {}): Frame {
  /* DETEMPLATE: a designed world meets the horizon as its design frames it (GDD world.framing); the far scenery takes the world's own palette, never a theme's */
  if (o.framing) { const P0 = bp.palette as unknown as Record<string, string>, g0 = P0.grass ?? P0.ground ?? "#7a9a5a", r0 = P0.rock ?? "#8a8580", F = o.framing;
    if (F === "space") return { kind: "space", edge: "none", low: "#2a2f3a", high: "#4a5060", stars: true, planet: true } as Frame;
    if (F === "interior" || bp.mode === "interior") return { kind: "interior", edge: "none", low: g0, high: r0 } as Frame;
    if (F === "floating") return { kind: "void", edge: "void", low: g0, high: r0 } as Frame;
    if (F === "island" || F === "underwater") return { kind: "sea", edge: "sea", low: g0, high: r0 } as Frame;
    return { kind: "hills", edge: "far", low: g0, high: r0 } as Frame; }
  const s = sentenceOf(words), fk = (bp.terrain as { format?: { kind?: string; script?: { void?: boolean } } }).format?.kind ?? "", P = bp.palette as unknown as Record<string, string>, g = P.grass ?? P.ground ?? "#7a9a5a", r = P.rock ?? "#8a8580";
  const mk = (kind: FrameKind, edge: Frame["edge"], low = g, high = r, extra: Partial<Frame> = {}): Frame => ({ kind, edge, low, high, ...extra });
  if (/\b(space ?station|orbital|orbit\w*|in space|starship|spaceship|deep space|rymdstation|rymdskepp|i rymden)/i.test(s) || fk === "station") return mk("space", "none", "#2a2f3a", "#4a5060", { stars: true, planet: true }); /* an inside in space still has space outside its windows */
  if (bp.mode === "interior") return mk("interior", "none");
  /* LIVE-FIX 5: a script's own void is not a wish to float. The free composer and the rules lay every land they compose over a void (their
     format kind reads "sky"), so a "kart race on a candy mountain" hung over nothing. Only the words, a floating layout (no script) or a frame
     the engine closes round an inside (a hollow tree, a dome, rooms) keep the void. */
  const sc0 = (bp.terrain as { format?: { script?: { hollow?: unknown; overhead?: unknown; rooms?: unknown[] } } }).format?.script, ownVoid = fk === "sky" && (!sc0 || !!sc0.hollow || !!sc0.overhead || !!sc0.rooms?.length);
  if (ASKS_VOID.test(s) || ownVoid) return mk("void", "void");
  /* LF10: a creature that walks over land ("a giant walking turtle") carries its world over a forest floor: never a sea frame because the word "turtle" is in the sentence (live, the sea frame then added sea water round it) */
  if ((sc0 as { walking?: unknown } | undefined)?.walking) return mk("forest", "far");
  if (ASKS_SEA.test(s) || fk === "coast" || fk === "archipelago" || bp.water?.kind === "sea") return mk("sea", "sea");
  if (/\b(mars|martian|red planet|alien planet|exoplanet|moon|lunar|crater|asteroid|främmande planet|månen|månbas)/i.test(s)) return mk("regolith", "far", P.ground ?? "#b4553a", P.rock ?? "#7e3b2b", { planet: /\bmoon|lunar|mån/i.test(s) ? false : true, stars: /\bmoon|lunar|mån/i.test(s) });
  /* a plain "sci-fi game" (no planet, no station named) meets the horizon as a far city of towers, never as rolling green hills */
  if (/\b(sci[- ]?fi\w*|science fiction|futuristic|future|robot\w*|android|mech|framtid\w*|futuristisk\w*)/i.test(s)) return mk("city", "far", P.ground ?? "#8f969e", P.rock ?? "#b8c0c8");
  if (/\b(candy|candies|lollipops?|gumdrops?|gingerbread|godis|pepparkak\w*)\b/i.test(s)) return mk("candy", "far", P.grass ?? "#ffc7e2", P.rock ?? "#f2a6c8");
  if (/\b(city|metropolis|downtown|street|cyber|neon|urban|skyscraper|stad|storstad|gata)/i.test(s) || fk === "city") return mk("city", "far", "#5a5d66", "#8a8f99");
  if (/\b(snow|ice|frozen|arctic|tundra|glacier|winter|snö|is\b|frusen|vinter)/i.test(s)) return mk("snow", "far", "#eef3f7", "#b9c6d2");
  if (/\b(canyon|mountain|peak|alp\w*|valley|monastery|cliff|highland|ravine|kanjon|berg|dal|kloster)/i.test(s) || fk === "canyon" || fk === "valley") return mk("mountains", "far", /\b(desert|canyon|mesa|öken|kanjon)/i.test(s) ? (P.ground ?? g) : g, r);
  if (/\b(desert|dune|sand|wasteland|oasis|savanna|öken|sanddyn)/i.test(s)) return mk("dunes", "far", P.ground ?? "#d9b27a", P.rock ?? "#b9895a");
  if (/\b(forest|woods|jungle|grove|taiga|skog|djungel|lund)/i.test(s)) return mk("forest", "far", g, P.foliageDark ?? "#2f5a32");
  if (/\b(plain|prairie|steppe|meadow|field|farm|slätt|äng|åker|gård)/i.test(s)) return mk("plain", "far", g, r);
  return mk("hills", "far", g, r);
}

/**
 * The blueprint framed: bp.frame says how the land meets the horizon, and a land not asked to float is no longer hung over a void: its
 * script's void is taken off and its masses keep slopes, not walls, at the outer edge (a canyon or cliff the words ask for keeps its walls).
 */
export function applyFrame<T extends Blueprint>(bp: T, words: string, o: { framing?: string } = {}): T & { frame: Frame } {
  const f = frameOf(words, bp as Blueprint & { render?: { style?: string } }, o), out = JSON.parse(JSON.stringify(bp)) as T & { frame: Frame };
  out.frame = f;
  const fmt = (out.terrain as { format?: { kind?: string; script?: { void?: boolean; base?: number; masses?: { y?: number; edge?: number }[] } } }).format;
  if (fmt?.script && f.edge !== "void") {
    const sc = fmt.script, cliffs = /\b(canyon|cliff|mesa|gorge|ravine|kanjon|klippa|ravin)/i.test(sentenceOf(words));
    if (sc.void) { sc.void = false; if (sc.base == null || sc.base < -10) sc.base = 0; if (fmt.kind === "sky") fmt.kind = "plains"; /* LIVE-FIX 5: the land stands on ground now; the engine's sky rescue and cloud floor are for a floating land only */ }
    if (!cliffs && Array.isArray(sc.masses)) for (const m of sc.masses) { const rise = Math.abs((m.y ?? 2) - (sc.base ?? 0)); if (rise > 4) m.edge = Math.max(m.edge ?? 10, rise * 2.2); }
  }
  /* the sea to the horizon needs a sea: a land framed by the sea that has none gets one, and the land outside its masses lies under it */
  if (f.edge === "sea" && !out.water && out.mode !== "interior") { const P = out.palette as unknown as Record<string, string>; out.water = { kind: "sea", level: -0.6, x: 0, z: 0, r: out.size / 2, color: P.water ?? "#2a7fb8" } as Blueprint["water"]; if (fmt?.script && (fmt.script.base ?? 0) > -2.5) fmt.script.base = -3; }
  /* the drifting air belongs to the place: the words analysis gives "petals" for any magical or dreamlike mood, so before this every world drifted
     petals (a desert canyon, a moon base, a dungeon). A place keeps petals only when its words name blossom; otherwise the air is the place's own. */
  const eff = (out as { effects?: { particles?: string } }).effects, blossom = /\b(blossom|petal|sakura|cherry|flower|bloom|spring|blom\w*|körsbär|vår)/i.test(sentenceOf(words));
  if (eff && eff.particles === "petals" && !blossom) eff.particles = f.kind === "mountains" && /\b(desert|canyon|mesa|badlands|öken|kanjon)/i.test(sentenceOf(words)) ? "dust" : DRIFT[f.kind] ?? "none";
  return out;
}

/** The air a place drifts when its words name none (frame kind to particle kind). */
const DRIFT: Partial<Record<FrameKind, string>> = { dunes: "dust", regolith: "dust", mountains: "none", snow: "snow", sea: "none", forest: "leaves", plain: "leaves", city: "none", candy: "sparkles", hills: "none", interior: "dust", space: "none", void: "sparkles" };

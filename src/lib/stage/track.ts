/* STAGE-A 2026-11-30: the track stage. A racing game is the circuit and only that: a closed loop road (the kart kit lays the road ribbon,
   kerbs, barriers, the start grid, the finish arch, boost pads, item boxes and rivals on these points), run-off, grandstands with a crowd
   (drawn by engine/src/99998t-track-stage.js), and the place the words name as scenery BEYOND the barriers: candy hills round a candy
   circuit, a skyline round a neon city circuit, jungle walls round a jungle circuit. No island, no sea, no village, no houses. */
import type { GameSpec, StageResult } from "./types";

/** the scenery theme of a circuit, read from the place words */
export type TrackTheme = "candy" | "city" | "jungle" | "desert" | "snow" | "mountain" | "beach" | "space" | "lava" | "meadow";
const THEMES: [RegExp, TrackTheme][] = [
  [/\b(candy|candies|lollipops?|gumdrops?|candy ?canes?|godis)\b/i, "candy"] /* NO-CANDY: only a plain ask for candy */,
  [/\b(neon|cyber|city|street|downtown|night ?city|metropolis|tokyo|stad)/i, "city"],
  [/\b(jungle|rainforest|tropical forest|djungel)/i, "jungle"],
  [/\b(desert|dunes?\b|canyon|sand\b|sandy|öken)/i, "desert"],
  [/\b(snow|ice\b|icy|frozen|winter|arctic|glacier|snö|isen?\b|isig)/i, "snow"] /* FIXLIVE40: live, the English word "is" made a kart track snow */,
  [/\b(space\b|orbit|moon|mars\b|galaxy|rainbow road|stars?\b|starry|rymd)/i, "space"] /* FIXLIVE40: "Startrakan" (the start straight) was read as space */,
  [/\b(lava|volcan|magma|vulkan)/i, "lava"],
  [/\b(beach|coast|tropical|island|seaside|strand)/i, "beach"],
  [/\b(mountain|alpine|peak|hill|berg)/i, "mountain"],
];
export const trackTheme = (words: string): TrackTheme => { for (const [re, t] of THEMES) if (re.test(words)) return t; return "meadow"; };

function rng(seed: number) { let s = (seed >>> 0) || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The loop: points round a centre at rising angles (so the road can never cross itself), each at its own radius for bends and straights. */
export function trackLoop(seed: number, R = 82, n = 12): { x: number; z: number }[] {
  const R0 = rng(seed ^ 0x7ac5), aspect = 0.72 + R0() * 0.3, turn = R0() * Math.PI * 2, pts: { x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (R0() - 0.5) * (Math.PI / n) * 0.6, k = 0.74 + R0() * 0.4, x = Math.cos(a) * R * k, z = Math.sin(a) * R * k * aspect;
    pts.push({ x: r1(x * Math.cos(turn) - z * Math.sin(turn)), z: r1(x * Math.sin(turn) + z * Math.cos(turn)) });
  }
  return pts;
}

/** distance from a point to the closed polyline */
export function toLoop(pts: { x: number; z: number }[], x: number, z: number): number {
  let best = Infinity; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)), px = a.x + dx * t - x, pz = a.z + dz * t - z; best = Math.min(best, Math.hypot(px, pz)); }
  return best;
}

/** names of the circuit's sections from the place words (the vision's places when the spec has them) */
function sections(theme: TrackTheme): string[] {
  const N: Record<TrackTheme, string[]> = {
    candy: ["Sugar Start", "Gumdrop Hairpin", "Syrup Straight", "Lollipop Bends", "Frosting Finish"], city: ["Neon Grid", "Underpass", "Rooftop Straight", "Billboard Chicane", "Skyline Finish"],
    jungle: ["Canopy Start", "Vine Hairpin", "River Straight", "Ruin Bends", "Temple Finish"], desert: ["Dune Start", "Mesa Hairpin", "Sun Straight", "Canyon Bends", "Oasis Finish"],
    snow: ["Frost Grid", "Ice Hairpin", "Glacier Straight", "Pine Bends", "Summit Finish"], space: ["Launch Grid", "Orbit Hairpin", "Star Straight", "Crater Bends", "Comet Finish"],
    lava: ["Ash Grid", "Magma Hairpin", "Ember Straight", "Basalt Bends", "Caldera Finish"], beach: ["Shore Grid", "Palm Hairpin", "Boardwalk Straight", "Dune Bends", "Lighthouse Finish"],
    mountain: ["Valley Grid", "Switchback", "Ridge Straight", "Pass Bends", "Summit Finish"], meadow: ["Meadow Grid", "Mill Hairpin", "Hedge Straight", "Orchard Bends", "Flag Finish"],
  };
  return N[theme];
}

/** The scenery beyond the barriers as terrain: a ring of hills, ridges or dunes well outside the road; flat city ground for a city. */
/** LF7: the place words ask for relief (a candy MOUNTAIN, alpine hills): the land beyond the barriers rises in hills and a far range of peaks.
    Live: "a candy mountain track" was a flat beige plain under a beige sky. */
export const ASKS_RELIEF = /\b(mountains?|mountainside|peaks?|alpine|hills?|hilly|highlands?|summit|ridge|valley|slopes?|cliffs?|berg|berget|backe|kulle)\b/i;
function sceneryOps(theme: TrackTheme, R: number, seed: number, relief = false) {
  const R0 = rng(seed ^ 0x51d3), ops: Record<string, unknown>[] = [{ op: "noise", scale: 70, amp: relief ? 1.2 : 0.35 }];
  if (relief) { /* a near ring of hills just beyond the run-off and a far range of peaks round the whole circuit, both well off the road */
    /* LOOK-D: rolling hills, not cones: more of them, wider and lower near the circuit (live: twelve steep grey cones read as spikes), and a
       softer far range whose crests overlap into one skyline */
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + R0() * 0.3, d = R * (1.55 + R0() * 0.35); ops.push({ op: "peak", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(R * (0.42 + R0() * 0.2)), h: r1(12 + R0() * 16) }); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + R0() * 0.4, d = R * (2.3 + R0() * 0.4); ops.push({ op: "peak", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(R * (0.62 + R0() * 0.24)), h: r1(50 + R0() * 35) }); }
    return ops; }
  if (theme === "city" || theme === "space") return ops;
  const n = theme === "desert" ? 7 : 10, far = R * 1.55, h = theme === "mountain" || theme === "snow" ? 70 : theme === "lava" ? 55 : theme === "candy" ? 26 : theme === "jungle" ? 30 : theme === "beach" ? 10 : 18;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R0() * 0.4, d = far + R0() * R * 0.5; ops.push({ op: "peak", x: r1(Math.cos(a) * d), z: r1(Math.sin(a) * d), r: r1(R * (0.32 + R0() * 0.2)), h: r1(h * (0.6 + R0() * 0.6)) }); }
  return ops;
}

/** LF7: the circuit's ground and sky by theme, always apart in tone (live: a beige ground under a beige sky had no horizon). Day light. */
/** LF8: the themes whose land grows grass round the circuit */
export const GRASS_THEMES: string[] = ["meadow", "jungle", "mountain", "candy"];
export const TRACK_LOOK: Record<TrackTheme, { low: string; high: string; sky: [string, string]; fog: string }> = {
  candy: { low: "#ff9ccb", high: "#7fe3b8", sky: ["#4f9dff", "#cfe6ff"], fog: "#eef4ff" }, /* LOOK-D: a saturated pink and mint (live: the paler pair read as a white sea under the haze) */
  city: { low: "#4a4f5c", high: "#5f6574", sky: ["#3f86e0", "#cfe1f5"], fog: "#c9d8ea" },
  jungle: { low: "#4c8a39", high: "#2e6a2a", sky: ["#4f9dff", "#d6efff"], fog: "#cfe8e0" },
  desert: { low: "#e2c28a", high: "#c98d50", sky: ["#2f7fe6", "#bfe0ff"], fog: "#d8e6f5" },
  snow: { low: "#f3f7fb", high: "#bcd0e3", sky: ["#2f6fd0", "#bcd8f5"], fog: "#d0e2f5" },
  space: { low: "#5b5868", high: "#3a3846", sky: ["#05060f", "#1a1640"], fog: "#14122a" },
  lava: { low: "#3b2d29", high: "#5c2c1f", sky: ["#5a3a4a", "#d0864a"], fog: "#7a4a3a" },
  beach: { low: "#f0dcaa", high: "#7cc46a", sky: ["#3a9cff", "#d4f0ff"], fog: "#d6efff" },
  mountain: { low: "#6e9a58", high: "#8d8b82", sky: ["#4a90e2", "#d8eaff"], fog: "#d4e4f5" },
  meadow: { low: "#7ab35a", high: "#5c9845", sky: ["#4f9dff", "#dbefff"], fog: "#d8ecf8" },
};

/** LOOK-G: the hour the words ask for. Day unless they name dusk, sunset, evening or night (live: "a neon city at dusk" got a pale blue noon). */
export const trackHour = (words: string): "dusk" | "night" | null => (/\b(night|nighttime|midnight|after dark)\b/i.test(words) ? "night" : /\b(dusk|sunset|evening|twilight|golden hour)\b/i.test(words) ? "dusk" : null);
export const TRACK_HOUR: Record<"dusk" | "night", { sky: [string, string]; fog: string }> = { dusk: { sky: ["#2c2460", "#ff9a6a"], fog: "#8a6a8a" }, night: { sky: ["#070818", "#22264a"], fog: "#2a2e50" } };
/** LOOK-G: a neon city at dusk is the blue-violet hour (an orange dusk washed every facade and sign into one orange haze in the renders). */
/* LF8: lifted (live on a real GPU the old dusk, sky #120a2e to #8a3a8f under fog #3a2350, drowned the road and the karts in one dark purple) */
export const TRACK_CITY_HOUR: Record<"dusk" | "night", { sky: [string, string]; fog: string }> = { dusk: { sky: ["#2a2468", "#e07aa8"], fog: "#8a6aa8" }, night: { sky: ["#0a0a22", "#3a2a66"], fog: "#3a2e5c" } };
const FRAME: Record<TrackTheme, string> = { candy: "candy", city: "city", jungle: "forest", desert: "dunes", snow: "snow", space: "regolith", lava: "hills", beach: "hills", mountain: "mountains", meadow: "hills" };

/** DETEMPLATE-2: a circuit's land, sky and fog from the design's own colours (sorted by lightness: the land from the middle, the sky from the
    lightest pair, the fog from the lightest). A technique on the design's palette, never a theme's fixed colours. null with fewer than 3 colours. */
export function lookFromColours(cols: string[] | undefined, hour: "dusk" | "night" | null = null): { low: string; high: string; sky: [string, string]; fog: string } | null {
  const hex = (cols ?? []).map((c) => (String(c).match(/#[0-9a-f]{6}\b/i) ?? [""])[0]).filter(Boolean);
  if (hex.length < 3) return null;
  const lum = (c: string) => { const n = parseInt(c.slice(1), 16); return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
  const s = [...hex].sort((a, b) => lum(a) - lum(b)), mid = Math.floor(s.length / 2);
  const look = { low: s[Math.max(0, mid - 1)], high: s[mid], sky: [s[s.length - 2], s[s.length - 1]] as [string, string], fog: s[s.length - 1] };
  return hour ? { ...look, ...TRACK_HOUR[hour] } : look;
}

/** Parameters of a circuit, for the director and for a game's own code (the CODER agent's games call this with their own choices). */
export interface TrackParams {
  /** scenery and place words: "candy mountain", "neon city at night", "jungle ruins"; picks the theme when theme is not given */
  words?: string;
  theme?: TrackTheme;
  /** "loop" (a winding closed circuit, default), "oval" (a speedway), or your own points (a closed loop, never crossing itself) */
  shape?: "loop" | "oval" | { x: number; z: number }[];
  /** mean radius of the loop in metres (default 82) */
  radius?: number;
  /** number of bends in a "loop" (default 12) */
  bends?: number;
  /** road width in metres, read by the kart kit (default 12) */
  width?: number;
  laps?: number;
  /** grandstands along the longest straights (default 3, 0 for none) */
  grandstands?: number;
  /** names of the circuit's sections; default by theme */
  sections?: string[];
  /** where the circuit's centre stands in the world (default 0, 0) */
  at?: { x: number; z: number };
  /** DETEMPLATE-2: the design's own colours (hex); when given, the land, sky and fog take them instead of the theme's fixed pair */
  colours?: string[];
  seed?: number;
}

/** Build a circuit: its points, the land under it, its sections and what it provides. A toolbox block: call it from the director or from a
    game's own code, combine it with other blocks (a track inside a tower, on a planet). */
/** A race is driven in real cars (Promis's own GT, the rivals in other colours, no item boxes). Karts with items only when the words ask for them. */
export const KART_ASKED = /\b(go-?karts?|karts?|karting|mario ?kart|item (box|boxes)|power-?ups?|gokart)\b/i;
export function buildTrack(p: TrackParams = {}): StageResult {
  const seed = p.seed ?? 1, words = p.words ?? "", theme = p.theme ?? trackTheme(words), R = p.radius ?? 82, ox = p.at?.x ?? 0, oz = p.at?.z ?? 0;
  const base = Array.isArray(p.shape) ? p.shape.map((q) => ({ x: q.x - ox, z: q.z - oz })) : p.shape === "oval" ? Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return { x: r1(Math.cos(a) * R * 1.25), z: r1(Math.sin(a) * R * 0.6) }; }) : trackLoop(seed, R, p.bends ?? 12);
  const pts = base.map((q) => ({ x: r1(q.x + ox), z: r1(q.z + oz) })), names = p.sections?.length ? p.sections : sections(theme), size = Math.max(440, Math.round((R * 2.6 + Math.max(Math.abs(ox), Math.abs(oz)) * 2) / 20) * 20);
  const a = pts[0], b = pts[1], yaw = Math.atan2(b.x - a.x, b.z - a.z), back = 6, spawn = { x: r1(a.x - Math.sin(yaw) * back), z: r1(a.z - Math.cos(yaw) * back), yaw: r1(yaw) };
  const zones = names.map((name, i) => { const q = pts[Math.round((i / names.length) * pts.length) % pts.length]; return { id: `t${i + 1}`, name, x: q.x, z: q.z, r: 14 }; });
  const provides = ["track", "racing track", "race", "circuit", "road", "kart", "karts", "racing", "drifting", "drift", "boost pads", "boost", "item boxes", "items", "start grid", "finish line", "finish arch", "laps", "rivals", ...((p.grandstands ?? 3) > 0 ? ["grandstands", "crowd"] : []), "barriers", "kerbs", theme, ...names.map((n) => n.toLowerCase())];
  const hour = trackHour(words), look0 = hour ? { ...TRACK_LOOK[theme], ...((theme === "city" && TRACK_CITY_HOUR[hour]) || TRACK_HOUR[hour]) } : TRACK_LOOK[theme], own = lookFromColours(p.colours, hour), natural = /^(meadow|mountain|jungle|beach|snow)$/.test(theme), look = own ? (natural ? { ...own, low: look0.low, high: look0.high } : own) : look0; /* a race in nature keeps its grass and stone: the vision's colours ("gold and copper") colour the sky and the light, never paint the ground (live: a mountain lake race was one orange desert) */
  const relief = ASKS_RELIEF.test(words) || theme === "mountain", ops = sceneryOps(theme, R, seed, relief).map((o) => ("x" in o ? { ...o, x: r1((o.x as number) + ox), z: r1((o.z as number) + oz) } : o));
  return {
    stage: "track",
    spawn,
    provides,
    parts: {
      size,
      kit: "kart",
      water: null,
      structures: [], props: [], landmarks: [], paths: [],
      /* LOOK-D: the circuit owns its scenery (engine/src/99998t-track-stage.js): the planner's generic plants are not scattered round it */
      vegetation: [],
      gameplay: { mode: "race", objectives: [] },
      playMode: { camera: "chase", move: "drive", aim: "camera", hero: "vehicle", hud: ["laps"], vehicle: { kind: KART_ASKED.test(p.words ?? "") ? "kart" : "car" }, course: { points: pts, laps: p.laps ?? 3, ...(p.width ? { width: p.width } : {}) } },
      /* the land under the circuit: open ground with the theme's scenery ring, no masses (no island), no sea, no villages */
      script: { void: false, sea: null, base: 0, masses: [], ops, water: [], links: [], settle: [], houses: 0, forms: [], marks: [], sights: [], zones, spawn: { x: spawn.x, z: spawn.z } },
      frame: { kind: FRAME[theme], edge: "far" },
      /* LF7: the stage's own ground and sky (the engine applies stage.terrainColors and stage.sky over the planner's palette) */
      stage: { theme, points: pts, clear: 16, grandstands: p.grandstands ?? 3, relief, grass: GRASS_THEMES.includes(theme), /* LF8: a city, space, desert, snow, lava or beach circuit grows no meadow grass (live: a neon city race had grass blades over its road) */ terrainColors: { low: look.low, high: look.high }, sky: look.sky, fog: look.fog, ...(hour ? { time: hour } : {}) },
    },
  };
}

/** The track block as the director calls it from a spec: the place words decide the scenery; everything else is buildTrack's default. */
export function trackStage(spec: GameSpec, words: string, seed: number): StageResult {
  return buildTrack({ words: `${spec.place} ${words}`, seed });
}

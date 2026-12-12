/**
 * LIVE-BUILD: the instant world. The moment "Create this world" is pressed, a first look is built from what Promis already has (the vision
 * the creator said yes to and the understand step's framing): the space from its own structure (spaceByGdd, no model call), the sky and the
 * palette of the vision, the hero's stand-in and the named places. It is saved as the first version so the Lab shows a real place in
 * seconds, never the empty staging grid, and it builds itself in front of the creator. The research, the design, the designer, the models
 * and the code then refine it in place: the real world is a later version of the same project.
 * No word rules decide the world here: the framing is the understand step's, the places and the hero are the vision's own.
 */
import { checkGdd, FRAMINGS, type GDD } from "./gdd";
import { spaceByGdd, spaceScript, applySpace, clearStart, moodOf, type SpacePlan } from "./space"; /* moodOf: night, sky, leaves and a theme */
import type { Vision } from "./vision";
import type { Blueprint } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { planWorldFromText, worldFiles } from "@/lib/visual/world";
import { applyStage } from "@/lib/stage";
import type { GameSpec } from "@/lib/stage/types";

type Framing = (typeof FRAMINGS)[number];
export interface InstantIn { prompt: string; vision?: Vision | null; framing?: string | null; stage?: string | null }

const SIZE: Record<Framing, number> = { open: 260, interior: 60, island: 260, floating: 220, space: 220, track: 300, arena: 110, vertical: 120, underground: 160, underwater: 220 };

/** A design-shaped first sketch from the vision: the same shape the GDD step writes, so the same space builder reads it. */
export function gddFromVision(i: InstantIn): GDD {
  const v = i.vision ?? null, f0 = String(i.framing || "").toLowerCase(), st = String(i.stage || "").toLowerCase();
  const framing: Framing = (FRAMINGS as readonly string[]).includes(st) ? (st as Framing) : (FRAMINGS as readonly string[]).includes(f0) ? (f0 as Framing) : "open";
  const places = (v?.places ?? []).slice(0, 8).map((p) => `${p.name}: ${p.what}`);
  return checkGdd({
    title: v?.title || i.prompt.slice(0, 60), pitch: v?.logline || i.prompt.slice(0, 200), fantasy: v?.world || "",
    hero_role: v?.hero?.name || "the hero", hero_look: v?.hero?.who || "", hero_behaviour: "",
    world_framing: framing, world_size: SIZE[framing], world_spaces: places.length ? places : ["Start: where the hero begins. Looks: open ground"],
    world_layout: [v?.world, ...(v?.first ?? [])].filter(Boolean).join(" ").slice(0, 600), world_landmarks: (v?.places ?? []).slice(0, 4).map((p) => p.name),
    world_scale: "", world_time: v?.look || "", world_weather: v?.look || "",
    art_palette: [], art_materials: [], art_shapes: "", art_lighting: v?.look || "", art_reference: v?.look || "",
    camera: "third", move: "walk", core_loop: v?.play ?? [], verbs: [], first_10_seconds: "", first_minute: "", first_5_minutes: "", keeps_playing: [], win: "", lose: "", controls: [],
    characters: [], enemies: [], ui: "", audio: v?.sound || "", players: "solo", progression: [], never: [], tools: [],
  }).gdd;
}

/** The rules' reading of the vision for the planner: no model call (the planner's own analyzer is a model call). Everything else keeps the schema's defaults. */
export function instantAnalysis(v?: Vision | null): VisualAnalysis {
  return VisualAnalysis.parse({ style: { summary: (v?.look || "a stylized game world").slice(0, 300) }, spatial: { camera: { height: "eye", fov: "normal" }, elements: [] } } as unknown);
}

/** The instant world's files and the space it was built from. Throws only on a bug; the caller keeps going without it. */
export async function instantWorld(i: InstantIn, o: { seed?: number } = {}): Promise<{ files: Record<string, string>; bp: Blueprint; space: SpacePlan; gdd: GDD; line: string }> {
  const gdd = gddFromVision(i), space = spaceByGdd(gdd), seed = o.seed ?? 1;
  const plan = await planWorldFromText(i.prompt, { prompt: i.prompt, tier: "standard", gameplay: true, sizeM: gdd.world.size, script: spaceScript(space, seed) } as never, { sink: [], analyze: async () => instantAnalysis(i.vision), env: { ...process.env, PROMIS_WORLD_SCRIPT: "off" } });
  const r = applySpace(plan.blueprint, space, gdd, { seed });
  /* FIXLIVE40: live, a kart idea's first look was a flat green field (the space builder makes a track's ground, never the track itself):
     the plan's own stage (a track loop with its start arch, an arena, a tower, a planet) is laid in the first look too, its look read
     from the plan's own words (the vision), never the player's sentence or a default theme */
  const stg = instantStage(i), words = [i.vision?.look, i.vision?.world, ...(i.vision?.places ?? []).map((p) => `${p.name} ${p.what}`)].filter(Boolean).join(". ");
  const staged = stg ? applyStage(r.bp, { genre: stg, stage: stg, camera: stg === "track" ? "chase" : "third", move: stg === "track" ? "drive" : "walk", verbs: [], place: words.slice(0, 200), style: null, feel: [], never: [], kit: null, by: "rules", sources: [] } as unknown as GameSpec, words, seed).bp : r.bp;
  const bp = clearStart(staged) as Blueprint & { instant?: boolean; gdd?: unknown };
  { const m = moodOf([i.vision?.look, i.vision?.world, i.vision?.logline, i.prompt].filter(Boolean).join(". ")), B = bp as unknown as { style?: { time?: string; sky?: string[] }; palette?: Record<string, string> }; /* 12 Dec 2026: the night, the sky and the leaves the words name */
    if (m.time && B.style) { B.style.time = m.time; if (m.sky) B.style.sky = [...m.sky]; if (m.time === "night") (B.style as { exposure?: number }).exposure = Math.max((B.style as { exposure?: number }).exposure ?? 1, 1.75); /* a moonlit night you can still see in */ if (B.palette && m.sky) { B.palette.sky = m.sky[0]; B.palette.skyLow = m.sky[1]; B.palette.fog = m.sky[1]; } }
    if (m.foliage && B.palette) { B.palette.foliage = m.foliage[0]; B.palette.foliageDark = m.foliage[1]; if (m.foliage[0] !== "#3dff9a") (bp as unknown as { leafTint?: string[] }).leafTint = [...m.foliage]; }
    if (m.theme) (bp as unknown as { theme?: string }).theme = m.theme; }
  bp.instant = true; /* the first look: the real world replaces it, never grows it */
  bp.gdd = { title: gdd.title, lines: [] };
  const files = worldFiles(bp, (i.vision?.title || gdd.title || "World").slice(0, 60));
  return { files, bp, space, gdd, line: r.line };
}

/** FIXLIVE40: the stage the plan names that has its own builder (a track, an arena, a tower, a planet); null for open land and interiors (the space builder makes those). */
export function instantStage(i: InstantIn): "track" | "arena" | "tower" | "planet" | null {
  const st = String(i.stage || "").toLowerCase(), f = String(i.framing || "").toLowerCase();
  if (st === "track" || st === "arena" || st === "tower" || st === "planet") return st;
  return f === "track" ? "track" : f === "arena" ? "arena" : f === "vertical" ? "tower" : f === "space" ? "planet" : null;
}

/** A version that is only the first look (built before the design): the real build replaces it instead of growing it. */
export const isInstant = (bp: unknown): boolean => !!(bp && (bp as { instant?: boolean }).instant);

/**
 * Promis Visual Intelligence Engine: the shapes of what is read from a reference image and what is built from it.
 *
 * VisualAnalysis is what one or more reference images show (and what is only inferred from them), with a confidence for each part.
 * VisualWorldDNA is the persistent, versioned design language of a world built from references: it holds the analyses, the approved
 * Style Lock, the blueprint history and where every reference came from. It sits on the project's DNA as dna.visual, next to
 * dna.world (Universal World DNA) and dna.production (Project DNA 2.0), so older projects without it keep working.
 */
import { z } from "zod";

export const VISUAL_DNA_VERSION = 1 as const;

const s = (max: number, d = "") => z.string().trim().max(max).catch(d);
/** an object the model answered in words, or not at all: its fields take their defaults */
const loose = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), t);
const n01 = (d = 0.5) => z.number().min(0).max(1).catch(d);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const hexes = (max: number) => z.array(z.string()).max(max * 2).catch([]).transform((a) => a.filter((x) => /^#[0-9a-fA-F]{6}$/.test(x)).slice(0, max));
const words = (max: number) => z.array(z.string().trim().max(60)).max(max * 2).catch([]).transform((a) => a.filter(Boolean).slice(0, max));
/** Where a piece of the world comes from: seen in the image, inferred from it, or added to extend the world past it. */
export const Provenance = z.enum(["observed", "inferred", "expansion"]).catch("inferred");
export type Provenance = z.infer<typeof Provenance>;

/** The roles a reference image may play when several are given. Roles decide which image controls which part, so styles are never averaged. */
export const ROLES = ["world", "character", "architecture", "lighting", "ui", "palette", "object", "brand"] as const;
export const Role = z.enum(ROLES);
export type Role = z.infer<typeof Role>;

export const OBJECT_KINDS = ["building", "prop", "vehicle", "vegetation", "landmark", "creature", "character", "furniture", "machine", "light"] as const;
/** where in the picture an indoor thing stands, seen from where the picture was taken */
export const SPOTS = ["center", "back", "left", "right", "front", "sides", "corners", "around", "anywhere"] as const;
export const PLACEMENTS = ["water", "shore", "cliff", "plaza", "path", "forest", "field", "village", "wall", "floor", "corner", "ceiling", "anywhere"] as const;
export const VisualAnalysis = z.object({
  /** descriptive attributes, each weighted 0..1, never a single label */
  /* a model sometimes answers the style in words only ("anime, cel-shaded"): that is its summary, the rest takes its defaults */
  style: z.preprocess((v) => (typeof v === "string" ? { summary: v } : v ?? {}), z.object({
    summary: s(300),
    attributes: z.record(z.number().min(0).max(1)).catch({}),
    fidelity: z.enum(["stylized", "stylized realistic", "realistic"]).catch("stylized"),
    dimension: z.enum(["2d", "2.5d", "3d"]).catch("3d"),
    confidence: n01(0.6),
  })),
  color: loose(z.object({
    primary: hexes(5), secondary: hexes(5), accent: hexes(4), shadow: hexes(3), highlight: hexes(3), fog: hexes(2), sky: hexes(3),
    saturation: n01(), contrast: n01(), brightness: n01(), temperature: z.enum(["warm", "neutral", "cool"]).catch("neutral"),
    /** measured from the pixels (k-means), not read by a model: the observed palette */
    measured: z.array(z.object({ hex, share: z.number() })).catch([]),
  })),
  shape: loose(z.object({ rounded: n01(), chunky: n01(), organic: n01(), exaggeration: n01(0.3), detail: n01(), edges: z.enum(["soft", "crisp", "outlined"]).catch("soft"), notes: s(240) })),
  materials: z.array(z.object({ name: s(40), look: s(120), confidence: n01(0.5) })).max(12).catch([]),
  lighting: loose(z.object({ time: z.enum(["dawn", "day", "golden", "dusk", "night"]).catch("day"), sunAzimuth: z.number().min(0).max(360).catch(135), sunElevation: z.number().min(0).max(90).catch(45), softness: n01(), rim: n01(0.2), scattering: n01(0.4), emissive: n01(0.1), grading: s(120), confidence: n01(0.5) })),
  environment: loose(z.object({
    terrain: z.enum(["flat", "hills", "mountains", "valley", "island", "coast", "canyon", "urban", "interior"]).catch("hills"),
    biomes: words(6), vegetation: words(8), architecture: words(8), water: z.enum(["none", "river", "lake", "sea", "waterfall", "pond"]).catch("none"),
    paths: z.boolean().catch(false), landmarks: words(6), props: words(12), sky: s(120), weather: z.enum(["clear", "clouds", "rain", "snow", "fog", "storm"]).catch("clear"),
    density: n01(),
  })),
  mood: z.record(z.number().min(0).max(1)).catch({}),
  characters: z.array(z.object({ silhouette: s(120), proportions: s(80), clothing: s(160), colors: hexes(4), rendering: s(80) })).max(6).catch([]),
  /** what is in the picture and how far away it is; each element says whether it is seen or only inferred */
  spatial: z.object({
    camera: z.object({ height: z.enum(["ground", "eye", "elevated", "aerial"]).catch("eye"), fov: z.enum(["narrow", "normal", "wide"]).catch("normal") }),
    elements: z.array(z.object({ what: s(60), kind: z.enum(["terrain", "vegetation", "building", "water", "landmark", "prop", "character", "sky", "path"]).catch("prop"), layer: z.enum(["foreground", "midground", "background"]).catch("midground"), x: z.number().min(-1).max(1).catch(0), scale: z.enum(["small", "medium", "large", "huge"]).catch("medium"), provenance: Provenance })).max(24).catch([]),
    traversable: words(6),
  }),
  /** every distinct thing the picture shows (or plainly implies), so each one can be made: what it is, what kind, where it belongs, how
      many and how big. Placement is a rule the world builder follows (a ship on the water, a dock at the shore, a lighthouse on a cliff). */
  objects: z.array(z.object({ name: s(60), kind: z.enum(OBJECT_KINDS).catch("prop"), placement: z.enum(PLACEMENTS).catch("anywhere"), count: z.number().int().min(1).max(40).catch(1), size: z.number().min(0.2).max(80).catch(2), prominence: n01(0.5), at: z.enum(SPOTS).catch("anywhere").default("anywhere"), look: s(160), provenance: Provenance })).max(30).catch([]),
  /** for an interior: how the space is laid out */
  interior: z.object({ rooms: z.number().int().min(1).max(12).catch(3), kind: z.enum(["bunker", "lab", "datahall", "industrial", "house", "castle", "shop", "station"]).catch("industrial"), ceiling: z.number().min(2.2).max(14).catch(4), floor: s(60), walls: s(60) }).optional(),
  /** honest limits: what one image cannot say */
  uncertain: words(8),
});
export type VisualAnalysis = z.infer<typeof VisualAnalysis>;

export const Reference = z.object({ id: z.string(), role: Role, name: s(120), mime: z.enum(["image/png", "image/jpeg", "image/webp"]), bytes: z.number(), sha256: z.string(), uploadedAt: z.string(), source: z.enum(["upload", "generated", "brand"]).catch("upload"), rights: z.enum(["own", "licensed", "brand-authorized", "unknown"]).catch("unknown"), blobKey: z.string().optional() });
export type Reference = z.infer<typeof Reference>;

/** Style Lock: the approved design language every later generation must follow, with the exceptions the user allowed. */
export const StyleLock = z.object({
  id: z.string(), approvedAt: z.string().nullable(), engineArt: s(30, "toon"), styleId: s(40, "cartoon"),
  palette: z.object({ blossom: hex.catch("#f5b6cf"), grass: hex.catch("#7cbf4e"), ground: hex, foliage: hex, foliageDark: hex, rock: hex, roof: hex, wall: hex, wood: hex, water: hex, sky: hex, skyLow: hex, fog: hex, accent: hex, sun: hex }),
  shape: z.object({ rounded: z.number(), chunky: z.number(), detail: z.number(), edges: z.string() }),
  rules: z.array(z.string().max(200)).max(16), forbidden: z.array(z.string().max(80)).max(16), exceptions: z.array(z.object({ what: z.string().max(80), why: z.string().max(160) })).max(12).catch([]),
  /** what is added to every generation prompt (pictures and 3D) so assets share one identity */
  brief: z.string().max(1200),
});
export type StyleLock = z.infer<typeof StyleLock>;

export const QualityTier = z.enum(["budget", "standard", "premium", "ultra"]);
export type QualityTier = z.infer<typeof QualityTier>;

export const VisualWorldDNA = z.object({
  version: z.literal(VISUAL_DNA_VERSION),
  references: z.array(Reference).max(8),
  /** one analysis per reference, keyed by reference id; the merged view uses each reference only for its role */
  analyses: z.record(VisualAnalysis),
  merged: VisualAnalysis,
  conflicts: z.array(z.string().max(240)).max(10).catch([]),
  lock: StyleLock,
  tier: QualityTier.catch("standard"),
  /** blueprint versions: each refinement writes a new one, nothing is overwritten */
  blueprints: z.array(z.object({ n: z.number(), at: z.string(), reason: z.string().max(240), score: z.number().nullable() })).catch([]),
  cost: z.object({ estimateUsd: z.number(), spentUsd: z.number(), priceCredits: z.number() }).catch({ estimateUsd: 0, spentUsd: 0, priceCredits: 0 }),
});
export type VisualWorldDNA = z.infer<typeof VisualWorldDNA>;

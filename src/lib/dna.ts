import { z } from "zod";

/** Project DNA: persistent, structured project identity. Not chat history. */
// Free text from the model is fitted to size instead of rejected: a long answer must never fail a build.
const text = (n: number) => z.string().transform((v) => v.trim().slice(0, n));
const list = <T extends z.ZodTypeAny>(item: T, n: number) => z.array(item).transform((a) => a.slice(0, n));
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a 6 digit hex color");

export const CreativeDirection = z.object({
  artDirection: z.string().min(8).transform((v) => v.trim().slice(0, 1200)),
  toneOfVoice: z.string().min(3).transform((v) => v.trim().slice(0, 600)),
  palette: z.object({ background: hex, surface: hex, text: hex, muted: hex, accent: hex }),
  typography: z.object({
    display: z.string().min(2).transform((v) => v.trim().slice(0, 120)),
    body: z.string().min(2).transform((v) => v.trim().slice(0, 120)),
    notes: text(600).default(""),
  }),
  layoutPrinciples: z.array(text(400)).min(1).transform((a) => a.slice(0, 8)),
  motionLanguage: text(800),
  prohibited: list(text(120), 10).default([]),
  /** The one visual idea the whole site is built around. Chosen per project so no two look alike. */
  signature: z.object({
    technique: z.enum(["three-scene", "webgl-shader", "canvas-particles", "css-3d", "kinetic-type", "optical-illusion", "scroll-cinema", "generative-svg", "world-film"]),
    concept: text(1000),
  }).optional(),
  colorMode: z.enum(["monochrome", "duotone", "color"]).optional(),
  /** The random creative draw this project was built from. Kept so later edits stay in the same world. */
  seed: z.object({ movement: z.string(), layout: z.string(), technique: z.string(), color: z.string(), display: z.array(z.string()), body: z.array(z.string()), wildcards: z.array(z.string()) , intensity: z.enum(["product", "modern", "clean", "bold", "wild"]).optional(), world: z.object({ form: z.string(), climate: z.string(), look: z.string(), signature: z.string(), twist: z.string() }).optional() }).optional(),
});

export const SitePage = z.object({ file: z.string().regex(/^[a-z][a-z0-9-]{1,30}\.html$/), title: text(60), purpose: text(400), sections: list(text(160), 10).default([]) });
export type SitePage = z.infer<typeof SitePage>;
export const MAX_SITE_PAGES = 5;
const RESERVED_PAGES = new Set(["index.html", "404.html"]);
export function cleanSitemap(raw: unknown[]): SitePage[] {
  const seen = new Set<string>(), out: SitePage[] = [];
  for (const x of raw) {
    const r = x as { file?: unknown } | null, file = typeof r?.file === "string" ? r.file.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-").replace(/^(?!.*\.html$)(.*)$/, "$1.html") : "";
    const p = SitePage.safeParse({ ...(r as object), file });
    if (!p.success || RESERVED_PAGES.has(p.data.file) || seen.has(p.data.file)) continue;
    seen.add(p.data.file); out.push(p.data);
    if (out.length >= MAX_SITE_PAGES) break;
  }
  return out;
}
/**
 * Game DNA: the creative and technical memory of a game. Every build and every change reads it first, so mechanics, assets
 * and interfaces stay coherent for the whole life of the game. The creator can edit it in the Lab.
 * Lenient on input (a missing or odd field falls back to a default), because a slightly wrong model answer must never fail a build.
 */
const gtext = (n: number, def = "") => z.string().catch(def).transform((v) => v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n));
const gitems = (max: number, each = 200) => z.array(z.unknown()).catch([]).transform((a) => a.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, each)).filter(Boolean).slice(0, max));
export const GENRES = ["io-arena", "arcade", "platformer", "runner", "puzzle", "adventure", "rpg", "survival", "shooter", "racing", "farming", "tycoon", "idle", "sports", "party", "other"] as const;
export const CAMERAS = ["top-down", "side-view", "isometric", "first-person", "third-person", "click-to-move"] as const;
export const GameSection = z.object({
  genre: z.enum(GENRES).catch("other"),
  concept: gtext(700),
  coreLoop: gtext(500),
  camera: z.enum(CAMERAS).catch("third-person"),
  controls: z.object({ desktop: gtext(240), touch: gtext(240) }).catch({ desktop: "", touch: "" }),
  rules: gitems(10),
  objectives: gitems(8),
  progression: gtext(400),
  rewards: gtext(300),
  difficulty: gtext(300),
  multiplayer: z.object({ enabled: z.boolean().catch(false), players: z.coerce.number().int().min(1).max(100).catch(1), notes: gtext(300) }).catch({ enabled: false, players: 1, notes: "" }),
  audience: gtext(240),
  devices: z.array(z.enum(["desktop", "mobile", "tablet"]).catch("desktop")).catch(["desktop", "mobile"]).transform((a) => [...new Set(a)]),
  monetization: gtext(400),
  performance: gtext(300),
});
export type GameSection = z.infer<typeof GameSection>;

export const ProjectDNA = z.object({
  schema: z.literal(1).default(1),
  revision: z.number().int().nonnegative().default(0),
  identity: z.object({
    name: z.string().min(1).transform((v) => v.trim().slice(0, 60)),
    description: z.string().min(8).transform((v) => v.trim().slice(0, 800)),
    audience: text(600),
    valueProposition: text(600),
    goals: list(text(400), 8).default([]),
    requiredFunctionality: list(text(400), 12).default([]),
  }),
  creative: CreativeDirection,
  technical: z.object({
    kind: z.enum(["website", "landing", "webapp", "onchain", "memecoin", "game"]),
    wallet: z.boolean().default(false), // true when the project needs wallet connection or its own token
    gameStyle: z.enum(["voxel", "adventure", "classic", "retro", "shooter", "city", "free", "arcade2d", "custom"]).optional(), // games only: which engine style, or custom for a hand written game
    framework: text(80).default("Static HTML, CSS, JavaScript"),
    integrations: list(text(120), 10).default([]),
    outOfScope: list(text(400), 10).default([]),
  }),
  structure: z.object({
    pages: z.array(text(80)).min(1).transform((a) => a.slice(0, 8)),
    sections: z.array(text(120)).min(1).transform((a) => a.slice(0, 14)),
    // Pages beside the home page (index.html). Each is its own file with its own job. A malformed entry is dropped, never fatal.
    sitemap: z.array(z.unknown()).default([]).transform((a) => cleanSitemap(a)),
  }),
  decisions: z.array(z.object({ at: z.string(), decision: text(600), rationale: text(800) })).max(60).default([]),
  /** Game DNA. Optional so projects made before it still load; every new game gets it. */
  game: GameSection.optional(),
  /** Universal World DNA (src/lib/world-dna.ts), stored as planned at design time. Kept loose here so this file does not depend on it. */
  world: z.record(z.unknown()).optional(),
  /** Project DNA v2 (src/lib/production-dna.ts): compiled look, movement profile, quality contract, production record. Stored as given. */
  production: z.record(z.unknown()).optional(),
});
export type ProjectDNA = z.infer<typeof ProjectDNA>;

/** A structured revision: only creative and identity fields may be patched by a change request. */
export const DnaPatch = z.object({
  identity: ProjectDNA.shape.identity.partial().optional(),
  creative: CreativeDirection.partial().optional(),
  game: z.record(z.unknown()).optional(),
  decision: z.object({ decision: text(600), rationale: text(800) }).optional(),
});
export type DnaPatch = z.infer<typeof DnaPatch>;

export function applyPatch(dna: ProjectDNA, patch: DnaPatch, at = new Date().toISOString()): ProjectDNA {
  const next = {
    ...dna,
    revision: dna.revision + 1,
    identity: { ...dna.identity, ...(patch.identity ?? {}) },
    creative: {
      ...dna.creative,
      ...(patch.creative ?? {}),
      palette: { ...dna.creative.palette, ...(patch.creative?.palette ?? {}) },
      typography: { ...dna.creative.typography, ...(patch.creative?.typography ?? {}) },
    },
    decisions: patch.decision ? [...dna.decisions, { at, ...patch.decision }].slice(-60) : dna.decisions,
    ...(patch.game ? { game: GameSection.parse({ ...(dna.game ?? {}), ...patch.game }) } : {}),
  };
  return ProjectDNA.parse(next);
}

/** WCAG relative luminance contrast ratio between two hex colors. */
export function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/**
 * What a change to the Game DNA touches, so the creator is told what may need rebuilding instead of everything being redone silently.
 */
export function dnaImpact(before: ProjectDNA, after: ProjectDNA): { field: string; affects: string }[] {
  const out: { field: string; affects: string }[] = [];
  const diff = (a: unknown, b: unknown) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  const g0 = before.game, g1 = after.game;
  if (diff(before.creative.artDirection, after.creative.artDirection) || diff(before.creative.palette, after.creative.palette)) out.push({ field: "Art direction", affects: "The game's 3D models, colours, interface theme and its page" });
  if (diff(g0?.genre, g1?.genre) || diff(g0?.camera, g1?.camera) || diff(before.technical.gameStyle, after.technical.gameStyle)) out.push({ field: "Genre or camera", affects: "Engine style, controls and the whole world layout" });
  if (diff(g0?.coreLoop, g1?.coreLoop) || diff(g0?.rules, g1?.rules) || diff(g0?.objectives, g1?.objectives)) out.push({ field: "Rules and loop", affects: "Game logic, goals, enemies and quests" });
  if (diff(g0?.progression, g1?.progression) || diff(g0?.rewards, g1?.rewards)) out.push({ field: "Progression", affects: "Levels, items, upgrades and rewards" });
  if (diff(g0?.difficulty, g1?.difficulty)) out.push({ field: "Difficulty", affects: "Enemy health, damage, speed and counts" });
  if (diff(g0?.multiplayer, g1?.multiplayer)) out.push({ field: "Multiplayer", affects: "Rooms, player count and PvP" });
  if (diff(g0?.controls, g1?.controls) || diff(g0?.devices, g1?.devices)) out.push({ field: "Controls and devices", affects: "Touch controls, interface layout and performance settings" });
  if (diff(g0?.monetization, g1?.monetization)) out.push({ field: "Monetization", affects: "Ad placements and cosmetics plan (no code until an ad or payment provider is connected)" });
  return out;
}

import { z } from "zod";
import type { ProjectDNA } from "./dna";
import type { WorldDNA } from "./world-dna";
import type { Route } from "./world-router";
import { compileStyle, matchStyle, styleById, styleBrief, type CompiledStyle } from "./style-compiler";
import { contractFor, kindsOf, contractBrief } from "./quality-contract";

/**
 * Universal Project DNA, version 2: the production specification of a game, independent of the engine that plays it.
 * It does not replace Project DNA or World DNA; it is composed from them (productionFor) and adds what they lack: the compiled
 * art direction, the movement profile, the quality contract with its gates and results, and the production record (assets with
 * provider and provenance, milestones, costs, approvals). Stored beside them on the Project DNA as `production`. Versioned.
 */
export const PRODUCTION_DNA_VERSION = 2 as const;
const s = (n: number, d = "") => z.string().catch(d).transform((v) => v.trim().slice(0, n));
const ids = z.array(z.string()).catch([]);

export const ProductionDNA = z.object({
  v: z.literal(PRODUCTION_DNA_VERSION).default(PRODUCTION_DNA_VERSION),
  creative: z.object({ name: s(80), genre: s(40), style: s(40), tone: s(200), audience: s(200), references: ids, ip: s(20, "original") }),
  technical: z.object({ platforms: ids, runtime: s(40), template: s(40), engineArt: s(20), physics: s(60), networking: s(80), persistence: s(80), target: s(40), plan: ids }),
  gameplay: z.object({ kinds: ids, systems: ids, camera: s(40), loop: s(400), signature: s(300), movement: s(40) }),
  world: z.object({ dimension: s(8), scale: s(20), form: s(40), climate: s(40), places: ids, features: ids }),
  art: z.object({ name: s(60), support: s(20), gap: s(300), lighting: s(200), materials: s(200), geometry: s(200), animation: s(200), vfx: s(200), ui: s(200), palette: s(200), nature: s(20) }),
  quality: z.object({ contract: ids, perf: z.object({ p95FrameMs: z.number().catch(25), inputMs: z.number().catch(150) }), level: s(40, "not measured"), results: z.array(z.object({ id: s(40), status: s(20), value: z.union([z.string(), z.number(), z.null()]).catch(null), source: s(60), at: s(40) })).catch([]), defects: ids }),
  production: z.object({ assets: z.array(z.object({ id: s(60), kind: s(30), provider: s(40), status: s(30), cost: z.number().catch(0), provenance: s(120) })).catch([]), milestones: ids, approvals: ids, spent: z.number().catch(0) }),
});
export type ProductionDNA = z.infer<typeof ProductionDNA>;

/* movement profiles in the kit (kit.controller({ profile })): which one a game starts from */
export function movementFor(kinds: string[], systems: string[], text: string): string {
  if (kinds.includes("simulation") && !systems.some((x) => ["controller", "melee", "powers"].includes(x))) return "none";
  if (/\b(heavy|knight|armou?r(ed)?|souls|tank)\b/i.test(text)) return "heavy-knight";
  if (systems.includes("powers") || /\b(anime|ninja|shonen|hero)\b/i.test(text)) return "anime-fighter";
  if (kinds.includes("platformer")) return "arcade-platformer";
  if (kinds.includes("shooter")) return "military-shooter";
  if (kinds.includes("racing")) return "vehicle";
  return "adventurer";
}

/** The production DNA of a game, from its Project DNA, its World DNA and its route. Nothing is invented: unknowns stay empty. */
export function productionFor(dna: ProjectDNA, world: WorldDNA, route: Route, prompt = "", manifest?: { models: { id: string; kind?: string }[] } | null): ProductionDNA {
  const text = `${prompt} ${dna.creative.artDirection} ${dna.game?.concept || ""} ${dna.game?.genre || ""}`, style: CompiledStyle = matchStyle(prompt) ? compileStyle(prompt) : compileStyle(`${dna.game?.concept || ""} ${dna.creative.artDirection}`); /* the request's own words win over the model's art direction */
  const kinds = kindsOf(dna.game?.genre || world.play.genre, world.play.systems), contract = contractFor(kinds);
  return ProductionDNA.parse({
    creative: { name: dna.identity.name, genre: dna.game?.genre || world.play.genre, style: style.id, tone: dna.creative.toneOfVoice, audience: dna.game?.audience || "", references: world.identity.references, ip: world.identity.ip },
    technical: { platforms: world.rendering.devices, runtime: route.runtime, template: route.template || "", engineArt: style.engineArt, physics: route.runtime === "kit3d" ? "kit.physics (capsule, ground, solids)" : route.runtime === "arcade2d" ? "arcade" : "template", networking: world.play.online ? "peer to peer rooms" : "none", persistence: "browser save (localStorage); project versions on the server", target: route.target || "", plan: route.plan || [] },
    gameplay: { kinds, systems: world.play.systems, camera: world.play.camera, loop: world.play.loop, signature: world.play.signature, movement: movementFor(kinds, world.play.systems, text) },
    world: { dimension: world.world.dimension, scale: world.world.scale, form: world.world.form, climate: world.world.climate, places: world.world.places, features: Object.keys(style.world) },
    art: { name: style.name, support: style.support, gap: style.gap, lighting: style.lighting, materials: style.materials, geometry: style.geometry, animation: style.animation, vfx: style.vfx, ui: style.ui, palette: style.palette, nature: style.nature },
    quality: { contract: contract.map((c) => c.id), perf: { p95FrameMs: 25, inputMs: 150 }, level: "not measured", results: [], defects: [] },
    production: { assets: (manifest?.models || []).map((m) => ({ id: m.id, kind: m.kind || "model", provider: "promis3d", status: "requested", cost: 0, provenance: "generated for this project" })), milestones: ["playable foundation: the core loop works and is measured", "premium vertical slice: one area at full quality, every critical check passed", ...(route.plan || [])], approvals: [], spent: 0 },
  });
}

/** What the game writer is told: the look, the movement profile and the quality contract the build will be measured against. */
export function productionBrief(p: ProductionDNA): string {
  const style = styleById(p.creative.style);
  const move = p.gameplay.movement !== "none" ? ` MOVEMENT: kit.controller({ profile: "${p.gameplay.movement}" }) as the starting feel, then tune.` : "";
  return `\nPRODUCTION SPEC (Project DNA v2). ${styleBrief(style)}${move}\n${contractBrief(contractFor(p.gameplay.kinds))}\n`;
}

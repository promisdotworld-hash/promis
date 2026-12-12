/**
 * Comparing a built world with its reference, and refining it where it differs.
 *  1. Measured: brightness, saturation, colour temperature and palette distance of each capture against the reference (from pixels).
 *  2. Judged: a vision model looks at the reference beside captures from several angles and scores style, palette, lighting, atmosphere,
 *     vegetation, architecture, density and composition, naming each mismatch and the targeted fix for it.
 * Fixes are operations on one part of the blueprint (the light, one palette token, one vegetation family, the buildings), so a cold midday
 * light is fixed by changing the light, not by building the world again. A refinement writes blueprint n + 1; nothing is overwritten.
 * The loop stops when the world passes (overall at least ACCEPT and nothing severe) or the tier's passes are spent.
 */
import { callTool, type ModelCall } from "@/lib/anthropic";
import { measure, type ImageIn, type Measured } from "./analyze";
import { deltaE, hexOf, rgb } from "./style-lock";
import { roofHueOf, type Blueprint } from "./blueprint";

export const ASPECTS = ["style", "palette", "lighting", "atmosphere", "vegetation", "architecture", "density", "composition"] as const;
export type Aspect = (typeof ASPECTS)[number];
export const ACCEPT = 0.75;
export type Op =
  | { target: "light"; set: { time?: "dawn" | "day" | "dusk" | "night"; exposure?: number; sunColor?: string; sunElevation?: number; bloom?: number } }
  | { target: "palette"; token: keyof Blueprint["palette"]; color: string }
  | { target: "sky"; top?: string; low?: string; fog?: string; fogDensity?: number }
  | { target: "vegetation"; family?: string; kind?: Blueprint["vegetation"][0]["kind"]; density?: number; leaf?: string }
  | { target: "structures"; regenerate?: boolean; scale?: number; roof?: string; wall?: string }
  | { target: "effects"; particles?: Blueprint["effects"]["particles"]; clouds?: boolean; wind?: number }
  | { target: "water"; scale?: number; color?: string }
  | { target: "landmarks"; kind?: "spire" | "mesa"; height?: number; count?: number };
export interface Mismatch { aspect: Aspect; severity: "high" | "medium" | "low"; what: string; op: Op | null }
export interface Comparison { scores: Record<Aspect, number>; overall: number; measured: { view: string; brightness: number; saturation: number; temperature: string; paletteDistance: number }[]; mismatches: Mismatch[]; pass: boolean }

/** Average distance from each of the reference's main colours to the nearest colour of the capture, in CIE Lab units. */
export function paletteDistance(ref: Measured, cap: Measured): number { const top = ref.palette.slice(0, 6); if (!top.length || !cap.palette.length) return 0; let s = 0, w = 0; for (const p of top) { s += p.share * Math.min(...cap.palette.map((c) => deltaE(p.hex, c.hex))); w += p.share; } return +(s / (w || 1)).toFixed(1); }

/** The measured differences, as mismatches with their fix. Deterministic: the same pixels give the same fixes. */
export function measuredMismatches(ref: Measured, caps: { view: string; m: Measured }[], bp: Blueprint): Mismatch[] {
  if (!caps.length) return []; const avg = (f: (m: Measured) => number) => caps.reduce((n, c) => n + f(c.m), 0) / caps.length, out: Mismatch[] = [];
  const db = avg((m) => m.brightness) - ref.brightness; if (Math.abs(db) > 0.08) out.push({ aspect: "lighting", severity: Math.abs(db) > 0.18 ? "high" : "medium", what: `the world is ${db > 0 ? "brighter" : "darker"} than the reference (${(db * 100).toFixed(0)} points)`, op: { target: "light", set: { exposure: +Math.max(0.5, Math.min(1.8, bp.style.exposure * (1 - db * 1.4))).toFixed(2) } } });
  const ds = avg((m) => m.saturation) - ref.saturation; if (Math.abs(ds) > 0.08) out.push({ aspect: "palette", severity: Math.abs(ds) > 0.18 ? "high" : "medium", what: `colours are ${ds > 0 ? "more" : "less"} saturated than the reference`, op: { target: "palette", token: "foliage", color: saturate(bp.palette.foliage, -ds * 1.5) } });
  const warmCaps = caps.filter((c) => c.m.temperature === "warm").length, coolCaps = caps.filter((c) => c.m.temperature === "cool").length; if (ref.temperature === "warm" && coolCaps > caps.length / 2) out.push({ aspect: "lighting", severity: "medium", what: "the light is cold where the reference is warm", op: { target: "light", set: { sunColor: "#ffd59a", time: bp.style.time === "day" ? "dusk" : undefined } } }); if (ref.temperature === "cool" && warmCaps > caps.length / 2) out.push({ aspect: "lighting", severity: "medium", what: "the light is warm where the reference is cool", op: { target: "light", set: { sunColor: "#e6efff" } } });
  return out;
}
const saturate = (h: string, k: number) => { const [r, g, b] = rgb(h), m = (r + g + b) / 3; return hexOf([m + (r - m) * (1 + k), m + (g - m) * (1 + k), m + (b - m) * (1 + k)]); };

const SYSTEM = `You compare a game world with the reference image it was built from. The first image is the reference; the others are screenshots
of the built world from several angles (the first of them framed like the reference). Score each aspect from 0 to 1 for how well the world
keeps the reference's visual intention (not pixel likeness): style, palette, lighting, atmosphere, vegetation, architecture, density,
composition. Name each real mismatch with a fix from the allowed operations only. Judge honestly: a placeholder building that does not match
the reference's architecture is a mismatch. Do not invent problems you cannot see.`;
const OPS = { type: "object", properties: { target: { type: "string", enum: ["light", "palette", "sky", "vegetation", "structures", "effects", "water", "landmarks"] }, set: { type: "object", properties: { time: { type: "string", enum: ["dawn", "day", "dusk", "night"] }, exposure: { type: "number" }, sunColor: { type: "string" }, sunElevation: { type: "number" }, bloom: { type: "number" } } }, token: { type: "string", enum: ["ground", "foliage", "foliageDark", "rock", "roof", "wall", "wood", "water", "sky", "skyLow", "fog", "accent", "sun"] }, color: { type: "string" }, top: { type: "string" }, low: { type: "string" }, fog: { type: "string" }, fogDensity: { type: "number" }, family: { type: "string" }, kind: { type: "string", enum: ["round", "tall", "pine", "giant", "bush"] }, density: { type: "number", description: "multiplier, 0.5 to 2" }, leaf: { type: "string" }, regenerate: { type: "boolean" }, scale: { type: "number", description: "structures or water: size multiplier" }, roof: { type: "string" }, wall: { type: "string" }, particles: { type: "string", enum: ["none", "petals", "fireflies", "leaves", "snow", "embers", "dust"] }, clouds: { type: "boolean" }, wind: { type: "number" }, height: { type: "number", description: "landmarks: multiplier of their height" }, count: { type: "number", description: "landmarks: how many" } } };
const TOOL = { name: "compare_world", description: "Scores and mismatches of the built world against the reference.", input_schema: { type: "object", required: ["scores", "mismatches"], properties: { scores: { type: "object", properties: Object.fromEntries(ASPECTS.map((a) => [a, { type: "number" }])) }, mismatches: { type: "array", maxItems: 8, items: { type: "object", required: ["aspect", "severity", "what"], properties: { aspect: { type: "string", enum: [...ASPECTS] }, severity: { type: "string", enum: ["high", "medium", "low"] }, what: { type: "string" }, op: OPS } } } } } };

/** Compares captures (jpeg base64 by view) with the reference. Model calls are metered into sink. */
export async function compareWorld(reference: ImageIn, captures: { view: string; base64: string }[], bp: Blueprint, o: { sink: ModelCall[]; signal?: AbortSignal; call?: typeof callTool; refMeasured?: Measured | null }): Promise<Comparison> {
  const refM = o.refMeasured ?? (await measure(reference).catch(() => null)), capM = (await Promise.all(captures.map(async (c) => ({ view: c.view, m: await measure({ mime: "image/jpeg", base64: c.base64 }).catch(() => null) })))).filter((x): x is { view: string; m: Measured } => !!x.m);
  const measuredMs = refM ? measuredMismatches(refM, capM, bp) : [];
  const r = await (o.call ?? callTool)<{ scores?: Partial<Record<Aspect, number>>; mismatches?: Mismatch[] }>({ system: SYSTEM, user: `Views after the reference, in order: ${captures.map((c) => c.view).join(", ")}. Engine buildings marked as placeholders: ${bp.structures.filter((s) => s.asset.route === "procedural").length} of ${bp.structures.length}. Vegetation families: ${bp.vegetation.map((v) => `${v.family} (${v.kind})`).join(", ")}.`, images: [{ mediaType: reference.mime === "image/webp" ? "image/png" : reference.mime, data: reference.base64 }, ...captures.slice(0, 3).map((c) => ({ mediaType: "image/jpeg" as const, data: c.base64 }))], tool: TOOL, maxTokens: 2500, signal: o.signal, meter: { label: "Compare with the reference", sink: o.sink } });
  const scores = Object.fromEntries(ASPECTS.map((a) => [a, Math.max(0, Math.min(1, Number(r.input.scores?.[a] ?? 0.5)))])) as Record<Aspect, number>;
  const judged = (r.input.mismatches ?? []).filter((m) => ASPECTS.includes(m.aspect)).map((m) => ({ aspect: m.aspect, severity: m.severity === "high" || m.severity === "low" ? m.severity : "medium", what: String(m.what).slice(0, 240), op: sane(validOp(m.op), String(m.what), bp) })) as Mismatch[];
  const mismatches = [...measuredMs, ...judged.filter((j) => !(j.op && measuredMs.some((m) => m.op && m.op.target === j.op!.target && j.op!.target === "light")))]; /* a measured light fix wins over a guessed one */
  const overall = +(ASPECTS.reduce((n, a) => n + scores[a], 0) / ASPECTS.length).toFixed(3);
  return { scores, overall, measured: capM.map((c) => ({ view: c.view, brightness: c.m.brightness, saturation: c.m.saturation, temperature: c.m.temperature, paletteDistance: refM ? paletteDistance(refM, c.m) : 0 })), mismatches, pass: overall >= ACCEPT && !mismatches.some((m) => m.severity === "high") };
}

/** A fix must point the way its own words do: "too hazy" never thickens the fog, "too dark" never lowers the exposure. */
export function sane(op: Op | null, what: string, bp: Blueprint): Op | null { if (!op) return null; const w = what.toLowerCase();
  if (op.target === "sky" && op.fogDensity != null && /haz|wash|fog|murk|milky|grey|gray/.test(w) && !/(more|add|needs?|lacks?) (haze|fog|mist)/.test(w)) op.fogDensity = Math.min(op.fogDensity, +(bp.style.fogDensity * 0.6).toFixed(4));
  if (op.target === "light" && op.set.exposure != null) { if (/dark|dim|murky/.test(w) && op.set.exposure < bp.style.exposure) op.set.exposure = +(bp.style.exposure * 1.1).toFixed(2); if (/bright|blown|washed/.test(w) && op.set.exposure > bp.style.exposure) op.set.exposure = +(bp.style.exposure * 0.92).toFixed(2); }
  return op; }
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
/** Keeps only operations that are well formed. A malformed one is dropped, never guessed at. */
export function validOp(op: unknown): Op | null {
  if (!op || typeof op !== "object") return null; const o = op as Record<string, unknown>;
  switch (o.target) {
    case "light": { const s = (o.set ?? {}) as Record<string, unknown>, set: Record<string, unknown> = {}; if (["dawn", "day", "dusk", "night"].includes(s.time as string)) set.time = s.time; if (typeof s.exposure === "number") set.exposure = Math.max(0.5, Math.min(1.8, s.exposure)); if (isHex(s.sunColor)) set.sunColor = s.sunColor; if (typeof s.sunElevation === "number") set.sunElevation = Math.max(5, Math.min(85, s.sunElevation)); if (typeof s.bloom === "number") set.bloom = Math.max(0, Math.min(1.5, s.bloom)); return Object.keys(set).length ? { target: "light", set } as Op : null; }
    case "palette": return typeof o.token === "string" && isHex(o.color) ? { target: "palette", token: o.token as keyof Blueprint["palette"], color: o.color } : null;
    case "sky": { const r: Record<string, unknown> = { target: "sky" }; if (isHex(o.top)) r.top = o.top; if (isHex(o.low)) r.low = o.low; if (isHex(o.fog)) r.fog = o.fog; if (typeof o.fogDensity === "number") r.fogDensity = Math.max(0, Math.min(0.008, o.fogDensity)); /* exponential fog: above this a world of a few hundred metres turns white */ return Object.keys(r).length > 1 ? r as Op : null; }
    case "vegetation": { const r: Record<string, unknown> = { target: "vegetation" }; if (typeof o.family === "string") r.family = o.family; if (["round", "tall", "pine", "giant", "bush"].includes(o.kind as string)) r.kind = o.kind; if (typeof o.density === "number") r.density = Math.max(0.6, Math.min(1.5, o.density)); /* one pass changes a world by steps, never by leaps */ if (isHex(o.leaf)) r.leaf = o.leaf; return Object.keys(r).length > 1 ? r as Op : null; }
    case "structures": { const r: Record<string, unknown> = { target: "structures" }; if (o.regenerate === true) r.regenerate = true; if (typeof o.scale === "number") r.scale = Math.max(0.8, Math.min(1.25, o.scale)); if (isHex(o.roof)) r.roof = o.roof; if (isHex(o.wall)) r.wall = o.wall; return Object.keys(r).length > 1 ? r as Op : null; }
    case "water": { const r: Record<string, unknown> = { target: "water" }; if (typeof o.scale === "number") r.scale = Math.max(0.7, Math.min(1.4, o.scale)); if (isHex(o.color)) r.color = o.color; return Object.keys(r).length > 1 ? r as Op : null; }
    case "landmarks": { const r: Record<string, unknown> = { target: "landmarks" }; if (o.kind === "spire" || o.kind === "mesa") r.kind = o.kind; if (typeof o.height === "number") r.height = Math.max(0.7, Math.min(1.3, o.height)); if (typeof o.count === "number") r.count = Math.max(0, Math.min(24, Math.round(o.count))); return Object.keys(r).length > 1 ? r as Op : null; }
    case "effects": { const r: Record<string, unknown> = { target: "effects" }; if (["none", "petals", "fireflies", "leaves", "snow", "embers", "dust"].includes(o.particles as string)) r.particles = o.particles; if (typeof o.clouds === "boolean") r.clouds = o.clouds; if (typeof o.wind === "number") r.wind = Math.max(0, Math.min(1.5, o.wind)); return Object.keys(r).length > 1 ? r as Op : null; }
  } return null;
}

/** Applies fixes to a copy of the blueprint, touching only what each one targets. Returns blueprint n + 1 and what changed. */
export function applyOps(bp: Blueprint, ops: Op[], seedNudge = 1): { next: Blueprint; changed: string[] } {
  const next: Blueprint = JSON.parse(JSON.stringify(bp)), changed: string[] = []; next.n = bp.n + 1;
  for (const op of ops) {
    if (op.target === "light") { const s = op.set; if (s.time) { next.style.time = s.time; changed.push(`light: ${s.time}`); } if (s.exposure != null) { next.style.exposure = s.exposure; changed.push(`exposure ${s.exposure}`); } if (s.sunColor) { next.style.sun.color = s.sunColor; next.palette.sun = s.sunColor; changed.push(`sun ${s.sunColor}`); } if (s.sunElevation != null) { next.style.sun.el = s.sunElevation; changed.push(`sun height ${s.sunElevation}°`); } if (s.bloom != null) { next.style.bloom = s.bloom; changed.push(`bloom ${s.bloom}`); } }
    else if (op.target === "palette") { next.palette[op.token] = op.color; if (op.token === "foliage") { for (const v of next.vegetation) if (v.leaf === bp.palette.foliage) v.leaf = op.color; next.terrain.colors.high = op.color; } if (op.token === "ground") next.terrain.colors.low = op.color; if (op.token === "rock") next.terrain.colors.rock = op.color; if (op.token === "roof" || op.token === "wall") for (const s of next.structures) s.colors[op.token] = op.color; if (op.token === "water" && next.water) next.water.color = op.color; if (op.token === "sky") next.style.sky[0] = op.color; if (op.token === "skyLow") next.style.sky[1] = op.color; if (op.token === "fog") next.style.fog = op.color; changed.push(`${op.token} ${op.color}`); }
    else if (op.target === "sky") { if (op.top) next.style.sky[0] = op.top; if (op.low) next.style.sky[1] = op.low; if (op.fog) next.style.fog = op.fog; if (op.fogDensity != null) next.style.fogDensity = op.fogDensity; changed.push("sky"); }
    else if (op.target === "vegetation") { const fams = next.vegetation.filter((v) => !op.family || v.family === op.family); for (const v of fams) { if (op.kind) v.kind = op.kind; if (op.leaf) v.leaf = op.leaf; if (op.density) { if (op.density < 1) v.spots = v.spots.filter((_, i) => (i * 7919 + seedNudge) % 100 < op.density! * 100); else { const extra = v.spots.slice(0, Math.round(v.spots.length * (op.density - 1))).map(([x, z, s, r]) => [+(x + 3.1).toFixed(2), +(z - 2.7).toFixed(2), s, r] as [number, number, number, number]); v.spots.push(...extra); } } } changed.push(`vegetation${op.family ? ` (${op.family})` : ""}${op.kind ? ` to ${op.kind}` : ""}${op.density ? ` x${op.density}` : ""}`); }
    else if (op.target === "structures") { let regen = 0; for (const s of next.structures) { if (op.scale) s.size = +(s.size * op.scale).toFixed(2); if (op.roof) s.colors.roof = op.roof; if (op.wall) s.colors.wall = op.wall;
        /* a reused model keeps its own painted colours: a roof or wall that must change means that building is made again in the lock's style */
        /* a reused model whose roof is known is recoloured in place (free, keeps its quality); otherwise it is made again in the lock's style */
        /* a library model is never recoloured: a new roof or wall colour means the building is made again with it */
        if ((op.roof || op.wall) && s.asset.route === "library") { s.asset = { route: "generate", prompt: `${s.kind} in this world's style${op.roof ? `, roof ${op.roof}` : ""}${op.wall ? `, walls ${op.wall}` : ""}`, provider: "trellis", status: "planned" }; regen++; continue; }
        if ((op.regenerate && s.asset.route === "procedural") || (op.regenerate && s.asset.route === "library")) { s.asset = { route: "generate", prompt: `${s.kind} in this world's style${op.roof ? `, roof ${op.roof}` : ""}${op.wall ? `, walls ${op.wall}` : ""}`, provider: "trellis", status: "planned" }; regen++; } }
      changed.push(`buildings${regen ? ` (${regen} marked to be made again in the lock's style)` : ""}${op.scale ? ` scaled ${op.scale}` : ""}${op.roof ? ` roof ${op.roof}` : ""}`); }
    else if (op.target === "water" && next.water) { if (op.scale) { next.water.r = +(next.water.r * op.scale).toFixed(2); const W = next.water; if (W.kind === "lake" || W.kind === "pond") { const wet = (x: number, z: number, pad: number) => Math.hypot(x - W.x, z - W.z) < W.r * 1.25 + pad; for (const v of next.vegetation) v.spots = v.spots.filter(([x, z]) => !wet(x, z, 2)); next.props = next.props.filter((p) => !wet(p.x, p.z, 1)); for (const s of next.structures) if (wet(s.x, s.z, s.size * 0.6)) { const a = Math.atan2(s.z - W.z, s.x - W.x), d = W.r * 1.25 + s.size * 0.7; s.x = +(W.x + Math.cos(a) * d).toFixed(2); s.z = +(W.z + Math.sin(a) * d).toFixed(2); } } /* a lake that grows takes the ground it covers: trees in it go, buildings move to its shore */ } if (op.color) { next.water.color = op.color; next.palette.water = op.color; } changed.push(`water${op.scale ? ` x${op.scale}` : ""}${op.color ? ` ${op.color}` : ""}`); }
    else if (op.target === "landmarks") { for (const l of next.landmarks) { if (op.kind) l.kind = op.kind; if (op.height) l.h = +(l.h * op.height).toFixed(1); } if (op.count != null && op.count > next.landmarks.length) { const n0 = next.landmarks.length, R = next.size * 0.47; for (let i = n0; i < op.count; i++) { const a = (i / op.count) * Math.PI * 2 + 0.37; next.landmarks.push({ id: `m${i + 1}`, kind: op.kind ?? "spire", family: "skyline", x: +(Math.cos(a) * R).toFixed(1), z: +(Math.sin(a) * R).toFixed(1), h: 60, provenance: "expansion" }); } } changed.push(`skyline${op.kind ? ` ${op.kind}s` : ""}${op.height ? ` x${op.height} tall` : ""}${op.count != null ? `, ${op.count}` : ""}`); }
    else if (op.target === "effects") { if (op.particles) next.effects.particles = op.particles; if (op.clouds != null) next.effects.clouds = op.clouds; if (op.wind != null) next.effects.wind = op.wind; changed.push("effects"); }
  }
  return { next, changed };
}

export interface RefineStep { n: number; score: number; pass: boolean; changed: string[]; kept: boolean }
/**
 * The refinement loop, with checkpoints: build, capture, compare, fix, and keep a new version only if it scores better than the best so
 * far; a worse one is discarded and the loop goes on from the best. It stops when the world passes, when the tier's passes are spent, or
 * when the spend would pass the budget. capture builds the blueprint in a browser and returns its views; compare is compareWorld.
 */
export async function refineLoop(start: Blueprint, o: { passes: number; budgetUsd: number; spent: () => number; capture: (bp: Blueprint) => Promise<{ view: string; base64: string }[]>; compare: (bp: Blueprint, caps: { view: string; base64: string }[]) => Promise<Comparison>; onVersion?: (bp: Blueprint, cmp: Comparison, kept: boolean) => Promise<void> | void }): Promise<{ best: Blueprint; bestScore: number; steps: RefineStep[]; stopped: "passed" | "passes spent" | "budget" }> {
  let cur = start, best = start, bestScore = -1; const steps: RefineStep[] = [];
  for (let i = 0; i <= o.passes; i++) { if (o.spent() >= o.budgetUsd) return { best, bestScore, steps, stopped: "budget" };
    const cmp = await o.compare(cur, await o.capture(cur)), kept = cmp.overall > bestScore; if (kept) { best = cur; bestScore = cmp.overall; } if (o.onVersion) await o.onVersion(cur, cmp, kept);
    if (cmp.pass) { steps.push({ n: cur.n, score: cmp.overall, pass: true, changed: [], kept }); return { best, bestScore, steps, stopped: "passed" }; }
    const { next, changed } = applyOps(best, cmp.mismatches.map((m) => m.op).filter((x): x is Op => !!x)); steps.push({ n: cur.n, score: cmp.overall, pass: false, changed, kept }); next.n = Math.max(cur.n, best.n) + 1; cur = next; }
  return { best, bestScore, steps, stopped: "passes spent" };
}

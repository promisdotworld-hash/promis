/* LOOK-C: the art critic. After a world is built, the Lab's critic views of it (the world from above, the hero close up, the main place) go
   to a model with eyes next to the world's concept key art and its art bible (src/lib/visual/art.ts). It names what makes the world look
   CHEAP, one fault each (flat colours, empty ground, placeholder boxes, an ugly sky, a crowded HUD, the hero hidden, nothing to look at, off
   the bible), and answers with safe operations only: a palette colour, the light and the fog, dressing near a named thing or place, a surface
   material, more detail. Every op is checked and clamped here; nothing else can be changed. At most two rounds per version, metered.
   Admin test worlds first (PROMIS_ART_CRITIC). The route is src/app/api/creation/[id]/critic/route.ts (one call, both critics). */
import { z } from "zod";
import { MATERIALS, materialColour, artLines, type ArtBible } from "@/lib/visual/art";

type AnyBp = Record<string, any>;
type Env = Record<string, string | undefined>;
export const ART_ROUNDS = 2, ART_USD_ROUND = 0.025;
export const ART_FAULTS = [
  { id: "flat", ask: "Do large areas read as one flat colour with no variation, texture or light falloff?" },
  { id: "empty", ask: "Is there empty ground with nothing to look at in the hero view or the overview?" },
  { id: "placeholder", ask: "Do any buildings or things look like plain boxes, cylinders or placeholder blocks?" },
  { id: "sky", ask: "Is the sky ugly, dull, the same tone as the ground, or the wrong time of day for the bible?" },
  { id: "hud", ask: "Do panels or texts on the screen overlap or crowd each other?" },
  { id: "hero", ask: "Is the hero hidden, tiny or blocked by something in the hero view?" },
  { id: "focal", ask: "Is there no clear landmark or focal point to look at?" },
  { id: "bible", ask: "Does the world plainly miss the palette, materials or mood of the bible and the key art?" },
] as const;
export type ArtFault = { id: string; fault: boolean; note: string };
export type ArtOp =
  | { op: "palette"; role: string; hex: string }
  | { op: "light"; exposure?: number; fogDensity?: number; fog?: string; sunColor?: string; sky?: [string, string]; saturation?: number }
  | { op: "dress"; near: string; kind: "plants" | "rocks" | "lights" | "crystals"; count: number }
  | { op: "material"; surface: "ground" | "path" | "wall" | "roof" | "accent" | "metal"; material: string }
  | { op: "detail"; level: "high" };
export type ArtCritique = { faults: ArtFault[]; ops: ArtOp[]; score: number; left: string[] };

/** Who gets it: PROMIS_ART_CRITIC=on for everyone, off for no one; by default an admin's test world first. */
export function artCriticOn(o: { env?: Env; testTier?: boolean }): boolean { const v = (o.env ?? process.env).PROMIS_ART_CRITIC; if (v === "off") return false; if (v === "on") return true; return !!o.testTier; }

export const ART_CRITIC_TOOL = { name: "art_critique", description: "Judge how cheap or rich the built world looks against its key art and art bible, then give safe fixes.", input_schema: { type: "object", required: ["faults", "ops"], properties: {
  faults: { type: "array", items: { type: "object", required: ["id", "fault", "note"], properties: { id: { type: "string", enum: ART_FAULTS.map((f) => f.id) }, fault: { type: "boolean" }, note: { type: "string", description: "one short concrete sentence of what you see" } } } },
  ops: { type: "array", maxItems: 8, items: { type: "object", required: ["op"], properties: {
    op: { type: "string", enum: ["palette", "light", "dress", "material", "detail"] },
    role: { type: "string", description: "palette: ground, structure, accent, foliage, highlight, shadow or sky" }, hex: { type: "string", description: "palette: #rrggbb" },
    exposure: { type: "number" }, fogDensity: { type: "number" }, fog: { type: "string" }, sunColor: { type: "string" }, saturation: { type: "number" }, sky: { type: "array", items: { type: "string" }, description: "light: two hex colours, top and horizon" },
    near: { type: "string", description: "dress: the id of a thing or the name of a place from the list" }, kind: { type: "string", enum: ["plants", "rocks", "lights", "crystals"] }, count: { type: "number" },
    surface: { type: "string", enum: ["ground", "path", "wall", "roof", "accent", "metal"] }, material: { type: "string", enum: [...MATERIALS] },
    level: { type: "string", enum: ["high"] } } } } } } } as const;

const things = (bp: AnyBp): AnyBp[] => [...(bp.structures ?? []), ...(bp.props ?? []), ...(bp.landmarks ?? [])].filter((t) => t && t.id && t.x != null && t.z != null);
const placesOf = (bp: AnyBp): { name: string; x: number; z: number; r: number }[] => [...(bp.named ?? []), ...((bp.terrain?.format?.script?.zones ?? []) as AnyBp[]), ...(bp.regions ?? [])].filter((p) => p && p.name && p.x != null).map((p) => ({ name: String(p.name), x: +p.x, z: +p.z, r: +(p.r ?? 12) }));
const PICTURES: Record<string, string> = { key: "the concept key art: the look this world should have", top: "the built world from above", hero: "the hero close up", place: "the main place at three quarters", start: "the start view, as the player first sees it" };

/** The prompt: the bible, the key art first when there is one, the built views, the things and places by id, the questions. */
export function artCriticPrompt(bp: AnyBp, words: string, names: string[]): { system: string; user: string } {
  const art = bp.art as ArtBible | undefined;
  const list = things(bp).slice(0, 30).map((t) => `${t.id}: ${String(t.kind ?? "").slice(0, 30)}`).join("\n"), places = placesOf(bp).slice(0, 10).map((p) => p.name).join("; ");
  const system = "You are the art director of a small, very good game studio, judging a freshly built 3D game world before the player sees it. Be strict: name what makes it look cheap, one fault per question, and fix only with the operations offered. Prefer few strong fixes: a richer palette with contrast, a better sky and light, dressing where the ground is empty, a real material instead of a flat colour. Never darken a day world. Original look only.";
  const user = [`The creator wrote: "${String(words).slice(0, 500)}"`, art ? artLines(art) : "No art bible: judge against the words.", /* CORE: the game design document the world was built from is the bar */ Array.isArray((bp as { gdd?: { lines?: string[] } }).gdd?.lines) ? `The game design document (judge the pictures against it):\n${((bp as { gdd?: { lines?: string[] } }).gdd!.lines as string[]).join("\n").slice(0, 2000)}` : "", `The pictures, in order: ${names.map((n, i) => `${i + 1}. ${PICTURES[n] ?? n}`).join("; ")}.`,
    `Things (id: kind):\n${list || "none"}`, places ? `Places: ${places}.` : "", `Questions:\n${ART_FAULTS.map((f) => `${f.id}: ${f.ask}`).join("\n")}`].filter(Boolean).join("\n\n");
  return { system, user };
}

const HEX = /^#[0-9a-f]{6}$/i, clamp = (v: unknown, a: number, b: number) => (Number.isFinite(+(v as number)) ? Math.max(a, Math.min(b, +(v as number))) : undefined);
const Raw = z.object({ faults: z.array(z.object({ id: z.string(), fault: z.boolean(), note: z.string().default("") })).default([]), ops: z.array(z.record(z.unknown())).default([]) });

/** Reads the model's answer: unknown faults dropped, every op checked and clamped, at most eight, one light op, dressing only near what exists. */
export function readArtCritique(raw: unknown, bp: AnyBp): ArtCritique {
  const r = Raw.safeParse(raw); if (!r.success) return { faults: [], ops: [], score: 1, left: ["the art critic's answer could not be read"] };
  const ids = new Set<string>(ART_FAULTS.map((f) => f.id)), faults = r.data.faults.filter((f) => ids.has(f.id)).map((f) => ({ id: f.id, fault: f.fault, note: f.note.replace(/\u2014/g, ",").slice(0, 200) }));
  const byId = new Set(things(bp).map((t) => t.id)), places = new Set(placesOf(bp).map((p) => p.name.toLowerCase())), ops: ArtOp[] = [], day = !bp.art || bp.art.time !== "night";
  for (const o of r.data.ops) {
    if (ops.length >= 8) break; const k = String(o.op ?? "");
    if (k === "palette") { const role = String(o.role ?? ""), hex = String(o.hex ?? "").toLowerCase(); if (HEX.test(hex) && ["ground", "structure", "accent", "foliage", "highlight", "shadow", "sky"].includes(role)) ops.push({ op: "palette", role, hex }); }
    else if (k === "light" && !ops.some((x) => x.op === "light")) { const sky = Array.isArray(o.sky) && o.sky.length === 2 && o.sky.every((x) => HEX.test(String(x))) ? [String(o.sky[0]), String(o.sky[1])] as [string, string] : undefined;
      const L: ArtOp = { op: "light", exposure: clamp(o.exposure, 0.85, 1.35), fogDensity: clamp(o.fogDensity, 0.0004, 0.01), fog: HEX.test(String(o.fog)) ? String(o.fog) : undefined, sunColor: HEX.test(String(o.sunColor)) ? String(o.sunColor) : undefined, saturation: clamp(o.saturation, 0.9, 1.35), sky: sky && day && /^#(0|1|2)/.test(sky[0]) ? undefined : sky };
      if (Object.values(L).filter((v) => v !== undefined).length > 1) ops.push(L); }
    else if (k === "dress") { const near = String(o.near ?? ""), kind = String(o.kind ?? ""); if ((byId.has(near) || places.has(near.toLowerCase())) && ["plants", "rocks", "lights", "crystals"].includes(kind) && ops.filter((x) => x.op === "dress").length < 4) ops.push({ op: "dress", near, kind: kind as "plants", count: Math.round(clamp(o.count, 3, 16) ?? 6) }); }
    else if (k === "material") { const surface = String(o.surface ?? ""), m = String(o.material ?? ""); if (["ground", "path", "wall", "roof", "accent", "metal"].includes(surface) && materialColour(m)) ops.push({ op: "material", surface: surface as "ground", material: m }); }
    else if (k === "detail" && !ops.some((x) => x.op === "detail")) ops.push({ op: "detail", level: "high" });
  }
  const judged = faults.length, bad = faults.filter((f) => f.fault), score = judged ? +((judged - bad.length) / judged).toFixed(2) : 1;
  const fixedBy: Record<string, string[]> = { flat: ["material", "palette", "light"], empty: ["dress", "detail"], placeholder: ["detail"], sky: ["light"], focal: ["dress"], bible: ["palette", "material", "light"] };
  const left = bad.filter((f) => !(fixedBy[f.id] ?? []).some((op) => ops.some((x) => x.op === op))).map((f) => f.note || f.id).slice(0, 4);
  return { faults, ops, score, left };
}

/** Applies the ops to a copy of the blueprint: the bible and the style for the light and the palette, the terrain colours for ground and path
    materials, new plants and dressing round the thing or place named (procedural rocks, lanterns and crystals the engine already draws),
    more detail asked of the engine. Returns what was applied. */
export function applyArtOps(bp0: AnyBp, ops: ArtOp[], seed = 1): { bp: AnyBp; applied: ArtOp[] } {
  const bp: AnyBp = JSON.parse(JSON.stringify(bp0)), applied: ArtOp[] = []; let s = (seed >>> 0) || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const art = (bp.art ?? null) as ArtBible | null;
  for (const o of ops) {
    if (o.op === "palette") { if (art) { const c = art.palette.find((p) => p.role === o.role); if (c) c.hex = o.hex; else if (art.palette.length < 7) art.palette.push({ role: o.role as "accent", hex: o.hex }); }
      if (o.role === "ground" && bp.terrain?.colors) bp.terrain.colors.low = o.hex; if (o.role === "sky" && bp.style) bp.style.sky = [o.hex, bp.style.sky?.[1] ?? o.hex]; if (o.role === "foliage") for (const v of bp.vegetation ?? []) v.leaf = o.hex; applied.push(o); }
    else if (o.op === "light" && bp.style) { const st = bp.style; if (o.exposure != null) st.exposure = o.exposure; if (o.fogDensity != null) st.fogDensity = o.fogDensity; if (o.fog) st.fog = o.fog; if (o.saturation != null) st.saturation = o.saturation; if (o.sunColor) st.sun = { ...(st.sun ?? {}), color: o.sunColor }; if (o.sky) st.sky = o.sky;
      if (art) art.light = { ...art.light, ...(o.exposure != null ? { exposure: o.exposure } : {}), ...(o.fogDensity != null ? { fogDensity: o.fogDensity } : {}), ...(o.fog ? { fog: o.fog } : {}), ...(o.sunColor ? { sunColor: o.sunColor } : {}), ...(o.sky ? { sky: o.sky } : {}) }; applied.push(o); }
    else if (o.op === "material") { if (art) (art.materials as Record<string, string>)[o.surface] = o.material; const hex = materialColour(o.material); if (hex && bp.terrain?.colors) { if (o.surface === "ground") bp.terrain.colors.low = hex; if (o.surface === "path") bp.terrain.colors.path = hex; } applied.push(o); }
    else if (o.op === "detail") { bp.quality = { ...(bp.quality ?? {}), detail: "high" }; if (art) art.density = "dense"; applied.push(o); }
    else if (o.op === "dress") { const t = things(bp).find((q) => q.id === o.near) ?? placesOf(bp).find((p) => p.name.toLowerCase() === o.near.toLowerCase()); if (!t) continue;
      const r0 = Math.max(4, Math.min(18, +((t as AnyBp).r ?? (t as AnyBp).size ?? 6))), at = () => { const a = rnd() * Math.PI * 2, d = r0 + 2 + rnd() * 8; return [+(t.x + Math.cos(a) * d).toFixed(2), +(t.z + Math.sin(a) * d).toFixed(2)]; };
      if (o.kind === "plants") { let v = (bp.vegetation ?? [])[0]; if (!v) { v = { family: "art-plants", kind: "bush", leaf: art?.palette.find((p) => p.role === "foliage")?.hex ?? "#5f8a4a", spots: [], provenance: "expansion" }; bp.vegetation = [...(bp.vegetation ?? []), v]; } for (let i = 0; i < o.count; i++) { const [x, z] = at(); v.spots.push([x, z, +(0.8 + rnd() * 0.8).toFixed(2), +(rnd() * 6.28).toFixed(2)]); } }
      else { const builder = o.kind === "lights" ? "lantern" : o.kind === "crystals" ? "crystal" : "rock", n0 = (bp.props ?? []).length; bp.props = bp.props ?? []; for (let i = 0; i < o.count; i++) { const [x, z] = at(); bp.props.push({ id: `art-${builder}-${n0 + i + 1}`, kind: builder, family: builder, x, z, yaw: +(rnd() * 6.28).toFixed(2), asset: { route: "procedural", builder }, provenance: "expansion", note: `art critic: dressing near ${o.near}` }); } }
      applied.push(o); }
  }
  return { bp, applied };
}

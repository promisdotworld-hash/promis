/* LIVE-FIX 12 (2026-12-02): the AI world designer. The owner: never templates, the same way the coder writes each game's own code.
   Before, a world was laid from recipes: a city recipe, rings of settlements, a house kit, outlying hamlets and farms, so a "futuristic
   city of massive signs" became a snowy timber village. Now the model designs the place itself, from the creator's words, the research
   and the art bible: where its districts lie, every notable building described on its own (shape, era, materials, signs, size), what
   dresses each area, the weather and the light, who the player is and who else is there. The plan is checked (inside the land, nothing
   on top of anything, a way from the start to every place, sane sizes) and repaired by the model once. Each building and each kind of
   dressing is then made as a model of its own (a picture in the world's style, then 3D), placed where the plan says; the engine's own
   forms stand in only while a model is being made. The recipes stay as the fallback when the model cannot be reached. */
import { callTool, type ModelCall } from "@/lib/anthropic";
import type { Blueprint, Family } from "@/lib/visual/blueprint";
import { heroAnimal } from "@/lib/visual/future-city";

export interface PlanZone { name: string; x: number; z: number; r: number; kind: string; description: string }
export interface PlanBuilding { name: string; zone?: string; x: number; z: number; yaw?: number; w: number; d: number; h: number; description: string }
export interface PlanItem { name: string; description: string; count: number; size: number }
export interface WorldPlan {
  size: number; time: string; weather: string; light: string; ground: string;
  zones: PlanZone[]; paths: { from: string; to: string; width: number; kind?: string }[]; buildings: PlanBuilding[];
  dressing: { zone: string; items: PlanItem[] }[];
  hero: { name: string; description: string }; npcs: { name: string; role: string; description: string; count: number; zone?: string }[];
  enemies: { name: string; description: string; count: number; zone?: string }[]; spawn: { x: number; z: number };
}

export const DESIGNER_SYSTEM = `You are the world designer of a small, very good game studio. You design ONE 3D game world for the player's own idea: the place itself, never a template. No default village, no farms, no generic houses, no filler rocks: every building, street and object is there because THIS place has it.
Coordinates are metres, x and z, centred on 0; the land is about SIZE metres across (keep everything inside +-SIZE/2 minus 12). y is up.
Write:
- zones: 4 to 9 districts or areas, each with a centre, a radius and what it is like (the player reads the place from them);
- paths: the streets, roads, alleys or trails between zones, by zone name, with a width;
- buildings: every notable building or structure on its own, 6 to 22 of them, each with a footprint (w, d), a height and a precise description a 3D artist can model from: shape, era, materials, colours, signs (any text original, no brands), what makes it THIS place. Buildings never overlap each other or the paths; leave room to walk;
- dressing: per zone, the kinds of things that fill it (street furniture, signs, vehicles, plants, debris, stalls), each with a description, a count and a size in metres;
- time of day (day unless the words ask otherwise), weather, light, the ground surface;
- the hero: who the player is, described for a character artist (if the words make the player an animal, the hero IS that animal, upright, dressed for the game);
- npcs and enemies: who else is here;
- spawn: where the player starts, on open ground next to the first zone.
Names of real works, characters, brands or people are NEVER used; their feel may be. Original content only. Keep every description to one to three sentences. No em dashes. Return the world_plan tool.`;

const num = { type: "number" }, str = { type: "string" };
export const PLAN_TOOL = { name: "world_plan", description: "The design of this one world.", input_schema: { type: "object", required: ["size", "time", "weather", "light", "ground", "zones", "paths", "buildings", "dressing", "hero", "npcs", "enemies", "spawn"], properties: {
  size: num, time: str, weather: str, light: str, ground: str,
  zones: { type: "array", items: { type: "object", required: ["name", "x", "z", "r", "kind", "description"], properties: { name: str, x: num, z: num, r: num, kind: str, description: str } } },
  paths: { type: "array", items: { type: "object", required: ["from", "to", "width"], properties: { from: str, to: str, width: num, kind: str } } },
  buildings: { type: "array", items: { type: "object", required: ["name", "x", "z", "w", "d", "h", "description"], properties: { name: str, zone: str, x: num, z: num, yaw: num, w: num, d: num, h: num, description: str } } },
  dressing: { type: "array", items: { type: "object", required: ["zone", "items"], properties: { zone: str, items: { type: "array", items: { type: "object", required: ["name", "description", "count", "size"], properties: { name: str, description: str, count: num, size: num } } } } } },
  hero: { type: "object", required: ["name", "description"], properties: { name: str, description: str } },
  npcs: { type: "array", items: { type: "object", required: ["name", "role", "description", "count"], properties: { name: str, role: str, description: str, count: num, zone: str } } },
  enemies: { type: "array", items: { type: "object", required: ["name", "description", "count"], properties: { name: str, description: str, count: num, zone: str } } },
  spawn: { type: "object", required: ["x", "z"], properties: { x: num, z: num } } } } };

export interface DesignBrief { words: string; size: number; research?: string[]; never?: string[]; art?: string; style?: string | null; spec?: string; /** CORE: the game design document in lines (src/lib/creation/gdd.ts gddLines): the world is built from it */ gdd?: string[] }
export function designerUser(b: DesignBrief): string {
  const L = (k: string, v: unknown) => (v == null || (Array.isArray(v) && !v.length) || v === "" ? "" : `${k}: ${Array.isArray(v) ? v.join("; ") : v}\n`);
  return `THE PLAYER'S IDEA (their own words): ${b.words.slice(0, 1500)}\n\nSIZE: ${Math.round(b.size)}\n` + L("The game as read", b.spec) + L("Look", b.style) + L("Art bible", b.art) + L("Feel from research", b.research) + L("Never use these names", b.never) + (b.gdd?.length ? `\nTHE GAME DESIGN DOCUMENT (build exactly this world: its framing, spaces, layout, landmarks, scale, people and art; indoors means the zones are rooms of one building and the buildings are walls, partitions and big furniture):\n${b.gdd.join("\n").slice(0, 5000)}\n` : "") + `\nDesign this world. Return the world_plan tool.`;
}

const clamp = (v: unknown, a: number, b: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const noDash = (t: unknown) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").slice(0, 600);
/** The plan made safe: numbers clamped into the land, names cleaned, buildings pushed apart and off the paths, the start on open ground. Returns the plan and what was wrong. */
export function checkPlan(raw: unknown, size: number): { plan: WorldPlan; faults: string[] } {
  const p = (raw ?? {}) as Partial<WorldPlan>, half = size / 2 - 12, faults: string[] = [];
  const zones = (Array.isArray(p.zones) ? p.zones : []).slice(0, 10).map((z) => ({ name: noDash(z?.name).slice(0, 60) || "a place", x: clamp(z?.x, -half, half, 0), z: clamp(z?.z, -half, half, 0), r: clamp(z?.r, 8, half, 30), kind: noDash(z?.kind).slice(0, 40), description: noDash(z?.description) }));
  const blds = (Array.isArray(p.buildings) ? p.buildings : []).slice(0, 24).map((b) => ({ name: noDash(b?.name).slice(0, 60) || "a building", zone: b?.zone ? noDash(b.zone).slice(0, 60) : undefined, x: clamp(b?.x, -half, half, 0), z: clamp(b?.z, -half, half, 0), yaw: clamp(b?.yaw, -7, 7, 0), w: clamp(b?.w, 2, 70, 10), d: clamp(b?.d, 2, 70, 10), h: clamp(b?.h, 1, 220, 8), description: noDash(b?.description) }));
  if (zones.length < 3) faults.push(`only ${zones.length} zones; design at least 4`);
  if (blds.length < 5) faults.push(`only ${blds.length} buildings; describe at least 6 notable ones`);
  if (blds.some((b) => b.description.length < 40)) faults.push("some building descriptions are too short to model from; describe shape, materials, colours and signs");
  /* nothing on top of anything: a building that overlaps another is pushed out along the line between them */
  let pushed = 0; for (let it = 0; it < 8; it++) { let moved = false; for (let i = 0; i < blds.length; i++) for (let j = i + 1; j < blds.length; j++) { const a = blds[i], b = blds[j], need = (Math.max(a.w, a.d) + Math.max(b.w, b.d)) / 2 + 3, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01; if (d < need) { const k = (need - d) / 2 + 0.1; a.x = clamp(a.x - (dx / d) * k, -half, half, a.x); a.z = clamp(a.z - (dz / d) * k, -half, half, a.z); b.x = clamp(b.x + (dx / d) * k, -half, half, b.x); b.z = clamp(b.z + (dz / d) * k, -half, half, b.z); moved = true; pushed++; } } if (!moved) break; }
  if (pushed > blds.length) faults.push("buildings overlapped each other; space them out with room to walk between");
  const zn = new Set(zones.map((z) => z.name));
  const paths = (Array.isArray(p.paths) ? p.paths : []).slice(0, 24).map((q) => ({ from: noDash(q?.from).slice(0, 60), to: noDash(q?.to).slice(0, 60), width: clamp(q?.width, 2, 24, 6), kind: q?.kind ? noDash(q.kind).slice(0, 20) : undefined })).filter((q) => zn.has(q.from) && zn.has(q.to) && q.from !== q.to);
  /* a way to every zone: zones no path reaches get one from the nearest reached zone */
  if (zones.length) { const reached = new Set([zones[0].name]); let grew = true; while (grew) { grew = false; for (const q of paths) { if (reached.has(q.from) && !reached.has(q.to)) { reached.add(q.to); grew = true; } if (reached.has(q.to) && !reached.has(q.from)) { reached.add(q.from); grew = true; } } }
    for (const z of zones) if (!reached.has(z.name)) { let best = zones[0], bd = 1e9; for (const r of zones) if (reached.has(r.name)) { const d = Math.hypot(r.x - z.x, r.z - z.z); if (d < bd) { bd = d; best = r; } } paths.push({ from: best.name, to: z.name, width: 5, kind: "lane" }); reached.add(z.name); } }
  const dressing = (Array.isArray(p.dressing) ? p.dressing : []).slice(0, 12).map((g) => ({ zone: noDash(g?.zone).slice(0, 60), items: (Array.isArray(g?.items) ? g.items : []).slice(0, 8).map((it) => ({ name: noDash(it?.name).slice(0, 60), description: noDash(it?.description), count: Math.round(clamp(it?.count, 1, 14, 3)), size: clamp(it?.size, 0.3, 12, 1.5) })) })).filter((g) => zn.has(g.zone) && g.items.length);
  let spawn = { x: clamp(p.spawn?.x, -half, half, zones[0]?.x ?? 0), z: clamp(p.spawn?.z, -half, half, zones[0]?.z ?? 0) };
  for (let k = 0; k < 12 && blds.some((b) => Math.abs(b.x - spawn.x) < b.w / 2 + 2 && Math.abs(b.z - spawn.z) < b.d / 2 + 2); k++) spawn = { x: clamp(spawn.x + 6, -half, half, 0), z: spawn.z };
  const plan: WorldPlan = { size, time: noDash(p.time).slice(0, 20) || "day", weather: noDash(p.weather).slice(0, 40) || "clear", light: noDash(p.light).slice(0, 200), ground: noDash(p.ground).slice(0, 120),
    zones, paths, buildings: blds, dressing, hero: { name: noDash(p.hero?.name).slice(0, 40), description: noDash(p.hero?.description) },
    npcs: (Array.isArray(p.npcs) ? p.npcs : []).slice(0, 8).map((n) => ({ name: noDash(n?.name).slice(0, 40), role: noDash(n?.role).slice(0, 40), description: noDash(n?.description), count: Math.round(clamp(n?.count, 1, 12, 1)), zone: n?.zone ? noDash(n.zone).slice(0, 60) : undefined })),
    enemies: (Array.isArray(p.enemies) ? p.enemies : []).slice(0, 6).map((n) => ({ name: noDash(n?.name).slice(0, 40), description: noDash(n?.description), count: Math.round(clamp(n?.count, 1, 16, 2)), zone: n?.zone ? noDash(n.zone).slice(0, 60) : undefined })), spawn };
  return { plan, faults };
}

export type PlanWriter = (system: string, user: string) => Promise<unknown>;
const writerOf = (sink: ModelCall[], signal?: AbortSignal): PlanWriter => async (system, user) => (await callTool<unknown>({ system, user, tool: PLAN_TOOL, maxTokens: 7000, signal, meter: { label: "World designer", sink } })).input;
/** Designs the world: one writing, and one repair when the check finds real faults. Throws only when the model cannot be reached. */
export async function designWorld(b: DesignBrief, o: { sink: ModelCall[]; write?: PlanWriter; signal?: AbortSignal }): Promise<{ plan: WorldPlan; faults: string[]; rounds: number }> {
  const write = o.write ?? (globalThis as { __PROMIS_DESIGN_WRITE?: PlanWriter }).__PROMIS_DESIGN_WRITE /* tests only */ ?? writerOf(o.sink, o.signal), sys = DESIGNER_SYSTEM.replace(/SIZE/g, String(Math.round(b.size)));
  let r = checkPlan(await write(sys, designerUser(b)), b.size), rounds = 1;
  if (r.faults.length) { const again = await write(sys, designerUser(b) + `\n\nYour first plan had these faults, fix them and return the whole plan again:\n- ${r.faults.join("\n- ")}`).catch(() => null); if (again) { const r2 = checkPlan(again, b.size); rounds = 2; if (r2.faults.length <= r.faults.length) r = r2; } }
  return { ...r, rounds };
}

const KIND_RX: [RegExp, string][] = [[/tower|skyscraper|spire|high-?rise|arcology/i, "tower"], [/bridge/i, "bridge"], [/gate|arch/i, "gate"], [/shrine|temple|chapel|church/i, "shrine"], [/stall|kiosk|booth|cart|stand/i, "stall"], [/hall|palace|castle|manor|keep/i, "hall"], [/warehouse|factory|hangar|depot|garage/i, "warehouse"]];
const kindOf = (t: string) => KIND_RX.find(([re]) => re.test(t))?.[1] ?? "building";
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "thing";

/** The world from the plan: the plan's own buildings, dressing, streets, places, start, light and hero replace whatever a recipe laid.
    Each building and each kind of dressing is asked for as a model of its own, in the world's look; until it is made the engine stands in. */
export function applyPlan(bp: Blueprint, plan: WorldPlan, o: { words: string; look?: string; provider?: string; /** CORE-2: the GDD's hero look; when given, the hero is never guessed from the words */ hero?: string }): Blueprint {
  const out = JSON.parse(JSON.stringify(bp)) as Blueprint & { design?: unknown; city?: { towers?: [number, number][] } }, look = (o.look ?? "").slice(0, 160), prov = o.provider ?? "trellis";
  const P = out.palette as unknown as Record<string, string>, colors = { wall: P.wall ?? P.rock ?? "#8a8a90", roof: P.roof ?? P.accent ?? "#5a5f6b", trim: P.trim ?? P.accent ?? "#d8d8d8" };
  const prompt = (d: string) => `${d}${look ? `, ${look}` : ""}`.slice(0, 600);
  const fams: Family[] = [];
  out.structures = plan.buildings.map((b, i) => { const id = `plan-b${i}-${slug(b.name)}`, asset = { route: "generate", prompt: prompt(b.description || b.name), provider: prov } as Blueprint["structures"][number]["asset"];
    fams.push({ id, name: b.name, kind: kindOf(`${b.name} ${b.description}`), placement: "anywhere", size: Math.max(b.w, b.d), count: 1, look: b.description.slice(0, 200), asset, provenance: "inferred" } as Family);
    return { id: `s-${id}`, kind: kindOf(`${b.name} ${b.description}`), x: b.x, z: b.z, yaw: b.yaw ?? 0, s: 1, provenance: "inferred", family: id, size: Math.max(b.w, b.d), colors, asset, role: b.name, ...({ h: b.h, w: b.w, d: b.d } as object) } as Blueprint["structures"][number]; });
  const zoneOf = new Map(plan.zones.map((z) => [z.name, z])), solid = (x: number, z: number, pad: number) => plan.buildings.some((b) => Math.abs(b.x - x) < b.w / 2 + pad && Math.abs(b.z - z) < b.d / 2 + pad);
  let seed = (out.seed || 7) >>> 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const props: Blueprint["props"] = [];
  for (const g of plan.dressing) { const z = zoneOf.get(g.zone); if (!z) continue;
    for (const [k, it] of g.items.entries()) { const id = `plan-p-${slug(g.zone)}-${k}-${slug(it.name)}`, asset = { route: "generate", prompt: prompt(it.description || it.name), provider: prov } as Blueprint["props"][number]["asset"];
      fams.push({ id, name: it.name, kind: "prop", placement: "anywhere", size: it.size, count: it.count, look: it.description.slice(0, 200), asset, provenance: "inferred" } as Family);
      for (let c = 0, tries = 0; c < it.count && tries < it.count * 12; tries++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * z.r * 0.9, x = z.x + Math.cos(a) * r, y = z.z + Math.sin(a) * r; if (solid(x, y, it.size + 1) || Math.hypot(x - plan.spawn.x, y - plan.spawn.z) < 3) continue; props.push({ id: `${id}-${c}`, kind: "prop", x, z: y, yaw: rnd() * 6.28, s: 1, provenance: "inferred", family: id, asset, size: it.size } as Blueprint["props"][number]); c++; } } }
  out.props = props; out.landmarks = []; out.families = [...fams, ...(out.families ?? []).filter((f) => f.kind === "character")];
  out.vegetation = (out.vegetation ?? []).map((v) => ({ ...v, spots: v.spots.filter(([x, z]) => !solid(x, z, 2)) }));
  out.paths = plan.paths.map((q, i) => { const a = zoneOf.get(q.from)!, b = zoneOf.get(q.to)!; return { id: `plan-path-${i}`, points: [[a.x, a.z], [(a.x + b.x) / 2, (a.z + b.z) / 2], [b.x, b.z]] as Blueprint["paths"][number]["points"], width: q.width, provenance: "inferred", kind: q.width >= 8 ? "main" : "lane" } as Blueprint["paths"][number]; });
  out.regions = plan.zones.map((z, i) => ({ id: `plan-z${i}`, kind: z.kind || "zone", x: z.x, z: z.z, r: z.r, provenance: "inferred" }));
  out.named = [{ name: "the start", x: plan.spawn.x, z: plan.spawn.z, r: 6, kind: "start" }, ...plan.zones.map((z) => ({ name: z.name, x: z.x, z: z.z, r: z.r, kind: "zone" as const })), ...plan.buildings.map((b) => ({ name: b.name, x: b.x, z: b.z, r: Math.max(b.w, b.d) / 2, kind: "landmark" as const }))];
  out.spawn = { x: plan.spawn.x, z: plan.spawn.z, yaw: out.spawn?.yaw ?? 0 };
  const fmt = (out.terrain as { format?: { script?: { settle?: unknown[] } } }).format; if (fmt?.script) fmt.script = { ...fmt.script, settle: [] }; /* the plan is the place: no recipe settlement is laid under it */
  if (out.city?.towers) out.city.towers = out.city.towers.filter(([x, z]) => !solid(x, z, 14) && !plan.zones.some((zz) => Math.hypot(zz.x - x, zz.z - z) < zz.r * 0.8));
  const night = /night|midnight/i.test(plan.time) && /night|midnight|dark/i.test(o.words), dusk = /dusk|sunset|evening/i.test(plan.time) && /dusk|sunset|evening|twilight/i.test(o.words);
  out.style = { ...out.style, time: night ? "night" : dusk ? "dusk" : "day" } as Blueprint["style"]; /* day unless the words ask */
  out.effects = { ...out.effects, weather: plan.weather || out.effects.weather };
  const animal = o.hero ? null : heroAnimal(o.words), heroDesc = o.hero ? o.hero : plan.hero.description ? (animal && !new RegExp(`\\b${animal}`, "i").test(plan.hero.description) ? `anthropomorphic ${animal}, ${plan.hero.description}` : plan.hero.description) : "";
  if (heroDesc) out.hero = { ...out.hero, asset: { route: "generate", prompt: prompt(`${heroDesc}, full body, standing upright, original game character`), provider: (out.hero.asset as { provider?: string }).provider ?? "tripoV31" } as Blueprint["hero"]["asset"] };
  out.design = { by: "model", zones: plan.zones.length, buildings: plan.buildings.length, dressing: props.length, hero: plan.hero.name, npcs: plan.npcs, enemies: plan.enemies, light: plan.light, ground: plan.ground };
  return out;
}

/** Whether the designer runs: PROMIS_DESIGNER=on for everyone, off for nobody, and by default for admin test worlds. */
export const designerOn = (o: { env?: Record<string, string | undefined>; testTier?: boolean }) => { const v = (o.env?.PROMIS_DESIGNER ?? "").toLowerCase(); return v === "on" ? true : v === "off" ? false : !!o.testTier; };

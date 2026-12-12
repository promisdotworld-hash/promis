/**
 * A kit of its own for every world. Two worlds with different ideas must not stand in the same blue towers and timber houses: each world gets
 * the 12 to 30 things that make its place its place (its building types as its words name them, its props, its plants, a landmark piece or
 * two), each with a short picture prompt in ONE shared style sentence so a sheet of them is coherent. One cheap model call writes the list; a
 * rules reading of the words stands in when no model is connected. The library is used only where it truly fits the thing's own words.
 * The things are made on object sheets (sheet.ts) within the first world's plan (plan.ts); what does not fit the money is offered after.
 */
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import type { AssetRoute, Blueprint } from "@/lib/visual/blueprint";
import { LIBRARY, type LibModel } from "@/lib/visual/library";

export type KitRole = "building" | "prop" | "plant" | "landmark";
export interface KitThing { id: string; role: KitRole; /** for a building: the kind of structure it stands for (house, hall, tower, shrine, gate, stall) */ kind?: string; name: string; prompt: string; /** a library model that truly fits (free), instead of making it */ library?: string }
export interface KitPlan { style: string; things: KitThing[]; by: "model" | "rules" }
export const KIT_MIN = 12, KIT_MAX = 30;
type Env = Record<string, string | undefined>;

const STOP = new Set("a an the with and of by to its their some many few two three four five six big tall small old new giant huge colossal great little tiny long short my our your on in at over above under near far from into onto that which who can is are be as it this these those for or but not no co op friends world village town city place land".split(" "));
const BUILD = "house|hut|home|cottage|cabin|hall|longhouse|tower|spire|pylon|shop|bar|inn|tavern|temple|shrine|gate|mill|forge|station|module|dome|barn|market|lighthouse|dojo|workshop|lab|hangar|kiosk|bunker|palace|keep|chapel";
const PROP = "lamp|lantern|crate|barrel|sign|machine|ruin|statue|barnacle|cart|bench|well|fence|chime|totem|banner|pipe|console|antenna|anchor|net|pot|urn|pillar|fountain|stall|boat|engine|gear|drone|terminal|crystal|obelisk|brazier|altar|turbine|windmill|billboard|vending machine";
const PLANT = "tree|bush|flower|moss|coral|mushroom|fern|vine|cactus|reed|kelp|palm|bamboo|shrub|lichen|toadstool|blossom";
const GENERIC = new Set(`${BUILD}|${PROP}|${PLANT}|stone|rock|wood|wooden|old|small|big`.split("|"));
export const kitSlug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "thing";
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
const single = (n: string) => (/(ss|us)$/.test(n) ? n : n.replace(/ies$/, "y").replace(/(ch|sh|x)es$/, "$1").replace(/s$/, ""));
/** The kind of structure a named building stands for in a world's plan. */
export const kindOfBuilding = (name: string) => (/tower|spire|pylon|lighthouse|antenna|keep/.test(name) ? "tower" : /hall|longhouse|station|hangar|dome|palace|forge|mill|barn|lab|workshop|bunker/.test(name) ? "hall" : /temple|shrine|chapel|altar/.test(name) ? "shrine" : /gate/.test(name) ? "gate" : /market|kiosk/.test(name) ? "stall" : "house");

/** The things the words themselves name, by role: "wind-chime towers", "giant glowing barnacles", "neon noodle bar". */
export function namedThings(text: string): { role: KitRole; name: string }[] {
  const t = text.toLowerCase().replace(/[^a-z0-9\s,.:;-]/g, " "), out: { role: KitRole; name: string }[] = [], seen = new Set<string>();
  for (const [role, nouns] of [["building", BUILD], ["prop", PROP], ["plant", PLANT]] as const) { const re = new RegExp(`((?:[a-z][a-z-]*\\s+){0,2})(${nouns})(?:s|es)?\\b`, "g"); let m: RegExpExecArray | null;
    while ((m = re.exec(t))) { const adj = m[1].trim().split(/\s+/).filter((w) => w && !STOP.has(w) && !/^(with|and|to)$/.test(w)), noun = single(m[2]); if (!adj.length) continue; /* a bare "house" names nothing of this place */ const name = `${adj.slice(-2).join(" ")} ${noun}`; if (seen.has(name)) continue; seen.add(name); out.push({ role, name }); } }
  return out; }
/** The few words that are this idea and no other: what the fill-in things are named by. */
export function flavour(text: string): string[] {
  const gist = text.split(/[:.]/)[0], w = words(gist).filter((x) => x.length > 2 && !STOP.has(x) && !GENERIC.has(single(x))), out: string[] = []; for (const x of w) if (!out.includes(x)) out.push(x); if (!out.length) for (const x of words(text)) if (x.length > 3 && !STOP.has(x) && !out.includes(x)) out.push(x);
  return out.slice(0, 4).length ? out.slice(0, 4) : ["local"]; }

/** A library model that truly fits a thing: it must share a word that is the thing's own (not "tower", not "house"). A generic blue tower never fits "wind-chime tower". */
export function libraryFit(name: string, look?: string): LibModel | null {
  const own = words(name).map(single).filter((w) => !GENERIC.has(w) && !STOP.has(w)); if (!own.length) return null; const noun = single(words(name).pop() ?? "");
  let best: LibModel | null = null, bs = 0; for (const m of LIBRARY) { const mw = new Set(words(`${m.name} ${m.id.replace(/[/_]/g, " ")}`).map(single)); const hit = own.filter((w) => mw.has(w)).length; if (!hit) continue; const s = hit * 2 + (mw.has(noun) ? 1 : 0) + (look && m.look === look ? 0.5 : 0); if (s > bs) { bs = s; best = m; } }
  return bs >= 3 ? best : null; /* its own word and the thing it is */ }

const thing = (role: KitRole, name: string, gist: string): KitThing => ({ id: kitSlug(name), role, name, ...(role === "building" ? { kind: kindOfBuilding(name) } : {}), prompt: `a single ${name}${role === "building" ? ", the whole building, standing upright on a flat base" : role === "plant" ? ", the whole plant" : ""}, as found in this place: ${gist}` });
/** The kit by the words alone: what they name first, then fill-ins named by the idea's own words until every role has enough. */
export function kitByRules(text: string, style = ""): KitPlan {
  const gist = text.split(/[:.]/)[0].replace(/\s+/g, " ").trim().slice(0, 110), fl = flavour(text), named = namedThings(text), things: KitThing[] = [], has = (id: string) => things.some((t) => t.id === id), add = (role: KitRole, name: string) => { const t = thing(role, name, gist); if (!has(t.id) && things.length < KIT_MAX) things.push(t); };
  for (const n of named) add(n.role, n.name);
  const count = (r: KitRole) => things.filter((t) => t.role === r).length, f = (i: number) => fl[i % fl.length];
  const fill: [KitRole, number, string[]][] = [["building", 3, ["house", "hall", "tower", "shop", "gate"]], ["prop", 6, ["lamp", "crate", "sign", "market stall", "bench", "banner", "barrel", "statue"]], ["landmark", 1, ["monument"]]];
  for (const [role, min, nouns] of fill) for (let i = 0; count(role) < min && i < nouns.length * 2; i++) add(role, `${f(i)} ${nouns[i % nouns.length]}`);
  /* a building of every kind a village is laid out with (house, hall, tower), so no structure is left to the shared default */
  for (const [k, noun] of [["house", "house"], ["hall", "hall"], ["tower", "tower"]] as const) if (!things.some((t) => t.role === "building" && t.kind === k)) add("building", `${f(0)} ${noun}`);
  for (let i = 0; things.length < KIT_MIN && i < 12; i++) add("prop", `${f(i + 1)} ${["pot", "cart", "well", "fence", "totem", "pillar"][i % 6]}`);
  return { style, things, by: "rules" }; }

const KIT_TOOL = { name: "world_kit", description: "The things that make this place this place.", input_schema: { type: "object", required: ["style", "things"], properties: { style: { type: "string", description: "one sentence: the shared look of every thing (shapes, materials, colours)" }, things: { type: "array", minItems: 12, maxItems: 30, items: { type: "object", required: ["role", "name", "prompt"], properties: { role: { type: "string", enum: ["building", "prop", "plant", "landmark"] }, name: { type: "string", description: "two to four words, as the idea would name it" }, prompt: { type: "string", description: "what it looks like, one object alone, under 30 words" } } } } } } };
const KIT_SYSTEM = "You design the kit of things for one 3D game world: 12 to 30 separate objects that make this place unmistakably itself. 3 to 5 building types named as the idea names them (always at least a house, a hall and a tower of this place), 4 to 8 props, 3 to 5 plants or ground dressings only when the idea's place has its own flora, 1 to 3 landmark pieces. Use the idea's own words for names. Every prompt describes ONE object alone, whole, with no ground, no people, no text. One shared style sentence for all. Never a long dash.";
/** The kit written by the model (one cheap call); the rules stand in when it is not connected or answers badly. */
export async function kitFor(text: string, look: string, o: { sink?: ModelCall[]; env?: Env; call?: typeof callTool } = {}): Promise<KitPlan> {
  const rules = kitByRules(text, look), keyed = o.env ? !!o.env.ANTHROPIC_API_KEY : hasModel(); if (!keyed && !o.call) return rules;
  try { const r = await (o.call ?? callTool)<{ style: string; things: { role: string; name: string; prompt: string }[] }>({ system: KIT_SYSTEM, user: `The idea: ${text.slice(0, 1500)}\nThe look: ${look.slice(0, 400)}`, tool: KIT_TOOL, maxTokens: 2200, meter: { label: "World kit", sink: o.sink ?? [] } });
    const things: KitThing[] = []; for (const x of Array.isArray(r.input.things) ? r.input.things : []) { const role = (["building", "prop", "plant", "landmark"] as const).find((q) => q === x.role), name = String(x.name ?? "").replace(/[\u2013\u2014]/g, ",").replace(/\s+/g, " ").trim().slice(0, 40).toLowerCase(), prompt = String(x.prompt ?? "").replace(/[\u2013\u2014]/g, ",").trim().slice(0, 240); if (!role || name.length < 3 || prompt.length < 8) continue; const id = kitSlug(name); if (things.some((t) => t.id === id) || things.length >= KIT_MAX) continue; things.push({ id, role, name, ...(role === "building" ? { kind: kindOfBuilding(name) } : {}), prompt: `a single ${name}: ${prompt}` }); }
    if (things.length < KIT_MIN || !["house", "hall", "tower"].every((k) => things.some((t) => t.role === "building" && t.kind === k))) { for (const t of rules.things) if (things.length < KIT_MAX && !things.some((q) => q.id === t.id) && (things.length < KIT_MIN || (t.role === "building" && !things.some((q) => q.role === "building" && q.kind === t.kind)))) things.push(t); }
    return things.length >= KIT_MIN ? { style: String(r.input.style ?? look).replace(/[\u2013\u2014]/g, ",").slice(0, 240), things, by: "model" } : rules; }
  catch { return rules; } }

/** fixer F4: the kit thing a prop of this name is, by the words they share (a few kin words count as one: a lamp is a lantern), or none. */
const KIN: [RegExp, string][] = [[/lantern|lamp|brazier|torch|light/, "light"], [/well|bucket|cistern/, "well"], [/rack|drying|line/, "rack"], [/crate|box|chest/, "crate"], [/barrel|cask|keg/, "barrel"], [/pot|jar|urn|amphora|jug/, "jar"], [/cart|wagon|wheelbarrow/, "cart"], [/bench|seat|stool/, "seat"], [/table|counter/, "table"], [/sign|signpost|board/, "sign"], [/fence|rail|post/, "fence"], [/boat|canoe|raft|skiff/, "boat"], [/ladder/, "ladder"], [/tent|awning|canopy/, "tent"], [/statue|idol|totem/, "statue"]];
const kinOf = (w: string) => { const out = new Set<string>(); for (const t of w.toLowerCase().split(/[^a-z]+/)) if (t.length > 2 && !/^(the|and|with|kit|prop|half|small|big|old|single|this|place)$/.test(t)) { const k = KIN.find(([re]) => re.test(t)); out.add(k ? k[1] : t.replace(/s$/, "")); } return out; };
export function kitMatch(words: string, pool: KitThing[]): KitThing | null { const want = kinOf(words); let best: KitThing | null = null, bs = 0; for (const q of pool) { const have = kinOf(`${q.name} ${q.id}`); let n = 0; for (const k of want) if (have.has(k)) n++; if (n > bs) { bs = n; best = q; } } return bs > 0 ? best : null; }
const gen = (t: KitThing, standIn?: string): AssetRoute => (t.library ? { route: "library", ref: t.library } : ({ route: "generate", prompt: t.prompt, provider: "trellis", status: "planned", ...(standIn ? { standIn } : {}) } as AssetRoute));
/**
 * Lays a kit into a world's plan: every structure takes the kit's building of its kind (the houses share out the kit's house types), the prop
 * families take the kit's props, the plant families the kit's plants (only plants the idea named). What already belongs to a known theme
 * (th-...) or to the first play is left alone. Returns what was assigned; landmarks and things with no place in the plan are extra (offered later).
 */
export function applyKit(bp: Blueprint, kit: KitPlan, o: { look?: string } = {}): { assigned: string[]; extra: string[]; variants?: string[]; furniture?: number; landmarks?: number; plants?: string[]; /** the roles of the place that got a building model of their own */ roles?: string[] } {
  const used = new Set<string>(), things = kit.things.map((t) => { const lib = t.library ? null : libraryFit(t.name, o.look); return lib ? { ...t, library: `https://promis.world${lib.url}` } : t; });
  const B = things.filter((t) => t.role === "building"), P = things.filter((t) => t.role === "prop"), V = things.filter((t) => t.role === "plant"), ref = (a: AssetRoute) => (a.route === "library" ? a.ref : undefined);
  const nth = new Map<string, number>();
  for (const s of bp.structures) { if (s.kind === "bridge" || /^th-/.test(s.family)) continue; const mine = B.filter((t) => t.kind === s.kind), pool = mine.length ? mine : s.kind === "house" || s.kind === "stall" || s.kind === "warehouse" ? B.filter((t) => t.kind === "house" || t.kind === "stall") : []; if (!pool.length) continue;
    const i = nth.get(s.kind) ?? 0; nth.set(s.kind, i + 1); const t = pool[i % pool.length]; s.asset = gen(t, ref(s.asset)); s.family = `kit-${t.id}`; used.add(t.id); }
  const roles = roleModels(bp, things, used, kit.style || "");
  const fams = new Map<string, Blueprint["props"]>(); for (const p of bp.props) { if (p.id === "signature" || /rock|stone|boulder|cliff/i.test(`${p.kind} ${p.family}`) || p.place === "water") continue; const l = fams.get(p.family) ?? []; l.push(p); fams.set(p.family, l); }
  const order = [...fams.entries()].sort((a, b) => b[1].length - a[1].length); let pi = 0;
  /* fixer F4: a prop takes a kit thing only when the thing IS that prop. Handed out in order, the canyon's spring gate (a landmark, 30 m) wore
     a rope ladder, its drying racks a buried boat and a goat a water skin: a two-storey ladder stood on the floor leading nowhere. Landmarks,
     creatures and people never take a kit prop; a family no kit thing names keeps its own model. */
  for (const [family, list] of order) { if (!P.length) break; const p0 = list[0]; if (/landmark|creature|character|animal|person/i.test(p0.kind)) continue; const t = kitMatch(`${family} ${p0.kind} ${p0.note ?? ""}`, P.filter((q) => !used.has(q.id))); if (!t) continue; for (const p of list) { p.asset = gen(t, ref(p.asset)); p.family = `kit-${t.id}`; p.note = t.name; } used.add(t.id); } void pi;
  const veg = bp.vegetation.filter((v) => v.spots.length && !/far/i.test(v.family) && !/palm/i.test(v.family)).sort((a, b) => b.spots.length - a.spots.length);
  for (const v of veg) { const low = /bush|shrub|flower|grass|fern/i.test(`${v.family} ${v.kind}`), t = V.find((q) => !used.has(q.id) && (low ? /bush|flower|moss|fern|shrub|reed|lichen|kelp|toadstool|blossom|vine/.test(q.name) : /tree|palm|mushroom|coral|cactus|bamboo/.test(q.name))); if (!t) continue; (v as { model?: AssetRoute }).model = gen(t, ref((v as { model?: AssetRoute }).model ?? { route: "procedural", builder: "" })); v.family = `kit-${t.id}`; used.add(t.id); }
  const placed = dressWorld(bp, things, used, kit.style || "");
  return { assigned: [...used], extra: things.filter((t) => !used.has(t.id)).map((t) => t.id), ...placed, ...(roles.length ? { roles } : {}) }; }

/** How many roles of a place get a building model of their own in its kit (the budget's plan decides how many are made first; the others stand as the engine's own shape for their role). */
export const ROLE_MODELS = 8;
/**
 * One model per role. The plan gives every house a role of the place (the inn, the smithy, a barn; a lab, a hangar), but houses were handed
 * the kit's two or three building types in turn, so a made town was the same few models. Here every role that stands in the world asks for
 * its own building, named by the role in the kit's look: the roles with the most houses first, eight at most. A kit building whose name
 * already is the role (the kit's "noodle bar" for a diner) is that role's model. The prompt names the role, so the cache key carries it.
 */
export function roleModels(bp: Blueprint, things: KitThing[], used: Set<string>, style: string): string[] {
  const by = new Map<string, Blueprint["structures"]>(); for (const s of bp.structures) { const role = (s as { role?: string }).role; if (typeof role !== "string" || role.trim().length < 3 || s.kind === "bridge" || /^th-/.test(s.family) || /^lm-/.test(s.id) || s.asset.route === "library") continue; const k = role.trim().toLowerCase().slice(0, 30), l = by.get(k) ?? []; l.push(s); by.set(k, l); }
  if (by.size < 2) return [];
  const first = new Map<string, number>(); bp.structures.forEach((s, i) => { const r = String((s as { role?: string }).role ?? "").trim().toLowerCase().slice(0, 30); if (r && !first.has(r)) first.set(r, i); });
  const order = [...by.entries()].sort((a, b) => b[1].length - a[1].length || (first.get(a[0]) ?? 0) - (first.get(b[0]) ?? 0)).slice(0, ROLE_MODELS), out: string[] = [];
  const base = things.find((t) => t.role === "building"), strip = new RegExp(`\\b(${[...by.keys()].flatMap((r) => r.split(" ")).filter((w) => w.length > 2).map((w) => w.replace(/[^a-z]/g, "")).filter(Boolean).join("|") || "~"})(s|es|ies)?\\b`, "g"), gist = base ? (/as found in this place: (.+)$/.exec(base.prompt)?.[1] ?? "").toLowerCase().replace(strip, " ").replace(/\s+(,|and|an|a|with)(?=\s+(,|and|an|a|with|$))/g, " ").replace(/\s+/g, " ").replace(/[\s,]+(and|with|an|a)?\s*$/, "").trim().slice(0, 70) : "", before = new Set(bp.structures.map((s) => s.family));
  for (const [role, list] of order) { const word = role.split(" ").pop() ?? role, own = things.find((t) => t.role === "building" && new RegExp(`\\b${word.replace(/[^a-z]/g, "")}`).test(t.name));
    const t: KitThing = own ?? { id: kitSlug(`role ${role}`), role: "building", kind: list[0].kind, name: role, prompt: `a single ${role} of this place, the whole building alone, standing upright on a flat base${gist ? `, as found in this place: ${gist}` : ""}`.slice(0, 200) }; /* short on purpose: the cache key is the prompt's own words, and the role must be among them and be what tells two keys apart */
    if (!own) things.push(t); for (const s of list) { const was = s.asset as { standIn?: string; route: string; ref?: string }; s.asset = gen(t, was.standIn ?? (was.route === "library" ? was.ref : undefined)); s.family = `kit-${t.id}`; } used.add(t.id); out.push(role); }
  /* a building type no house wears any more is not made for nothing */
  const now = new Set(bp.structures.map((s) => s.family)); for (const f of before) if (!now.has(f) && /^kit-/.test(f)) used.delete(f.slice(4));
  return out; }

/* ---- the whole kit stands in the world: variants so a block is not one model repeated, plants only a model can be, street furniture along
   the streets and landmark pieces where the place has room. Data only: the engine draws what the blueprint holds. ---- */
const PLANT_WORDS: Record<string, [string, string]> = { cactus: ["cactus", "a tall branching desert cactus with small flowers"], mushroom: ["giant mushroom", "a giant mushroom with a broad cap and a thick stem"], kelp: ["kelp frond", "a tall swaying kelp plant with broad fronds"], crystal: ["crystal growth", "a cluster of tall glowing crystal shards growing from one base"], palm: ["palm tree", "a tall palm tree with a curved trunk and a full crown of fronds"], "street-trees": ["street tree", "a small trimmed street tree in a square planter"], coral: ["coral fan", "a branching coral fan on a small rock"], bamboo: ["bamboo clump", "a clump of tall bamboo stalks with leaves"] };
const sizeOfProp = (name: string) => (/billboard|pylon|obelisk|statue|monument|fountain|turbine|windmill|antenna|gate|totem|pillar/.test(name) ? 5 : /lamp|lantern|sign|banner|stall|cart|machine|vending|console|terminal|well|altar|brazier|engine/.test(name) ? 2.8 : /crate|barrel|bench|stool|pot|urn|vent|net|parcel|cabinet|drone|gear/.test(name) ? 1.2 : 1.8);
/** How far apart street furniture stands, by what kind of settlement the world script laid (metres along a street). */
export const furnitureSpacing = (settle?: string) => (settle === "grid" || settle === "terraces" ? 16 : settle === "walled" || settle === "radial" || settle === "harbour" ? 22 : 34);
export function dressWorld(bp: Blueprint, things: KitThing[], used: Set<string>, style: string): { variants: string[]; furniture: number; landmarks: number; plants: string[] } {
  const out = { variants: [] as string[], furniture: 0, landmarks: 0, plants: [] as string[] }, script = (bp.terrain.format as { script?: { settle?: { kind: string }[]; zones?: { id: string; name: string; x: number; z: number; r: number }[] } } | undefined)?.script;
  /* 1. variants: a kind of building that stands more than five times with one model gets a second of its own (taller, another roof), dealt in turn */
  const byFam = new Map<string, Blueprint["structures"]>(); for (const st of bp.structures) if (/^kit-/.test(st.family) && st.asset.route === "generate") { const l = byFam.get(st.family) ?? []; l.push(st); byFam.set(st.family, l); }
  for (const [fam, list] of byFam) { if (list.length <= 5) continue; const kind = list[0].kind, same = [...byFam.entries()].filter(([, l]) => l[0].kind === kind).length; if (same > 1) continue; const base = things.find((t) => `kit-${t.id}` === fam); if (!base) continue;
    const v: KitThing = { ...base, id: kitSlug(`${base.id}-b`), name: `${base.name} (second kind)`, prompt: `${base.prompt.replace(/\.$/, "")}, a second variant of the same kind: a different height, roofline and front, the same materials` }; things.push(v); used.add(v.id); out.variants.push(v.id);
    list.forEach((st, i) => { if (i % 2 === 1) { st.asset = gen(v, (st.asset as { standIn?: string }).standIn); st.family = `kit-${v.id}`; } }); }
  /* 2. plants only a model can be (the script marks their places kitOnly): the kit's own plant of that kind, or one written for it */
  const want = bp.terrain.surface?.plants; for (const v of bp.vegetation as (Blueprint["vegetation"][0] & { kitOnly?: boolean; model?: AssetRoute })[]) { if (!v.kitOnly || v.model || !v.spots.length) continue;
    let t = things.find((q) => q.role === "plant" && !used.has(q.id) && (!want || new RegExp(want.replace(/-.*$/, "").replace(/s$/, ""), "i").test(q.name))) ?? things.find((q) => q.role === "plant" && !used.has(q.id));
    if (!t) { const w = PLANT_WORDS[want ?? ""] ?? ["plant of this place", "a plant that grows in this place, whole, with its base"]; t = { id: kitSlug(w[0]), role: "plant", name: w[0], prompt: `${w[1]}${style ? `. ${style}` : ""}`.slice(0, 220) }; things.push(t); }
    v.model = gen(t); v.family = `kit-${t.id}`; (v as { height?: number }).height = (v as { height?: number }).height ?? (/tree|palm|mushroom|kelp|bamboo|cactus/.test(t.name) ? 7 : 2.4); used.add(t.id); out.plants.push(t.id); }
  /* 3. street furniture: the props the kit has and nothing uses yet, along the streets on alternating sides, clear of buildings and of each other */
  const free = (x: number, z: number, r: number) => !bp.structures.some((st) => st.kind !== "bridge" && Math.hypot(st.x - x, st.z - z) < st.size * 0.6 + r) && !bp.props.some((p) => Math.hypot(p.x - x, p.z - z) < r + 0.8) && Math.hypot(x - bp.spawn.x, z - bp.spawn.z) > 3;
  const spare = things.filter((t) => t.role === "prop" && !used.has(t.id)), gap = furnitureSpacing(script?.settle?.[0]?.kind), cap = 72; let k = 0;
  if (spare.length) for (const path of bp.paths) { if (out.furniture >= cap) break; let carry = gap * 0.5; for (let i = 0; i + 1 < path.points.length && out.furniture < cap; i++) { const [ax, az] = path.points[i], [bx, bz] = path.points[i + 1], L = Math.hypot(bx - ax, bz - az); if (!(L > 0.5)) continue; const dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let d = carry; d < L && out.furniture < cap; d += gap) { const side = k % 2 ? 1 : -1, off = path.width / 2 + 1.1, x = ax + dx * d - dz * off * side, z = az + dz * d + dx * off * side, t = spare[k % spare.length]; k++; if (!free(x, z, 1)) continue;
        bp.props.push({ id: `kf-${out.furniture + 1}`, kind: "prop", family: `kit-${t.id}`, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +(Math.atan2(dz * side, dx * side) + Math.PI / 2).toFixed(3), size: sizeOfProp(t.name), asset: gen(t), provenance: "expansion", note: t.name }); used.add(t.id); out.furniture++; }
      carry = (carry + Math.ceil(Math.max(0, L - carry) / gap) * gap) - L; if (!(carry >= 0)) carry = gap * 0.5; } }
  /* 4. landmark pieces: one at each named zone that has room (else a little way down the first street), large, never among the houses' walls */
  const marks = things.filter((t) => t.role === "landmark" && !used.has(t.id)), spots: [number, number][] = [...(script?.zones ?? []).map((q) => [q.x, q.z] as [number, number]), ...bp.paths.slice(0, 3).map((p) => p.points[Math.floor(p.points.length / 2)] as [number, number])];
  for (const t of marks) { let put = false; for (const [cx, cz] of spots) { for (let a = 0; a < 8 && !put; a++) { const r = a ? 9 : 0, x = cx + Math.cos(a * 0.785) * r, z = cz + Math.sin(a * 0.785) * r; if (!free(x, z, 4) || Math.hypot(x - bp.spawn.x, z - bp.spawn.z) < 10) continue;
        bp.props.push({ id: `kl-${out.landmarks + 1}`, kind: "landmark", family: `kit-${t.id}`, x: +x.toFixed(2), z: +z.toFixed(2), yaw: 0, size: 9, asset: gen(t), provenance: "expansion", note: t.name }); used.add(t.id); out.landmarks++; put = true; } if (put) break; } }
  /* 5. the land's own named marks (lm-*: the lighthouse, the pagoda, the keep) are the silhouette of the place and what the start looks at: each asks a model of its own by its name, in the kit's look. The engine's own tower or hall stands until it is made. The three nearest the start; the rest keep the engine's form. */
  const named = bp.structures.filter((q) => /^lm-/.test(q.id) && q.asset?.route === "procedural" && typeof (q as { note?: string }).note === "string" && String((q as { note?: string }).note).trim().length >= 3).sort((a, b) => Math.hypot(a.x - bp.spawn.x, a.z - bp.spawn.z) - Math.hypot(b.x - bp.spawn.x, b.z - bp.spawn.z)).slice(0, NAMED_MARKS);
  for (const q of named) { const name = String((q as { note?: string }).note).trim().replace(/^the\s+/i, "").replace(/[\u2013\u2014]/g, ",").slice(0, 40), was = (q.asset as { builder?: string }).builder; q.asset = { route: "generate", prompt: `a single ${name}: the landmark of the place, one building alone, whole${style ? `, ${style}` : ""}`.slice(0, 240), provider: "trellis", status: "planned", ...(was ? { standIn: was } : {}) } as AssetRoute; out.landmarks++; }
  return out; }
/** How many of the land's named marks get a model of their own in a first kit. */
export const NAMED_MARKS = 3;
/** How much of a kit comes from the shared library (0 to 1): small, or the world is not its own. */
export const libraryShare = (kit: KitPlan, look?: string) => kit.things.filter((t) => t.library || libraryFit(t.name, look)).length / Math.max(1, kit.things.length);

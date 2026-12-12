/**
 * The Visual Intelligence Engine, end to end on the server: references in, a Visual World DNA, a blueprint, an asset manifest, a cost
 * estimate and the files of a playable project out. Refinement (compare.ts) takes captures of the running world and writes the next
 * blueprint version. The browser does the 3D (kit.blueprintWorld); the server never renders.
 */
import { kitUses } from "@/lib/kits/uses";
import { styleFromDesign, pickStyle, applyStyle, lockWithStyle } from "./style";
import { applyFrame } from "./framing";
import { scriptFromWords, withScript } from "./worldscript-plan";
import type { WorldScript } from "./worldscript";
import { titleOf } from "@/lib/title";
import type { ModelCall } from "@/lib/anthropic";
import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";
import { analyzeText, analyzeImage, mergeAnalyses, sha, type ImageIn } from "./analyze";
import { assetPrompt, lockFrom } from "./style-lock";
import { blueprintFrom, estimate, manifestOf, type Blueprint, type Intent } from "./blueprint";
import { VISUAL_DNA_VERSION, type QualityTier, type Reference, type StyleLock, type VisualAnalysis, type VisualWorldDNA } from "./schema";
import { ensureNeeds, type Need } from "./place-needs";

export const BLUEPRINT_PATH = "world/blueprint.json", GAME_PATH = "assets/js/game.js";
const MAX_REFS = 6, MAX_BYTES = 4 * 1024 * 1024;

/** Checks the references before anything is spent: count, type, size. Returns an error or null. */
export function checkReferences(imgs: ImageIn[]): string | null {
  if (!imgs.length) return "Upload at least one image."; if (imgs.length > MAX_REFS) return `At most ${MAX_REFS} references at once.`;
  for (const i of imgs) { if (!["image/png", "image/jpeg", "image/webp"].includes(i.mime)) return "Images must be PNG, JPEG or WebP. Video, GIF and 3D files are not supported yet."; const b = Math.floor((i.base64.length * 3) / 4); if (b > MAX_BYTES) return "Each image must be under 4 MB."; if (b < 200) return "That image is empty."; }
  if (imgs.length > 1 && !imgs.some((i) => (i.role ?? "world") === "world")) return "With several references, mark one as the world style.";
  return null;
}

export interface VisualPlan { dna: VisualWorldDNA; blueprint: Blueprint; manifest: ReturnType<typeof manifestOf>; estimate: ReturnType<typeof estimate>; analyses: Record<string, VisualAnalysis> }

/** Reads the references and plans the world. Spends one vision call per reference (metered into sink); nothing is generated yet. */
export async function planWorld(imgs: ImageIn[], intent: Intent, o: { sink: ModelCall[]; signal?: AbortSignal; now?: () => string; analyze?: typeof analyzeImage; usdOf?: (c: ModelCall[]) => number | null }): Promise<VisualPlan> {
  const err = checkReferences(imgs); if (err) throw new Error(err); const now = o.now ?? (() => new Date().toISOString());
  const refs: Reference[] = imgs.map((i, k) => ({ id: `ref${k + 1}`, role: i.role ?? "world", name: (i.name || `reference ${k + 1}`).slice(0, 120), mime: i.mime, bytes: Math.floor((i.base64.length * 3) / 4), sha256: sha(i.base64), uploadedAt: now(), source: i.source ?? "upload", rights: i.rights ?? "unknown" }));
  const analyses: Record<string, VisualAnalysis> = {}; for (const [k, i] of imgs.entries()) analyses[refs[k].id] = await (o.analyze ?? analyzeImage)(i, { sink: o.sink, signal: o.signal, note: intent.prompt });
  const { merged, conflicts } = mergeAnalyses(refs.map((r) => ({ role: r.role, a: analyses[r.id] })));
  const lock = lockFrom(merged, { prompt: intent.prompt }), blueprint = blueprintFrom(merged, lock, intent), analysisUsd = o.usdOf ? o.usdOf(o.sink) ?? undefined : undefined, est = estimate(blueprint, intent.tier, { analysisUsd });
  const dna: VisualWorldDNA = { version: VISUAL_DNA_VERSION, references: refs, analyses, merged, conflicts, lock, tier: intent.tier, blueprints: [{ n: 1, at: now(), reason: "first plan from the references", score: null }], cost: { estimateUsd: est.directUsd, spentUsd: analysisUsd ?? 0, priceCredits: est.credits } };
  return { dna, blueprint, manifest: manifestOf(blueprint), estimate: est, analyses };
}

/** The files of a playable project for a blueprint. The blueprint is both a readable file and inlined in the game, so the preview needs no fetch. */
/** A world from words alone: the same plan as from a picture, with the analysis imagined from the prompt. */
const hashWords = (w: string) => { let h = 2166136261; for (let i = 0; i < w.length; i++) { h ^= w.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 1000003; };
/** A blueprint planned on a world script: the script is the land, and the buildings, paths, plants and things are laid out by it. An inside script (rooms) plans an inside world. */
export function planWithScript(a: VisualAnalysis, lock: ReturnType<typeof lockFrom>, intent: Intent, script: WorldScript): Blueprint {
  const inside = !!script.rooms?.length, a2 = inside ? ({ ...a, environment: { ...a.environment, terrain: "interior" } } as VisualAnalysis) : a.environment.terrain === "interior" ? ({ ...a, environment: { ...a.environment, terrain: "hills" } } as VisualAnalysis) : a;
  return withScript(blueprintFrom(a2, lock, { ...intent, script, sizeM: script.size }), script);
}
/** LIVE-BUILD: a land the design laid (intent.script, the space built from the GDD) keeps its own shape: the frame read from the player's words
    sets the drift and the horizon, never the land. Live, the words frame turned a design's floating cloud islands back onto the ground
    (void off, edges softened to 2.2 times their rise): pink rolling plateaus read as a candy land. */
function keepDesignedLand<T extends Blueprint>(framed: T, before: Blueprint, designed: boolean): T {
  if (!designed) return framed;
  const out = framed as T & { water?: unknown };
  const fmt = (before.terrain as { format?: unknown }).format; if (fmt) (out.terrain as { format?: unknown }).format = JSON.parse(JSON.stringify(fmt)); /* the land's shape only: the style's colours stay */
  (out as { water?: unknown }).water = before.water ? JSON.parse(JSON.stringify(before.water)) : before.water;
  return out;
}
export async function planWorldFromText(prompt: string, intent: Intent, o: { sink: ModelCall[]; signal?: AbortSignal; now?: () => string; analyze?: typeof analyzeText; usdOf?: (c: ModelCall[]) => number | null; env?: Record<string, string | undefined>; /** the world scripts of the creator's earlier worlds (blueprint.terrain.format.script): the new world is not laid as the same map */ earlier?: WorldScript[]; /** G2b: the places the world's game needs (written before the land): held by a place of that sort, or added as a named zone */ needs?: Need[]; scriptCall?: Parameters<typeof scriptFromWords>[1] extends infer O ? (O extends { call?: infer C } ? C : never) : never }): Promise<VisualPlan> {
  const now = o.now ?? (() => new Date().toISOString()), a = await (o.analyze ?? analyzeText)(prompt, { sink: o.sink, signal: o.signal });
  /* the land is written as a world script (by the planner model, or composed by the rules): PROMIS_WORLD_SCRIPT=off keeps the old forms */
  const scripted = (o.env ?? process.env).PROMIS_WORLD_SCRIPT !== "off" && !intent.script ? await scriptFromWords(prompt, { seed: intent.seed ?? hashWords(prompt), sizeM: intent.sizeM, avoid: o.earlier, sink: o.sink as unknown[], env: o.env, call: o.scriptCall }).catch(() => null) : null, script = intent.script ?? (scripted?.script && o.needs?.length ? ensureNeeds(scripted.script, o.needs).script : scripted?.script);
  const styleOff = (o.env ?? process.env).PROMIS_STYLE === "off", styleId = intent.designed ? styleFromDesign(intent.renderer, intent.styleWords ?? "") : pickStyle(intent.styleWords || prompt) /* DETEMPLATE */, lock = styleOff ? lockFrom(a, { prompt: intent.designed ? (intent.styleWords ?? "") : prompt, ...(intent.designed && intent.renderer ? { renderer: intent.renderer } : {}) }) : lockWithStyle(lockFrom(a, { prompt: intent.designed ? (intent.styleWords ?? "") : prompt, ...(intent.designed && intent.renderer ? { renderer: intent.renderer } : {}) }), styleId), blueprint0 = script ? planWithScript(a, lock, intent, script) : blueprintFrom(a, lock, intent), blueprint = styleOff ? blueprint0 : ((st) => keepDesignedLand(applyFrame(st, intent.designed ? (intent.styleWords ?? "") : prompt, intent.designed ? { framing: intent.framing } : {}), st, !!intent.script))(applyStyle(blueprint0, styleId, intent.designed ? (intent.styleWords ?? "") : prompt, { keepPlants: !!intent.script, ...(intent.designed ? { design: { palette: intent.palette } } : {}) })) /* DETEMPLATE: a designed world is framed by its design's framing, not by keywords in the player's sentence */ /* front S: the world drawn in a style of its own, meeting the horizon its own way */, analysisUsd = o.usdOf ? o.usdOf(o.sink) ?? undefined : undefined, est = estimate(blueprint, intent.tier, { analysisUsd });
  const dna: VisualWorldDNA = { version: VISUAL_DNA_VERSION, references: [], analyses: { words: a }, merged: a, conflicts: [], lock, tier: intent.tier, blueprints: [{ n: 1, at: now(), reason: "first plan from the creator's words", score: null }], cost: { estimateUsd: est.directUsd, spentUsd: analysisUsd ?? 0, priceCredits: est.credits } };
  return { dna, blueprint, manifest: manifestOf(blueprint), estimate: est, analyses: { words: a } };
}

/** Gives every model a blueprint asks to be made its file (assets/3d/<id>.glb) in place, as worldFiles writes them, so live changes carry it. */
export function assignRefs(bp: Blueprint): Blueprint { for (const g of generationsOf(bp)) for (const a of g.uses) a.ref = `assets/3d/${g.id}.glb`; return bp; }
export function worldFiles(bp: Blueprint, title: string, lock?: StyleLock): Record<string, string> {
  const safe = titleOf(title); /* one line: a name with a line break in it would break the comment it is written in */
  /* assets to be generated go into the game's own model list (PROMIS_3D), which the Models step makes and prices like every game's;
     until a model is made, the engine shows its placeholder in the lock's palette */
  bp = JSON.parse(JSON.stringify(bp)); const gen: { id: string; kind: string; subject: string; hero?: boolean }[] = [];
  for (const g of generationsOf(bp)) { for (const a of g.uses) a.ref = `assets/3d/${g.id}.glb`; gen.push({ id: g.id, kind: g.kind3d, subject: lock ? assetPrompt(lock, g.kind, g.prompt).slice(0, 290) : g.prompt }); }

  const P3 = gen.length && lock ? `/* PROMIS_3D ${JSON.stringify({ style: { world: lock.rules[0].slice(0, 200), palette: Object.values(lock.palette).slice(0, 8).join(" "), materials: (lock.rules.find((r) => r.startsWith("Materials")) || "").slice(0, 200), shapes: (lock.rules.find((r) => r.startsWith("Shapes")) || "").slice(0, 200), light: (lock.rules.find((r) => r.startsWith("Light")) || "").slice(0, 200) }, models: gen }).replace(/\*\//g, "* /")} */\n` : ""; /* nothing in it may close the comment early */
  return {
    "index.html": `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><title>${safe}</title><style>html,body{margin:0;height:100%;background:linear-gradient(180deg,#1c2431 0%,#33445a 46%,#56677a 54%,#2b3427 55%,#161b14 100%);overflow:hidden}#game{position:fixed;inset:0}</style></head><body><div id="game"></div><script type="module" src="./${GAME_PATH}"></script></body></html>`,
    [GAME_PATH]: `// ${safe}: a world built by the Promis Visual Intelligence Engine from a reference image. The blueprint below is the world:\n// edit it (or world/blueprint.json and ask Promis to apply it) to move, replace or add anything.\n${P3}import { kit } from "./promis-game.js";\nconst BLUEPRINT = ${JSON.stringify(bp)};\nawait kit.blueprintWorld(BLUEPRINT);\n`,
    [BLUEPRINT_PATH]: JSON.stringify(bp, null, 1),
    [ENGINE_PATH]: ENGINE_RUNTIME,
  };
}

/** Reads the blueprint back out of a project's files (the json file wins; the inlined copy is the fallback). */
/** The same world with another hero (a Promis character or one of the project's own): the blueprint is changed where the game reads it. */
export function withHero(files: Record<string, string>, ref: string, height = 1.8): Record<string, string> | null {
  const bp = blueprintOf(files); if (!bp) return null; bp.hero = { ...bp.hero, asset: { route: "library", ref }, height }; const json = JSON.stringify(bp), out = { ...files };
  if (out[BLUEPRINT_PATH]) out[BLUEPRINT_PATH] = json; if (out[GAME_PATH] && /const BLUEPRINT = (\{[\s\S]*?\});\n/.test(out[GAME_PATH])) out[GAME_PATH] = out[GAME_PATH].replace(/const BLUEPRINT = (\{[\s\S]*?\});\n/, () => `const BLUEPRINT = ${json};\n`);
  return out;
}
/** A world's game file made before names were kept on one line: its opening comment may have spilled onto code lines (a name with a
 *  line break), so the game cannot start. The opening is rewritten as one clean comment; nothing after it changes. */
export function repairWorldHeader(src: string): string {
  if (!src.startsWith("// ") || !src.includes("const BLUEPRINT = ")) return src; const at = src.search(/^(?:\/\* PROMIS_3D |import \{ kit \})/m); if (at <= 0) return src;
  const head = src.slice(0, at); if (head.split("\n").filter(Boolean).every((l) => l.startsWith("//"))) return src;
  return `// ${titleOf(head.slice(3))}: a world built by the Promis Visual Intelligence Engine.\n` + src.slice(at);
}
export function blueprintOf(files: Record<string, string>): Blueprint | null {
  for (const src of [files[BLUEPRINT_PATH], /const BLUEPRINT = (\{[\s\S]*?\});\n/.exec(files[GAME_PATH] || "")?.[1]]) { if (!src) continue; try { const b = JSON.parse(src); if (b && b.version === 1 && Array.isArray(b.structures)) return b as Blueprint; } catch { /* next */ } }
  return null;
}

export const tierOf = (v: unknown): QualityTier => (v === "budget" || v === "premium" || v === "ultra" ? v : "standard");

export interface Generation { id: string; prompt: string; kind: string; kind3d: "building" | "prop" | "character" | "creature" | "vehicle" | "nature"; provider: string; height: number; hero: boolean; uses: { ref?: string }[] }
/** Every distinct model a blueprint asks to be made, once each, with every place that uses it. */
export function generationsOf(bp: Blueprint): Generation[] {
  const map = new Map<string, Generation>(), fam = (id: string) => bp.families?.find((f) => f.id === id);
  const take = (a: { route: string; prompt?: string; provider?: string; ref?: string }, family: string, kind: string, height: number, hero = false) => { if (a.route !== "generate" || !a.prompt) return; const key = a.prompt; let g = map.get(key);
    if (!g) { const f = fam(family), k = hero ? "character" : f?.kind ?? kind, kind3d = (k === "building" || ["house", "hall", "tower", "shrine", "gate", "stall", "bridge", "warehouse"].includes(k) ? "building" : k === "character" ? "character" : k === "creature" ? "creature" : k === "vehicle" ? "vehicle" : k === "vegetation" ? "nature" : "prop") as Generation["kind3d"];
      const v = (a as { v?: number }).v; /* a figure remade (a better hero) is a new model under a new name, never the old one again */ g = { id: "w-" + (hero ? "hero" : (family || kind).replace(/^f-/, "").replace(/[^a-z0-9-]/g, "").slice(0, 30)) + (v && v > 1 ? `-v${v}` : ""), prompt: a.prompt, kind: f?.name ?? kind, kind3d, provider: a.provider || "trellis", height, hero, uses: [] }; if ([...map.values()].some((x) => x.id === g!.id)) g.id += "-" + map.size; map.set(key, g); }
    g.uses.push(a); };
  for (const s of bp.structures) take(s.asset, s.family, s.kind, s.size); for (const p of bp.props) take(p.asset, p.family, p.kind, p.size ?? 1.6); for (const v of bp.vegetation) if (v.model) take(v.model, v.family, "vegetation", v.height ?? 8); /* what the world assistant added that needs its own look: people, foes, vehicles, pickups */ { const L = bp.life; for (const n of L?.npcs ?? []) if (n.asset) take(n.asset, `npc-${n.id}`, "character", 1.8); for (const f of L?.foes ?? []) if (f.asset) take(f.asset, `foe-${f.id}`, "creature", f.height ?? 1.6); for (const v of L?.vehicles ?? []) if (v.asset) take(v.asset, `vehicle-${v.kind}`, "vehicle", v.kind === "boat" ? 5 : v.kind === "bike" ? 1.4 : 2); for (const p of L?.pickups ?? []) if (p.asset) take(p.asset, `pickup-${p.id}`, "prop", 0.8); /* what the rules of play set down and ask a model for (front G: director.ts withThingArt): one model for all things of one kind */ for (const t of ((L as { rules?: { script?: { things?: { kind?: string; asset?: { route: string; prompt?: string }; height?: number }[] } } } | undefined)?.rules?.script?.things ?? [])) if (t.asset && typeof t.asset === "object" && t.asset.route === "generate" && t.asset.prompt) take(t.asset, `thing-${String(t.asset.prompt).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 22)}`, "prop", Number(t.height) || (t.kind === "pickup" ? 0.8 : 1.6)); for (const r of L?.rides ?? []) if (r.asset) take(r.asset, `ride-${r.kind}`, r.kind === "horse" || r.kind === "dragon" ? "creature" : "vehicle", r.kind === "dragon" ? 4 : r.kind === "horse" ? 1.8 : r.kind === "plane" ? 3 : 1.2); } take(bp.hero.asset, "hero", "character", bp.hero.height, true);
  /* front LOOK2: a game kit's own cast (its heroes, foes, animals, key things), made in the world's style; the kind decides the maker */
  for (const c of ((bp as unknown as { kitCast?: { id: string; kind3d: string; height: number; asset: { route: string; prompt?: string; provider?: string; ref?: string } }[] }).kitCast ?? [])) take(c.asset, `kit-${c.id}`, c.kind3d, c.height);
  /* the people who live here (not the hero): made so the village has its own villagers in any look but anime and toon */
  for (const f of bp.families ?? []) if (f.kind === "character" && f.asset !== bp.hero.asset && f.asset.route === "generate" && f.asset.prompt !== (bp.hero.asset as { prompt?: string }).prompt) take(f.asset, f.id, "character", 1.8);
  /* the first play's thing to gather and its foe, named by the place so a later place never remakes an earlier one's */
  if (bp.play) { const place = bp.paint?.place ?? bp.place ?? 1, pl = place > 1 ? `-p${place}` : ""; /* a world from the library counts its places itself */ take(bp.play.collect.asset, `play-collect${pl}`, "prop", bp.play.collect.height); const kitId = (bp as { kit?: string }).kit; /* LF4: a kit never pays for what it never uses (a kart world has no sword) */ if (kitUses(kitId, "foe")) take(bp.play.foe.asset, `play-foe${pl}`, "creature", bp.play.foe.height); if (bp.play.weapon && kitUses(kitId, "weapon")) take(bp.play.weapon.asset, "play-weapon", "prop", bp.play.weapon.height); }
  /* a painted world has its land, plants and buildings in its painting: only the people in it, and the first play's things, are made as models */
  return bp.paint && bp.paint.mode !== "horizon" ? [...map.values()].filter((g) => g.kind3d === "character" || g.kind3d === "creature" || g.id.startsWith("w-play-")) : [...map.values()];
}

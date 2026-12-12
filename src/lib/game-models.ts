import crypto from "node:crypto";
import { store } from "./store";
import { referencePrompt, type Kind, type Style3D } from "./promis3d-style";
import { upright } from "./promis3d-upright";
import { inspectGlb } from "./promis3d";
import { rig, rerig } from "../../scripts/rig-figure.mjs";
import { trimFigure, trimmed, markTrimmed } from "../../scripts/trim-figure.mjs";
import { motionOn, startMotion, stepMotion, bipedFigure, isBusy, MOTION_USD } from "./creation/tripo-motion";
import { normalize } from "../../scripts/norm-glb.mjs";
import { simplify, simplified, BUDGET } from "../../scripts/simplify-glb.mjs";
import { shrinkTextures } from "../../scripts/shrink-textures.mjs";
import { falPoll, urlOf, startModel as startModel3d, startModelFromWords, pollModel, startFigure, figurePicturePrompt } from "./creation/fal3d";
import { viaViews } from "./assets/views";
import { PROVIDER_COST } from "./visual/blueprint";
import { matchAsset, LIB_HOST, type LibItem } from "./assets/library";

/**
 * A game's own models. The builder lists them inside assets/js/game.js, in one comment:
 *   /* PROMIS_3D {"style":{...},"models":[{"id":"hero","kind":"character","subject":"..."}]} *\/
 * and refers to each as "assets/3d/<id>.glb". This file reads that list, makes each model (a drawn reference, then a 3D model from it,
 * stood up straight, and given a skeleton if it is a figure) and keeps it with the project. Nothing here runs unless someone asks for it.
 */
/** No limit a creator would meet: each model is paid for. 200 only guards against a runaway list. */
export const MAX_MODELS = 200;
/** Adds new models to the PROMIS_3D list (ids made unique, bad entries dropped), rewriting only the list. Returns what was added. */
export function addModels(gameJs: string, asked: unknown[]): { code: string; added: { id: string; kind: string; subject: string }[] } {
  const m = /\/\*\s*PROMIS_3D\s*(\{[\s\S]*?\})\s*\*\//.exec(gameJs); if (!m) return { code: gameJs, added: [] };
  let raw: { models?: Record<string, unknown>[] }; try { raw = JSON.parse(m[1]); } catch { return { code: gameJs, added: [] }; }
  const list = Array.isArray(raw.models) ? raw.models : [], ids = new Set(list.map((x) => String(x?.id ?? ""))), added: { id: string; kind: string; subject: string }[] = [];
  for (const x of asked) { const o = (x ?? {}) as Record<string, unknown>; let id = clean(o.id, 36).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, ""); const kind = KIND.find((k) => k === o.kind), subject = clean(o.subject, 300);
    if (!id || !kind || subject.length < 8 || list.length + added.length >= MAX_MODELS) continue; let n = 2; const b = id; while (ids.has(id)) id = `${b}-${n++}`; ids.add(id); added.push({ id, kind, subject }); }
  if (!added.length) return { code: gameJs, added };
  raw.models = [...list, ...added];
  return { code: gameJs.slice(0, m.index) + `/* PROMIS_3D ${JSON.stringify(raw)} */` + gameJs.slice(m.index + m[0].length), added };
}
/** The standard for a game's FIRST build: never fewer than 12 of its own models, never more than 18. Later changes may add as many as the creator wants (up to MAX_MODELS). */
export const FIRST_MIN = 12, FIRST_MAX = 18;
/** Keeps the first build's list to FIRST_MAX models (the hero always kept), rewriting only the list inside the PROMIS_3D comment. */
export function capManifest(gameJs: string, max = FIRST_MAX): string {
  const m = /\/\*\s*PROMIS_3D\s*(\{[\s\S]*?\})\s*\*\//.exec(gameJs); if (!m) return gameJs;
  let raw: { models?: Record<string, unknown>[] }; try { raw = JSON.parse(m[1]); } catch { return gameJs; }
  if (!Array.isArray(raw.models) || raw.models.length <= max) return gameJs;
  const hero = raw.models.find((x) => x && x.hero === true), rest = raw.models.filter((x) => x !== hero);
  raw.models = hero ? [hero, ...rest.slice(0, max - 1)] : rest.slice(0, max);
  return gameJs.slice(0, m.index) + `/* PROMIS_3D ${JSON.stringify(raw)} */` + gameJs.slice(m.index + m[0].length);
}
export type Rig = "biped" | "wing" | "blob" | "crawler" | "none";
export interface ModelSpec { id: string; kind: Kind | "vehicle" | "weapon"; subject: string; rig: Rig; hero?: boolean }
export interface Manifest { style: Style3D; models: ModelSpec[] }
export interface ModelState { state: "waiting" | "building" | "done" | "failed"; hash: string; job?: string; tries?: number; error?: string; bytes?: number; triangles?: number; rigged?: boolean; at?: string }
export interface ModelsStatus { models: Record<string, ModelState>; paid: string[]; spentUsd: number; updatedAt: string }

const KIND = ["building", "nature", "prop", "character", "creature", "vehicle", "weapon"] as const, RIGS = ["biped", "wing", "blob", "crawler", "none"] as const;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
/** How heavy each kind may be. A figure is seen close, a tree is seen in dozens. */
export const BUDGETS: Record<ModelSpec["kind"], { triangles: number; texture: 512 | 1024; draw: Kind }> = {
  character: { triangles: 16000, texture: 1024, draw: "character" }, creature: { triangles: 14000, texture: 1024, draw: "creature" }, building: { triangles: 16000, texture: 1024, draw: "building" },
  vehicle: { triangles: 12000, texture: 1024, draw: "prop" }, weapon: { triangles: 5000, texture: 512, draw: "prop" }, prop: { triangles: 6000, texture: 512, draw: "prop" }, nature: { triangles: 5000, texture: 512, draw: "nature" },
};
export const specHash = (style: Style3D, m: ModelSpec) => crypto.createHash("sha256").update(JSON.stringify([style.world, style.palette, style.materials, style.shapes, style.light, m.kind, m.subject, m.rig, ...(m.hero ? ["hero"] : [])])).digest("hex").slice(0, 16);

/** Reads the list out of the game's code. Returns null when the game asks for no models of its own; never trusts a field. */
export function readManifest(gameJs: string | undefined | null): Manifest | null {
  const m = /\/\*\s*PROMIS_3D\s*(\{[\s\S]*?\})\s*\*\//.exec(gameJs ?? ""); if (!m) return null;
  let raw: { style?: Record<string, unknown>; models?: unknown[] }; try { raw = JSON.parse(m[1]); } catch { return null; }
  const s = raw.style ?? {}, style: Style3D = { id: "game", name: clean(s.name, 40) || "This game", world: clean(s.world, 300), palette: clean(s.palette, 240), materials: clean(s.materials, 240), shapes: clean(s.shapes, 240), light: clean(s.light, 200) };
  if (style.world.length < 10) return null;
  style.palette ||= "a small set of strong, friendly colours"; style.materials ||= "flat hand-painted colour on simple low-poly forms"; style.shapes ||= "chunky readable low-poly forms with thick silhouettes"; style.light ||= "lamps and crystals glow in one clear colour each";
  const seen = new Set<string>(), models: ModelSpec[] = [];
  for (const x of Array.isArray(raw.models) ? raw.models : []) { const o = (x ?? {}) as Record<string, unknown>, id = clean(o.id, 40).toLowerCase(), kind = KIND.find((k) => k === o.kind), subject = clean(o.subject, 300);
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || seen.has(id) || !kind || subject.length < 8) continue; seen.add(id);
    const asked = RIGS.find((r) => r === o.rig), rg: Rig = kind === "character" ? (asked && asked !== "none" ? asked : "biped") : kind === "creature" ? asked ?? "biped" : "none";
    models.push({ id, kind, subject, rig: rg, ...(o.hero === true && kind === "character" && !models.some((q) => q.hero) ? { hero: true } : {}) }); if (models.length >= MAX_MODELS) break; }
  if (!models.some((q) => q.hero)) { const h = models.find((q) => q.kind === "character" && /^(hero|player)\b/.test(q.id)); if (h) h.hero = true; } /* the one the game is played as */
  return models.length ? { style, models } : null;
}

export const modelFileKey = (project: string, id: string) => fileKey(project, id);
const fileKey = (project: string, id: string) => `assets3d/project/${project.replace(/[^a-zA-Z0-9_-]/g, "_")}/${id}.json`, statusKey = (project: string) => `assets3d/project/${project.replace(/[^a-zA-Z0-9_-]/g, "_")}/_status.json`;
export async function readModelFile(project: string, name: string): Promise<Buffer | null> {
  const id = /^([a-z0-9][a-z0-9-]{0,39})\.glb$/.exec(name)?.[1]; if (!id) return null;
  const d = await store.getDoc<{ base64: string; hash?: string; at?: string }>(fileKey(project, id)); if (!d?.base64) return null; const buf = Buffer.from(d.base64, "base64");
  /* POLISH-C: a packed model (meshopt-encoded buffers: a kit's figure, or the PROMIS_MESH_PACK path) is served as stored: the mending below reads raw buffers */
  try { if (/EXT_meshopt_compression/.test(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"))) return buf; } catch { /* read on */ }
  /* a figure made before the rigger last improved is rigged again once, for free, and kept: old games move as well as new ones */
  let out: Buffer = buf, changed = false;
  try { const up = rerig(out); if (up) { out = up as Buffer; changed = true; } } catch { /* the old figure still works */ }
  /* a figure made before bases and loose effect pieces were cut away loses them once, for free (a hero on a round base with swirls round it) */
  try { if (/"skins"/.test(out.subarray(20, 20 + out.readUInt32LE(12)).toString("utf8")) && !trimmed(out)) { const t = trimFigure(out); out = t ? (t.glb as Buffer) : (markTrimmed(out) as Buffer); changed = true; } } catch { /* the figure as it was still works */ }
  /* a model made before models were thinned is thinned once to its budget and kept: old games draw as light as new ones */
  try { if (!simplified(out)) { const thin = await simplify(out, /"skins"/.test(out.subarray(20, 20 + out.readUInt32LE(12)).toString("utf8")) ? BUDGET.character : BUDGET.other); if (thin) { out = thin as Buffer; changed = true; } } } catch { /* the model as it was still works */ }
  if (changed) await store.putDoc(fileKey(project, id), { ...d, base64: out.toString("base64"), bytes: out.length });
  return out;
}
export async function readStatus(project: string): Promise<ModelsStatus> { return (await store.getDoc<ModelsStatus>(statusKey(project))) ?? { models: {}, paid: [], spentUsd: 0, updatedAt: "" }; }
/** What is still to make: a model that was never made, failed, or whose description has changed since. */
export function pending(man: Manifest, st: ModelsStatus): ModelSpec[] { return man.models.filter((m) => { const s = st.models[m.id]; return !s || s.hash !== specHash(man.style, m) || s.state !== "done"; }); }
export const progress = (man: Manifest, st: ModelsStatus) => { const left = pending(man, st); return { total: man.models.length, done: man.models.length - left.length, failed: left.filter((m) => st.models[m.id]?.state === "failed" && st.models[m.id]?.hash === specHash(man.style, m)).map((m) => ({ id: m.id, error: st.models[m.id]?.error ?? "" })), unpaid: left.filter((m) => !st.paid.includes(specHash(man.style, m))).length }; };

/* Every game model is made by fal: drawn by nano-banana in the game's style, then turned into 3D by TRELLIS (props, buildings, weapons,
   vehicles) or Hunyuan3D (people and creatures; the hero with 120k faces). Tripo makes the hero when PROMIS_TRIPO_GAMES is "on".
   The first engine's makers (OpenAI drawing plus Stable Fast 3D / TripoSR on RunPod) are retired: their models were too poor. */
export const modelsConnected = (env: Record<string, string | undefined> = process.env) => { const missing = ["FAL_KEY"].filter((k) => !env[k]); return { ok: !missing.length, missing }; };
type Made = { ok: true; glb: Buffer; usd: number; triangles: number; rigged: boolean } | { ok: false; error: string };
/** Tripo prices from its own pricing pages (developers.tripo3d.ai, read 2026-11-22), 1 credit = 0.01 USD: v3.1 30 credits, P2 110. A key
    alone does not turn it on for creators' games: PROMIS_TRIPO_GAMES must say "on" as well, and then it makes the hero only. */
const TRIPO_MODEL = "v3.1-20260211";
export const tripoOn = (env: Record<string, string | undefined> = process.env) => !!env.TRIPO_API_KEY && env.PROMIS_TRIPO_GAMES === "on";
export const tripoUsd = (env: Record<string, string | undefined> = process.env) => ((env.PROMIS_TRIPO_MODEL || TRIPO_MODEL).startsWith("P") ? 1.1 : 0.3);
const subjectOf = (m: ModelSpec) => (m.kind === "weapon" || m.kind === "vehicle" ? `${m.subject}, seen from the side` : m.kind === "character" ? `${m.subject}, standing in a relaxed A-pose with the arms held away from the body, empty hands` : m.subject);
type Env = Record<string, string | undefined>;
const figure = (m: ModelSpec) => m.kind === "character" || m.kind === "creature";
/** Which fal maker makes a model: a figure by Hunyuan3D, anything else by TRELLIS; a second try of a thing by Hunyuan3D; the hero by Tripo when on. */
export const makerFor = (m: ModelSpec, tries = 1, env: Env = process.env) => (m.hero && tripoOn(env) ? "tripoV31" : figure(m) || tries > 1 ? "hunyuan3d" : "trellis");
const makerUsd = (p: string, env: Env) => PROVIDER_COST.picture + (p === "tripoV31" ? tripoUsd(env) : p === "hunyuan3d" ? PROVIDER_COST.hunyuan3d : p === "trellis2" ? PROVIDER_COST.trellis2 : PROVIDER_COST.trellis);
/** Step one: ask fal to draw the thing in the game's style. The job string carries what comes next. */
export async function startModel(style: Style3D, m: ModelSpec, o: { env?: Env; fetcher?: typeof fetch; tries?: number } = {}): Promise<{ ok: true; job: string } | { ok: false; error: string }> {
  const env = o.env ?? process.env, f = o.fetcher ?? fetch, b = BUDGETS[m.kind];
  /* Tripo makes it from words: no picture is drawn first (Promis does not use fal) */
  try { const words = referencePrompt(subjectOf(m), b.draw, style), s3 = await viaViews({ id: m.hero ? "w-hero" : `w-${m.kind}`, kind3d: m.kind === "creature" ? "creature" : figure(m) ? "character" : "prop", hero: m.hero, provider: "tripoV31", prompt: subjectOf(m) }, `${style.name}: ${style.shapes}; ${style.materials}; colours ${style.palette}`, words, env as Record<string, string | undefined>, f, async () => (figure(m) ? await startFigure({ provider: "tripoV31", hero: m.hero }, figurePicturePrompt(subjectOf(m), `${style.name}: ${style.shapes}; ${style.materials}; colours ${style.palette}`, m.kind === "creature"), words, env, f, { creature: m.kind === "creature" }) : await startModelFromWords({ provider: "tripoV31", hero: m.hero }, words, env, f))); /* four views first, the same way the world's own models are made (src/lib/assets/views.ts); the old way when they are not to be had */ return { ok: true, job: `gm|make|${s3.provider}|${s3.job}` }; } /* a figure is drawn first and made from the picture: a real face, real legs */
  catch (e) { return { ok: false, error: `This model could not be started (${(e as Error).message.slice(0, 80)}).` }; }
}
/** A model as it came from the maker, made ready for the game: stood up, thinned, pictures shrunk and (unless forTripo, which only stands
    a figure up for Tripo to rig) rigged by the in-house rigger. */
async function prep(raw: Buffer, m: ModelSpec, maker: string, forTripo: boolean): Promise<{ ok: true; glb: Buffer; triangles: number; rigged: boolean } | { ok: false; error: string }> {
  let glb: Buffer = (normalize(raw, { turn: maker.startsWith("tripo") ? 3 : 0 }) as Buffer | null) ?? raw; /* Tripo's models face +x; fal's face +z */
  glb = ((await simplify(glb, m.hero ? BUDGET.hero : BUDGET[m.kind as keyof typeof BUDGET] ?? BUDGET.other).catch(() => null)) ?? glb) as Buffer;
  glb = ((await shrinkTextures(glb, m.hero || m.kind === "character" || m.kind === "creature" ? 2048 : 1024).catch(() => null)) ?? glb) as Buffer; /* CHAR-Q */ let rigged = false;
  try { if (m.rig === "none" || forTripo) glb = upright(glb).glb; else { glb = Buffer.from(rig(glb, m.rig).glb); rigged = true; } } catch { /* a model that cannot be rigged is still a model: it stands still */ }
  if (m.kind === "vehicle") { const L = normalize(glb, { lengthwise: true }); if (L) glb = Buffer.from(L); }
  const rep = inspectGlb(glb); if (!rep.valid) return { ok: false, error: "The maker returned a file that is not a model." };
  return { ok: true, glb, triangles: rep.triangles, rigged };
}
/** Step two and on: the drawing done starts the 3D job; the 3D job done is prepared for the game (thinned, pictures shrunk, stood up, rigged). */
export async function checkModel(job: string, m: ModelSpec, o: { env?: Env; fetcher?: typeof fetch } = {}): Promise<Made | { ok: "wait"; job?: string }> {
  const env = o.env ?? process.env, f = o.fetcher ?? fetch; if (!job.startsWith("gm|")) return { ok: false, error: "This model was started by a retired maker and is made again." };
  const [, stage, maker, ...rest] = job.split("|"), inner = rest.join("|");
  try {
    if (stage === "draw") return { ok: false, error: "This model was begun with a picture from fal, which Promis no longer uses: it is made again by Tripo." };
    if (stage === "draw-old") { const p = await falPoll(inner, env, f); if (!p.done) return { ok: "wait" }; const url = urlOf(p.result); if (!url) return { ok: false, error: "No picture came back for this model." };
      const s3 = await startModel3d({ provider: maker, hero: m.hero }, url, env, f); return { ok: "wait", job: `gm|make|${s3.provider}|${s3.job}` }; }
    /* Tripo rigs the figure and gives it its own motion; the in-house rigger is the fallback if Tripo fails */
    if (stage === "anim") { const [tm, ...u] = inner.split("|"), url = u.join("|");
      try { const r = await stepMotion(tm, env, f); if (!r.done) return r.job ? { ok: "wait", job: `gm|anim|${maker}|${r.job}|${url}` } : { ok: "wait" };
        const glb = ((await shrinkTextures(r.glb, 2048 /* CHAR-Q: a figure keeps its detailed texture */).catch(() => null)) ?? r.glb) as Buffer, rep = inspectGlb(glb); if (!rep.valid) throw new Error("not a model");
        return { ok: true, glb, usd: makerUsd(maker, env) + r.usd, triangles: rep.triangles, rigged: true }; }
      catch { const made = await prep(Buffer.from(await (await f(url)).arrayBuffer()), m, maker, false); return made.ok ? { ...made, usd: makerUsd(maker, env) } : made; } }
    const p = await pollModel(inner, env, f); if (!p.done) return p.job ? { ok: "wait", job: `gm|make|${maker}|${p.job}` } : { ok: "wait" };
    const raw = Buffer.from(await (await f(p.url)).arrayBuffer()), tripo = motionOn(env) && m.rig !== "none" && bipedFigure(m.kind, m.rig);
    if (tripo) { try { const standing = await prep(raw, m, maker, true); if (standing.ok) return { ok: "wait", job: `gm|anim|${maker}|${await startMotion(standing.glb, env, f)}|${p.url}` }; } catch (e) { if (isBusy(e)) return { ok: "wait" }; /* otherwise the in-house rigger below */ } }
    const made = await prep(raw, m, maker, false); return made.ok ? { ...made, usd: makerUsd(maker, env) } : made;
  } catch (e) { return { ok: false, error: (e as Error).message.slice(0, 160) }; }
}
/** One model from start to finish, waiting for it. For a test or a script; the site works in short steps instead (makeModels). */
export async function makeModel(style: Style3D, m: ModelSpec, o: { env?: Env; fetcher?: typeof fetch; deadline?: number } = {}): Promise<Made> {
  const st = await startModel(style, m, o); if (!st.ok) return st; const until = o.deadline ?? Date.now() + 240_000;
  let job = st.job; for (;;) { await new Promise((r) => setTimeout(r, 3000)); const c = await checkModel(job, m, o); if (c.ok !== "wait") return c; if (c.job) job = c.job; if (Date.now() > until) return { ok: false, error: "The 3D worker was still busy." }; }
}

/**
 * Moves every model one step on, for a short while, and says where things stand. It is called again and again until nothing is left:
 * a call never has to outlive one request, and a model whose job is already with the worker is picked up where it was, not started over.
 */
/* Every model ever made is kept under its description's hash. The same description again (a remix, a copy, a game built twice) gets
   the very same model back at once: identical quality, nothing paid to the providers, no wait. */
/* v2: models made by fal and Tripo. The first engine's shared models (assets3d/shared) are never handed out again. */
const sharedKey = (hash: string) => `assets3d/shared-v2/${hash.replace(/[^a-f0-9]/g, "").slice(0, 64)}.json`;
type SharedModel = { base64: string; bytes: number; triangles: number; rigged: boolean; at: string };
/** ASSET-LIB (docs/loop/ASSETLIB.md): the library model for a listed thing, when one fits its words, kind, rig and the game's style; never the hero.
 *  PROMIS_ASSET_LIB=0 turns it off. A miss is made at fal as before. */
export function libraryFor(style: Style3D, m: ModelSpec, env: Env = process.env): LibItem | null {
  if (m.hero || env.PROMIS_ASSET_LIB === "0") return null;
  const hit = matchAsset(m.subject, { kind: m.kind, words: `${style.name} ${style.world} ${style.shapes} ${style.materials}` }); if (!hit?.item.url) return null;
  if (m.rig !== "none" && (m.kind === "character" || m.kind === "creature") && !hit.item.rig) return null; /* a figure that must move needs bones */
  return hit.item;
}
const fetchLibrary = async (x: LibItem): Promise<Buffer | null> => { try { const r = await fetch((process.env.PROMIS_ASSETLIB_HOST || LIB_HOST) + x.url, { signal: AbortSignal.timeout(15_000) }); if (!r.ok) return null; const b = Buffer.from(await r.arrayBuffer()); return b.length > 1000 && b.readUInt32LE(0) === 0x46546c67 ? b : null; } catch { return null; } };
export async function makeModels(project: string, man: Manifest, o: { budgetMs?: number; atOnce?: number; start?: typeof startModel; check?: typeof checkModel; pause?: number; retry?: boolean; libFetch?: (x: LibItem) => Promise<Buffer | null> } = {}): Promise<ModelsStatus> {
  const t0 = Date.now(), budget = o.budgetMs ?? 45_000, start = o.start ?? startModel, check = o.check ?? checkModel, atOnce = o.atOnce ?? 4, window = o.start ? Infinity : budget - 30_000; let st = await readStatus(project);
  let line: Promise<void> = Promise.resolve(); // one write at a time, so two models finishing together never overwrite each other
  const save = (id: string, v: ModelState, usd = 0) => (line = line.then(async () => { st = await readStatus(project); st.models[id] = v; st.spentUsd = Math.round((st.spentUsd + usd) * 1000) / 1000; st.updatedAt = new Date().toISOString(); await store.putDoc(statusKey(project), st); }));
  const mine = man.models.map((m) => ({ m, hash: specHash(man.style, m) })).filter((x) => st.paid.includes(x.hash)), cur = (x: { m: ModelSpec; hash: string }) => (st.models[x.m.id]?.hash === x.hash ? st.models[x.m.id] : null), again = new Set<string>();
  for (;;) {
    const build = mine.filter((x) => cur(x)?.state === "building"), wait = mine.filter((x) => { const s = cur(x); return !s || (s.state === "failed" && !again.has(x.m.id) && (o.retry || (s.tries ?? 1) < 2)); });
    if (!build.length && !wait.length) break;
    const jobs: Promise<unknown>[] = [];
    for (const x of build) jobs.push((async () => { const was = cur(x)!, r = await check(was.job!, x.m);
      if (r.ok === true) { const base64 = r.glb.toString("base64"); await store.putDoc(fileKey(project, x.m.id), { base64, bytes: r.glb.length, hash: x.hash, at: new Date().toISOString() }); await store.putDoc(sharedKey(x.hash), { base64, bytes: r.glb.length, triangles: r.triangles, rigged: r.rigged, at: new Date().toISOString() } satisfies SharedModel).catch(() => {}); await save(x.m.id, { state: "done", hash: x.hash, bytes: r.glb.length, triangles: r.triangles, rigged: r.rigged, at: new Date().toISOString() }, r.usd); }
      else if (r.ok === false) await save(x.m.id, { state: "failed", hash: x.hash, error: r.error, tries: was.tries ?? 1, at: new Date().toISOString() }, 0);
      else if (r.job && r.job !== was.job) await save(x.m.id, { ...was, job: r.job, at: new Date().toISOString() }); })());
    if (Date.now() - t0 < window) for (const x of wait.slice(0, Math.max(0, atOnce - build.length))) { again.add(x.m.id); const tries = (cur(x)?.tries ?? 0) + 1; jobs.push((async () => {
      const kept = await store.getDoc<SharedModel>(sharedKey(x.hash)).catch(() => null);
      if (kept?.base64) { await store.putDoc(fileKey(project, x.m.id), { base64: kept.base64, bytes: kept.bytes, hash: x.hash, at: new Date().toISOString() }); await save(x.m.id, { state: "done", hash: x.hash, bytes: kept.bytes, triangles: kept.triangles, rigged: kept.rigged, at: new Date().toISOString() }, 0); return; }
      /* ASSET-LIB: a thing that the CC0 library has closely enough is taken from it, free and at once (never the hero) */
      const libGet = o.libFetch ?? (o.start ? null : fetchLibrary), lib = libGet ? libraryFor(man.style, x.m) : null; if (lib && libGet) { const glb = await libGet(lib); if (glb) { const base64 = glb.toString("base64"); await store.putDoc(fileKey(project, x.m.id), { base64, bytes: glb.length, hash: x.hash, library: lib.id, at: new Date().toISOString() }); await save(x.m.id, { state: "done", hash: x.hash, bytes: glb.length, triangles: lib.tris, rigged: !!lib.rig, at: new Date().toISOString() }, 0); return; } }
      const r = await start(man.style, x.m, { tries });
      await save(x.m.id, r.ok ? { state: "building", hash: x.hash, job: r.job, tries, at: new Date().toISOString() } : { state: "failed", hash: x.hash, error: r.error, tries, at: new Date().toISOString() }, 0); })()); }
    await Promise.all(jobs); await line;
    if (Date.now() - t0 > budget) break;
    await new Promise((r) => setTimeout(r, o.pause ?? 2500));
  }
  await line; return readStatus(project);
}
export async function markPaid(project: string, hashes: string[]) { const st = await readStatus(project); st.paid = [...new Set([...st.paid, ...hashes])].slice(-400); st.updatedAt = new Date().toISOString(); await store.putDoc(statusKey(project), st); }

/**
 * What a batch of models costs: at least the listed price, and never under 2.5 times what the models really cost to make (a 60%
 * margin). A hero or other figure made through the larger 3D model costs about $0.33, any other model about $0.02, with a quarter on top for
 * workers that have to start up and for retries.
 */
export function modelsPrice(models: { hero?: boolean; kind?: string }[], listed: number, usdPerCredit: number, env: Record<string, string | undefined> = process.env): number { const usd = models.reduce((t, m) => t + makerUsd(makerFor(m as ModelSpec, 1, env), env) + (motionOn(env) && bipedFigure(m.kind ?? "", (m as { rig?: string }).rig) && (m as { rig?: string }).rig !== "none" ? MOTION_USD : 0), 0) * 1.15; /* what fal and Tripo charge per model, with room for a retry */ return Math.max(listed, Math.ceil(usd / (1 - 0.6) / (1 - 0.029) / (usdPerCredit || 1))); }

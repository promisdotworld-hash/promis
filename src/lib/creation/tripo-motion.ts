/**
 * Tripo's own rig and motion for a standing figure, used by every part of Promis that makes figures (game Models, the visual world
 * producer and the Creation Director). Tripo rigs the mesh (animate_rig, model v3.0) and retargets its preset motions onto that rig
 * (animate_retarget, five a task). The clips are moved into one file, renamed for the engine, put on the ground and cut to the action
 * (scripts/tripo-anim.mjs). Jobs are strings ("tm:rig:<task>" then "tm:mo:<rig>:<task>,<task>") so they can be stored and polled.
 * It is off unless PROMIS_TRIPO_MOTION is "on": figures are rigged in-house and move by Promis's own motion library, free per figure.
 */
import { TRIPO } from "./fal3d";
import { mergeMotion, finishMotion, tripoMotions, tripoCredits, TRIPO_CREDITS, type MotionExtras } from "../../../scripts/tripo-anim.mjs";
import { bake } from "../../../scripts/motion-lib.mjs";
import { libraryClips } from "../../../scripts/rig-figure.mjs";
const TRIPO_RIG_CREDITS = TRIPO_CREDITS.rig;

type Env = Record<string, string | undefined>;
/** Off by default: every figure moves by Promis's own motion library (scripts/motion-lib.mjs), laid on it for free when it is rigged.
    Tripo's per-figure rig and motion only when PROMIS_TRIPO_MOTION says "on" (and a Tripo key is set). */
export const motionOn = (env: Env = process.env) => !!env.TRIPO_API_KEY && env.PROMIS_TRIPO_MOTION !== "off";
/** How a figure gets its motion. "rig" (the default): Tripo rigs it (a real skeleton with feet, chest, neck and fingers, painted weights)
    and Promis's own motion library, recorded on that same Tripo skeleton, is laid on it for free, so it moves as Promis's best figures do.
    "on": Tripo also retargets its presets onto it, per figure (dearer). "off": the in-house rigger only (14 bones, no feet: stiff). */
export const motionMode = (env: Env = process.env): "off" | "rig" | "full" => !env.TRIPO_API_KEY || env.PROMIS_TRIPO_MOTION === "off" ? "off" : env.PROMIS_TRIPO_MOTION === "on" ? "full" : "rig";
/** What Tripo charges for one figure: 25 credits the rig and 10 a motion, 1 credit = 0.01 USD (measured in a real run, 24 Nov 2026). */
export const MOTION_USD = +(TRIPO_RIG_CREDITS * 0.01).toFixed(2); /* the rig: the motion itself comes from the library, free */
export const FULL_MOTION_USD = +(tripoCredits() * 0.01).toFixed(2);
export const motionUsd = (o: MotionExtras = {}) => +(tripoCredits(tripoMotions(o).flat().length) * 0.01).toFixed(2);
/** A figure Tripo can rig with its biped presets. Four-legged and other creatures keep the in-house rigger. */
export const bipedFigure = (kind: string, rig?: string) => kind === "character" || ((kind === "creature") && (rig ?? "biped") === "biped");

const H = (env: Env) => ({ authorization: `Bearer ${env.TRIPO_API_KEY}` });
async function post(path: string, body: object, env: Env, f: typeof fetch) { const r = await f(`${TRIPO}${path}`, { method: "POST", headers: { ...H(env), "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => null)) as { code?: number; data?: { task_id?: string }; message?: string } | null; if (j?.code === 2000 || r.status === 429) throw new TripoBusy(); if (j?.code !== 0 || !j.data?.task_id) throw new Error(`Tripo did not take the job (${j?.message ?? r.status})`); return j.data.task_id; }
/** Tripo runs only so many tasks at once per account; past that it says so (code 2000) and the step is simply tried again later. */
export class TripoBusy extends Error { constructor() { super("Tripo is busy with other figures; tried again shortly"); } }
export const isBusy = (e: unknown) => e instanceof TripoBusy;
async function task(id: string, env: Env, f: typeof fetch): Promise<{ status: string; url?: string }> {
  const r = (await (await f(`${TRIPO}/tasks/${id}`, { headers: H(env) })).json().catch(() => null)) as { data?: { status?: string; output?: { model_url?: string; model?: string; pbr_model?: string } } } | null;
  const o = r?.data?.output; return { status: r?.data?.status ?? "unknown", url: o?.model_url ?? o?.pbr_model ?? o?.model }; }
const failed = (s: string) => !["queued", "running", "success", "unknown"].includes(s);

/** Uploads a prepared standing figure and starts the rig. */
export async function startMotion(glb: Buffer, env: Env = process.env, f: typeof fetch = fetch): Promise<string> {
  const fd = new FormData(); fd.append("file", new Blob([new Uint8Array(glb)], { type: "model/gltf-binary" }), "figure.glb");
  const up = (await (await f(`${TRIPO}/files`, { method: "POST", headers: H(env), body: fd })).json().catch(() => null)) as { data?: { file_token?: string } } | null;
  if (!up?.data?.file_token) throw new Error("Tripo did not take the figure");
  return `tm:rig:${await post("/animations/rig", { input: up.data.file_token, model: "v3.0-20260909", rig_type: "biped", spec: "tripo", out_format: "glb" }, env, f)}`;
}
/** One step on: the rig done starts the motions; the motions done give the finished file. */
export async function stepMotion(job: string, env: Env = process.env, f: typeof fetch = fetch, o: MotionExtras = {}): Promise<{ done: false; job?: string } | { done: true; glb: Buffer; usd: number }> {
  const [, stage, rig, list] = job.split(":");
  if (stage === "rig") { const t = await task(rig, env, f); if (failed(t.status)) throw new Error(`Tripo could not rig the figure (${t.status})`); if (t.status !== "success") return { done: false };
    /* rig only: the library's clips (recorded on Tripo's own skeleton) are laid on the rigged figure here, nothing more is asked of Tripo */
    if (motionMode(env) !== "full") { if (!t.url) return { done: false }; const rigged = Buffer.from(await (await f(t.url)).arrayBuffer()), lib = libraryClips(); if (!lib.length) throw new Error("the motion library is empty");
      return { done: true, glb: Buffer.from(bake(rigged, lib)), usd: MOTION_USD }; }
    return { done: false, job: `tm:mo:${rig}:` }; }
  if (stage !== "mo") throw new Error("not a motion job");
  /* the motions are asked for one task of five at a time; a busy Tripo just means the next one is asked for on a later step */
  const ids = (list ?? "").split(",").filter(Boolean), batches = tripoMotions(o);
  if (ids.length < batches.length) { try { ids.push(await post("/animations/retarget", { input: rig, animations: batches[ids.length], out_format: "glb", animate_in_place: true }, env, f)); } catch (e) { if (isBusy(e)) return { done: false }; throw e; }
    return { done: false, job: `tm:mo:${rig}:${ids.join(",")}` }; }
  const ts = await Promise.all(ids.map((id) => task(id, env, f))); if (ts.some((t) => failed(t.status))) throw new Error("Tripo could not give the figure its motion"); if (ts.some((t) => t.status !== "success" || !t.url)) return { done: false };
  const files = await Promise.all(ts.map(async (t) => Buffer.from(await (await f(t.url!)).arrayBuffer())));
  const glb = Buffer.from(finishMotion(mergeMotion(files[0], files.slice(1))));
  return { done: true, glb, usd: motionUsd(o) };
}

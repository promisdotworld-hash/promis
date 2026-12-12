/**
 * Promis 3D Engine, the foundation. Three things, each independent of any one model:
 *   1. Providers: one typed contract every 3D model sits behind, and a licence gate that decides, from recorded evidence, whether a provider may be used commercially.
 *   2. Jobs: the life of one generation from request to stored asset, safe against duplicate completions.
 *   3. Inspection: what a GLB file really contains (triangles, materials, textures, size, bounds), measured from the file, never taken from a model's claim.
 * Nothing here runs a model. Heavy inference belongs on a GPU worker; this is the part of the system that stays in the app.
 */

// ---------- 1. Licences and providers ----------
export type Commercial = "allowed" | "conditional" | "blocked";
export interface LicenceRecord {
  provider: string; name: string; repo: string;
  code: string; weights: string; // the licence of each, as published
  commercial: Commercial; why: string; // the reason for the verdict, with what would change it
  evidence: string[]; // where the terms were read
  checked: string; // the day they were read. A licence is re-read before it is trusted again.
}
/** What was read on 2026-11-16. This table is the gate: a provider is only as usable as its row says. */
export const LICENCES: LicenceRecord[] = [
  { provider: "triposr", name: "TripoSR", repo: "https://github.com/VAST-AI-Research/TripoSR", code: "MIT", weights: "MIT", commercial: "allowed",
    why: "Code and weights are both MIT. Background removal in the worker is rembg (MIT) with the u2net model (Apache 2.0).",
    evidence: ["https://huggingface.co/stabilityai/TripoSR", "https://stability.ai/news/triposr-3d-generation"], checked: "2026-11-16" },
  { provider: "sf3d", name: "Stable Fast 3D", repo: "https://github.com/Stability-AI/stable-fast-3d", code: "Stability AI Community License", weights: "Stability AI Community License", commercial: "conditional",
    why: "Free for commercial use only while the operator's annual revenue is under 1,000,000 USD, and the weights are gated behind registration. Above that an enterprise licence is required. Needs a recorded confirmation from the operator before it is switched on.",
    evidence: ["https://huggingface.co/stabilityai/stable-fast-3d", "https://stability.ai/license"], checked: "2026-11-16" },
  { provider: "trellis2", name: "TRELLIS.2", repo: "https://github.com/microsoft/TRELLIS.2", code: "MIT", weights: "MIT", commercial: "blocked",
    why: "The model is MIT, but its standard pipeline depends on nvdiffrast and nvdiffrec, which NVIDIA licenses for research and evaluation only. Blocked for commercial use until those parts are replaced or NVIDIA grants a licence.",
    evidence: ["https://github.com/microsoft/TRELLIS.2", "https://huggingface.co/microsoft/TRELLIS.2-4B"], checked: "2026-11-16" },
  { provider: "hunyuan3d2", name: "Hunyuan3D 2", repo: "https://github.com/Tencent/Hunyuan3D-2", code: "Tencent Hunyuan 3D 2.0 Community License", weights: "Tencent Hunyuan 3D 2.0 Community License", commercial: "blocked",
    why: "The licence does not apply in the European Union, the United Kingdom or South Korea. Promis is operated from the EU, so it may not be used at all.",
    evidence: ["https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE"], checked: "2026-11-16" },
];
export const licenceOf = (provider: string) => LICENCES.find((l) => l.provider === provider) ?? null;

export type Mode = "draft" | "standard" | "high";
export type Use = "game asset" | "character" | "environment" | "website object";
export interface Capabilities { imageTo3D: boolean; textTo3D: boolean; textures: "none" | "vertex colours" | "uv texture" | "pbr"; rigging: boolean; minVramGb: number; formats: ("glb" | "obj")[] }
export interface GenerateInput { image: { mime: "image/png" | "image/jpeg" | "image/webp"; bytes: number; base64: string }; mode: Mode; use: Use; triangles?: number }
export type ProviderResult = { ok: true; externalId: string } | { ok: false; error: string; retry: boolean };
/** The contract every 3D model implements. A provider reports what it can really do, and nothing more. */
export interface Provider3D {
  id: string;
  capabilities(): Capabilities;
  validateInput(input: GenerateInput): string | null; // a sentence a person can act on, or null
  estimateCost(input: GenerateInput): { usd: number | null; basis: string }; // null until it has been measured: no invented prices
  submit(input: GenerateInput): Promise<ProviderResult>;
  status(externalId: string): Promise<{ state: "queued" | "running" | "done" | "failed"; outputBase64?: string; stats?: Record<string, unknown>; seconds?: number; error?: string }>;
  cancel(externalId: string): Promise<void>;
}
export const MAX_IMAGE = 3 * 1024 * 1024; // the image travels inside the request to the worker
export function validateImage(input: GenerateInput): string | null {
  if (!["image/png", "image/jpeg", "image/webp"].includes(input.image.mime)) return "The reference must be a PNG, JPEG or WebP image.";
  if (input.image.bytes <= 0 || input.image.bytes > MAX_IMAGE) return "The reference image must be under 3 MB.";
  return null;
}
/** May this provider be used for a paying customer right now? The answer comes from the licence table and the operator's recorded confirmations, never from optimism. */
export function mayUse(provider: string, o: { commercial: boolean; confirmed?: string[] } = { commercial: true }): { ok: boolean; reason: string } {
  const l = licenceOf(provider);
  if (!l) return { ok: false, reason: `No licence has been recorded for "${provider}", so it cannot be used.` };
  if (!o.commercial) return l.provider === "hunyuan3d2" ? { ok: false, reason: l.why } : { ok: true, reason: "Evaluation only: nothing made this way may be delivered to a customer." };
  if (l.commercial === "allowed") return { ok: true, reason: l.why };
  if (l.commercial === "conditional" && o.confirmed?.includes(provider)) return { ok: true, reason: `Confirmed by the operator. ${l.why}` };
  return { ok: false, reason: l.why };
}
/** What each kind of thing may weigh in a browser game: a lantern does not get a building's triangles. */
export const BUDGET: Record<Use, { triangles: number; texture: 512 | 1024 | 2048 }> = { "game asset": { triangles: 6000, texture: 512 }, environment: { triangles: 20000, texture: 1024 }, character: { triangles: 30000, texture: 1024 }, "website object": { triangles: 40000, texture: 2048 } };
export type RunpodProvider = Provider3D & { configured: boolean; missing: string[] };
/** A model on a GPU worker Promis controls (a Runpod serverless endpoint). It is real only when the key and its endpoint are set; until then it says exactly what is missing. Every worker speaks the same request and answer. */
function onRunpod(id: string, endpointVar: string, caps: Capabilities, env: Record<string, string | undefined>, fetcher: typeof fetch): RunpodProvider {
  const key = env.RUNPOD_API_KEY, endpoint = env[endpointVar], missing = [!key && "RUNPOD_API_KEY", !endpoint && endpointVar].filter(Boolean) as string[];
  const call = async (path: string, body?: unknown) => { const r = await fetcher(`https://api.runpod.ai/v2/${endpoint}/${path}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw new Error(`The GPU worker answered ${r.status}`); return r.json() as Promise<Record<string, unknown>>; };
  return {
    id, configured: !missing.length, missing,
    capabilities: () => caps,
    validateInput: validateImage,
    estimateCost: () => ({ usd: null, basis: "Each finished job records its GPU seconds, priced at PROMIS_3D_GPU_USD_PER_S. The time a sleeping worker takes to start is billed by the host and is not included." }),
    async submit(input) {
      if (missing.length) return { ok: false, error: `The 3D worker is not connected. Missing: ${missing.join(", ")}.`, retry: false };
      const b = BUDGET[input.use];
      try { const j = await call("run", { input: { image_base64: input.image.base64, resolution: input.mode === "draft" ? 128 : input.mode === "standard" ? 256 : 320, triangles: input.triangles ?? b.triangles, texture: input.mode === "draft" ? 512 : b.texture } }); return typeof j.id === "string" ? { ok: true, externalId: j.id } : { ok: false, error: "The GPU worker did not return a job id.", retry: true }; }
      catch (e) { return { ok: false, error: (e as Error).message, retry: true }; }
    },
    async status(id) { const j = await call(`status/${id}`), s = String(j.status); const out = j.output as { glb_base64?: string; stats?: Record<string, unknown>; error?: string } | undefined; const bad = typeof j.error === "string" ? j.error : out?.error; return { state: bad ? "failed" : s === "COMPLETED" ? "done" : s === "FAILED" || s === "CANCELLED" || s === "TIMED_OUT" ? "failed" : s === "IN_PROGRESS" ? "running" : "queued", outputBase64: out?.glb_base64, stats: out?.stats, seconds: typeof j.executionTime === "number" ? j.executionTime / 1000 : undefined, error: bad }; },
    async cancel(id) { await call(`cancel/${id}`, {}); },
  };
}
export const triposrOnRunpod = (env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch) => onRunpod("triposr", "PROMIS_3D_TRIPOSR_ENDPOINT", { imageTo3D: true, textTo3D: false, textures: "vertex colours", rigging: false, minVramGb: 6, formats: ["glb"] }, env, fetcher);
export const sf3dOnRunpod = (env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch) => onRunpod("sf3d", "PROMIS_3D_SF3D_ENDPOINT", { imageTo3D: true, textTo3D: false, textures: "pbr", rigging: false, minVramGb: 8, formats: ["glb"] }, env, fetcher);
/** The operator's recorded confirmations for conditional licences, e.g. PROMIS_3D_CONFIRMED="sf3d". */
export const confirmed = (env: Record<string, string | undefined> = process.env) => (env.PROMIS_3D_CONFIRMED ?? "").split(",").map((x) => x.trim()).filter(Boolean);
/** The best model that is connected and may be used commercially: the textured one first. Asking for one by name gets that one or nothing. */
export function pickProvider(env: Record<string, string | undefined> = process.env, want?: string, fetcher: typeof fetch = fetch): { provider: RunpodProvider | null; reason: string } {
  const all = [sf3dOnRunpod(env, fetcher), triposrOnRunpod(env, fetcher)].filter((p) => !want || p.id === want); let reason = want ? `There is no 3D model called "${want}".` : "No 3D model is connected.";
  for (const p of all) { const lic = mayUse(p.id, { commercial: true, confirmed: confirmed(env) }); if (!lic.ok) { reason = lic.reason; continue; } if (!p.configured) { reason = `The 3D worker is not connected. Missing: ${p.missing.join(", ")}.`; continue; } return { provider: p, reason: lic.reason }; }
  return { provider: null, reason };
}

// ---------- 2. Jobs ----------
export type JobState = "queued" | "running" | "processing" | "done" | "failed" | "canceled";
export interface Job3D {
  id: string; ownerId: string; projectId: string | null; provider: string; externalId: string | null; state: JobState; mode: Mode; use: Use; prompt: string;
  reference: string; createdAt: string; updatedAt: string; attempts: number; error: string | null;
  assetId: string | null; seconds: number | null; costUsd: number | null; // captured when the worker reports them, null until then
  events: string[]; // ids of completion events already handled, so a repeated webhook changes nothing
}
export interface Docs { get<T>(key: string): Promise<T | null>; put(key: string, value: unknown): Promise<void> }
const NEXT: Record<JobState, JobState[]> = { queued: ["running", "failed", "canceled"], running: ["processing", "failed", "canceled"], processing: ["done", "failed"], done: [], failed: [], canceled: [] };
const jobKey = (id: string) => `assets3d/jobs/${id}.json`;
export const jobs3d = (docs: Docs, now: () => string = () => new Date().toISOString()) => ({
  async create(j: Pick<Job3D, "id" | "ownerId" | "projectId" | "provider" | "mode" | "use" | "prompt" | "reference">): Promise<Job3D> {
    const job: Job3D = { ...j, externalId: null, state: "queued", createdAt: now(), updatedAt: now(), attempts: 0, error: null, assetId: null, seconds: null, costUsd: null, events: [] };
    await docs.put(jobKey(j.id), job); return job;
  },
  /** Only the owner sees a job. Anyone else gets the same answer as for a job that does not exist. */
  async get(id: string, ownerId: string): Promise<Job3D | null> { const j = await docs.get<Job3D>(jobKey(id)); return j && j.ownerId === ownerId ? j : null; },
  /** Moves a job forward. A move the life cycle does not allow, or an event seen before, leaves the job exactly as it was. */
  async advance(id: string, to: JobState, patch: Partial<Pick<Job3D, "externalId" | "error" | "assetId" | "seconds" | "costUsd">> = {}, eventId?: string): Promise<{ job: Job3D | null; changed: boolean }> {
    const j = await docs.get<Job3D>(jobKey(id)); if (!j) return { job: null, changed: false };
    if (eventId && j.events.includes(eventId)) return { job: j, changed: false };
    if (!NEXT[j.state].includes(to)) return { job: j, changed: false };
    const next: Job3D = { ...j, ...patch, state: to, updatedAt: now(), attempts: to === "running" ? j.attempts + 1 : j.attempts, events: eventId ? [...j.events, eventId].slice(-20) : j.events };
    await docs.put(jobKey(id), next); return { job: next, changed: true };
  },
});

// ---------- 3. Inspection ----------
export interface GlbReport {
  valid: boolean; problems: string[]; bytes: number;
  meshes: number; primitives: number; triangles: number; vertices: number; materials: number; textures: number; images: number; maxTexture: number | null;
  animations: number; skins: number; nodes: number; drawCalls: number; // one per primitive, before instancing
  bounds: { min: [number, number, number]; max: [number, number, number]; size: [number, number, number] } | null;
  vertexColours: boolean; uvs: boolean; normals: boolean;
}
type Gltf = { meshes?: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number; material?: number }[] }[]; accessors?: { count: number; min?: number[]; max?: number[] }[]; materials?: unknown[]; textures?: unknown[]; images?: { bufferView?: number; mimeType?: string }[]; bufferViews?: { byteOffset?: number; byteLength: number }[]; animations?: unknown[]; skins?: unknown[]; nodes?: unknown[] };
/** Reads a GLB file and reports what is in it. Budgets are for a browser game: a prop over 60,000 triangles or with a texture over 2048 px is flagged. */
export function inspectGlb(buf: Uint8Array, budget: { triangles: number; texture: number; bytes: number } = { triangles: 60_000, texture: 2048, bytes: 8 * 1024 * 1024 }): GlbReport {
  const empty: GlbReport = { valid: false, problems: [], bytes: buf.byteLength, meshes: 0, primitives: 0, triangles: 0, vertices: 0, materials: 0, textures: 0, images: 0, maxTexture: null, animations: 0, skins: 0, nodes: 0, drawCalls: 0, bounds: null, vertexColours: false, uvs: false, normals: false };
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), fail = (m: string): GlbReport => ({ ...empty, problems: [m] });
  if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) return fail("This is not a GLB file.");
  if (dv.getUint32(4, true) !== 2) return fail("Only GLB version 2 is supported.");
  if (dv.getUint32(8, true) > buf.byteLength) return fail("The file is cut off: it is shorter than its header says.");
  const jsonLen = dv.getUint32(12, true); if (dv.getUint32(16, true) !== 0x4e4f534a || 20 + jsonLen > buf.byteLength) return fail("The file has no readable scene description.");
  let g: Gltf; try { g = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen))); } catch { return fail("The scene description is not valid JSON."); }
  const binStart = 20 + jsonLen + 8, acc = g.accessors ?? [], r = { ...empty, valid: true };
  r.meshes = g.meshes?.length ?? 0; r.materials = g.materials?.length ?? 0; r.textures = g.textures?.length ?? 0; r.images = g.images?.length ?? 0; r.animations = g.animations?.length ?? 0; r.skins = g.skins?.length ?? 0; r.nodes = g.nodes?.length ?? 0;
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const m of g.meshes ?? []) for (const p of m.primitives ?? []) {
    r.primitives++; const pos = acc[p.attributes?.POSITION]; if (!pos) { r.problems.push("A mesh has no positions."); continue; }
    r.vertices += pos.count; const mode = p.mode ?? 4, n = p.indices != null ? acc[p.indices]?.count ?? 0 : pos.count;
    r.triangles += mode === 4 ? Math.floor(n / 3) : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0;
    if (p.attributes.COLOR_0 != null) r.vertexColours = true; if (p.attributes.TEXCOORD_0 != null) r.uvs = true; if (p.attributes.NORMAL != null) r.normals = true;
    if (pos.min?.length === 3 && pos.max?.length === 3) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], pos.min[i]); max[i] = Math.max(max[i], pos.max[i]); }
  }
  r.drawCalls = r.primitives;
  if (isFinite(min[0])) r.bounds = { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
  for (const im of g.images ?? []) { // PNG and JPEG sizes are read from the embedded bytes
    const bv = im.bufferView != null ? g.bufferViews?.[im.bufferView] : null; if (!bv) continue; const o = binStart + (bv.byteOffset ?? 0); if (o + 24 > buf.byteLength) continue;
    let w = 0, h = 0;
    if (dv.getUint32(o) === 0x89504e47) { w = dv.getUint32(o + 16); h = dv.getUint32(o + 20); }
    else if (dv.getUint16(o) === 0xffd8) { let q = o + 2; const end = o + bv.byteLength; while (q + 9 < end && q + 9 < buf.byteLength) { if (dv.getUint8(q) !== 0xff) break; const mk = dv.getUint8(q + 1), len = dv.getUint16(q + 2); if (mk >= 0xc0 && mk <= 0xc3) { h = dv.getUint16(q + 5); w = dv.getUint16(q + 7); break; } q += 2 + len; } }
    if (w) r.maxTexture = Math.max(r.maxTexture ?? 0, w, h);
  }
  if (!r.triangles) r.problems.push("The file contains no triangles.");
  if (r.triangles > budget.triangles) r.problems.push(`${r.triangles.toLocaleString("en-US")} triangles is over the budget of ${budget.triangles.toLocaleString("en-US")} for a browser game. It needs simplifying.`);
  if ((r.maxTexture ?? 0) > budget.texture) r.problems.push(`A texture is ${r.maxTexture} px, over the budget of ${budget.texture} px.`);
  if (r.bytes > budget.bytes) r.problems.push(`The file is ${(r.bytes / 1048576).toFixed(1)} MB, over the budget of ${(budget.bytes / 1048576).toFixed(0)} MB.`);
  if (r.triangles && !r.normals) r.problems.push("The mesh has no normals, so it will be lit flat or wrong.");
  if (r.triangles && !r.materials && !r.vertexColours) r.problems.push("The mesh has no material and no vertex colours: it will render plain grey.");
  if (!r.bounds) r.problems.push("The size of the model cannot be read from the file.");
  return r;
}
/** A character is only called ready to animate when the file really carries a skeleton. */
export const animationReady = (r: GlbReport): { ready: boolean; reason: string } => r.skins > 0 ? { ready: true, reason: `${r.skins} skeleton${r.skins === 1 ? "" : "s"}, ${r.animations} animation${r.animations === 1 ? "" : "s"} in the file` } : { ready: false, reason: "The file has no skeleton. A generated mesh is a statue until it has been rigged and the rig has been played back." };

export interface Asset3D { id: string; ownerId: string; projectId: string | null; name: string; type: Use; prompt: string; provider: string; providerLicence: string; mode: Mode; file: string; report: GlbReport; seconds: number | null; costUsd: number | null; createdAt: string; hash: string }

import crypto from "node:crypto";
import { store, newId } from "@/lib/store";
import { jobs3d, triposrOnRunpod, sf3dOnRunpod, pickProvider, validateImage, inspectGlb, licenceOf, type Job3D, type Asset3D, type Mode, type Use, type Docs } from "@/lib/promis3d";

/** The server side of the 3D engine: starts a generation on the GPU worker, and turns a finished one into a stored, inspected asset. */
const docs: Docs = { get: (k) => store.getDoc(k), put: (k, v) => store.putDoc(k, v) };
const J = jobs3d(docs);
const assetKey = (id: string) => `assets3d/assets/${id}.json`, fileKey = (id: string) => `assets3d/files/${id}.json`, listKey = (owner: string) => `assets3d/by/${owner.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
const usdPerSecond = () => { const n = Number(process.env.PROMIS_3D_GPU_USD_PER_S); return n > 0 ? n : null; };
const byId = (id: string) => (id === "sf3d" ? sf3dOnRunpod() : triposrOnRunpod());
export const engineStatus = () => { const pick = pickProvider(); return { provider: pick.provider?.id ?? null, connected: !!pick.provider, reason: pick.reason, textures: pick.provider?.capabilities().textures ?? null }; };

export async function startJob(ownerId: string, a: { mime: string; base64: string; mode: Mode; use: Use; name: string; model?: string }): Promise<{ ok: true; job: Job3D } | { ok: false; status: number; error: string }> {
  const pick = pickProvider(process.env, a.model), p = pick.provider;
  if (!p) return { ok: false, status: 503, error: pick.reason };
  const bytes = Buffer.from(a.base64, "base64"), input = { image: { mime: a.mime as "image/png", bytes: bytes.length, base64: a.base64 }, mode: a.mode, use: a.use };
  const bad = validateImage(input); if (bad) return { ok: false, status: 400, error: bad };
  const job = await J.create({ id: newId("j3d"), ownerId, projectId: null, provider: p.id, mode: a.mode, use: a.use, prompt: a.name.slice(0, 120), reference: crypto.createHash("sha256").update(bytes).digest("hex") });
  const r = await p.submit(input);
  if (!r.ok) { const f = await J.advance(job.id, "failed", { error: r.error }); return { ok: false, status: 502, error: f.job?.error ?? r.error }; }
  const run = await J.advance(job.id, "running", { externalId: r.externalId });
  return { ok: true, job: run.job! };
}

/** The job as it stands now. While it is running this asks the worker, and when the worker is done it inspects and stores the model, once. */
export async function readJob(id: string, ownerId: string): Promise<{ job: Job3D; asset: Asset3D | null } | null> {
  let job = await J.get(id, ownerId); if (!job) return null;
  if (job.state === "running" && job.externalId) {
    const p = byId(job.provider); let s: Awaited<ReturnType<typeof p.status>>;
    try { s = await p.status(job.externalId); } catch { return { job, asset: null }; } // the worker did not answer: the job is unchanged and the next poll asks again
    if (s.state === "failed") job = (await J.advance(id, "failed", { error: s.error ?? "The worker could not make a model from this image.", seconds: s.seconds ?? null })).job!;
    else if (s.state === "done") {
      const glb = s.outputBase64 ? Buffer.from(s.outputBase64, "base64") : null, report = glb ? inspectGlb(new Uint8Array(glb)) : null;
      if (!glb || !report?.valid || !report.triangles) job = (await J.advance(id, "failed", { error: report?.problems[0] ?? "The worker finished without a model.", seconds: s.seconds ?? null })).job!;
      else {
        const step = await J.advance(id, "processing", {}, `done:${job.externalId}`);
        if (step.changed) {
          const assetId = `a3d_${id.slice(4)}`, rate = usdPerSecond(), costUsd = rate != null && s.seconds != null ? Math.round(rate * s.seconds * 1e5) / 1e5 : null;
          const asset: Asset3D = { id: assetId, ownerId, projectId: null, name: job.prompt || "Model", type: job.use, prompt: job.prompt, provider: job.provider, providerLicence: licenceOf(job.provider)?.weights ?? "unknown", mode: job.mode, file: `/api/three-d/${id}/file`, report, seconds: s.seconds ?? null, costUsd, createdAt: new Date().toISOString(), hash: crypto.createHash("sha256").update(glb).digest("hex") };
          await store.putDoc(fileKey(assetId), { glb: glb.toString("base64") }); await store.putDoc(assetKey(assetId), asset);
          const list = (await store.getDoc<string[]>(listKey(ownerId))) ?? []; await store.putDoc(listKey(ownerId), [id, ...list.filter((x) => x !== id)].slice(0, 200));
          job = (await J.advance(id, "done", { assetId, seconds: s.seconds ?? null, costUsd })).job!;
        } else job = (await J.get(id, ownerId))!;
      }
    }
  }
  return { job, asset: job.assetId ? await store.getDoc<Asset3D>(assetKey(job.assetId)) : null };
}
export async function readFile(id: string, ownerId: string): Promise<Buffer | null> {
  const job = await J.get(id, ownerId); if (!job?.assetId) return null;
  const f = await store.getDoc<{ glb: string }>(fileKey(job.assetId)); return f ? Buffer.from(f.glb, "base64") : null;
}
export async function listJobs(ownerId: string): Promise<Job3D[]> {
  const ids = (await store.getDoc<string[]>(listKey(ownerId))) ?? []; return (await Promise.all(ids.slice(0, 24).map((i) => J.get(i, ownerId)))).filter((j): j is Job3D => !!j);
}

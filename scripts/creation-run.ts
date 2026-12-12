/* The Creation Director end to end, with the real providers, on local storage (never the production store):
 *   node --env-file=.env.local node_modules/.bin/vite-node --config vitest.config.ts scripts/creation-run.ts -- <out dir> [steps...]
 * Runs the Kaizen benchmark: a world from words, a picture, the picture made into a 3D model, a dojo beside the river, the model placed
 * beside the dojo, the dojo made a training ground, then a live edit. Writes the project's final files, every version, the jobs with their
 * real costs, and the generated models into <out dir>. Run with DATABASE_URL, POSTGRES_URL and BLOB_READ_WRITE_TOKEN empty. */
import fs from "node:fs";
import path from "node:path";
import { store, newId, type Project } from "@/lib/store";
import type { ModelCall } from "@/lib/anthropic";
import { costOf, rateFor } from "@/lib/usage";
import { understand, plan, planFromImage, newJob, advance, jobView, type CreationJob } from "@/lib/creation/director";
import { listAssets, getAsset } from "@/lib/creation/assets";
import { modelFileKey } from "@/lib/game-models";

if (process.env.BLOB_READ_WRITE_TOKEN || process.env.DATABASE_URL || process.env.POSTGRES_URL) throw new Error("Run with the production store switched off (empty DATABASE_URL, POSTGRES_URL, BLOB_READ_WRITE_TOKEN).");
const [outDir = "node_modules/_to_delete/creation/e2e", ...only] = process.argv.slice(2).filter((a) => a !== "--"); fs.mkdirSync(outDir, { recursive: true });
const owner = "acc_e2e", STEPS = [
  { say: "Create a beautiful anime forest with rolling green hills, moving grass, a river, cherry blossom trees and a small village." },
  { say: "Draw a picture of a carved stone guardian lantern with a little roof, anime style" },
  { say: "Make it 3D", fromImage: "last-image", kind: "prop" },
  { say: "Add a massive dojo beside the river." },
  { say: "Place the stone guardian lantern beside the dojo" },
  { say: "Make the dojo a combat training area." },
  { say: "Make the lantern twice as big" },
];
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);
/* one step per call is allowed (the device's shell gives a command three minutes): E2E_PROJECT carries the project from one call to the next */
let project: Project = process.env.E2E_PROJECT ? (await store.getProject(process.env.E2E_PROJECT, owner))! : { id: newId("prj"), ownerId: owner, name: "Kaizen valley", prompt: STEPS[0].say, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), dna: null, messages: [], versions: [], current: 0, activity: [] };
if (!process.env.E2E_PROJECT) await store.saveProject(project); log("project", project.id);
const prevReport = fs.existsSync(path.join(outDir, "report.json")) ? (JSON.parse(fs.readFileSync(path.join(outDir, "report.json"), "utf8")).steps as ({ step: number } & Record<string, unknown>)[]) : [];
const usd = (c: ModelCall[]) => costOf(rateFor(c[0]?.model || ""), c) ?? 0, report: ({ step: number } & Record<string, unknown>)[] = prevReport.filter((r) => !only.includes(String(r.step))); let lastImage: string | null = (await listAssets(project.id)).filter((a) => a.type === "image").pop()?.id ?? null;
/* "replan": the same world (same analysis, same models) planned again with the current blueprint code, saved as a new version */
if (only.includes("replan")) { const { blueprintFrom } = await import("@/lib/visual/blueprint"), { worldFiles } = await import("@/lib/visual/world"), { withScene, readScene } = await import("@/lib/creation/scene");
  const v = project.visual!, bp = blueprintFrom(v.merged, v.lock, { prompt: project.prompt, tier: v.tier, gameplay: true }), cur = project.versions.find((x) => x.n === project.current)!.files, n = Math.max(...project.versions.map((x) => x.n)) + 1;
  project.versions.push({ n, at: new Date().toISOString(), summary: "Planned again with the current world code", files: withScene(worldFiles(bp, project.name, v.lock), readScene(cur)), findings: [], mode: "model" }); project.current = n; await store.saveProject(project); log("replanned as version", n, "river", JSON.stringify(bp.water?.points)); }
/* "models": approve the world's own models (the second approval a world asks for) and work on them for up to 150 s; run again to carry on */
if (only.includes("models")) { const { readJobs } = await import("@/lib/creation/director"); let j = (await readJobs(project.id)).reverse().find((x) => x.steps.some((y) => y.cap === "world.models"))!; const wm = j.steps.find((y) => y.cap === "world.models")!;
  j.approved = [...(j.approved ?? []), wm.id]; if (j.state === "awaiting-approval") j.state = "running"; const t0 = Date.now();
  while (j.state === "running" && Date.now() - t0 < 150000) { j = await advance(j, project, { budgetMs: 30000 }); project = (await store.getProject(project.id, owner))!; }
  const w2 = j.steps.find((y) => y.cap === "world.models")!; log(`world models: ${w2.state}`, JSON.stringify(w2.output), `$${w2.usd}`, w2.error ?? "");
  fs.writeFileSync(path.join(outDir, "models.json"), JSON.stringify({ state: w2.state, output: w2.output, usd: w2.usd, error: w2.error }, null, 1));
  for (const r of (w2.output?.refs as string[] | undefined) ?? []) { const id = r.replace(/^assets\/3d\/|\.glb$/g, ""), doc = await store.getDoc<{ base64: string }>(modelFileKey(project.id, id)); if (doc) { fs.mkdirSync(path.join(outDir, "assets/3d"), { recursive: true }); fs.writeFileSync(path.join(outDir, "assets/3d", `${id}.glb`), Buffer.from(doc.base64, "base64")); } }
  process.exit(0); }
for (const [k, s] of STEPS.entries()) {
  if (only.length && !only.includes(String(k + 1))) continue;
  project = (await store.getProject(project.id, owner))!; const sink: ModelCall[] = [], t0 = Date.now(), ctx = { project, selection: null };
  let intent = await understand(s.say, ctx, sink), steps = await plan(intent, ctx);
  if (s.fromImage && lastImage) { const img = (await getAsset(project.id, lastImage))!; intent = { ...intent, mode: "asset", subject: "stone guardian lantern", kind: "prop" }; steps = planFromImage(img, "prop", 2.2); }
  let j: CreationJob = await newJob(s.say, intent, steps, ctx); j.state = "running";
  for (let i = 0; i < 40 && j.state === "running"; i++) { j = await advance(j, project, { sink, budgetMs: 60000 }); if (j.state === "running") await new Promise((r) => setTimeout(r, 3000)); project = (await store.getProject(project.id, owner))!; }
  const img = j.steps.find((x) => x.cap === "image.generate" && x.output?.asset && !x.output?.reused); if (img) lastImage = String(img.output!.asset);
  const llm = usd(sink), v = jobView(j); report.push({ step: k + 1, message: s.say, intent: { mode: intent.mode, subject: intent.subject, kind: intent.kind, where: intent.where, target: intent.target, behavior: intent.behavior, edits: intent.edits }, state: j.state, seconds: (Date.now() - t0) / 1000, providerUsd: j.spentUsd, modelUsd: +llm.toFixed(4), steps: v.steps.map((x) => ({ cap: x.cap, state: x.state, provider: x.provider, usd: x.usd, error: x.error, output: x.output })), versions: j.versions, log: j.log.map((l) => l.msg) });
  log(`step ${k + 1} ${intent.mode} -> ${j.state} in ${((Date.now() - t0) / 1000).toFixed(0)} s, providers $${j.spentUsd}, Claude $${llm.toFixed(4)}`, j.steps.map((x) => `${x.cap}:${x.state}${x.error ? `(${x.error})` : ""}`).join(" "));
}
project = (await store.getProject(project.id, owner))!;
for (const v of project.versions) { const d = path.join(outDir, `v${v.n}`); for (const [f, c] of Object.entries(v.files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); } }
for (const a of await listAssets(project.id)) { if (a.storage.kind === "model") { const doc = await store.getDoc<{ base64: string }>(modelFileKey(project.id, a.id)); if (doc) { fs.mkdirSync(path.join(outDir, "assets/3d"), { recursive: true }); fs.writeFileSync(path.join(outDir, "assets/3d", `${a.id}.glb`), Buffer.from(doc.base64, "base64")); } } if (a.type === "image") { const doc = await store.getDoc<{ base64: string }>(a.storage.key); if (doc) fs.writeFileSync(path.join(outDir, `${a.id}.png`), Buffer.from(doc.base64, "base64")); } }
fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify({ project: project.id, versions: project.versions.map((v) => ({ n: v.n, summary: v.summary, at: v.at })), assets: await listAssets(project.id), steps: report.sort((a, b) => a.step - b.step) }, null, 1));
log("done", outDir, project.versions.length, "versions");

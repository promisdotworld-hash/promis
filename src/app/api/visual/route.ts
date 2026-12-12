import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { gate, touch } from "@/lib/accounts";
import { titleOf } from "@/lib/title";
import { store, newId, type Project } from "@/lib/store";
import { reserve, settle } from "@/lib/ledger";
import { hasModel, type ModelCall } from "@/lib/anthropic";
import { recordUsage, costOf, rateFor } from "@/lib/usage";
import { planWorld, worldFiles, tierOf } from "@/lib/visual/world";
import { TIERS } from "@/lib/visual/blueprint";
import { ROLES } from "@/lib/visual/schema";
import { readLibrary, libraryFor, produceQuote } from "@/lib/visual/produce";
import { budgetFor } from "@/lib/visual/budget";
import { generationsOf } from "@/lib/visual/world";
import { newJob, saveJob, paintOn, quoteOf } from "@/lib/creation/director";
import { paintQuote } from "@/lib/visual/paint";
import { designPlay, playForBlueprint } from "@/lib/creation/firstplay";
import { buildKit, libraryKit, paintMode } from "@/lib/visual/kit";
import { skylineFor, applyMotion, firstGeneration } from "@/lib/visual/library";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const Body = z.object({
  images: z.array(z.object({ mime: z.enum(["image/png", "image/jpeg", "image/webp"]), base64: z.string().min(200).max(5_600_000), role: z.enum(ROLES).optional(), name: z.string().max(120).optional(), rights: z.enum(["own", "licensed", "brand-authorized", "unknown"]).optional() })).min(1).max(6),
  prompt: z.string().trim().max(2000).default("Build a world like this."),
  tier: z.string().optional(), size: z.enum(["small", "medium", "large"]).optional(), gameplay: z.boolean().optional(),
});

/** The quality tiers, for the upload page. */
export async function GET() { return NextResponse.json({ tiers: TIERS, connected: hasModel() }); }

/**
 * Upload a vision: reads the references, writes the Visual World DNA and Style Lock, plans the world and creates a playable project from
 * it. Costs the configured price of a new project. Generating new models is a separate, priced step (the project's Models step).
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  if (!hasModel()) return NextResponse.json({ error: "Reading images is not connected on this deployment. Missing: ANTHROPIC_API_KEY." }, { status: 503 });
  const g = await gate("build"); if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
  const b = parsed.data, sink: ModelCall[] = [], t0 = Date.now(), tier = tierOf(b.tier);
  let plan; try { plan = await planWorld(b.images.map((i) => ({ ...i, source: "upload" as const })), { prompt: b.prompt, tier, size: b.size, gameplay: b.gameplay, library: libraryFor(await readLibrary().catch(() => []), g.account.id) }, { sink, signal: req.signal, usdOf: (c) => costOf(rateFor(c[0]?.model || ""), c) }); }
  catch (e) { await recordUsage({ kind: "build", ok: false, error: (e as Error).message, owner: g.account.id, calls: sink, startedAt: t0, note: "visual world" }).catch(() => {}); return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
  /* a world outdoors is painted all around from the creator's picture (its people taken out), then made a place; the land, plants and buildings are in the painting */
  const lib = libraryKit(process.env) && plan.blueprint.mode !== "interior", painted = !lib && paintOn(process.env) && plan.blueprint.mode !== "interior" && plan.dna.references.length > 0; const horizon = painted && paintMode(process.env) === "horizon";
  /* a world from the library: its kinds from the library in its colours, the library's mountains round it, no painting */
  if (lib) { buildKit(plan.blueprint, TIERS[tier].hero === "library" ? "hunyuan3d" : TIERS[tier].hero, { lock: plan.dna.lock, words: b.prompt }); plan.blueprint.skyline = skylineFor(plan.dna.lock, b.prompt); plan.blueprint.place = 1; applyMotion(plan.blueprint, plan.dna.lock, b.prompt); }
  if (plan.blueprint.mode !== "interior") { if (painted) plan.blueprint.paint = { pano: "assets/paint/pano.jpg", depth: "assets/paint/depth.png", meta: "assets/paint/meta.json", eye: 1.6, front: 0.5, place: 1, mode: horizon ? "horizon" : "place" }; if (horizon) buildKit(plan.blueprint, TIERS[tier].hero === "library" ? "hunyuan3d" : TIERS[tier].hero, { lock: plan.dna.lock, words: b.prompt });
    /* the first play, read from the picture itself: its treasures and its creatures */
    const img = b.images[0], mt = img && /png/.test(img.mime) ? "image/png" as const : "image/jpeg" as const; plan.blueprint.play = playForBlueprint(await designPlay({ brief: b.prompt, look: plan.dna.merged.style.summary, image: img ? { mediaType: mt, data: img.base64 } : undefined }, { sink }), TIERS[tier].hero === "library" ? "hunyuan3d" : TIERS[tier].hero); if (lib) firstGeneration(plan.blueprint, TIERS[tier].hero === "library" ? "hunyuan3d" : TIERS[tier].hero, await budgetFor(g.account.id), { words: b.prompt, library: libraryFor(await readLibrary().catch(() => []), g.account.id) }); }
  const now = new Date().toISOString(), name = titleOf(b.prompt === "Build a world like this." ? plan.dna.merged.style.summary.split(/[.,]/)[0] : b.prompt);
  const project: Project = { id: newId("prj"), ownerId: g.account.id, name, prompt: b.prompt, createdAt: now, updatedAt: now, dna: null, activity: [], visual: plan.dna,
    messages: [{ id: newId("msg"), role: "user", text: b.prompt, at: now }, { id: newId("msg"), role: "core", text: `Read your reference: ${plan.dna.merged.style.summary} Built a playable world from it (${plan.blueprint.structures.length} buildings, ${plan.blueprint.vegetation.reduce((n, v) => n + v.spots.length, 0)} trees and bushes).${plan.dna.conflicts.length ? ` Note: ${plan.dna.conflicts.join(" ")}` : ""}`, at: now }],
    versions: [{ n: 1, at: now, summary: "World built from your reference", files: worldFiles(plan.blueprint, name, plan.dna.lock), findings: [], mode: "model" }], current: 1 };
  if (g.price > 0) { const chargeId = `visual_${crypto.randomBytes(6).toString("hex")}`; let paid = false; await store.updateAccount(g.account.id, (a) => { const r = reserve(a.ledger, chargeId, g.price, project.id); if (!r.ok) return false; a.ledger = settle(r.entries, chargeId, g.price, undefined, project.id); paid = true; }); if (!paid) return NextResponse.json({ error: `This costs ${g.price} credit${g.price === 1 ? "" : "s"}. Buy credits to continue.`, code: "credits" }, { status: 402 }); }
  await store.saveProject(project); await touch(g.account.id, "build");
  /* the world's own models, as one Director job the Lab runs at once (paid from the credits as it starts); made while the creator is in the world */
  try { const gens = generationsOf(plan.blueprint), at = new Date().toISOString(), st = await getSettings(), steps = [];
    if (painted) steps.push({ id: "s1", cap: "world.paint" as const, label: horizon ? "Painting the world's horizon, from your picture" : "Painting the world all around, from your picture", state: "queued" as const, needs: [], input: { needsApproval: true, horizon, from: "picture", brief: b.prompt.slice(0, 2000), look: plan.dna.merged.style.summary, ref: `visual-ref/${project.id}/${plan.dna.references[0].id}` }, usd: 0, estUsd: paintQuote("picture"), tries: 0, at });
    if (gens.length) { const q = produceQuote(gens); steps.push({ id: `s${steps.length + 1}`, cap: "world.models" as const, label: `Making the world's ${gens.length} own models`, state: "queued" as const, needs: [], input: { count: gens.length, needsApproval: true, ...(horizon || lib ? { reference: `visual-ref/${project.id}/${plan.dna.references[0].id}` } : {}) }, usd: 0, estUsd: q.directUsd, tries: 0, at }); }
    if (steps.length) { const j = await newJob(b.prompt, { mode: "world", subject: name, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "a world built from the creator's picture" }, steps, { project }, st.usdPerCredit);
      j.versions = [1]; j.versionBefore = 0; j.state = "running"; /* made at once, paid from the credits when it starts */ j.quote = quoteOf(steps, st.usdPerCredit); await saveJob(j); } } catch { /* the world stands without its models job; Assets can still make things */ }
  /* the references are kept apart from the project, so the comparison can see them again; they are the creator's, never shared */
  for (const [k, ref] of plan.dna.references.entries()) await store.putDoc(`visual-ref/${project.id}/${ref.id}`, { mime: b.images[k].mime, base64: b.images[k].base64 }).catch(() => {});
  await recordUsage({ kind: "build", ok: true, owner: g.account.id, projectId: project.id, projectName: name, calls: sink, startedAt: t0, note: "visual world" }).catch(() => {});
  return NextResponse.json({ id: project.id, name, style: plan.dna.merged.style, lock: plan.dna.lock, conflicts: plan.dna.conflicts, manifest: plan.manifest, estimate: plan.estimate, uncertain: plan.dna.merged.uncertain });
}

import { NextResponse } from "next/server";
import { blueprintOf } from "@/lib/visual/world";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { recordUsage } from "@/lib/usage";
import type { ModelCall } from "@/lib/anthropic";
import { understand, firstAsWorld, planAgent, plan, planFromImage, newJob, advance, readJobs, saveJob, jobView } from "@/lib/creation/director";
import { listAssets, assetView, getAsset, type Asset } from "@/lib/creation/assets";
import { readProduce } from "@/lib/visual/produce";
import { readScene } from "@/lib/creation/scene";
import { registryView } from "@/lib/creation/providers";
import { creationOpen } from "@/lib/creation/access";
import { envision, worldBrief, nameAfterVision } from "@/lib/creation/vision";
import { autoNamed } from "@/lib/creation/coder";
import { understand as understandRequest, briefLine, neverOf, scrubDeep } from "@/lib/creation/understand";
import { charge, priceOf, finalize } from "@/lib/creation/charge";
import { testTierWanted, TEST_WORLD_USD } from "@/lib/assets/test-tier";
import { isQuestion, factsOf, answerQuestion, introFor } from "@/lib/creation/companion";

export const dynamic = "force-dynamic";
export const maxDuration = 800; /* CODERSPEED: Vercel Pro with fluid compute; long AI steps (the coder) may run minutes */
const Body = z.object({ message: z.string().trim().min(2, "Write a little more.").max(8000, "That is longer than 8000 characters. Shorten it a little."), revise: z.string().max(48).optional(), selection: z.union([z.object({ kind: z.literal("object"), id: z.string().max(48), point: z.array(z.number()).max(3).optional() }), z.object({ kind: z.literal("point"), point: z.array(z.number()).length(3), name: z.string().max(80).optional() })]).nullable().optional(), approve: z.boolean().optional(), /** TESTMODE: an admin asks for a test world (ignored for everyone else) */ test: z.boolean().optional(), fromImage: z.string().max(48).optional(), kind: z.enum(["character", "creature", "building", "prop", "weapon", "vehicle"]).optional() });

/** A world's own models made before pictures were kept with them: their drawing, from the world's production record. */
async function withThumbs(project: string, list: Asset[]): Promise<Asset[]> { if (!list.some((a) => !a.thumb && a.source === "visual-world")) return list; const st = await readProduce(project).catch(() => null); return list.map((a) => (!a.thumb && a.source === "visual-world" && st?.items[a.id]?.picture ? { ...a, thumb: st.items[a.id].picture } : a)); }

/** Everything the Lab's creator panel shows: the jobs and their steps, the project's assets, what is placed in the world, and the history. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const open = await creationOpen(), v = project.versions.find((x) => x.n === project.current), jobs = await readJobs(project.id);
  return NextResponse.json({ open: open.ok, why: open.why ?? null, jobs: jobs.slice(-12).reverse().map(jobView), assets: (await withThumbs(project.id, await listAssets(project.id))).map(assetView), scene: v ? readScene(v.files).items : [], current: project.current,
    timeline: [...project.versions.map((x) => ({ at: x.at, kind: "version" as const, version: x.n, text: x.summary })), ...jobs.flatMap((j) => j.log.map((l) => ({ at: l.at, kind: "step" as const, version: null, text: l.msg })))].sort((a, b) => a.at.localeCompare(b.at)).slice(-80), providers: registryView() });
}

/**
 * One message to the Creation Director. It is understood, planned and priced. A plan with a price waits for { approve: true } (or the
 * creator approves the job later); a free one runs at once. The answer is the job: its steps, what they cost and what they changed.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const open = await creationOpen(); if (!open.ok) return NextResponse.json({ error: open.why, code: "closed" }, { status: 403 });
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: b.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const sink: ModelCall[] = [], t0 = Date.now(), ctx = { project, selection: b.data.selection ?? null }, s = await getSettings();
  let agentSummary = "", agentModels = -1;
  /* FIX-COMP: a question about a world that stands is answered by the companion, from what is really there and what really failed: never made, never priced */
  { const bpNow = blueprintOf(project.versions.find((v) => v.n === project.current)?.files ?? {});
    if (!b.data.revise && isQuestion(b.data.message)) { /* DETEMPLATE-2: a question never reaches the world agent or a paid card, with or without a world standing */ const recent = (await readJobs(project.id)).slice(-3).reverse().map((x) => ({ steps: x.steps.map((st) => ({ label: st.label, state: st.state, error: st.error ?? null })) }));
      const text = await answerQuestion(b.data.message, factsOf(bpNow, recent), { sink });
      const qj = await newJob(b.data.message, { mode: "agent", subject: b.data.message.slice(0, 300), kind: "prop", size: null, massive: false, where: { kind: "none" }, reason: "a question, answered" } as Parameters<typeof newJob>[1], [], ctx, s.usdPerCredit);
      qj.reply = text; qj.state = "done"; await saveJob(qj);
      await recordUsage({ kind: "change", ok: true, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: "creation director: question" }).catch(() => {});
      return NextResponse.json({ job: jobView(qj), price: 0 }); } }
  let intent = firstAsWorld(await understand(b.data.message, ctx, sink), b.data.message, ctx.project), steps = await plan(intent, ctx);
  /* a world made by the world engine (a blueprint, a painted place) is never rewritten as code: that would throw the world away */
  /* a world made by the world engine is never rewritten as code: what is asked of it is made and placed in it (a vehicle to drive, a thing, a building) */
  /* a world made by the world engine: whatever is asked (a vehicle, night and rain, a quest, foes, a new move, a building, a thing) is done in it
     by the world assistant, never refused and never rewritten as code. A plain edit of a selected thing stays the quick edit. */
  if (["build", "place", "gameplay", "edit", "asset"].includes(intent.mode) /* "remake my hero", "make me a dragon": in a world these are the assistant's, never a reuse of what stands */ && !(intent.mode === "edit" && intent.target && intent.edits && Object.keys(intent.edits).length) && blueprintOf(project.versions.find((v) => v.n === project.current)?.files ?? {})) { intent = { ...intent, mode: "agent", subject: b.data.message.slice(0, 2000) }; const ag = await planAgent(b.data.message.slice(0, 2000), ctx, sink); steps = ag.steps; agentSummary = ag.summary; agentModels = ag.models; } /* priced from its plan: the creator sees what will be made and what it costs before saying yes */
  if (b.data.fromImage) { const img = await getAsset(project.id, b.data.fromImage); if (!img || img.type !== "image") return NextResponse.json({ error: "That picture is not in this project." }, { status: 404 }); const kind = b.data.kind ?? (intent.kind === "image" ? "prop" : intent.kind); intent = { ...intent, mode: "asset", subject: img.name, kind }; steps = planFromImage(img, kind, intent.size ?? (kind === "building" ? 8 : kind === "character" ? 1.8 : 1.4)); }
  /* a change to a vision not yet built: the same world, the creator's words plus what they want different; the old one is set aside */
  const old = b.data.revise ? (await readJobs(project.id)).find((x) => x.id === b.data.revise && x.state === "awaiting-approval" && x.vision) : undefined;
  const message = old ? `${old.message}\n\nThe creator changes: ${b.data.message}`.slice(0, 8000) : b.data.message;
  if (old) { intent = old.intent; steps = await plan(intent, ctx); old.state = "cancelled"; old.log.push({ at: new Date().toISOString(), msg: "Replaced by a changed vision." }); await saveJob(old); }
  let j = await newJob(message, intent, steps, ctx, s.usdPerCredit); if (agentSummary) j.summary = agentSummary;
  /* FIX-COMP: a change gets the companion's words first: what it understood and what it will do */
  if (intent.mode === "agent") { const bpNow = blueprintOf(project.versions.find((v) => v.n === project.current)?.files ?? {}); j.reply = await introFor(b.data.message, agentSummary, factsOf(bpNow, []), { sink }).catch(() => undefined); }
  if ((old?.testTier) || testTierWanted({ account: await store.findAccount(project.ownerId).catch(() => null), flag: b.data.test ?? null, settings: s })) { j.testTier = true; j.log.push({ at: new Date().toISOString(), msg: `Test world: made by the cheapest makers, at most about ${TEST_WORLD_USD.toFixed(2)} USD of its own models.` }); } /* TESTMODE: admins only */
  /* a world is never built blind: Promis first says what it will create, and the creator says yes (or changes it) */
  if (intent.mode === "world") {
    /* front AI: the request is understood first (the model may look up what it does not know); the vision, the game and the land read the brief, and the rules only check it */
    const u = await understandRequest(old ? old.message : message, { sink }); j.brief = u.brief; if (u.note) j.log.push({ at: new Date().toISOString(), msg: u.note }); if (u.error) { console.error(`[understand] ${u.error}`); j.log.push({ at: new Date().toISOString(), msg: j.testTier ? `The AI could not read this request: ${u.error.slice(0, 200)}` : "Promis could not reach its AI to read this request, so it was read by simple rules. Try again in a few minutes for a world made from your idea." }); } if (u.brief.checked.length) j.log.push({ at: new Date().toISOString(), msg: `Checked against your words: ${u.brief.checked.slice(0, 3).join("; ")}.` });
    if (u.brief.question && u.brief.confidence < 0.5) j.question = { text: u.brief.question.text, choices: u.brief.question.choices.slice(0, 4), at: new Date().toISOString() }; /* front UX: shown with the vision as a card; an answer changes the vision before anything is built */
    if (u.brief.question) j.log.push({ at: new Date().toISOString(), msg: `One question before building: ${u.brief.question.text}${u.brief.question.choices.length ? ` (${u.brief.question.choices.join(" / ")})` : ""}` });
    const line = briefLine(u.brief);
    const auto = autoNamed(project.name, project.prompt ?? message); /* LF6: an auto name (the prompt's first word) is never handed to the vision model */ j.vision = scrubDeep(await envision(old ? old.message : message, { name: auto ? undefined : project.name, sink, before: old?.vision, change: old ? b.data.message : undefined, brief: u.brief.by === "model" ? line : undefined }), neverOf(u.brief)); const w = j.steps.find((x) => x.cap === "world.fromText"); if (w) w.input.prompt = worldBrief(message, j.vision, line); if (!old) { const nn = nameAfterVision(project.name, auto, j.vision.title); if (nn) { try { const fresh = (await store.getProject(project.id, project.ownerId)) ?? project; fresh.name = nn; project.name = nn; await store.saveProject(fresh); } catch { /* the old name stays */ } } } }
  /* models asked for by name are made at once and paid from the credits; only a new world waits, for its vision */
  const price = await priceOf(j), now = !j.vision && (intent.mode === "asset" || intent.mode === "image" || (intent.mode === "agent" && agentModels === 0)); /* a change that makes no 3D model is small: it goes in at once; one that makes models waits for a yes on its real price */ j.price = price; if (price > 0 || j.vision) j.state = "awaiting-approval"; else j.state = "running";
  if ((price > 0 || j.vision) && (b.data.approve || now)) { const c = await charge(j); if (!c.ok) { await saveJob(j); return NextResponse.json({ error: c.error, code: c.code, job: jobView(j), price }, { status: c.status }); } j.state = "running"; if (j.vision) j.preapproved = true; }
  await saveJob(j); if (j.state === "running") { j = await advance(j, project, { pay: charge, sink, budgetMs: 35000, usdPerCredit: (await getSettings()).usdPerCredit }); if (await finalize(j)) await saveJob(j); }
  await recordUsage({ kind: "change", ok: true, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: `creation director: ${intent.mode}` }).catch(() => {});
  return NextResponse.json({ job: jobView(j), price });
}

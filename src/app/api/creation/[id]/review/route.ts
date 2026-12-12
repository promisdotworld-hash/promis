import { NextResponse } from "next/server";
import { z } from "zod";
import { blueprintOf, worldFiles } from "@/lib/visual/world";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { recordUsage, costOf } from "@/lib/usage";
import { hasModel, type ModelCall } from "@/lib/anthropic";
import { newJob, advance, saveJob, earlierWorlds, type Step } from "@/lib/creation/director";
import { readProduce, makeUsd } from "@/lib/visual/produce";
import { creationOpen } from "@/lib/creation/access";
import { runReview, reviewView, reviewKey, type ReviewDoc, type Deps } from "@/lib/review/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/* Does the built world match the creator's words? GET: the last review. POST: runs the next round (at most two), with the Lab's pictures when it has them.
   Free fixes go in by themselves on the first round through the world assistant's own path; paid ones are only listed, with their price. */
const Body = z.object({ images: z.array(z.object({ data: z.string().max(400_000) })).max(4).optional(), restart: z.boolean().optional() });
const files = (p: Awaited<ReturnType<typeof store.getProject>>) => p?.versions.find((v) => v.n === p.current)?.files ?? {};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  return NextResponse.json({ review: reviewView(await store.getDoc<ReviewDoc>(reviewKey(project.id))) }, { headers: { "cache-control": "no-store" } });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const open = await creationOpen(); if (!open.ok) return NextResponse.json({ error: open.why ?? "Not open" }, { status: 403 });
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const len = Number(req.headers.get("content-length") || 0); if (len > 1_800_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const b = Body.safeParse(await req.json().catch(() => ({}))); if (!b.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const sink: ModelCall[] = [], t0 = Date.now(), s = await getSettings();
  const deps: Deps = { getDoc: (k) => store.getDoc(k), putDoc: (k, v) => store.putDoc(k, v), model: hasModel(), earlier: (p) => earlierWorlds(p), usdOf: (calls) => costOf(null, calls) ?? 0, prices: { thing: makeUsd("prop", process.env, "w-thing"), figure: makeUsd("character") },
    /* the land planned again: a new version of the same world (its files with the new blueprint), nothing made anew */
    commitLand: async (p, bp, line) => { const fresh = (await store.getProject(p.id, p.ownerId)) ?? p, n = Math.max(0, ...fresh.versions.map((v) => v.n)) + 1, at = new Date().toISOString(), lock = (fresh.visual as { lock?: Parameters<typeof worldFiles>[2] } | undefined)?.lock;
      fresh.versions.push({ n, at, summary: `Land planned again: ${line}`.slice(0, 200), files: { ...files(fresh), ...worldFiles(bp, fresh.name || "World", lock) }, findings: [], mode: "model" }); fresh.current = n; fresh.updatedAt = at; await store.saveProject(fresh); Object.assign(p, fresh); return n; },
    world: async (p) => { const st = await readProduce(p.id).catch(() => null); return { bp: blueprintOf(files(p)), made: Object.entries(st?.items ?? {}).filter(([, v]) => v.state === "done").map(([k]) => k) }; },
    /* the same path a chat change takes: a job with one world.agent step that carries its operations, so the model is not asked again and the Lab applies it live */
    applyFree: async (p, ops, line) => { const step: Step = { id: "s1", cap: "world.agent", label: "Bringing the world closer to your words", state: "queued", needs: [], input: { message: `Reviewer: ${line}`, selection: null, ops, answer: "Brought the world closer to your description." }, usd: 0, estUsd: 0, tries: 0, at: new Date().toISOString() };
      let j = await newJob(`Reviewer: ${line}`.slice(0, 300), { mode: "agent", subject: line.slice(0, 200), kind: "prop", size: null, massive: false, where: { kind: "none" }, reason: "the reviewer's free fixes" }, [step], { project: p, selection: null }, s.usdPerCredit);
      j.state = "running"; j.summary = "Bringing the world closer to your words"; await saveJob(j); j = await advance(j, p, { sink, budgetMs: 25000, usdPerCredit: s.usdPerCredit }); await saveJob(j); return j.id; } };
  const r = await runReview(project, { images: b.data.images?.map((i) => ({ mediaType: "image/jpeg" as const, data: i.data.replace(/^data:image\/\w+;base64,/, "") })), restart: b.data.restart }, deps, sink);
  if (sink.length) await recordUsage({ kind: "review", ok: true, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: "world reviewer" }).catch(() => {});
  return NextResponse.json({ review: reviewView(r.doc), ran: r.ran, needsPictures: r.needsPictures }, { headers: { "cache-control": "no-store" } });
}

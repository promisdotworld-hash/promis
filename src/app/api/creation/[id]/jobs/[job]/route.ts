import { clearProduceFailed } from "@/lib/visual/produce";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { recordUsage } from "@/lib/usage";
import type { ModelCall } from "@/lib/anthropic";
import { advance, readJobs, saveJob, jobView } from "@/lib/creation/director";
import { creationOpen } from "@/lib/creation/access";
import { charge, priceOf, finalize } from "@/lib/creation/charge";

export const dynamic = "force-dynamic";
export const maxDuration = 800; /* CODERSPEED: Vercel Pro with fluid compute; long AI steps (the coder) may run minutes */
const load = async (id: string, job: string) => { const project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return null; const j = (await readJobs(project.id)).find((x) => x.id === job); return j ? { project, j } : null; };

/** Approves a waiting job ({ approve: true }) or moves a running one on. Called again until the job is done or waits on the browser. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; job: string }> }) {
  const { id, job } = await params, got = await load(id, job); if (!got) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const open = await creationOpen(); if (!open.ok) return NextResponse.json({ error: open.why, code: "closed" }, { status: 403 });
  const b = z.object({ approve: z.boolean().optional(), retry: z.boolean().optional() }).safeParse(await req.json().catch(() => ({}))); let { j } = got; const sink: ModelCall[] = [], t0 = Date.now();
  /* a job that failed (a maker out of credit, a provider down) is tried again from where it stopped: what failed and what waited on it run
     again, and are paid for again (what was held for them went back when the job failed) */
  /* FIX-COMP: "Try again" works on a job that finished with a failed step too (live, the models step failed in a world that was otherwise built, and the button did nothing) */
  if (b.success && b.data.retry && (j.state === "failed" || ((j.state === "done" || j.state === "running") && j.steps.some((x) => x.state === "failed")))) { const again = j.steps.filter((x) => x.state === "failed" || x.state === "skipped"); if (again.some((x) => x.cap === "world.models")) await clearProduceFailed(j.projectId).catch(() => 0); for (const x of again) { x.state = "queued"; x.tries = 0; x.error = undefined; } j.approved = (j.approved ?? []).filter((id) => !again.some((x) => x.id === id)); j.state = "running"; j.log.push({ at: new Date().toISOString(), msg: "Tried again." }); await saveJob(j); }
  /* a world's own models never wait for a yes: they are paid from the credits and made; only running out of credits stops them */
  const models = j.versions.length > 0 && j.steps.some((x) => x.cap === "world.models" && x.input.needsApproval && !(j.approved ?? []).includes(x.id));
  if (j.state === "awaiting-approval") { if (!(models && !j.short) && (!b.success || !b.data.approve)) return NextResponse.json({ error: `This costs ${await priceOf(j)} credits. Approve to start.`, code: "approve", job: jobView(j) }, { status: 402 }); const c = await charge(j); if (!c.ok) { if (models) { j.short = true; await saveJob(j); } return NextResponse.json({ error: c.error, code: c.code, job: jobView(j) }, { status: c.status }); } j.state = "running"; if (j.vision) j.preapproved = true; await saveJob(j); }
  j.short = false; j = await advance(j, got.project, { pay: charge, sink, budgetMs: 30000, usdPerCredit: (await getSettings()).usdPerCredit }); if (await finalize(j)) await saveJob(j);
  if (sink.length) await recordUsage({ kind: "change", ok: true, owner: got.project.ownerId, projectId: got.project.id, projectName: got.project.name, calls: sink, startedAt: t0, note: "creation director" }).catch(() => {});
  return NextResponse.json({ job: jobView(j) });
}
/** Cancels a job. Steps already applied stay as versions (restore an earlier version to undo them); credits for a job that made nothing are returned. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; job: string }> }) {
  const { id, job } = await params, got = await load(id, job); if (!got) return NextResponse.json({ error: "Not found" }, { status: 404 }); const { j } = got;
  if (["done", "failed", "cancelled"].includes(j.state)) return NextResponse.json({ job: jobView(j) });
  for (const s of j.steps) if (!["done", "validated", "applied", "asset-ready", "failed", "skipped"].includes(s.state)) s.state = "cancelled";
  j.state = "cancelled"; j.log.push({ at: new Date().toISOString(), msg: "Cancelled by the creator." });
  await finalize(j).catch(() => false); /* nothing made: every held credit goes back */
  return NextResponse.json({ job: jobView(await saveJob(j)) });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { gate, touch } from "@/lib/accounts";
import { reserve, settle } from "@/lib/ledger";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { hasModel, type ModelCall } from "@/lib/anthropic";
import { recordUsage } from "@/lib/usage";
import { compareWorld, applyOps, type Op } from "@/lib/visual/compare";
import { blueprintOf, worldFiles } from "@/lib/visual/world";
import { TIERS } from "@/lib/visual/blueprint";

export const dynamic = "force-dynamic";
export const maxDuration = 90;
const Body = z.object({ captures: z.array(z.object({ view: z.string().max(40), data: z.string().min(200).max(2_000_000) })).min(1).max(4) });

/**
 * One refinement pass: the browser sends captures of the running world (window.__bp.capture), they are compared with the reference, and a
 * new version is written with only the targeted fixes. The best scoring version is remembered; a worse one is kept in history but not
 * made current. At most the tier's number of passes.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project || !project.visual) return NextResponse.json({ error: "Not a world built from a reference." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  if (!hasModel()) return NextResponse.json({ error: "Comparing is not connected on this deployment. Missing: ANTHROPIC_API_KEY." }, { status: 503 });
  const dna = project.visual, passes = dna.blueprints.filter((b) => b.score != null).length; if (passes > TIERS[dna.tier].refine) return NextResponse.json({ error: `The ${TIERS[dna.tier].label} tier includes ${TIERS[dna.tier].refine} refinement passes, and they are spent. Upgrade the tier for more.`, code: "passes" }, { status: 402 });
  const g = await gate("change"); if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
  const v = project.versions.find((x) => x.n === project.current), bp = v ? blueprintOf(v.files) : null; if (!bp) return NextResponse.json({ error: "This version has no blueprint." }, { status: 409 });
  const world = dna.references.find((r) => r.role === "world") ?? dna.references[0], ref = await store.getDoc<{ mime: "image/png" | "image/jpeg" | "image/webp"; base64: string }>(`visual-ref/${project.id}/${world.id}`);
  if (!ref) return NextResponse.json({ error: "The reference image is no longer stored." }, { status: 410 });
  if (g.price > 0) { const chargeId = `refine_${crypto.randomBytes(6).toString("hex")}`; let paid = false; await store.updateAccount(g.account.id, (a) => { const r = reserve(a.ledger, chargeId, g.price, project.id); if (!r.ok) return false; a.ledger = settle(r.entries, chargeId, g.price, undefined, project.id); paid = true; }); if (!paid) return NextResponse.json({ error: `A refinement pass costs ${g.price} credit${g.price === 1 ? "" : "s"}. Buy credits to continue.`, code: "credits" }, { status: 402 }); }
  const sink: ModelCall[] = [], t0 = Date.now(), caps = parsed.data.captures.map((c) => ({ view: c.view, base64: c.data.replace(/^data:image\/\w+;base64,/, "") }));
  const cmp = await compareWorld(ref, caps, bp, { sink, signal: req.signal });
  const best = Math.max(-1, ...dna.blueprints.map((b) => b.score ?? -1)), kept = cmp.overall >= best, now = new Date().toISOString();
  dna.blueprints = dna.blueprints.map((b) => (b.n === bp.n ? { ...b, score: cmp.overall } : b));
  /* the next version starts from the best one so far: a pass that made things worse is not built upon */
  const baseV = kept ? v! : project.versions.find((x) => x.n === dna.blueprints.filter((b) => b.score === best)[0]?.n) ?? v!, base = blueprintOf(baseV.files) ?? bp;
  const { next, changed } = applyOps(base, cmp.mismatches.map((m) => m.op).filter((o): o is Op => !!o)); next.n = Math.max(...project.versions.map((x) => x.n)) + 1;
  if (!cmp.pass && changed.length) { project.versions.push({ n: next.n, at: now, summary: `Refined against the reference: ${changed.join(", ")}`.slice(0, 300), files: worldFiles(next, project.name, dna.lock), findings: [], mode: "model" }); project.current = next.n; dna.blueprints.push({ n: next.n, at: now, reason: changed.join(", ").slice(0, 240), score: null }); }
  project.updatedAt = now; await store.saveProject(project); await touch(g.account.id, "change");
  await recordUsage({ kind: "change", ok: true, owner: g.account.id, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: "visual refine" }).catch(() => {});
  return NextResponse.json({ score: cmp.overall, pass: cmp.pass, scores: cmp.scores, measured: cmp.measured, mismatches: cmp.mismatches, changed, kept, current: project.current });
}

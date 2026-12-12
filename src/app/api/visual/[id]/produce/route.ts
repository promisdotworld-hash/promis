import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { gate, touch, addSpend } from "@/lib/accounts";
import { isAdmin } from "@/lib/usage";
import { reserve, settle } from "@/lib/ledger";
import { blueprintOf, generationsOf } from "@/lib/visual/world";
import { step, readProduce, produceConnected, produceQuote, markProducePaid } from "@/lib/visual/produce";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const Body = z.object({ approve: z.boolean().optional(), share: z.boolean().optional() });

async function load(id: string) {
  const project = await store.getProject(id, await getSession()).catch(() => null);
  const v = project?.versions.find((x) => x.n === project.current), bp = v ? blueprintOf(v.files) : null;
  return { project, bp, gens: bp ? generationsOf(bp) : [] };
}
const view = (gens: ReturnType<typeof generationsOf>, st: Awaited<ReturnType<typeof readProduce>>, quote: ReturnType<typeof produceQuote>, open: boolean) => {
  const paid = new Set(st.paid ?? []), items = gens.map((g) => ({ id: g.id, kind: g.kind, uses: g.uses.length, state: st.items[g.id]?.state ?? "planned", error: st.items[g.id]?.error ?? null }));
  return { open, total: gens.length, done: items.filter((i) => i.state === "done").length, failed: items.filter((i) => i.state === "failed").length, unpaid: gens.filter((g) => !paid.has(g.id)).length, price: quote.credits, items, updatedAt: st.updatedAt };
};

/** Where the models of a world built from a reference stand, and what the ones not yet paid for would cost. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { project, gens } = await load(id); if (!project || !project.visual) return NextResponse.json({ error: "Not a world built from a reference." }, { status: 404 });
  const s = await getSettings(), st = await readProduce(project.id), paid = new Set(st.paid ?? []), open = s.models3d === "all" || (s.models3d === "team" && (await isAdmin()).ok);
  return NextResponse.json(view(gens, st, produceQuote(gens.filter((g) => !paid.has(g.id)), s.usdPerCredit), open));
}

/**
 * Makes every model the world asks for, in the style of its reference. The first call needs { approve: true } and charges once for every
 * model not yet paid for; a model that fails is tried again by another maker for nothing. Each call works for under a minute and answers
 * with where things stand, so the page calls again until nothing is left. Finished models are served to the game where its files point.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { project, gens } = await load(id); if (!project || !project.visual) return NextResponse.json({ error: "Not a world built from a reference." }, { status: 404 });
  if (!gens.length) return NextResponse.json({ error: "This world asks for no models of its own." }, { status: 400 });
  const b = Body.safeParse(await req.json().catch(() => ({}))).data ?? {}, s = await getSettings(), team = (await isAdmin()).ok;
  if (s.models3d === "off" || (s.models3d === "team" && !team)) return NextResponse.json({ error: "Making a world's own 3D models is not open yet." }, { status: 403 });
  const conn = produceConnected(); if (!conn.ok) return NextResponse.json({ error: `3D models are not connected on this deployment. Missing: ${conn.missing.join(", ")}.` }, { status: 503 });
  const world = project.visual.references.find((r) => r.role === "world") ?? project.visual.references[0], ref = world ? await store.getDoc<{ mime: string; base64: string }>(`visual-ref/${project.id}/${world.id}`) : null;
  if (!ref) return NextResponse.json({ error: "The reference image is no longer stored, so new models cannot match it." }, { status: 410 });
  let st = await readProduce(project.id); const paid = new Set(st.paid ?? []), owed = gens.filter((g) => !paid.has(g.id));
  if (owed.length) {
    const quote = produceQuote(owed, s.usdPerCredit); if (!b.approve) return NextResponse.json({ error: `Making ${owed.length} model${owed.length === 1 ? "" : "s"} costs ${quote.credits} credit${quote.credits === 1 ? "" : "s"}. Approve to start.`, code: "approve", price: quote.credits }, { status: 402 });
    const g = await gate("models"); if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
    if (g.price > 0 && quote.credits > 0) { const chargeId = `vmodels_${crypto.randomBytes(6).toString("hex")}`; let ok = false; await store.updateAccount(g.account.id, (a) => { const r = reserve(a.ledger, chargeId, quote.credits, project.id); if (!r.ok) return false; a.ledger = settle(r.entries, chargeId, quote.credits, undefined, project.id); ok = true; }); if (!ok) return NextResponse.json({ error: `This costs ${quote.credits} credits. Buy credits to continue.`, code: "credits" }, { status: 402 }); }
    await touch(g.account.id, "models"); await markProducePaid(project.id, owed.map((x) => x.id));
  }
  const before = st.spentUsd; /* every generation is paid for by now */
  st = await step(project.id, project.ownerId, gens, ref, project.visual.lock, { budgetMs: 45000, share: !!b.share, ...(typeof project.assetCapUsd === "number" ? { capUsd: project.assetCapUsd } : {}) });
  await addSpend(Math.max(0, st.spentUsd - before)).catch(() => {});
  return NextResponse.json(view(gens, st, produceQuote([], s.usdPerCredit), true));
}

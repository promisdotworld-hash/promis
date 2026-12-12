import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import type { ModelCall } from "@/lib/anthropic";
import { recordUsage } from "@/lib/usage";
import { blueprintOf, generationsOf, planWorldFromText } from "@/lib/visual/world";
import { buildKit } from "@/lib/visual/kit";
import { skylineFor, applyMotion, firstGeneration } from "@/lib/visual/library";
import { TIERS } from "@/lib/visual/blueprint";
import { produceQuote } from "@/lib/visual/produce";
import { paintQuote, placeOf } from "@/lib/visual/paint";
import { designPlay, playForBlueprint } from "@/lib/creation/firstplay";
import { newJob, saveJob, jobView, quoteOf, type Step } from "@/lib/creation/director";
import { creationOpen } from "@/lib/creation/access";
import { startNextPlace } from "@/lib/creation/next-place";
import { charge, priceOf } from "@/lib/creation/charge";

export const dynamic = "force-dynamic";
export const maxDuration = 800; /* CODERSPEED: Vercel Pro with fluid compute; long AI steps (the coder) may run minutes */

/**
 * The next place of a painted world: where the way out of the first place leads. Promis paints it (in the same look, from what the first
 * place said comes next), gives it its own first play, and opens it once it is painted; the earlier place stays in History.
 * GET says what it is and what it costs; POST { approve: true } starts it (charged as a new world plus its painting and models).
 */
const load = async (id: string) => { const project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return null; const v = project.versions.find((x) => x.n === project.current); const bp = v ? blueprintOf(v.files) : null; return bp?.play && (bp.paint || bp.skyline) ? { project, bp } : { project, bp: null }; };
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, got = await load(id); if (!got) return NextResponse.json({ error: "Not found" }, { status: 404 }); if (!got.bp) return NextResponse.json({ error: "Only a painted world has a next place." }, { status: 400 });
  const s = await getSettings(), est = (got.bp.skyline ? 0 : paintQuote("words")) + 0.6, credits = s.prices.build + quoteOf([{ estUsd: est } as Step], s.usdPerCredit).credits;
  return NextResponse.json({ name: got.bp.play!.next.name, ask: got.bp.play!.next.ask, place: (got.bp.paint?.place ?? got.bp.place ?? 1) + 1, credits });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, got = await load(id); if (!got) return NextResponse.json({ error: "Not found" }, { status: 404 }); if (!got.bp) return NextResponse.json({ error: "Only a painted world has a next place." }, { status: 400 });
  const open = await creationOpen(); if (!open.ok) return NextResponse.json({ error: open.why, code: "closed" }, { status: 403 });
  const b = z.object({ approve: z.boolean().optional(), credits: z.number().finite().min(0).optional() }).safeParse(await req.json().catch(() => ({}))); if (!b.success || !b.data.approve) return NextResponse.json({ error: "Approve to build the next place.", code: "approve" }, { status: 402 });
  const r = await startNextPlace(got.project, got.bp, { max: b.data.credits }); if (!r.ok) return NextResponse.json({ error: r.error, code: r.code, job: r.job, price: r.price }, { status: r.status });
  return NextResponse.json({ job: r.job });
}

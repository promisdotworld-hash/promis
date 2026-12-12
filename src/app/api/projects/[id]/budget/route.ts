import { NextResponse } from "next/server";
import { z } from "zod";
import { store } from "@/lib/store";
import { getSession } from "@/lib/session";
import { readProduce, cacheSavings, worldWeight } from "@/lib/visual/produce";
import { readCache, cacheReport } from "@/lib/assets/cache";

export const dynamic = "force-dynamic";
/* A project's hard budget for made assets: its owner sets a cap in USD (or lifts it), and reads what is spent. Nothing paid is started past it. */
const Body = z.object({ capUsd: z.number().min(0).max(10000).nullable() });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const st = await readProduce(project.id), cap = typeof project.assetCapUsd === "number" ? project.assetCapUsd : null;
  return NextResponse.json({ capUsd: cap, spentUsd: +st.spentUsd.toFixed(3), leftUsd: cap == null ? null : +Math.max(0, cap - st.spentUsd).toFixed(3), cache: { ...cacheSavings(st), all: cacheReport(await readCache().catch(() => ({}))) } /* an estimate: what the cached things would have cost */, weight: worldWeight(st), items: Object.entries(st.items).map(([k, v]) => ({ id: k, state: v.state, usd: +(v.usd || 0).toFixed(3), provider: v.provider, ...(v.note ? { note: v.note } : {}), ...(v.parts ? { parts: v.parts } : {}), ...(v.bytes ? { bytes: v.bytes } : {}), ...(v.sheet ? { sheet: v.sheet, cell: v.cell } : {}), ...(v.error ? { error: String(v.error).slice(0, 160) } : {}) })) }, { headers: { "cache-control": "no-store" } });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, owner = await getSession(), b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: "capUsd must be a number of dollars, or null to lift the cap" }, { status: 400 });
  const p = await store.updateProject(id, owner, (q) => { if (b.data.capUsd == null) delete q.assetCapUsd; else q.assetCapUsd = +b.data.capUsd.toFixed(2); }); if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true, capUsd: p.assetCapUsd ?? null });
}

import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import type { DayStats } from "@/lib/cloud";

export const dynamic = "force-dynamic";
/** Visits to the published site per day, counted by the site itself. The last thirty days. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const project = await store.getProject((await ctx.params).id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 86400_000).toISOString().slice(0, 10));
  const docs = await Promise.all(days.map((d) => store.getDoc<DayStats>(`cloud/${project.id}/stats/${d}.json`)));
  const pages: Record<string, number> = {};
  for (const d of docs) for (const [p, n] of Object.entries(d?.pages ?? {})) pages[p] = (pages[p] ?? 0) + n;
  const series = days.map((day, i) => ({ day, views: docs[i]?.views ?? 0, visitors: docs[i]?.visitors.length ?? 0 }));
  const [meter, players] = await Promise.all([store.getDoc<{ count: number }>(`cloud/${project.id}/ai-meter.json`), store.listDocs(`cloud/${project.id}/league/p/`).then((l) => l.length).catch(() => 0)]);
  return NextResponse.json({ series, views: series.reduce((s, x) => s + x.views, 0), visitors: series.reduce((s, x) => s + x.visitors, 0), today: series.at(-1), pages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([page, views]) => ({ page, views })), agentMessages: meter?.count ?? 0, leaguePlayers: players });
}

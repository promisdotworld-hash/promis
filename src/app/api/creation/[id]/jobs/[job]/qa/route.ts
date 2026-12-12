import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { readJobs, recordQa, jobView } from "@/lib/creation/director";

export const dynamic = "force-dynamic";
const Check = z.object({ name: z.string().max(60), ok: z.boolean(), detail: z.string().max(400) });
const Body = z.object({ step: z.string().max(8), report: z.object({ ok: z.boolean(), items: z.array(z.object({ id: z.string().max(48), ok: z.boolean(), checks: z.array(Check).max(12) })).max(60), at: z.string().max(40).optional(), construction: z.record(z.string(), z.unknown()).optional() }) });

/** The running game's own test of what a job changed (measured in the creator's browser, free). A clear failure is fixed once and tested again. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; job: string }> }) {
  const { id, job } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const j = (await readJobs(project.id)).find((x) => x.id === job); if (!j) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: b.error.issues[0]?.message ?? "Invalid report" }, { status: 400 });
  try { return NextResponse.json({ job: jobView(await recordQa(j, project, b.data.step, b.data.report)) }); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
}

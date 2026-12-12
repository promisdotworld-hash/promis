import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { cleanReport } from "@/lib/playtest";

export const dynamic = "force-dynamic";
/**
 * Stores the play-test the Lab ran on a version, in the creator's own browser. Free: no model call. Only the owner can write it,
 * and the report is checked field by field before it is kept on the version it was run on.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getSession();
  const { id } = await params;
  const project = await store.getProject(id, owner).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const body = z.object({ version: z.number().int().positive(), report: z.unknown() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Bad report" }, { status: 400 });
  const report = cleanReport(body.data.report);
  if (!report) return NextResponse.json({ error: "Bad report" }, { status: 400 });
  let found = false;
  await store.updateProject(project.id, project.ownerId, (p) => { const v = p.versions.find((x) => x.n === body.data.version); if (v) { v.playtest = report; found = true; } });
  if (!found) return NextResponse.json({ error: "Version not found" }, { status: 404 });
  return NextResponse.json({ ok: true, report });
}

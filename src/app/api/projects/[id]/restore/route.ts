import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store, newId } from "@/lib/store";

export const dynamic = "force-dynamic";
/** Restoring is free: it points the project at an existing snapshot. No model call, no credits. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getSession();
  const { id } = await params;
  const project = await store.getProject(id, owner).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const body = z.object({ version: z.number().int().positive() }).safeParse(await req.json().catch(() => null));
  const v = body.success ? project.versions.find((x) => x.n === body.data.version) : null;
  if (!v) return NextResponse.json({ error: "Version not found" }, { status: 404 });
  await store.updateProject(project.id, project.ownerId, (p) => {
    p.current = v.n;
    p.messages.push({ id: newId("msg"), role: "core", text: `Restored version ${v.n}. Files only: Project DNA keeps its latest revision.`, at: new Date().toISOString() });
  });
  return NextResponse.json({ ok: true });
}

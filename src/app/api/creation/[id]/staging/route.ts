/** The staging stage of a project that has nothing built yet (see src/lib/creation/staging.ts): files for the world view to run. */
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { stagingFiles } from "@/lib/creation/staging";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  return NextResponse.json({ files: stagingFiles(project.prompt, project.name) });
}

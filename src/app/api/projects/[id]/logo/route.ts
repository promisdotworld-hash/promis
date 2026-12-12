import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
/** Publishes the project's generated mark at a public URL so a launchpad can display it. Only the mark becomes public. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  const v = project?.versions.find((x) => x.n === project.current);
  const path = v && Object.keys(v.files).find((k) => k.endsWith("logo.svg"));
  const svg = path ? v!.files[path] : "";
  if (!project || !svg || !/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg) || svg.length > 60000) return NextResponse.json({ error: "This project has no mark to publish." }, { status: 404 });
  await store.cacheSet(`logo_${project.id}`, svg);
  return NextResponse.json({ url: `${new URL(req.url).origin}/api/logo/${project.id}` });
}

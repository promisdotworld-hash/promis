import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { coverKey, readUpload } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
type Doc = { base64: string; at: string };

/** The project's picture (?k=still) or its few seconds of film (?k=clip), for its owner only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, k = new URL(req.url).searchParams.get("k") === "clip" ? "clip" : "still";
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return new NextResponse(null, { status: 404 });
  const d = await store.getDoc<Doc>(coverKey(project.id, k)).catch(() => null);
  if (!d?.base64) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(d.base64, "base64")), { headers: { "content-type": k === "clip" ? "video/webm" : "image/webp", "cache-control": "private, max-age=300" } });
}

/** Keeps a picture or film the Lab took from the running game. One of each per project: the newest replaces the last. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { still?: unknown; clip?: unknown } | null;
  const kind = body?.clip !== undefined ? "clip" : "still", buf = readUpload(kind, kind === "clip" ? body?.clip : body?.still);
  if (!buf) return NextResponse.json({ error: "Not a picture or film from the preview." }, { status: 400 });
  await store.putDoc(coverKey(project.id, kind), { base64: buf.toString("base64"), at: new Date().toISOString() });
  return NextResponse.json({ ok: true });
}

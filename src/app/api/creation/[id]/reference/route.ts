import { getSession } from "@/lib/session";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
/** The picture a world was built from (its first reference), for its creator only: the Lab shows it while the world takes its place. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null), ref = project?.visual?.references?.[0];
  if (!project || !ref) return new Response("Not found", { status: 404 });
  const doc = await store.getDoc<{ mime: string; base64: string }>(`visual-ref/${project.id}/${ref.id}`).catch(() => null); if (!doc) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(doc.base64, "base64")), { headers: { "content-type": doc.mime, "cache-control": "private, max-age=3600" } });
}

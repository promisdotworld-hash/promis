import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { imageKey } from "@/lib/creation/assets";

export const dynamic = "force-dynamic";
/** A picture from the project's asset registry (made in Vision Studio), for its owner. */
export async function GET(_req: Request, { params }: { params: Promise<{ project: string; id: string }> }) {
  const { project, id } = await params, p = await store.getProject(project, await getSession()).catch(() => null); if (!p) return new Response("Not found", { status: 404 });
  const d = await store.getDoc<{ mime: string; base64: string }>(imageKey(p.id, id)); if (!d) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(d.base64, "base64")), { headers: { "content-type": d.mime, "cache-control": "private, max-age=3600" } });
}

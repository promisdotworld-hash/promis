import { currentAccount } from "@/lib/accounts";
import { readFile } from "@/lib/promis3d-server";
export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentAccount(), { id } = await params; if (!me || !/^j3d_[a-f0-9]{18}$/.test(id)) return new Response("Not found", { status: 404 });
  const glb = await readFile(id, me.id); if (!glb) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(glb), { headers: { "content-type": "model/gltf-binary", "content-disposition": `attachment; filename="promis-${id.slice(4, 12)}.glb"`, "cache-control": "private, max-age=3600" } });
}

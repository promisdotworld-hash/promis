import { readModelFile } from "@/lib/game-models";
export const dynamic = "force-dynamic";
/** A game's own model, for the preview in The Lab. The preview runs in a sealed frame, so the file is public to read and says so. Ids are long and random; a model holds nothing private. */
export async function GET(_req: Request, { params }: { params: Promise<{ project: string; name: string }> }) {
  const { project, name } = await params, glb = /^[a-zA-Z0-9_-]{6,80}$/.test(project) ? await readModelFile(project, name).catch(() => null) : null;
  if (!glb) return new Response("Not found", { status: 404, headers: { "access-control-allow-origin": "*", "cache-control": "no-store" } });
  return new Response(new Uint8Array(glb), { headers: { "content-type": "model/gltf-binary", "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } });
}

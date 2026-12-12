import { readPaint } from "@/lib/visual/paint";
export const dynamic = "force-dynamic";
/** A painted world's painting, its depth and its latest preview. The world runs in a sealed frame, so the files are public to read, like a game's own models: ids are long and random, and a painting holds nothing private. */
export async function GET(_req: Request, { params }: { params: Promise<{ project: string; file: string }> }) {
  const { project, file } = await params, got = /^[a-zA-Z0-9_-]{6,80}$/.test(project) ? await readPaint(project, file).catch(() => null) : null;
  if (!got) return new Response("Not found", { status: 404, headers: { "access-control-allow-origin": "*", "cache-control": "no-store" } });
  return new Response(new Uint8Array(got.buf), { headers: { "content-type": got.mime, "access-control-allow-origin": "*", "cache-control": file === "preview.jpg" ? "no-store" : "public, max-age=60" } });
}

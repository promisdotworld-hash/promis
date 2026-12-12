import { readCover } from "@/lib/covers";
import { SLUG } from "@/lib/hosts";

export const dynamic = "force-dynamic";
/** A published game's cover, as a picture. Kept for a day by browsers and the edge; it changes only when it is drawn again. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!SLUG.test(slug)) return new Response("Not found", { status: 404 });
  const c = await readCover(slug);
  if (!c) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(Buffer.from(c.base64, "base64")), { headers: { "content-type": c.type, "cache-control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800" } });
}

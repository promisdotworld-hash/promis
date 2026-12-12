import { readCover } from "@/lib/covers";
import { SLUG } from "@/lib/hosts";
import { sites } from "@/lib/sites";
import { store } from "@/lib/store";
import { coverKey } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
/** A published game's cover, as a picture. Kept for a day by browsers and the edge; it changes only when it is drawn again. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!SLUG.test(slug)) return new Response("Not found", { status: 404 });
  /* 12 Dec 2026: the picture taken from the running game in the Lab comes first, the drawn cover only when there is none */
  const site = await sites.get(slug, true).catch(() => null), still = site && site.listed !== false ? await (async () => { try { return await store.getDoc<{ base64: string }>(coverKey(site.projectId, "still")); } catch { return null; } })() : null;
  if (still?.base64) return new Response(new Uint8Array(Buffer.from(still.base64, "base64")), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=600, s-maxage=600, stale-while-revalidate=86400" } });
  const c = await readCover(slug);
  if (!c) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(Buffer.from(c.base64, "base64")), { headers: { "content-type": c.type, "cache-control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800" } });
}

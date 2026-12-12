import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
/** Public, read only copy of a published project mark. Served as an image with scripts disabled by policy. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const svg = /^prj_[a-f0-9]{18}$/.test(id) ? await store.cacheGet<string>(`logo_${id}`, Number.MAX_SAFE_INTEGER) : null;
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
}

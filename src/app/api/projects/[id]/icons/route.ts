import { NextResponse } from "next/server";
import { z } from "zod";
import { store } from "@/lib/store";
import { getSession } from "@/lib/session";
import { makeIcons, readIcon, ICONS_MAX } from "@/lib/assets/icons";
import { readProduce } from "@/lib/visual/produce";

export const dynamic = "force-dynamic";
export const maxDuration = 120; /* one picture is drawn while the request waits */
/* A world's icons. GET ?name=<slug> serves one (to anyone: the game loads it like its models). POST { names } makes up to sixteen on one
   picture for the owner, or finds them in the cache; what it costs is counted in the project's asset spending and kept under its cap. */
const Body = z.object({ names: z.array(z.string().min(1).max(60)).min(1).max(ICONS_MAX) });

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, name = new URL(req.url).searchParams.get("name") ?? "", png = await readIcon(id, name); if (!png) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff", "access-control-allow-origin": "*" } });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, owner = await getSession(), project = await store.getProject(id, owner).catch(() => null); if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: `names: one to ${ICONS_MAX} short names` }, { status: 400 });
  const lock = project.visual?.lock; if (!lock) return NextResponse.json({ error: "This world has no look to draw icons in yet." }, { status: 409 });
  const st = await readProduce(project.id); if (typeof project.assetCapUsd === "number" && st.spentUsd + 0.07 > project.assetCapUsd + 1e-9) return NextResponse.json({ error: "This project's asset budget is used up." }, { status: 402 });
  const r = await makeIcons(project.id, project.ownerId, b.data.names, lock);
  if (r.usd > 0) { const now = new Date().toISOString(), s2 = await readProduce(project.id); s2.spentUsd = +(s2.spentUsd + r.usd).toFixed(4); s2.items[`icons-${Date.now().toString(36)}`] = { state: "done", usd: r.usd, provider: r.artist, at: now, parts: { picture: r.usd }, note: `${r.icons.filter((i) => !i.cached).length} icons on one sheet` }; s2.updatedAt = now; await store.putDoc(`visual-produce/${project.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`, s2); }
  return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
}

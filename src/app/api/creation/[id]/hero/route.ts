import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { LIBRARY } from "@/lib/visual/blueprint";
import { withHero } from "@/lib/visual/world";
import { withCopyHero } from "@/lib/creation/copy-game";
import { listAssets } from "@/lib/creation/assets";

export const dynamic = "force-dynamic";
const Body = z.object({ ref: z.string().max(200) });

/**
 * Plays the world as another hero: one of Promis's own characters, or a character this project made (its own model). A new version of the
 * world, so Undo brings the old hero back. Nothing is generated and nothing is charged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: "Which character?" }, { status: 400 });
  const ref = b.data.ref, lib = LIBRARY.find((l) => l.ref === ref && l.kind === "hero"), own = /^assets\/3d\/([a-z0-9][a-z0-9-]{0,39})\.glb$/.exec(ref);
  const mine = own ? (await listAssets(project.id)).find((a) => a.id === own[1] && (a.type === "character" || a.type === "creature") && a.runtime.ready) : null;
  if (!lib && !mine) return NextResponse.json({ error: "That character cannot be played here." }, { status: 400 });
  const v = project.versions.find((x) => x.n === project.current), files = v ? (withHero(v.files, ref, lib?.h ?? 1.8) ?? (own ? withCopyHero(v.files, ref) : null)) : null; /* a copy of a showcase game plays the project's own character */
  if (!files) return NextResponse.json({ error: "Only a world made by the Creation Director can change its hero." }, { status: 400 });
  const n = Math.max(0, ...project.versions.map((x) => x.n)) + 1, at = new Date().toISOString(), name = lib ? ref.split("/").pop()!.replace(/\.glb$/, "") : mine!.name;
  project.versions.push({ n, at, summary: `Plays as ${name}`, files, findings: [], mode: "model" } as never); project.current = n; project.updatedAt = at; await store.saveProject(project);
  return NextResponse.json({ version: n, hero: name });
}

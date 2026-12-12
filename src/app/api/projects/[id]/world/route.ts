import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { worldFromProject } from "@/lib/world-dna";
import { routeWorld } from "@/lib/world-router";
import { productionFor, ProductionDNA } from "@/lib/production-dna";
import { readManifest } from "@/lib/game-models";

export const dynamic = "force-dynamic";

/** The project's Universal World DNA, derived from what it has now, the runtime the router picks for it, and its Project DNA v2
 *  (the stored one, or one composed now for older projects). Read only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const v = project.versions.find((x) => x.n === project.current), world = worldFromProject(project.dna ?? null, v?.files ?? {});
  const route = routeWorld(world), stored = ProductionDNA.safeParse(project.dna?.production), code = Object.entries(v?.files ?? {}).find(([k]) => /(^|\/)game\.js$/.test(k))?.[1] ?? null;
  const production = project.dna?.production && stored.success ? stored.data : project.dna && project.dna.technical.kind === "game" ? productionFor(project.dna, world, route, "", readManifest(code)) : null;
  return NextResponse.json({ world, route, production });
}

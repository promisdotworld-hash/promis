import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import type { ModelCall } from "@/lib/anthropic";
import { recordUsage } from "@/lib/usage";
import { blueprintOf } from "@/lib/visual/world";
import { budgetFor } from "@/lib/visual/budget";
import { talk, allowance } from "@/lib/creation/talk";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** A person in the world answers the player (see src/lib/creation/talk.ts for the frame and Lab contract). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, session = await getSession(), project = await store.getProject(id, session).catch(() => null);
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = z.object({ npc: z.string().min(1).max(80), text: z.string().max(400).optional(), turn: z.number().optional(), who: z.object({ name: z.string().min(1).max(40), role: z.string().max(60).optional(), lines: z.array(z.string().max(200)).max(8).optional() }).optional() }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Say who and what." }, { status: 400 });
  const v = project.versions.find((x) => x.n === project.current), bp = v ? blueprintOf(v.files) : null; if (!bp) return NextResponse.json({ error: "This world has no people." }, { status: 404 });
  const key = `talk/${project.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`, now = Date.now(), capped = Number.isFinite(await budgetFor(project.ownerId).catch(() => Infinity));
  const a = allowance((await store.getDoc<number[]>(key).catch(() => null)) ?? [], now, capped); if (a.ok) await store.putDoc(key, a.log).catch(() => {});
  /* a person added live (not saved in the blueprint yet) talks from who the Lab says they are: the owner's own request, lengths capped */
  const w = b.data.who, known = (bp.life?.npcs ?? []).some((n) => n.id === b.data.npc || n.name.toLowerCase() === b.data.npc.toLowerCase()), bp2 = !known && w ? { ...bp, life: { ...(bp.life ?? {}), npcs: [...(bp.life?.npcs ?? []), { id: b.data.npc, name: w.name, role: w.role || "townsfolk", x: 0, z: 0, lines: w.lines?.length ? w.lines : ["Hello there."] }] } } : bp;
  const sink: ModelCall[] = [], r = await talk(bp2, b.data.npc, b.data.text ?? "hello", { sink, allowed: a.ok, turn: b.data.turn });
  if (!r) return NextResponse.json({ error: "No one by that name here." }, { status: 404 });
  if (sink.length) await recordUsage({ kind: "change", ok: !r.fallback, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: now, note: "a person talks" }).catch(() => {});
  return NextResponse.json({ npc: b.data.npc, text: r.text, ...(r.fallback ? { fallback: true } : {}) });
}

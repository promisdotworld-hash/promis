import { NextResponse } from "next/server";
import { roomCall, isWorldRoom } from "@/lib/rooms";
import { store } from "@/lib/store";
import { getSession } from "@/lib/session";
import { blueprintOf } from "@/lib/visual/world";

export const dynamic = "force-dynamic";
/** The meeting point for players of the demo worlds on /games, and for a creator's own engine world in the Lab preview.
    Published games have their own under /api/room on their site (anyone with the link). */
const DEMOS = new Set(["emberreach", "oakhollow", "blockfall", "rookmoor", "killhouse", "neonharbor", "spellshot", "hollowmere"]);
export async function POST(req: Request) {
  const text = await req.text().catch(() => ""); if (!text || text.length > 60000) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  let body: Record<string, unknown>; try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  /* the Lab preview of an engine world: only its owner, only while the world's own rules say multiplayer, in a room of that project alone */
  if (typeof body.project === "string") {
    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(body.project) || !isWorldRoom(body.room)) return NextResponse.json({ error: "Unknown room" }, { status: 404 });
    const project = await store.getProject(body.project, await getSession()).catch(() => null), v = project?.versions.find((x) => x.n === project.current); if (!project || !v) return NextResponse.json({ error: "Unknown room" }, { status: 404 });
    if (!body.leave) { const bp = blueprintOf(v.files) as { life?: { rules?: { multiplayer?: unknown } } } | null; if (!bp?.life?.rules?.multiplayer) return NextResponse.json({ error: "Multiplayer is not on in this world" }, { status: 403 }); }
    const r = await roomCall(`lab-${project.id}`, body); return NextResponse.json(r.body, { status: r.status, headers: { "cache-control": "no-store" } });
  }
  if (typeof body?.room !== "string" || !DEMOS.has(body.room.replace(/-\d+$/, ""))) return NextResponse.json({ error: "Unknown room" }, { status: 404 });
  const r = await roomCall("promis-games", body); return NextResponse.json(r.body, { status: r.status, headers: { "cache-control": "no-store" } });
}

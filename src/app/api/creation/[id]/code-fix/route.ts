import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { recordUsage, costOf } from "@/lib/usage";
import { hasModel, type ModelCall } from "@/lib/anthropic";
import { creationOpen } from "@/lib/creation/access";
import { coderOn, cleanLive, repairFromLive, withPlayCode, PLAY_PATH } from "@/lib/creation/coder";
import { GAME_PATH } from "@/lib/visual/world";

export const dynamic = "force-dynamic";
export const maxDuration = 800; /* CODERSPEED: Vercel Pro with fluid compute; long AI steps (the coder) may run minutes */
/* CODER2: the Lab's "Fix the game code". The game's own code reported errors in the player's browser (promis-play-error); one repair round
   from those errors, for the owner of an admin's test world only (the same gate as the coder itself), metered, at most two per version.
   The fixed code must still pass the dry run; then it is saved as a new version. */
const Body = z.object({ errors: z.array(z.object({ kind: z.string().max(20), where: z.string().max(60).optional(), message: z.string().max(400) })).min(1).max(40) });
type FixDoc = { version: number; tries: number; spentUsd: number };
const FIX_TRIES = 2;
const codeFixKey = (id: string) => `code-fix:${id}`;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const open = await creationOpen(); if (!open.ok) return NextResponse.json({ error: open.why ?? "Not open" }, { status: 403 });
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const b = Body.safeParse(await req.json().catch(() => ({}))); if (!b.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const account = await store.findAccount(project.ownerId).catch(() => null);
  if (!coderOn({ env: process.env, account, testTier: true })) return NextResponse.json({ error: "Only an admin's test worlds can be fixed this way" }, { status: 403 });
  if (!hasModel()) return NextResponse.json({ error: "No model" }, { status: 503 });
  const ver = project.versions.find((v) => v.n === project.current), files = ver?.files ?? {}, code = files[PLAY_PATH];
  if (!code) return NextResponse.json({ error: "This world has no game code of its own" }, { status: 409 });
  const key = codeFixKey(project.id); let doc = await store.getDoc<FixDoc>(key).catch(() => null); if (!doc || doc.version !== project.current) doc = { version: project.current, tries: 0, spentUsd: 0 };
  if (doc.tries >= FIX_TRIES) return NextResponse.json({ error: `Already fixed ${FIX_TRIES} times for this version` }, { status: 429 });
  doc.tries++; await store.putDoc(key, doc).catch(() => {}); /* marked before the call: a call cut off is never paid twice */
  const errs = cleanLive(b.data.errors), sink: ModelCall[] = [], t0 = Date.now();
  const st = await repairFromLive(code, errs, { sink, signal: AbortSignal.timeout(600000) }).finally(async () => { if (sink.length) await recordUsage({ kind: "autofix", ok: true, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: "game code: live repair" }).catch(() => {}); });
  const usd = costOf(null, sink) ?? st.usd; doc.spentUsd = +(doc.spentUsd + usd).toFixed(4); await store.putDoc(key, doc).catch(() => {});
  if (!st.ok || !st.code) return NextResponse.json({ ok: false, faults: st.faults.slice(0, 5), log: st.log, usd }, { headers: { "cache-control": "no-store" } });
  const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, cur = fresh.versions.find((v) => v.n === fresh.current)?.files ?? {}, n = Math.max(0, ...fresh.versions.map((v) => v.n)) + 1, at = new Date().toISOString();
  fresh.versions.push({ n, at, summary: `The game's code fixed from ${errs.length} live error${errs.length > 1 ? "s" : ""}`, files: { ...cur, [PLAY_PATH]: st.code, [GAME_PATH]: withPlayCode(cur[GAME_PATH] ?? "", st.code) }, findings: [], mode: "model" });
  fresh.current = n; fresh.updatedAt = at; await store.saveProject(fresh);
  return NextResponse.json({ ok: true, version: n, log: st.log, usd }, { headers: { "cache-control": "no-store" } });
}

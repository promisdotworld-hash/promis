import { NextResponse } from "next/server";
import { z } from "zod";
import { blueprintOf, worldFiles } from "@/lib/visual/world";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { recordUsage, costOf } from "@/lib/usage";
import { hasModel, callTool, type ModelCall } from "@/lib/anthropic";
import { creationOpen } from "@/lib/creation/access";
import { replanLand, stageOwnsLand } from "@/lib/visual/worldscript-plan";
import type { Blueprint } from "@/lib/visual/blueprint";
import { criticOn, criticWanted, criticPrompt, readCritique, applyCritique, criticNotice, CRITIC_TOOL, CRITIC_ROUNDS, CRITIC_MODEL_MS, criticKey, withBlueprintFiles, type CriticImage, type Critique } from "@/lib/quality/critic";
import { artCriticOn, artCriticPrompt, readArtCritique, applyArtOps, ART_CRITIC_TOOL, ART_ROUNDS, type ArtCritique } from "@/lib/quality/art-critic"; /* LOOK-C */
import { keyArtImage } from "@/lib/visual/key-art";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
/* Front Q2: the picture critic, before version 1 is shown. POST with the four views the Lab rendered off the screen: a model with eyes answers
   the fine-detail questions, the fixes go into this version in place (the engine has made the same ones live), and the answer says whether a
   second look is worth it. At most two rounds per version; off with PROMIS_CRITIC=off; only for a version that asked for it. */
const Body = z.object({ images: z.array(z.object({ name: z.string().max(20), data: z.string().max(400_000) })).min(1).max(4), round: z.number().int().min(1).max(2).default(1) });
type AnyBp = Record<string, any>;
type CriticDoc = { version: number; rounds: { round: number; score: number; fixes: number; left: string[]; usd: number; ms: number; at: string }[]; spentUsd: number };
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const open = await creationOpen(); if (!open.ok) return NextResponse.json({ error: open.why ?? "Not open" }, { status: 403 });
  const { id } = await params, project = await store.getProject(id, await getSession()).catch(() => null); if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const len = Number(req.headers.get("content-length") || 0); if (len > 1_800_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const b = Body.safeParse(await req.json().catch(() => ({}))); if (!b.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const ver = project.versions.find((v) => v.n === project.current), bp = ver ? (blueprintOf(ver.files ?? {}) as AnyBp | null) : null, words = String(project.prompt ?? "").slice(0, 2000);
  const skip = (why: string) => NextResponse.json({ skip: why, fixes: [], more: false }, { headers: { "cache-control": "no-store" } });
  if (!criticOn()) return skip("off"); if (!bp || !criticWanted(bp)) return skip("not asked for this version"); if (!hasModel()) return skip("no model");
  const key = criticKey(project.id); let doc = await store.getDoc<CriticDoc>(key).catch(() => null); if (!doc || doc.version !== project.current) doc = { version: project.current, rounds: [], spentUsd: 0 };
  if (doc.rounds.length >= CRITIC_ROUNDS || doc.rounds.some((r) => r.round === b.data.round)) return skip("already looked");
  const images: CriticImage[] = b.data.images.map((i) => ({ name: i.name, mediaType: "image/jpeg", data: i.data.replace(/^data:image\/\w+;base64,/, "") }));
  const sink: ModelCall[] = [], t0 = Date.now(), { system, user, asked } = criticPrompt(bp, words, images);
  let c: Critique;
  /* LOOK-C: the art critic looks at the same views next to the world's concept key art and art bible, in the same call time, and answers with safe art ops */
  const artKey = `art-critic/${project.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`, artDoc = (await store.getDoc<{ rounds: number }>(artKey).catch(() => null)) ?? { rounds: 0 };
  const artWanted = artCriticOn({ testTier: !!bp.art }) && artDoc.rounds < ART_ROUNDS;
  const artRun = artWanted ? (async (): Promise<ArtCritique | null> => { const key = await keyArtImage(bp.art, { getDoc: (k) => store.getDoc(k), putDoc: (k, d) => store.putDoc(k, d) }, words).catch(() => null), order = ["top", "hero", "place", "start"], views = images.filter((i) => order.includes(i.name)).sort((a, z) => order.indexOf(a.name) - order.indexOf(z.name)).slice(0, 3);
    const names = [...(key ? ["key"] : []), ...views.map((v) => v.name)], ap = artCriticPrompt(bp, words, names);
    const r = await callTool<unknown>({ system: ap.system, user: ap.user, images: [...(key ? [key] : []), ...views.map(({ mediaType, data }) => ({ mediaType, data }))], tool: ART_CRITIC_TOOL, maxTokens: 900, signal: AbortSignal.timeout(CRITIC_MODEL_MS), meter: { label: "Critic: art direction", sink } });
    return readArtCritique(r.input, bp); })().catch(() => null) : Promise.resolve(null);
  try { const [r] = await Promise.all([callTool<unknown>({ system, user, images: images.map(({ mediaType, data }) => ({ mediaType, data })), tool: CRITIC_TOOL, maxTokens: 900, signal: AbortSignal.timeout(CRITIC_MODEL_MS), meter: { label: "Critic: first sight", sink } }), artRun]); c = readCritique(r.input, bp, asked, b.data.round, words); }
  catch (e) { return skip(`the critic did not answer (${String((e as Error).message).slice(0, 60)})`); }
  finally { if (sink.length) await recordUsage({ kind: "review", ok: true, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: "picture critic" }).catch(() => {}); }
  const art = await artRun;
  const usd = costOf(null, sink) ?? 0, { bp: next0, applied } = applyCritique(bp, c.fixes.filter((f) => f.kind !== "replan"));
  const artApplied = art ? applyArtOps(next0, art.ops, (project.current * 7919) >>> 0) : { bp: next0, applied: [] }, next = artApplied.bp;
  if (art) { artDoc.rounds += 1; await store.putDoc(artKey, artDoc).catch(() => {}); next.art = next.art ? { ...next.art, critic: { score: art.score, faults: art.faults.filter((x) => x.fault).map((x) => x.id), round: artDoc.rounds } } : next.art; }
  const artMore = !!art && artApplied.applied.length > 0 && art.score < 0.85 && artDoc.rounds < ART_ROUNDS;
  const more = b.data.round < CRITIC_ROUNDS && ((applied.length > 0 && c.score < 0.85) || artMore), done = !more;
  next.quality = { ...(next.quality ?? {}), critic: done ? "done" : "pending", criticScore: c.score };
  let version: number | null = null;
  /* the land is the wrong land: planned once more (first round only), saved as a new version; the Lab shows that one, nothing is made anew */
  const re = stageOwnsLand(next) ? undefined : c.fixes.find((f) => f.kind === "replan"); /* LF8: a stage block owns its land */
  if (re) { try { const land = replanLand({ prompt: words, blueprint: next as Blueprint }, { reason: re.reason || "the first sight did not keep to the words", want: {}, keep: { structures: true, life: true, hero: true, models: true } }) as AnyBp; land.quality = { ...(land.quality ?? {}), critic: "done" };
      const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, n = Math.max(0, ...fresh.versions.map((v) => v.n)) + 1, at = new Date().toISOString(), lock = (fresh.visual as { lock?: Parameters<typeof worldFiles>[2] } | undefined)?.lock, cur = fresh.versions.find((v) => v.n === fresh.current)?.files ?? {};
      fresh.versions.push({ n, at, summary: `Land planned again before you saw it: ${re.reason}`.slice(0, 200), files: { ...cur, ...worldFiles(land as Blueprint, fresh.name || "World", lock) }, findings: [], mode: "model" }); fresh.current = n; fresh.updatedAt = at; await store.saveProject(fresh); version = n; }
    catch { /* the land stays: the notice says what is left */ } }
  /* LOOK-C: art ops (light, palette, materials, dressing) change how the world is drawn, so they are saved as a new version the Lab reloads behind the veil */
  if (!version && artApplied.applied.length) { try { const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, n = Math.max(0, ...fresh.versions.map((v) => v.n)) + 1, at = new Date().toISOString(), cur = fresh.versions.find((v) => v.n === fresh.current)?.files ?? {};
      fresh.versions.push({ n, at, summary: `Art direction pass before you saw it: ${artApplied.applied.map((o) => o.op).join(", ")}`.slice(0, 200), files: withBlueprintFiles(cur, next), findings: [], mode: "model" }); fresh.current = n; fresh.updatedAt = at; await store.saveProject(fresh); version = n; } catch { /* the world stands as built */ } }
  if (!version) { const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, v = fresh.versions.find((q) => q.n === project.current); if (v) { v.files = withBlueprintFiles(v.files ?? {}, next); fresh.updatedAt = new Date().toISOString(); await store.saveProject(fresh); } }
  doc.rounds.push({ round: b.data.round, score: c.score, fixes: applied.length, left: c.left, usd, ms: Date.now() - t0, at: new Date().toISOString() }); doc.spentUsd = +(doc.spentUsd + usd).toFixed(4); await store.putDoc(key, doc).catch(() => {});
  const artLeft = art?.left ?? [], notice = [criticNotice(c, applied.length), artLeft.length ? `Art: still to improve: ${artLeft.slice(0, 2).join("; ")}.` : ""].filter(Boolean).join(" ");
  return NextResponse.json({ answers: c.answers, fixes: applied, score: c.score, more, version, notice, usd, ms: Date.now() - t0, art: art ? { score: art.score, ops: artApplied.applied, faults: art.faults } : null, extendMs: version && more ? 9000 : 0 }, { headers: { "cache-control": "no-store" } });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { gate, touch } from "@/lib/accounts";
import { hasModel, type ModelCall } from "@/lib/anthropic";
import { judgeDesign } from "@/lib/judge";
import { recordUsage } from "@/lib/usage";
import { composePreview, pagesOf } from "@/lib/validate";
import { capture, shotsAvailable } from "@/lib/shots";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const Body = z.object({ page: z.string().regex(/^[\w-]+\.html$/).optional() });
/** The model looks at pictures of the current version and says what is visibly wrong. Nothing is changed: the creator decides whether to apply the fix. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const project = await store.getProject((await ctx.params).id, await getSession()).catch(() => null);
  const version = project?.versions.find((v) => v.n === project.current);
  if (!project || !version) return NextResponse.json({ error: "Build the project first." }, { status: 404 });
  if (!hasModel()) return NextResponse.json({ error: "No model provider is connected, so a review is unavailable." }, { status: 503 });
  if (!shotsAvailable()) return NextResponse.json({ error: "This deployment has no browser to take pictures with." }, { status: 503 });
  const body = Body.safeParse(await req.json().catch(() => ({})));
  const page = body.success && body.data.page && pagesOf(version.files).includes(body.data.page) ? body.data.page : "index.html";
  const g = await gate("advice");
  if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
  await touch(g.account.id, "advice");
  const calls: ModelCall[] = [], startedAt = Date.now(); let ok = false, failure: string | undefined;
  try {
    let shots; try { shots = await capture(composePreview(version.files, undefined, page)); } catch (e) { failure = `browser: ${(e as Error).message}`; return NextResponse.json({ error: "The page could not be photographed on this deployment." }, { status: 502 }); }
    if (!shots.length) { failure = "no shots"; return NextResponse.json({ error: "The page could not be photographed." }, { status: 502 }); }
    const j = await judgeDesign(shots, project.dna, page, { signal: req.signal, sink: calls }), findings = j.findings;
    ok = true;
    return NextResponse.json({ page, version: version.n, verdict: j.verdict, summary: j.summary, findings, scores: j.scores, overall: j.overall, instruction: j.instruction, pictures: shots.filter((s) => s.label.endsWith("top") || s.label.endsWith("whole page")).map((s) => ({ label: s.label, src: `data:image/jpeg;base64,${s.data}` })) });
  } catch (e) {
    failure = (e as Error).message;
    return NextResponse.json({ error: "The review could not finish. Try again." }, { status: 502 });
  } finally { await recordUsage({ kind: "review", ok, error: failure, owner: g.account.id, projectId: project.id, projectName: project.name, calls, startedAt }).catch(() => {}); }
}

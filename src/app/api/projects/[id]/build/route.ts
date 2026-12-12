import { z } from "zod";
import { isReference, referenceBrief, namedReference } from "@/lib/references";
import { getSession } from "@/lib/session";
import { store, newId, type Message } from "@/lib/store";
import { runBuild, brokenFile, repairFiles } from "@/lib/pipeline";
import { reserve, settle, refund, balance } from "@/lib/ledger";
import { afterBuild } from "@/lib/phases";
import { gate, touch } from "@/lib/accounts";
import { modelName, hasModel } from "@/lib/anthropic";
import type { ModelCall } from "@/lib/anthropic";
import { recordUsage, rateFor, costOf, isAdmin } from "@/lib/usage";
import { getSettings } from "@/lib/settings";
import { jobs, light, isLive, type Job } from "@/lib/jobs";
import { getCloud } from "@/lib/cloud";
import type { BuildEvent } from "@/lib/events";
import { studio, siteSurface } from "@/lib/studio";
import { customDocs } from "@/lib/kit-contracts";

import { inspectProject } from "@/lib/inspect";
import { assess } from "@/lib/quality";
import { auditGame } from "@/lib/game-audit";
import { readStatus } from "@/lib/game-models";
import { judgeDesign, type Judgement } from "@/lib/judge";
import { shotsAvailable } from "@/lib/shots";
import type { Check } from "@/lib/events";
export const dynamic = "force-dynamic";
export const maxDuration = 800; /* CODERSPEED: Vercel Pro with fluid compute; long AI steps (the coder) may run minutes */
/** Price over provider cost: 2.5 times cost is a 60% gross margin. */
const MARKUP = 2.5;
const Body = z.object({ step: z.string().trim().max(80).optional(), instruction: z.string().trim().min(1).max(4000).nullable(), budgetCap: z.number().positive().max(100000).nullable().optional(), auto: z.boolean().optional(), reroll: z.boolean().optional(), bench: z.boolean().optional(), marketing: z.boolean().optional(), phase: z.boolean().optional() });
const CHECK_BEFORE_MS = 205_000; // the check runs only while the function has time left (300 s in all)
type Ctx = { params: Promise<{ id: string }> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const QUEUE_WAIT_MS = 120_000;

/** State of the project's current or last build, for a tab that did not start it (or was reloaded). */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
  const job = await jobs.reap(id);
  return Response.json({ job: job ? { id: job.id, kind: job.kind, status: job.status, live: isLive(job), position: job.position ?? 0, error: job.error ?? null, version: job.version ?? null, events: job.events } : null });
}

/** Ask the running build to stop. The build itself returns the credits when it sees the request. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
  return Response.json({ ok: await jobs.requestCancel(id) });
}

/**
 * Starts a build as a job and streams its events. Closing the tab does NOT stop the build: it keeps running, any tab can
 * follow it through GET, and it is stopped only by DELETE.
 */
export async function POST(req: Request, { params }: Ctx) {
  const owner = await getSession();
  const { id } = await params;
  const project = await store.getProject(id, owner).catch(() => null);
  if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const reroll = !!body.data.reroll && project.current > 0; // a new creative draw: same idea, a completely different site
  const marketing = !!body.data.marketing && project.current > 0 && project.dna?.technical.kind === "game"; // a game's marketing site, docs and whitepaper, on request
  /* the next phase of a large change split up earlier: its request is the plan's own, so a phase is never anything the plan did not say */
  const plan = body.data.phase && !reroll && !marketing && project.current > 0 && project.phases?.rest.length ? project.phases : null;
  const instruction = project.current === 0 || reroll ? null : marketing ? "Create the marketing site, docs and whitepaper" : plan ? plan.rest[0] : body.data.instruction;
  const phase = plan ? { goal: plan.goal, index: plan.done + 1, total: plan.total } : null;
  if (project.current > 0 && !instruction && !reroll) return Response.json({ error: "Describe the change" }, { status: 400 });
  const kind = reroll ? "redesign" : body.data.auto ? "autofix" : marketing ? "marketing" : instruction ? "change" : "build";
  const buildId = newId("bld");

  // One build per project at a time. This is checked before anything is charged.
  const job: Job = { id: buildId, projectId: id, ownerId: owner, kind, status: "queued", createdAt: new Date().toISOString(), heartbeat: Date.now(), payer: null, reserved: null, events: [] };
  if (!(await jobs.claim(job))) return Response.json({ error: "A build is already running for this project. It continues even if you close the tab.", code: "running" }, { status: 409 });
  const drop = async (res: Response) => { job.status = "failed"; job.error = "Not started"; await jobs.finish(job); return res; };

  // Without a model the dev fallback runs: it costs nothing, so it needs no account and no credits.
  if (hasModel()) {
    const bench = !!body.data.bench && (await isAdmin()).ok; // Promis Bench: an admin measuring quality, not a customer
    /* An automatic fix is charged like a change (the creator pays for every build), and it is never chained: a version that is itself an
       automatic fix is not fixed automatically again, whatever the page did in between (a reload, new models). The creator decides. */
    if (kind === "autofix" && project.versions.find((v) => v.n === project.current)?.auto) return drop(Response.json({ error: "This version was already fixed automatically once. Describe what is still wrong to change it.", code: "fixed" }, { status: 409 }));
    const g = await gate(kind === "autofix" ? "change" : kind, { free: bench, unlimited: bench || kind === "autofix" });
    if (!g.ok) return drop(Response.json({ error: g.error, code: g.code }, { status: g.status }));
    job.payer = g.account.id;
    if (g.price > 0) {
      let ok = false;
      /* the listed price is the least it costs; a build that uses much more of the model is charged at its real cost with the margin,
         up to three times the listed price, and never more than was held. What it was charged is said in the Lab when it is done. */
      let held = g.price;
      await store.updateAccount(g.account.id, (a) => { held = Math.max(g.price, Math.min(g.price * 3, Math.floor(balance(a.ledger)))); const r = reserve(a.ledger, buildId, held, id); ok = r.ok; if (!r.ok) return false; a.ledger = r.entries; });
      if (!ok) return drop(Response.json({ error: `Not enough credits. This costs ${g.price}, your balance is ${balance((await store.getAccount(g.account.id)).ledger)}.`, code: "credits" }, { status: 402 }));
      job.reserved = held; job.price = g.price;
    }
    await touch(g.account.id, kind === "autofix" ? "advice" : kind); /* an automatic fix is not the creator's build */
  }

  const opening: Message[] = [];
  if (reroll) opening.push({ id: newId("msg"), role: "core", text: "Drawing a completely new design for the same idea. The previous version stays in Versions.", at: new Date().toISOString() });
  // An automatic fix after the runtime review is Promis speaking, not the user.
  if (instruction) opening.push(body.data.auto ? { id: newId("msg"), role: "core", text: "I ran the page in a real browser and found problems. Fixing them now (charged as a change).", at: new Date().toISOString() } : { id: newId("msg"), role: "user", text: instruction, at: new Date().toISOString() });
  if (opening.length) await store.updateProject(id, owner, (p) => { p.messages.push(...opening); });

  // ---- the job: runs to the end whether or not anyone is listening ----
  const listeners = new Set<(ev: BuildEvent) => void>();
  const messages: Message[] = [], activity: { at: string; buildId: string; event: BuildEvent }[] = [];
  const calls: ModelCall[] = [], startedAt = Date.now();
  const ac = new AbortController();
  let dirty = false, over = false, late = false;
  /* the platform stops a function at 300 s; a build still running at 285 s is stopped here instead, so the creator is refunded and told at once */
  const deadline = setTimeout(() => { late = true; ac.abort(); }, 285_000);
  const emit = (event: BuildEvent) => {
    const l = light(event);
    if (l) { job.events.push(l); dirty = true; }
    // File contents are persisted in versions, not in the activity log.
    activity.push({ at: new Date().toISOString(), buildId, event: event.type === "file" ? { ...event, content: "" } : event.type === "dna" ? { type: "message", text: "Project DNA updated" } : event });
    for (const f of listeners) f(event);
  };
  const say = (text: string) => { messages.push({ id: newId("msg"), role: "core", text, at: new Date().toISOString() }); emit({ type: "message", text }); };
  const pulse = (async () => { // heartbeat, progress for watchers, and the cancel signal
    while (!over) { await sleep(dirty ? 2500 : 6000); if (over) break; dirty = false; if (await jobs.beat(job).catch(() => false)) ac.abort(); }
  })();

  const run = (async () => {
    let ok = false, failure: string | undefined;
    try {
      const s = await getSettings();
      // Builds start immediately. Waiting only happens if an admin has switched on the emergency limit in Settings.
      for (const t0 = Date.now(); ;) {
        const slot = await jobs.acquire(buildId, owner, s.maxConcurrentBuilds, s.buildsPerAccount);
        if (slot.ok) break;
        if (slot.reason === "account") throw new Error(`You already have ${s.buildsPerAccount} builds running at once. Wait for one to finish`);
        if (ac.signal.aborted) throw new Error("canceled");
        if (Date.now() - t0 > QUEUE_WAIT_MS) throw new Error("Promis is very busy right now. Try again in a few minutes");
        job.position = slot.position; emit({ type: "queue", position: slot.position });
        await sleep(3000);
      }
      job.status = "running"; job.position = 0; emit({ type: "queue", position: 0 });
      const current = project.versions.find((v) => v.n === project.current);
      const recentSeeds = await store.recentSeeds(owner).catch(() => []);
      const takenNames = reroll ? [] : await store.listProjects(owner).then((l) => l.filter((x) => x.id !== project.id).map((x) => x.name).filter(Boolean)).catch(() => [] as string[]);
      // Contracts written in the Studio that passed their checks: the page writers learn their functions, live or not yet.
      const studioDocs = await studio.list(project.id).then((l) => customDocs(l.filter((c) => c.report.passed).map((c) => ({ name: c.name, summary: c.summary, ai: c.origin !== "blueprint", address: c.deployed?.address ?? null, ...siteSurface(c.abi, c.reads, c.actions) })))).catch(() => "");
      let baseFiles = reroll ? {} : current?.files ?? {};
      if (!reroll && Object.entries(baseFiles).some(([pth, t]) => brokenFile(pth, t))) { const full = await store.getProject(project.id, owner, true).catch(() => null); const older = (full?.versions ?? []).filter((v) => v.n < project.current && v.files).sort((a, b) => b.n - a.n).map((v) => v.files); baseFiles = repairFiles(baseFiles, older).files; } // a file an earlier build saved broken is mended before anything builds on it
      const named = isReference(project.like) ? null : namedReference(project.prompt), like = isReference(project.like) ? project.like : named, basePrompt = like ? `${project.prompt}\n\n${referenceBrief(like, !!named)}` : project.prompt; // a game made from "Build one like this" keeps the demo's format
      const gen = runBuild({ prompt: reroll && project.dna ? `${basePrompt}\n\nThe project is called ${project.dna.identity.name}. Keep that name.` : basePrompt, instruction, dna: reroll ? null : project.dna, files: baseFiles, recentSeeds, takenNames, pricing: null, reserved: job.reserved, signal: ac.signal, token: project.token ?? null, staking: project.contracts?.staking ?? null, contracts: project.contracts ?? null, studioDocs, cloud: await getCloud(id, true).catch(() => null), calls, marketing, phase });
      let step = await gen.next();
      while (!step.done) {
        const ev = step.value;
        if (ev.type === "message") messages.push({ id: newId("msg"), role: "core", text: ev.text, at: new Date().toISOString() });
        emit(ev);
        step = await gen.next();
      }
      const result = step.value;
      // Applied to the latest stored project, so a token launch or a publish made while this build ran is kept.
      let n = 0;
      const errs = result.findings.filter((f) => f.severity === "error").length;
      /* every version keeps the audit it was built with, so the Lab can compare it with the one before and offer the way back */
      const quality = await (async () => { const st = await readStatus(id).catch(() => null), made = st ? Object.values(st.models).filter((m) => m.state === "done").length : 0; const a = auditGame(result.files, result.dna, made); return a ? { score: a.score, areas: Object.fromEntries(a.areas.map((x) => [x.id, x.score])) } : null; })().catch(() => null);
      const saved = await store.updateProject(id, owner, (p) => {
        n = (p.versions.at(-1)?.n ?? 0) + 1;
        p.dna = result.dna; p.name = result.dna.identity.name;
        p.versions.push({ n, at: new Date().toISOString(), ...(kind === "autofix" ? { auto: true } : {}), summary: reroll ? "New creative draw" : result.summary, files: result.files, findings: result.findings, mode: result.mode, ...(quality ? { quality } : {}), ...(body.data.step && !body.data.auto ? { step: body.data.step } : {}) });
        p.versions = p.versions.slice(-30); p.current = n;
        /* the plan moves on with its phase, a new large change starts a plan, any other request by the creator ends it; automatic fixes leave it be */
        p.phases = afterBuild(p.phases, plan, result.phases, instruction, !!body.data.auto);
        p.messages.push(...messages, { id: newId("msg"), role: "core", text: `Version ${n} is running in the preview. ${errs ? `${errs} validation error(s) remain, see Activity.` : "Static checks passed."}`, at: new Date().toISOString() });
        p.activity = [...p.activity, ...activity].slice(-400);
      });
      if (!saved) throw new Error("The project no longer exists");
      messages.length = 0; activity.length = 0;
      const providerUsd = costOf(rateFor(modelName()), calls) ?? 0, perCredit = (await getSettings()).usdPerCredit || 1;
      const charged = job.reserved != null ? Math.min(job.reserved, Math.max(job.price ?? job.reserved, Math.ceil((providerUsd * MARKUP) / perCredit))) : 0;
      if (job.payer && job.reserved != null) await store.updateAccount(job.payer, (a) => { a.ledger = settle(a.ledger, buildId, charged, { ...result.usage, providerCostUsd: providerUsd, model: modelName() }, id); });
      if (job.price != null && charged > job.price) { const text = `This one used more of the AI than a standard ${kind === "build" ? "build" : "change"}: ${charged} credits instead of ${job.price}.`; emit({ type: "message", text }); await store.updateProject(id, owner, (p) => { p.messages.push({ id: newId("msg"), role: "core", text, at: new Date().toISOString() }); }).catch(() => {}); }
      // The version is stored and paid for: from here the build has succeeded, whatever happens to the check below. If the function is cut off during
      // the browser check, the person still gets their version instead of an error.
      ok = true; job.status = "done"; job.version = n; emit({ type: "saved", version: n }); await jobs.beat(job).catch(() => false);
      // The check in a real browser, while there is time: the inspector runs every page and plays the game; a full build also gets a design judge.
      let check: Check | undefined;
      if (shotsAvailable() && Date.now() - startedAt < CHECK_BEFORE_MS) {
        const judge = (kind === "build" || kind === "redesign") && hasModel();
        emit({ type: "phase", phase: "reviewing" }); emit({ type: "task", id: "browser", agent: "quality", title: "Open it in a real browser and test it", status: "active" });
        try {
          const ins = await inspectProject(result.files, result.dna, { shots: judge, budgetMs: Math.min(60_000, 268_000 - (Date.now() - startedAt)) });
          let j: Judgement | null = null; if (judge && ins.shots.length && Date.now() - startedAt < 255_000) j = await judgeDesign(ins.shots, result.dna, "index.html", { signal: ac.signal, sink: calls }).catch(() => null);
          const problems = [...ins.problems, ...(j?.findings.filter((f) => f.severity !== "low").map((f) => `index.html (design): ${f.problem} ${f.fix}`) ?? [])].slice(0, 14);
          const game = ins.game ? { started: ins.game.started, moved: ins.game.moved, killed: ins.game.killed } : null;
          // The Quality Engine's verdict on this version. An automatic fix is one round later than the version it repaired.
          const round = body.data.auto ? (project.versions.find((v) => v.n === project.current)?.check?.report?.round ?? 0) + 1 : 0;
          const report = assess({ version: n, round, findings: result.findings, problems, inspected: true, pagesChecked: ins.pages.length, game, judged: j ? { overall: j.overall, scores: j.scores } : null });
          check = { report, at: report.at, problems, overall: j?.overall, scores: j?.scores, game, ms: ins.ms };
          await store.updateProject(id, owner, (p) => { const v = p.versions.find((x) => x.n === n); if (v) v.check = check; });
          emit({ type: "task", id: "browser", agent: "quality", title: "Open it in a real browser and test it", status: "done", detail: `${problems.length ? `${problems.length} problem(s) found` : "No problems found"}${j ? `, design ${j.overall} of 10` : ""}${ins.game?.started ? ", the game plays" : ""}` });
        } catch (e) { emit({ type: "task", id: "browser", agent: "quality", title: "Open it in a real browser and test it", status: "skipped", detail: (e as Error).message.slice(0, 120) }); }
      }
      emit({ type: "message", text: `Version ${n} is running in the preview. ${errs ? `${errs} validation error(s) remain, see Activity.` : "Static checks passed."}${check?.problems.length && !body.data.auto ? ` The browser check found ${check.problems.length} problem(s). I am fixing them now.` : ""}` });
      emit({ type: "phase", phase: "completed" });
      emit({ type: "done", version: n, summary: result.summary, check, costUsd: costOf(rateFor(modelName()), calls), seconds: Math.round((Date.now() - startedAt) / 1000) });
    } catch (e) {
      if (ok) { console.error(`[build] after save: ${(e as Error).message}`); emit({ type: "phase", phase: "completed" }); emit({ type: "done", version: job.version ?? 0, summary: "" }); return; } // the version is stored: a late failure never turns a finished build into an error or a refund
      const canceled = ac.signal.aborted && !late;
      let refunded = false;
      if (job.payer && job.reserved != null) { await store.updateAccount(job.payer, (a) => { a.ledger = refund(a.ledger, buildId, id); }).catch(() => {}); refunded = true; }
      const raw = (e as Error).message || "Build failed";
      if (!canceled && /^Project DNA failed validation/.test(raw)) console.error(`[build] ${raw}`);
      const message = canceled ? "Build canceled" : late ? "This build took longer than five minutes and was stopped. Try a smaller change, or split it into two" : /^Project DNA failed validation/.test(raw) ? "The plan for this project did not come together this time. Try again, it usually works on the next try" : raw;
      failure = message; job.status = canceled ? "canceled" : "failed"; job.error = message;
      const text = `${message.replace(/\.$/, "")}.${refunded ? " Your credits were returned." : ""} Nothing was changed.`;
      await store.updateProject(id, owner, (p) => { p.messages.push(...messages, { id: newId("msg"), role: "core", text, at: new Date().toISOString() }); p.activity = [...p.activity, ...activity].slice(-400); }).catch(() => {});
      emit({ type: "phase", phase: "error" });
      emit({ type: "error", message, refunded });
    } finally {
      over = true; clearTimeout(deadline);
      await recordUsage({ kind, ok, error: failure, startedAt, owner, projectId: id, projectName: project.name, buildId, note: instruction?.slice(0, 200), calls });
      await jobs.finish(job).catch(() => {});
      await pulse.catch(() => {});
    }
  })();
  // Keep the function alive until the job is done, even after the response stream is closed.
  try { const { waitUntil } = await import("@vercel/functions"); waitUntil(run); } catch {}

  const enc = new TextEncoder();
  let listener: ((ev: BuildEvent) => void) | null = null;
  const stream = new ReadableStream({
    start(controller) {
      let open = true;
      const close = () => { if (open) { open = false; if (listener) listeners.delete(listener); try { controller.close(); } catch {} } };
      listener = (event) => { if (open) try { controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { open = false; } };
      for (const ev of job.events) listener(ev); // anything emitted before the stream opened
      listeners.add(listener);
      run.finally(close);
    },
    cancel() { if (listener) listeners.delete(listener); }, // the tab went away: the job continues
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}

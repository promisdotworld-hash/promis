"use client";
import { playtestProblems } from "@/lib/playtest";
import { WEB3 } from "@/lib/web3";
import { CRITERIA } from "@/lib/quality";
import { openBuy } from "@/lib/account";
import { DeployCard } from "./DeployCard";
import { useEffect, useRef, useState } from "react";
import type { EntityState } from "../Entity";
import { Mark } from "../Mark";
import type { AccountView, Live, Project, Status } from "./types";
import type { Go } from "@/lib/store";

interface ReviewResult { verdict: "good" | "needs work"; summary: string; findings: { severity: string; where: string; problem: string; fix: string }[]; instruction: string; pictures: { label: string; src: string }[]; version: number }
/** The model looks at real pictures of the current version and says what is visibly wrong. The creator decides whether to fix it. */
function DesignReview({ projectId, version, onInstruct }: { projectId: string; version: number; onInstruct: (t: string) => void }) {
  const [busy, setBusy] = useState(false); const [r, setR] = useState<ReviewResult | null>(null); const [error, setError] = useState<string | null>(null);
  const run = async () => { setBusy(true); setError(null); setR(null); try { const res = await fetch(`/api/projects/${projectId}/review`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); const j = await res.json(); if (!res.ok) throw new Error(j.error || "Failed"); setR(j); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const stale = r && r.version !== version;
  return (
    <div className="mt-3">
      <button onClick={run} disabled={busy} className="btn btn-sm disabled:opacity-50">{busy ? "Looking at the page" : r && !stale ? "Look again" : "Review the design"}</button>
      {busy && <p className="mt-2 text-xs leading-relaxed text-dim">Taking pictures of the page at desktop and phone size and looking at them. About half a minute.</p>}
      {error && <p role="alert" className="mt-2 text-xs leading-relaxed text-dim">{error}</p>}
      {r && !stale && (
        <div className="mt-3 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] p-3">
          <div className="label label-ink">{r.verdict === "good" ? "Looks good" : `${r.findings.length} thing${r.findings.length === 1 ? "" : "s"} to fix`}</div>
          <p className="mt-2 text-xs leading-relaxed text-dim">{r.summary}</p>
          {r.pictures.length > 0 && <div className="mt-3 flex gap-2">{r.pictures.map((p) => <img key={p.label} src={p.src} alt={`The page, ${p.label}`} className="h-24 rounded border border-line object-cover object-top" style={{ width: p.label.startsWith("phone") ? "3rem" : "8.5rem" }} />)}</div>}
          {r.findings.length > 0 && <ul className="mt-3 space-y-2">{r.findings.map((f, i) => <li key={i} className="text-xs leading-relaxed"><span className="text-ink">{f.problem}</span> <span className="text-faint">{f.where}</span></li>)}</ul>}
          {r.findings.length > 0 && <button className="btn btn-sm btn-solid mt-3" onClick={() => { onInstruct(r.instruction); setR(null); }}>Fix these</button>}
        </div>
      )}
    </div>
  );
}

const WHERE: Record<string, string> = { token: "Open the Token tab", "contracts:staking": "Open staking", "contracts:nft": "Open the NFT collection", "contracts:airdrop": "Open the airdrop", "contracts:vesting": "Open token locks", "contracts:studio": "Open the Contract Studio", cloud: "Open the Cloud tab", publish: "Open Publish", hype: "Open the Hype tab" };
const PREPARE = new Set(["contracts:staking", "contracts:nft", "contracts:vesting", "contracts:airdrop", "contracts:studio", "token"]);
export function Conversation({ project, live, entity, draft, setDraft, onSend, onCancel, onAdvise, onInstruct, onPhase, phasePrice, onAct, onAsk, onChanged, canBuild, asking, advising, onRestore, testing }: {
  project: Project; live: Live; entity: EntityState; onAdvise: () => void; onInstruct: (text: string, step?: string) => void; onPhase?: () => void; phasePrice?: number; onRestore?: (n: number) => void; testing?: boolean; onAct: (go: Go | undefined, instruction: string) => void; onAsk: (message: string) => void; onChanged: () => void; canBuild: boolean; asking: boolean; advising: boolean; draft: string; setDraft: (v: string) => void; onSend: () => void; onCancel: () => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [project.messages.length, live.building]);
  const first = project.current === 0 && !live.building;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <span className="flex items-center gap-2.5 text-sm"><span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.07]"><Mark size={16} /></span>Promis</span>
        <span className={`chip !h-6 capitalize ${live.building ? "chip-live" : ""}`}>{entity}</span>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite">
        {project.messages.map((m) => m.role === "user" ? (
          <div key={m.id} className="ml-8 rounded-2xl rounded-br-md bg-white/[0.08] px-3.5 py-2.5 text-sm leading-relaxed text-ink">{m.text}</div>
        ) : (
          <div key={m.id} className="rise" style={{ animationDuration: "500ms" }}>
            <div className="flex gap-3 text-sm leading-relaxed text-silver"><span className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rotate-45 bg-ink" /><p className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{m.text}</p></div>
            {WEB3 && m.card && <DeployCard project={project} card={m.card} messageId={m.id} onChanged={onChanged} onAddToSite={onInstruct} onOpen={(go) => onAct(go, "")} canBuild={canBuild} />}
          </div>
        ))}
        {asking && <p className="label flex items-center gap-2 leading-6"><span className="live-dot" />Promis is thinking</p>}
        {first && <p className="text-xs leading-relaxed text-faint">Press send to start the first build.</p>}
        {project.current > 0 && !live.building && (
          <div className="pt-2">
            <VersionCheck project={project} testing={!!testing} onRestore={onRestore} busy={live.building} />
            {project.phases?.rest.length && onPhase ? (
              <div className="mb-4 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5">
                <div className="mb-1.5 flex items-baseline justify-between"><span className="label">Large change in phases</span><span className="font-mono text-xs text-dim">{project.phases.done} of {project.phases.total} done</span></div>
                <div className="mb-2 h-1 overflow-hidden rounded bg-line"><div className="h-full rounded bg-ink" style={{ width: `${Math.round((project.phases.done / project.phases.total) * 100)}%` }} /></div>
                <span className="block text-xs leading-relaxed text-dim">Goal: {project.phases.goal}</span>
                <ol className="mt-2 space-y-1 text-xs leading-relaxed" start={project.phases.done + 1}>{project.phases.rest.map((r, i) => <li key={i} className={i ? "text-dim" : "text-ink"}><span className="font-mono text-[0.6875rem] text-dim">{project.phases!.done + i + 1}.</span> {r}</li>)}</ol>
                <button onClick={onPhase} disabled={live.building} className="label mt-2.5 underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">Continue with phase {project.phases.done + 1}{phasePrice ? ` · from ${phasePrice} credit${phasePrice === 1 ? "" : "s"}` : ""}</button>
                <span className="mt-1 block text-[0.6875rem] leading-relaxed text-dim">Play the game first. Sending any other request ends the plan.</span>
              </div>
            ) : null}
            {project.advice?.next?.length ? (<>
              {project.advice.audit ? (
                <div className="mb-4 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5">
                  <div className="mb-2 flex items-baseline justify-between"><span className="label">Game quality</span><span className="font-mono text-sm text-ink">{project.advice.audit.score}/100</span></div>
                  <ul className="space-y-1.5">{project.advice.audit.areas.map((a) => (
                    <li key={a.id} title={a.notes.join(". ")}><div className="flex justify-between text-[0.6875rem] text-dim"><span>{a.label}</span><span className="font-mono">{a.score}</span></div><div className="mt-0.5 h-1 overflow-hidden rounded bg-line"><div className="h-full rounded" style={{ width: `${Math.max(3, a.score)}%`, background: a.score >= 75 ? "var(--ink)" : a.score >= 45 ? "#c9b27a" : "#c77b6b" }} /></div></li>
                  ))}</ul>
                  {project.advice.ready?.missing.length ? <ul className="mt-2.5 space-y-0.5 text-xs leading-relaxed">{project.advice.ready.missing.map((d) => <li key={d} className="text-silver">To build: {d}</li>)}</ul> : null}
                </div>
              ) : project.advice.ready && (
                <div className="mb-4 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5">
                  <div className="label mb-1.5">{project.advice.ready.missing.length ? `Launch ready: ${project.advice.ready.done.length} of ${project.advice.ready.done.length + project.advice.ready.missing.length}` : "Launch ready"}</div>
                  <ul className="space-y-0.5 text-xs leading-relaxed">{project.advice.ready.done.map((d) => <li key={d} className="text-dim">Live: {d}</li>)}{project.advice.ready.missing.map((d) => <li key={d} className="text-silver">To do: {d}</li>)}</ul>
                </div>
              )}
              <div className="label mb-2">Next steps</div>
              <ul className="space-y-1.5">{project.advice.next.map((n, i) => { const here = !n.go || n.go === "build"; return (
                <li key={n.title} className="rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5 transition-colors duration-200 hover:border-dim">
                  <span className="block text-[0.8125rem] text-ink">{i + 1}. {n.title}</span><span className="mt-0.5 block text-xs leading-relaxed text-dim">{n.why}</span>
                  {n.evidence?.length ? <ul className="mt-1.5 space-y-0.5 text-[0.6875rem] leading-relaxed text-dim">{n.evidence.map((e) => <li key={e} className="flex gap-1.5"><span className="mt-[0.4rem] h-1 w-1 shrink-0 rounded-full bg-faint" />{e}</li>)}</ul> : null}
                  {n.hypothesis ? <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-silver">Expected: {n.hypothesis}</span> : null}
                  {n.changes?.length ? <span className="mt-1.5 flex flex-wrap gap-1">{n.changes.map((c) => <span key={c} className="rounded border border-line px-1.5 py-0.5 text-[0.625rem] text-dim">{c}</span>)}</span> : null}
                  {!here && n.how?.length ? <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-silver">{n.how.map((h) => <li key={h}>{h}</li>)}</ol> : null}
                  {!here && !n.how?.length ? <span className="mt-1 block text-xs leading-relaxed text-silver">{n.instruction}</span> : null}
                  <span className="mt-2.5 flex flex-wrap gap-x-4">
                    {PREPARE.has(n.go ?? "") && <button onClick={() => onAsk(`Prepare the deployment here: ${n.title}. ${n.instruction}`)} disabled={live.building || asking} className="label underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">Prepare it here</button>}
                    <button onClick={() => (here ? onInstruct(n.instruction, n.title) : onAct(n.go, ""))} disabled={live.building} title={here ? n.instruction : undefined} className="label underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">{here ? (n.cost != null ? `Approve and build · about ${n.cost} credit${n.cost === 1 ? "" : "s"}${n.size ? ` · ${n.size}` : ""}` : "Build this") : WHERE[n.go ?? ""] ?? "Open"}</button>
                  </span>
                </li>); })}</ul>
            </>) : null}
            <button onClick={onAdvise} disabled={advising} className="btn btn-sm mt-3 disabled:opacity-50">{advising ? "Reading the game" : project.advice?.next?.length ? "Check again" : "What would make it better?"}</button>
            <DesignReview projectId={project.id} version={project.current} onInstruct={onInstruct} />
          </div>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); onSend(); }} className="p-3">
        <div className="labinput flex items-end gap-2 py-1.5 pl-4 pr-1.5">
          <label htmlFor="lab-input" className="sr-only">Message Promis</label>
          <textarea id="lab-input" rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} disabled={live.building} maxLength={8000}
            placeholder={project.current === 0 ? "Press send to build, or wait" : "Refine, change or expand anything"}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }}
            className="max-h-32 min-h-[2.25rem] flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-faint disabled:opacity-50" />
          {live.building ? (
            <button type="button" onClick={onCancel} className="btn btn-sm shrink-0" aria-label="Cancel build"><span className="h-2 w-2 bg-ink" />Cancel</button>
          ) : (
            <button type="submit" disabled={project.current > 0 && !draft.trim()} aria-label="Send" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-void transition-transform duration-150 active:scale-95 disabled:opacity-30">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M8 13.5v-11M3.5 7 8 2.5 12.5 7" /></svg>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/** The current version against the one before it: its quality as built, what the play-test found, and the way back when it got worse. */
function VersionCheck({ project, testing, onRestore, busy }: { project: Project; testing: boolean; onRestore?: (n: number) => void; busy: boolean }) {
  const i = project.versions.findIndex((v) => v.n === project.current), cur = project.versions[i], prev = i > 0 ? [...project.versions.slice(0, i)].reverse().find((v) => v.quality) : undefined;
  if (!cur || (!cur.quality && !cur.playtest && !testing)) return null;
  const d = cur.quality && prev?.quality ? cur.quality.score - prev.quality.score : null, pt = cur.playtest, probs = pt ? playtestProblems(pt) : [];
  const moved = cur.quality?.areas && prev?.quality?.areas ? Object.entries(cur.quality.areas).map(([k, v]) => [k, v - (prev.quality!.areas?.[k] ?? v)] as const).filter(([, x]) => Math.abs(x) >= 3) : [];
  return (
    <div className="mb-4 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-baseline justify-between"><span className="label">Version {cur.n}{cur.step ? `: ${cur.step}` : ""}</span>{cur.quality ? <span className="font-mono text-sm text-ink">{cur.quality.score}{d != null ? <span className={d > 0 ? "text-[#7fb48a]" : d < 0 ? "text-[#c77b6b]" : "text-dim"}> {d > 0 ? "+" : ""}{d}</span> : null}</span> : null}</div>
      {prev && d != null ? <p className="mt-1 text-[0.6875rem] leading-relaxed text-dim">Against version {prev.n}{moved.length ? `: ${moved.map(([k, x]) => `${k} ${x > 0 ? "+" : ""}${x}`).join(", ")}` : ": no area moved more than 2"}.</p> : null}
      {pt ? (<>
        <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-silver">Play-test: {pt.started ? (pt.engine === "template" ? `${pt.sim} s played, ${pt.landmarks.reached} of ${pt.landmarks.total} places reached, ${pt.enemies.seen} enemies met, ${pt.fps} fps here` : `started, ${pt.fps} fps here`) : "the game did not start"}.</p>
        {probs.length ? <ul className="mt-1 space-y-0.5 text-[0.6875rem] leading-relaxed">{probs.slice(0, 5).map((p) => <li key={p.text} className={p.severity === "error" ? "text-[#c77b6b]" : "text-[#c9b27a]"}>{p.text}</li>)}</ul> : <p className="mt-0.5 text-[0.6875rem] text-dim">Nothing broke while it played.</p>}
      </>) : testing ? <p className="label mt-1.5 flex items-center gap-2"><span className="live-dot" />Play-testing this version</p> : null}
      {prev && onRestore && ((d != null && d <= -3) || probs.some((p) => p.severity === "error")) ? <button onClick={() => onRestore(prev.n)} disabled={busy} className="label mt-2 underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">Restore version {prev.n}</button> : null}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex items-baseline justify-between gap-4 py-1.5"><span className="label">{k}</span><span className="text-right font-mono text-xs text-ink">{v}</span></div>;
const fmt = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");

export function Activity({ project, live, account, status, review, fix, onFix }: { project: Project; live: Live; account: AccountView | null; status: Status | null; fix?: { problems: string[]; text: string } | null; onFix?: () => void; review?: { state: "running" | "done"; problems: string[]; checked: number; fixed: boolean; report?: import("@/lib/quality").QualityReport; outcome?: string } | null }) {
  const version = project.versions.find((v) => v.n === project.current);
  const findings = live.tasks.length ? live.findings : version?.findings ?? [];
  const mode = live.mode ?? version?.mode ?? null;
  return (
    <div className="h-full overflow-y-auto">
      <div className="flex items-center justify-between px-5 pb-1 pt-5">
        <h2 className="text-sm">Activity</h2>
        <span className="chip !h-6" title={mode === "fallback" ? "No model provider connected" : undefined}>
          {mode === "fallback" ? "Dev fallback" : mode === "model" || status?.model.connected ? "Promis v.1" : "No model"}
        </span>
      </div>

      {/* The build's own steps are not listed: the forge shows where the world stands. Only a stop is worth words here. */}
      {live.error && <section className="card mx-3 mt-3 px-4 py-4" aria-label="Build"><p role="alert" className="text-xs leading-relaxed text-[var(--bad)]">{live.error}</p></section>}

      {!live.building && <section className="card mx-3 mt-3 px-4 py-4" aria-label="Quality findings">
        <span className="card-h">Quality</span>
        <ul className="mt-2 space-y-2">
          {findings.map((f, i) => (
            <li key={i} className="flex gap-2.5 text-xs leading-relaxed"><span className="font-mono" style={{ color: f.severity === "error" ? "var(--bad)" : f.severity === "warn" ? "var(--warn)" : "var(--dim)" }}>{f.severity === "info" ? "ok" : f.severity}</span><span className="text-silver">{f.message}<span className="text-faint"> · {f.criterion}{f.file ? ` · ${f.file}` : ""}</span></span></li>
          ))}
          {!findings.length && <li className="text-xs text-faint">No checks have run yet.</li>}
        </ul>
        {fix && fix.problems.length > 0 && (
          <div className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-3" style={{ boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--warn) 30%, transparent)" }}>
            <div className="card-h">Found while testing</div>
            <ul className="mt-2 space-y-1">{fix.problems.slice(0, 5).map((p, i) => <li key={i} className="text-xs leading-relaxed text-silver">{p}</li>)}</ul>
            <button type="button" className="btn btn-sm btn-solid mt-3" onClick={onFix}>Fix these · charged as a change</button>
          </div>
        )}
        {review?.state === "done" && review.report && (
          <div className="mt-4">
            <div className="label">Quality Engine{review.report.round ? ` · refinement ${review.report.round}` : ""}</div>
            <ul className="mt-2 space-y-2">
              {CRITERIA.map((c) => { const k = review.report!.criteria[c.key]; return (
                <li key={c.key} className="flex gap-2.5 text-xs leading-relaxed"><span className="w-9 shrink-0 font-mono" style={{ color: k.verdict === "fail" ? "var(--bad)" : k.verdict === "pass" ? "var(--dim)" : "var(--faint)" }}>{k.verdict === "unknown" ? "n/a" : k.verdict}</span><span className="text-silver">{c.label}<span className="text-faint"> · {k.evidence[0]}</span></span></li>
              ); })}
            </ul>
            {review.outcome && <p className="mt-2 text-xs leading-relaxed text-dim">{review.outcome}</p>}
          </div>
        )}
        {review && (
          <div className="mt-4">
            <div className="label flex items-center gap-2">{review.state === "running" && <span className="live-dot" />}Runtime review{review.fixed ? " · after fix" : ""}</div>
            {review.state === "running" ? <p className="mt-2 text-xs leading-relaxed text-dim">Running the page at desktop and phone width and scrolling through it.</p>
              : review.problems.length ? <ul className="mt-2 space-y-2">{review.problems.map((p, i) => <li key={i} className="flex gap-2.5 text-xs leading-relaxed"><span className="font-mono text-[var(--bad)]">seen</span><span className="text-silver">{p}</span></li>)}</ul>
              : <p className="mt-2 flex gap-2.5 text-xs leading-relaxed"><span className="font-mono text-dim">ok</span><span className="text-silver">Ran without script errors, no sideways scroll{review.checked ? `, ${review.checked} text blocks all became visible` : ""}.</span></p>}
          </div>
        )}
      </section>}

      <section className="card m-3 px-4 py-4" aria-label="Usage">
        <span className="card-h">Usage</span>
        <div className="mt-2">
          <Row k="Tokens in / out" v={live.usage ? `${fmt(live.usage.inputTokens)} / ${fmt(live.usage.outputTokens)}` : "0 / 0"} />
          {mode === "fallback" || !status?.model.connected ? <p className="mt-2 text-[0.6875rem] leading-relaxed text-faint">The dev fallback uses no paid compute, so nothing is charged.</p> : (<>
            <Row k="This build" v={live.reserved != null ? `${live.reserved} cr` : "free"} />
            <Row k="Balance" v={account ? `${account.balance} cr` : "…"} />
            {account?.prices && <p className="mt-2 text-[0.6875rem] leading-relaxed text-faint">New project {account.prices.build}, change {account.prices.change}, new design {account.prices.redesign} credits.{account.prices.models != null ? ` A game's own 3D models: ${account.prices.models} more, each time new ones are made.` : ""}{account.prices.marketing != null ? ` A game's marketing site, docs and whitepaper: ${account.prices.marketing}.` : ""} Failed or canceled builds are returned in full. <button className="underline underline-offset-4 hover:text-ink" onClick={() => openBuy()}>Buy credits</button></p>}
          </>)}
        </div>
        {status?.storage === "unavailable" && <p className="mt-4 rounded border border-line px-3 py-2 text-[0.6875rem] leading-relaxed text-[var(--bad)]">No storage is configured on this host. Connect a Vercel Blob store and redeploy.</p>}
      </section>
    </div>
  );
}

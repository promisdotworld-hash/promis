"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ModelGallery } from "./ModelGallery";
import { growingGame } from "@/lib/growing";
import { composePreview, pagesOf } from "@/lib/validate";
import { snapshotScript } from "@/lib/snapshot";
import type { ProjectDNA } from "@/lib/dna";
import dynamic from "next/dynamic";
import type { EntityState } from "../Entity";
import type { Live, Project } from "./types";
import { stackDoc, stackReady, stackTick, saysReady, FADE_MS, type FrameLayer } from "./frame-stack";
/** A cheap fingerprint of a document, so a new version is told from the one showing without keeping two copies in the key. */
const docHash = (d: string): string => { let h = 2166136261; for (let i = 0; i < d.length; i += 7) h = Math.imul(h ^ d.charCodeAt(i), 16777619); return `${d.length.toString(36)}${(h >>> 0).toString(36)}`; };

const Entity = dynamic(() => import("../Entity"), { ssr: false });

const Empty = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="grid h-full place-items-center p-8 text-center"><div className="max-w-sm"><div className="mx-auto h-2 w-2 rotate-45 border border-dim" /><h3 className="mt-5 text-lg font-light tracking-tight">{title}</h3><p className="mt-2 text-sm leading-relaxed text-dim">{children}</p></div></div>
);
const WIDTH = { desktop: "100%", tablet: "820px", mobile: "390px" } as const;
export type Viewport = keyof typeof WIDTH;
const taken = new Set<string>(); // one picture and film per version of a project, per visit
/* 12 Dec 2026: a phone runs one world at a time (no second world loading under the first) */
const phone = () => { try { return matchMedia("(pointer: coarse)").matches || innerWidth < 820; } catch { return false; } };

export function Preview({ files, viewport, building, opening, id, construct, instant }: { files: Record<string, string>; viewport: Viewport; building: boolean; opening?: boolean; /** the project: its picture and film are taken from the running game */ id?: string; /** set to a new number to watch the world build itself (again) */ construct?: number; /** the world opens as built, without its loading screen */ instant?: boolean }) {
  const pages = useMemo(() => pagesOf(files), [files]);
  const [page, setPage] = useState("index.html");
  const nonce = useMemo(() => Math.random().toString(36).slice(2), []);
  const current = pages.includes(page) ? page : "index.html";
  const size = useMemo(() => Object.values(files ?? {}).reduce((n, f) => n + f.length, 0), [files]), shotKey = id ? `${id}:${size}` : "";
  const doc = useMemo(() => { if (!files[current]) return ""; const d = composePreview(files, undefined, current, nonce, { construct: !!construct, instant: instant || phone() /* 12 Dec 2026: a phone opens the world as built, so the stick and buttons are there at once (they came only when the building show ended) */ }); if (!shotKey || building || taken.has(shotKey) || current !== "index.html") return d; const s = snapshotScript(nonce); return /<head[^>]*>/i.test(d) ? d.replace(/<head[^>]*>/i, (m) => m + s) : s + d; }, [files, current, nonce, shotKey, building, construct, instant]);
  const frames = useRef(new Map<string, HTMLIFrameElement>()), [layers, setLayers] = useState<FrameLayer[]>([]);
  const fkey = useMemo(() => `${current}${construct ? `:${construct}` : ""}:${docHash(doc)}`, [current, construct, doc]);
  useEffect(() => { setLayers((l) => (phone() ? (!doc || l[l.length - 1]?.key === fkey ? l : [{ key: fkey, doc, shown: true, born: Date.now(), shownAt: Date.now() }]) : stackDoc(l, fkey, doc, Date.now()))); }, [fkey, doc]);
  useEffect(() => { // a waiting frame is shown once it says it has drawn its world; the one below is let go after the fade
    const on = (e: MessageEvent) => { for (const l of layers) { if (l.shown) continue; const f = frames.current.get(l.key); if (f && e.source === f.contentWindow && saysReady(e.data)) setTimeout(() => setLayers((x) => stackReady(x, l.key, Date.now())), 150); } };
    addEventListener("message", on); const t = layers.length > 1 ? setInterval(() => setLayers((x) => { const y = stackTick(x, Date.now()); return y.length === x.length && y.every((v, i) => v === x[i]) ? x : y; }), 200) : null;
    return () => { removeEventListener("message", on); if (t) clearInterval(t); };
  }, [layers]);
  useEffect(() => { // the picture and the film the running game handed over: kept as the project's cover
    if (!id || !shotKey) return;
    const on = (e: MessageEvent) => { if (![...frames.current.values()].some((f) => f.contentWindow === e.source)) return; const d = e.data as { promisShot?: string; still?: string; clip?: string } | null; if (!d || d.promisShot !== nonce) return;
      const body = typeof d.still === "string" ? { still: d.still } : typeof d.clip === "string" ? { clip: d.clip } : null; if (!body) return; if (body.clip) taken.add(shotKey);
      fetch(`/api/projects/${id}/cover`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {}); };
    addEventListener("message", on); return () => removeEventListener("message", on);
  }, [id, shotKey, nonce]);
  useEffect(() => { // a link to another page of the project, clicked inside the sandbox
    const on = (e: MessageEvent) => { const d = e.data as { promisNav?: string; page?: string } | null; if (d && d.promisNav === nonce && typeof d.page === "string" && /^[\w-]+\.html$/.test(d.page)) setPage(d.page); };
    addEventListener("message", on); return () => removeEventListener("message", on);
  }, [nonce]);
  if (!doc && !layers.length) return <Empty title={building ? "Initializing" : "Nothing running yet"}>{building ? "The preview starts as soon as the first bytes of index.html arrive." : "Start a build and the real project will run here."}</Empty>;
  return (
    <div className={`flex h-full flex-col ${construct ? "" : "bg-void"} ${opening ? "world-open" : ""}`}>
      {pages.length > 1 && <div role="tablist" aria-label="Pages" className="flex h-9 shrink-0 items-center gap-0.5 border-b px-3" style={{ borderColor: "var(--line-soft)" }}>{pages.map((p) => <button key={p} role="tab" aria-selected={p === current} onClick={() => setPage(p)} className="tab">{p === "index.html" ? "Site" : p === "play.html" ? "Game" : p === "docs.html" ? "Docs" : p}</button>)}</div>}
      <div className="flex min-h-0 flex-1 justify-center overflow-auto">
        {/* sandbox without allow-same-origin: generated code cannot reach Promis's cookies, storage or DOM */}
        {/* fixer 6: a new version loads hidden on top and fades in once it has drawn; the old one stays until then (no blink, no backdrop) */}
        <div className="relative h-full transition-[width] duration-500 ease-core" style={{ width: WIDTH[viewport], maxWidth: "100%" }} data-frame-stack={layers.length}>
          {layers.map((l) => <iframe key={l.key} ref={(el) => { if (el) frames.current.set(l.key, el); else frames.current.delete(l.key); }} title={`Live preview of ${current}`} sandbox="allow-scripts allow-pointer-lock" srcDoc={l.doc}
            className={`absolute inset-0 h-full w-full ${construct ? "bg-transparent" : "bg-white"} transition-opacity ease-out`} style={{ opacity: l.shown ? 1 : 0, transitionDuration: `${FADE_MS}ms`, pointerEvents: l.shown ? undefined : "none", colorScheme: construct ? "dark" : undefined, border: 0, borderInline: viewport === "desktop" ? 0 : "1px solid var(--line)" }} />)}
        </div>
      </div>
    </div>
  );
}

const STAGE_WORD = ["", "The land is taking shape", "Your hero has arrived", "The world is filling with life"];
/**
 * A first game, seen while it is still being written: the land as soon as the world is described, then the hero, then the creatures.
 * It is the project's own code run early in the same sandbox as the preview, with the camera circling. It restarts only when a new part is whole.
 */
export function Forming({ files, active, writing }: { files: Record<string, string>; active: boolean; writing: string | null }) {
  const nonce = useMemo(() => Math.random().toString(36).slice(2), []);
  const shown = useRef<{ stage: number; doc: string }>({ stage: 0, doc: "" });
  const keys = Object.keys(files ?? {}), game = keys.find((k) => /(^|\/)game\.js$/.test(k)), page = keys.find((k) => /(^|\/)play\.html$/.test(k)), engine = keys.find((k) => /(^|\/)promis-game\.js$/.test(k));
  const grown = active && game && page && engine && writing !== page ? growingGame(files[game]) : null;
  if (!active) shown.current = { stage: 0, doc: "" };
  else if (grown && grown.stage > shown.current.stage) { try { shown.current = { stage: grown.stage, doc: composePreview({ ...files, [game!]: grown.source }, undefined, page!, nonce) }; } catch { /* not ready: keep what is showing */ } }
  const { stage, doc } = shown.current;
  if (!doc) return null;
  return (
    <div className="absolute inset-0 z-[5] bg-void world-open">
      <iframe key={stage} title="Your world, forming" sandbox="allow-scripts" srcDoc={doc} tabIndex={-1} className="pointer-events-none h-full w-full border-0" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-black/80 to-transparent px-6 pb-5 pt-16">
        <div><p className="label flex items-center gap-2 !text-ink"><span className="live-dot" />Your world, live</p><p className="mt-1.5 text-lg font-light tracking-tight">{STAGE_WORD[stage]}</p></div>
        <p className="label hidden text-right sm:block">Running from your own code<br />while the rest is written</p>
      </div>
    </div>
  );
}

const PHASE_WORD: Record<string, string> = { understanding: "Understanding", planning: "Planning", creating: "Creating", reviewing: "Reviewing", completed: "Complete", error: "Interrupted" };
/** The four real phases of a build, in order. The tracker lights each one when the pipeline says it has started. */
const STEPS = [{ id: "understanding", label: "Understand" }, { id: "planning", label: "Plan" }, { id: "creating", label: "Create" }, { id: "reviewing", label: "Review" }] as const;
const FILE_ORDER = ["logo.svg", "index.html", "play.html", "styles.css", "scene.js", "script.js", "docs.html", "game.css", "game.js"];
const leaf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const num = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");

/**
 * Genesis: the build seen from inside. The entity fills the canvas and follows the pipeline phase.
 * Everything drawn over it is real: the code is the tail of the file being written, the bytes are bytes received,
 * the palette appears when Project DNA arrives.
 */
export function Genesis({ live, dna, files, entity, pulse, settled }: { live: Live; dna: ProjectDNA | null; files: Record<string, string>; entity: EntityState; pulse: number; settled: boolean }) {
  const active = live.building || settled;
  const known = Object.keys(files ?? {});
  // generated files in production order; the fixed kit files are not part of the build story
  const order = known.length ? known.filter((k) => FILE_ORDER.includes(leaf(k))).sort((a, b) => FILE_ORDER.indexOf(leaf(a)) - FILE_ORDER.indexOf(leaf(b))) : ["logo.svg", "index.html", "styles.css", "scene.js", "script.js"];
  const tail = live.writing ? (files[live.writing] ?? "").split("\n").slice(-13) : [];
  const word = live.building ? PHASE_WORD[live.phase ?? "understanding"] : live.error ? PHASE_WORD.error : dna ? PHASE_WORD.completed : "Dormant";
  return (
    <div className="relative h-full overflow-hidden bg-void">
      <div className="absolute inset-0" style={{ background: "radial-gradient(46% 46% at 50% 46%, rgba(201,204,208,0.07), transparent 72%)" }} aria-hidden="true" />
      <Entity state={entity} pulse={pulse} zoom={0.8} shift={[0, 0.12]} className="absolute inset-0" />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-6 pt-16 md:p-9 lg:pt-9">
        <div className="flex items-start justify-between gap-6">
          <div>
            <div className="label">{active ? "Genesis" : dna ? "Identity" : "Genesis"}</div>
            <div key={word} className="display rise mt-3 text-[clamp(2rem,4.4vw,3.75rem)]" style={{ animationDuration: "700ms" }}><em>{word}</em></div>
            {live.building && <ol className="phases mt-5" aria-label="Build progress">{STEPS.map((st, i) => { const cur = STEPS.findIndex((x) => x.id === (live.phase ?? "understanding")), at = live.phase === "completed" ? STEPS.length : cur; return <li key={st.id} data-state={i < at ? "done" : i === at ? "on" : "todo"}><i />{st.label}</li>; })}</ol>}
          </div>
          {dna && (
            <div className="rise text-right" style={{ animationDuration: "900ms" }}>
              <div className="text-xl font-light tracking-tight">{dna.identity.name}</div>
              <div className="ml-auto mt-3 flex h-1.5 w-40 overflow-hidden rounded-full">{Object.entries(dna?.creative?.palette ?? {}).map(([k, c]) => <div key={k} className="flex-1" style={{ background: c }} />)}</div>
              <div className="label mt-3">{dna.creative.typography.display.split(",")[0].replace(/['"]/g, "")}</div>
              {dna.creative.seed && <div className="label ml-auto mt-2 max-w-[16rem] text-faint">{dna.creative.seed.movement}</div>}
            </div>
          )}
        </div>

        {tail.length > 0 && (
          <pre aria-hidden="true" className="absolute bottom-28 left-6 max-w-[46%] overflow-hidden font-mono text-[0.625rem] leading-[1.15rem] text-dim md:left-9" style={{ maskImage: "linear-gradient(to bottom, transparent, black 55%)" }}>
            {tail.map((l, i) => <div key={`${files[live.writing!]?.length}-${i}`} className="truncate" style={{ animation: i === tail.length - 1 ? "stream 300ms var(--ease)" : undefined }}>{l || " "}</div>)}
          </pre>
        )}

        <ul className="grid gap-px" style={{ gridTemplateColumns: `repeat(${order.length}, minmax(0, 1fr))` }}>
          {order.map((f) => {
            const size = files[f]?.length ?? 0, writing = live.writing === f;
            return (
              <li key={f} className="border-t pt-3 transition-colors duration-500" style={{ borderColor: writing ? "var(--ink)" : size ? "var(--dim)" : "var(--line)" }}>
                <div className={`truncate font-mono text-[0.6875rem] ${size ? "text-ink" : "text-faint"}`}>{leaf(f)}</div>
                <div className="label mt-1">{size ? `${num(size)} B` : "waiting"}{writing ? " · writing" : ""}</div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function Code({ files, generated, writing, exportHref }: { files: Record<string, string>; generated?: Record<string, string>; writing: string | null; exportHref?: string }) {
  const names = Object.keys(files ?? {}).sort((a, b) => (a.includes("/") === b.includes("/") ? a.localeCompare(b) : a.includes("/") ? 1 : -1));
  const [sel, setSel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const cur = writing ?? (sel && files[sel] != null ? sel : names.includes("index.html") ? "index.html" : names[0]);
  if (!names.length) return <Empty title="No files yet">Source appears here as it is written.</Empty>;
  let lastDir = "";
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <div className="flex shrink-0 flex-col border-b md:w-64 md:border-b-0 md:border-r" style={{ borderColor: "var(--line-soft)" }}>
        <div className="label hidden px-5 pb-1 pt-4 md:block">{names.length} files · {(names.reduce((n, k) => n + files[k].length, 0) / 1024).toFixed(0)} kB</div>
        <ul className="flex gap-1 overflow-x-auto p-2 md:min-h-0 md:flex-1 md:flex-col md:gap-0 md:overflow-y-auto">
          {names.map((n) => {
            const dir = n.includes("/") ? n.slice(0, n.lastIndexOf("/")) : "", file = n.slice(n.lastIndexOf("/") + 1), head = dir !== lastDir; lastDir = dir;
            return (
              <li key={n}>
                {head && dir && <div className="label hidden px-3 pb-1 pt-3 md:block">{dir}/</div>}
                <button onClick={() => setSel(n)} aria-pressed={n === cur} title={generated && !(n in generated) ? "Project file written by Promis from the project's real state" : undefined} className={`tab w-full justify-start font-mono ${dir ? "md:pl-5" : ""} ${generated && !(n in generated) ? "opacity-70" : ""}`}>{file}</button>
              </li>
            );
          })}
        </ul>
        {exportHref && <a href={exportHref} className="btn btn-sm m-2 hidden justify-center md:inline-flex">Download zip</a>}
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="label absolute left-5 top-4">{cur}</div>
        <button className="btn btn-sm absolute right-3 top-3 bg-deep" onClick={() => { navigator.clipboard?.writeText(files[cur] ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? "Copied" : "Copy"}</button>
        <pre className="h-full overflow-auto p-5 pt-12 font-mono text-xs leading-5 text-silver"><code>{files[cur]}</code></pre>
      </div>
    </div>
  );
}

/** Launch kit: posts written from Project DNA. Generated only on request. */
export function Hype({ project, onGenerate, busy, error }: { project: Project; onGenerate: () => void; busy: boolean; error: string | null }) {
  const [copied, setCopied] = useState(-1);
  const h = project.advice?.hype;
  if (!project.dna) return <Empty title="Nothing to announce yet">Build the project first. The launch kit is written in its voice.</Empty>;
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
      <div className="chip">{project.token ? `${project.token.symbol} is live` : "Launch kit"}</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">{h ? <em>{h.tagline}</em> : <>Build the <em>moment.</em></>}</h3>
      {!h && <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">Promis writes the launch posts for X and Telegram in this project's voice. {project.token ? "The contract address is included exactly as it is onchain." : "They are teasers for your launch: no dates promised, nothing you have not built."}</p>}
      {h && <ul className="mt-9 space-y-3">{h.posts.map((p, i) => (
        <li key={i} className="panel rounded-lg p-4">
          <div className="flex items-center justify-between"><span className="label">{p.platform === "x" ? "X" : "Telegram"} · {p.text.length} characters</span><button className="label hover:text-ink" onClick={() => { navigator.clipboard?.writeText(p.text); setCopied(i); setTimeout(() => setCopied(-1), 1200); }}>{copied === i ? "Copied" : "Copy"}</button></div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-silver">{p.text}</p>
        </li>
      ))}</ul>}
      {error && <p role="alert" className="mt-6 text-xs text-[var(--bad)]">{error}</p>}
      <button className={`btn ${h ? "" : "btn-solid"} mt-8 h-11 px-6`} disabled={busy} onClick={onGenerate}>{busy ? "Writing" : h ? "Write again" : "Write the launch kit"}</button>
      <p className="mt-6 text-xs leading-relaxed text-faint">Written without price talk or promises of profit. You post it yourself: Promis does not publish to any account.</p>
    </div></div>
  );
}

export function Assets({ files, dna, projectId }: { files: Record<string, string>; dna: ProjectDNA | null; projectId?: string }) {
  const own = Object.entries(files ?? {}).some(([n, c]) => /(^|\/)game\.js$/.test(n) && /PROMIS_3D/.test(c));
  const svgs = Object.entries(files ?? {}).filter(([n]) => n.endsWith(".svg"));
  if (!dna) return <Empty title="No assets yet">Identity marks and the palette appear after the first build.</Empty>;
  const save = (name: string, content: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([content], { type: "image/svg+xml" })); a.download = name; a.click(); URL.revokeObjectURL(a.href); };
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10">
      {own && projectId && <div className="mb-10"><ModelGallery projectId={projectId} accent={/^#[0-9a-f]{6}$/i.test(dna.creative.palette.accent) ? dna.creative.palette.accent : undefined} /></div>}
      <div className="label label-ink">Marks</div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {svgs.map(([n, c]) => (
          <figure key={n} className="panel rounded-sm">
            {/* rendered as an image so SVG content can never run script in Promis's origin */}
            <div className="grid aspect-square place-items-center" style={{ background: dna.creative.palette.background }}><img src={`data:image/svg+xml;utf8,${encodeURIComponent(c)}`} alt={`${dna.identity.name} mark`} className="h-1/2 w-1/2 object-contain" /></div>
            <figcaption className="flex items-center justify-between px-3 py-2"><span className="font-mono text-xs">{leaf(n)}</span><button className="label hover:text-ink" onClick={() => save(leaf(n), c)}>Save</button></figcaption>
          </figure>
        ))}
      </div>
      <div className="label label-ink mt-10">Palette</div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {Object.entries(dna?.creative?.palette ?? {}).map(([k, c]) => <div key={k}><div className="h-20 rounded-sm border border-line" style={{ background: c }} /><div className="mt-2 flex justify-between font-mono text-xs"><span className="text-dim">{k}</span><span>{c}</span></div></div>)}
      </div>
    </div>
  );
}

const Field = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="grid gap-1 border-b py-3 md:grid-cols-[11rem_1fr]" style={{ borderColor: "var(--line-soft)" }}><dt className="label pt-0.5">{k}</dt><dd className="text-sm leading-relaxed text-silver">{children}</dd></div>;
const List = ({ items }: { items: string[] }) => items.length ? <ul className="space-y-1">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <span className="text-faint">None</span>;

export function Dna({ dna }: { dna: ProjectDNA | null }) {
  if (!dna) return <Empty title="Game DNA is not defined yet">The first build writes it: the world, the rules and the look. Every later change reads it and revises it instead of starting over.</Empty>;
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10">
      <div className="flex items-baseline justify-between"><h3 className="text-3xl font-light tracking-tight">{dna.identity.name}</h3><span className="label">Revision {dna.revision}</span></div>
      {[
        ...(dna.game ? [["Game", [["Genre", dna.game.genre], ["Concept", dna.game.concept], ["Core loop", dna.game.coreLoop], ["Camera", dna.game.camera], ["Controls", <span key="c">{dna.game.controls.desktop}<span className="block text-faint">Touch: {dna.game.controls.touch || "not set"}</span></span>], ["Rules", <List key="r" items={dna.game.rules} />], ["Objectives", <List key="ob" items={dna.game.objectives} />], ["Progression", dna.game.progression], ["Rewards", dna.game.rewards], ["Difficulty", dna.game.difficulty], ["Multiplayer", dna.game.multiplayer.enabled ? `Up to ${dna.game.multiplayer.players} players. ${dna.game.multiplayer.notes}` : "Single player"], ["Audience", dna.game.audience], ["Devices", dna.game.devices.join(", ")], ["Monetization", dna.game.monetization], ["Performance", dna.game.performance]]]] : []),
        ["Product identity", [["Description", dna.identity.description], ["Audience", dna.identity.audience], ["Value proposition", dna.identity.valueProposition], ["Goals", <List key="g" items={dna.identity.goals} />], ["Functionality", <List key="f" items={dna.identity.requiredFunctionality} />]]],
        ["Creative direction", [["Art direction", dna.creative.artDirection], ["Tone of voice", dna.creative.toneOfVoice], ["Typography", `${dna.creative.typography.display} / ${dna.creative.typography.body}`], ["Layout principles", <List key="l" items={dna.creative.layoutPrinciples} />], ["Motion", dna.creative.motionLanguage], ["Prohibited", <List key="p" items={dna.creative.prohibited} />]]],
        ...(dna.creative.seed ? [["Creative draw", [["Visual world", dna.creative.seed.movement], ["Architecture", dna.creative.seed.layout], ["Technique", dna.creative.signature?.technique ?? dna.creative.seed.technique], ["Colour", dna.creative.seed.color], ["House rules", <List key="w" items={dna.creative.seed.wildcards} />]]] as [string, [string, React.ReactNode][]]] : []),
        ["Technical", [["Kind", dna.technical.kind], ["Framework", dna.technical.framework], ["Out of scope", <List key="o" items={dna.technical.outOfScope} />]]],
        ["Structure", [["Pages", dna.structure.pages.join(", ")], ["Sections", <List key="s" items={dna.structure.sections} />]]],
        ["Decisions", dna.decisions.map((d) => [new Date(d.at).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), <span key={d.at + d.decision}>{d.decision}<span className="block text-faint">{d.rationale}</span></span>])],
      ].map(([title, rows]) => (
        <section key={title as string} className="mt-10"><h4 className="label label-ink border-b border-line pb-2">{title as string}</h4><dl>{(rows as [string, React.ReactNode][]).map(([k, v], i) => <Field key={k + i} k={k}>{v}</Field>)}</dl></section>
      ))}
    </div>
  );
}

export function Versions({ project, onRestore, busy }: { project: Project; onRestore: (n: number) => void; busy: boolean }) {
  if (!project.versions.length) return <Empty title="No versions yet">Every successful build is saved as a snapshot you can restore for free.</Empty>;
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-3xl">
      <h3 className="pane-head">Every version, <em>kept.</em></h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-dim">Each build is saved. Going back to one is free and takes a second.</p>
      <ol className="relative mt-8 grid gap-2.5 before:absolute before:bottom-6 before:left-[1.4rem] before:top-6 before:w-px before:bg-[var(--line-soft)]">
        {[...project.versions].reverse().map((v) => {
          const errs = v.findings.filter((f) => f.severity === "error").length, cur = v.n === project.current;
          return (
            <li key={v.n} className="card relative flex flex-wrap items-center gap-x-4 gap-y-2 p-3 pr-4" style={cur ? { boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--live) 45%, transparent)", background: "color-mix(in srgb, var(--live) 5%, transparent)" } : undefined}>
              <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl font-mono text-xs ${cur ? "text-void" : "bg-[#17191a] text-silver"}`} style={cur ? { background: "var(--live)" } : undefined}>{v.n}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm text-ink">{v.step || v.summary}</span><span className="mt-0.5 block truncate text-xs text-faint">{new Date(v.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}, {Object.keys(v.files ?? {}).length} files, {errs ? `${errs} error${errs === 1 ? "" : "s"}` : "checks passed"}{v.quality ? `, quality ${v.quality.score}` : ""}{v.mode === "fallback" ? ", dev fallback" : ""}</span></span>
              {cur ? <span className="chip chip-live">Current</span> : <button className="btn btn-sm" disabled={busy} onClick={() => onRestore(v.n)}>Restore</button>}
            </li>
          );
        })}
      </ol>
      <p className="mt-6 max-w-md text-xs leading-relaxed text-faint">Restoring switches files only and costs nothing. Side by side comparison is on the roadmap.</p>
    </div></div>
  );
}

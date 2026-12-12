"use client";
import { isLive, keepRunning, postWorld } from "./live-versions";
import { WEB3 } from "@/lib/web3";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mark } from "../Mark";
import type { EntityState } from "../Entity";
import type { BuildEvent } from "@/lib/events";
import { Conversation, Activity } from "./Panels";
import { Preview, Code, Assets, Dna, Versions, Hype, type Viewport } from "./Views";
import { Contracts } from "./Contracts";
import { Models } from "./Models";
import { Forge, buildProgress, resetForge, type ForgeStep } from "./Forge";
import { Publish } from "./Publish";
import { Cloud } from "./Cloud";
import { scaffold } from "@/lib/scaffold";
import { Launch } from "./Launch";
import { Reviewer, reportProblems, type RuntimeReport } from "./Review";
import { Playtester } from "./Playtest";
import { WorldFrame, HORIZON } from "./WorldFrame";
import type { HudPanel } from "./WorldHud";
import { Creator, type CreatorHandle } from "./Creator";
import { SCENE_PATH } from "@/lib/creation/scene";
import { playtestProblems, type PlaytestReport } from "@/lib/playtest";
import { assess, merge, nextStep, outcome, type QualityReport } from "@/lib/quality";
import { WalletButton } from "../WalletButton";
import { Icon } from "../Icons";
import { Sheet } from "../Sheet";
import { openAuth, openBuy, useAccount } from "@/lib/account";
import type { Go } from "@/lib/store";
import { emptyLive, type AccountView, type Live, type Project, type Status, type Task, type View } from "./types";

const VIEWS_ALL: { id: View; label: string; icon: string }[] = [{ id: "creation", label: "Genesis", icon: "genesis" }, { id: "preview", label: "Live preview", icon: "preview" }, { id: "code", label: "Code", icon: "code" }, { id: "assets", label: "Assets", icon: "assets" }, { id: "dna", label: "DNA", icon: "dna" }, { id: "versions", label: "Versions", icon: "versions" }, { id: "token", label: "Token", icon: "token" }, { id: "contracts", label: "Contracts", icon: "contracts" }, { id: "cloud", label: "Cloud", icon: "cloud" }, { id: "hype", label: "Hype", icon: "hype" }, { id: "publish", label: "Publish", icon: "publish" }];
const VIEWS = VIEWS_ALL.filter((v) => WEB3 || (v.id !== "token" && v.id !== "contracts"));
const clampW = (n: number) => Math.min(520, Math.max(260, n));

/** How one real pipeline event changes what the Lab shows. Used for the live stream and for following a build from another tab. */
function reduce(s: Live, ev: BuildEvent): Live {
  switch (ev.type) {
    case "phase": return { ...s, phase: ev.phase };
    case "mode": return { ...s, mode: ev.mode, model: ev.model };
    case "queue": { // waiting for a free build slot is real state, so it is shown as a task
      const had = s.tasks.some((x) => x.id === "queue");
      if (!ev.position && !had) return s;
      const t: Task = { id: "queue", agent: "core", title: ev.position ? `Waiting for a free build slot (position ${ev.position})` : "Build slot ready", status: ev.position ? "active" : "done" };
      return { ...s, tasks: had ? s.tasks.map((x) => (x.id === "queue" ? t : x)) : [t, ...s.tasks] };
    }
    case "task": { const t: Task = { id: ev.id, agent: ev.agent, title: ev.title, status: ev.status, detail: ev.detail }; const i = s.tasks.findIndex((x) => x.id === ev.id); return { ...s, tasks: i < 0 ? [...s.tasks, t] : s.tasks.map((x, k) => (k === i ? t : x)) }; }
    case "file": return ev.content || ev.partial ? { ...s, files: { ...s.files, [ev.path]: ev.content }, writing: ev.partial ? ev.path : null } : s;
    case "finding": return { ...s, findings: [...s.findings.filter((f) => !(f.message === ev.finding.message && f.file === ev.finding.file)), ev.finding] };
    case "usage": return { ...s, usage: ev.usage, reserved: ev.reserved };
    case "error": return { ...s, error: ev.message };
    default: return s;
  }
}

export default function Lab({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [project, setProject] = useState<Project | null>(null);
  const [account, setAccount] = useState<AccountView | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [missing, setMissing] = useState(false);
  const [live, setLive] = useState<Live>(emptyLive);
  /* the Creation Director (behind the "creation" switch in /admin): one conversation for worlds, pictures, models and live edits */
  /* PLAY-HOLD: while the creator plays, a new version of the world never throws them out of the game: it waits, the game goes on, and a button
     (or leaving Play) loads it. Live changes (models arriving, people, the scene) still go into the running world at once, as before. */
  const heldN = useRef<number | null>(null);
  const creator = useRef<CreatorHandle>(null), [creating, setCreating] = useState<boolean | null>(null), [construct, setConstruct] = useState(0), shownFiles = useRef<Record<string, string> | null>(null), lastFiles = useRef<Record<string, string> | null>(null), kept = useRef(false), baseKey = useRef(""), firstShown = useRef(0);
  useEffect(() => { fetch(`/api/creation/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => setCreating(!!j?.open)).catch(() => setCreating(false)); }, [id]);
  const [pulse, setPulse] = useState(0);
  const [view, setView] = useState<View>("creation");
  // After a successful build: the entity settles into its resolved form, then the project opens out of it.
  const [stage, setStage] = useState<null | "settling" | "opening">(null);
  const [opened, setOpened] = useState(""), [reveal, setReveal] = useState(false); // a game with its own models stays sealed until they are made
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [full, setFull] = useState(false);
  /* The world as the interface: the running world fills the screen and the Lab floats over it (WorldHud). On wherever the Creation Director
     is on; "Classic layout" goes back to the panels, remembered on this device. */
  const [layout, setLayout] = useState<"world" | "classic">("world"), [panel, setPanel] = useState<HudPanel>(null), [mode, setMode] = useState<"create" | "play">("create"), [, bumpHeld] = useState(0), [jobRunning, setJobRunning] = useState(false), [modelsOpen, setModelsOpen] = useState(false), [pubOpen, setPubOpen] = useState(false);
  /* the Lab always opens as the world: the old panel layout is never remembered (it is only reached on purpose, for this visit) */
  useEffect(() => { try { localStorage.removeItem("promis:lab-layout"); } catch { /* private mode */ } }, []);
  /* a new project's first request: with the Creation Director on and the world layout, it goes to the Director, which starts a game in a
     place as its world, built live in front of the creator; otherwise the classic build. Waits until it is known which applies. */
  const [startPending, setStartPending] = useState(false);
  /* the staging stage for a project with nothing built yet, from the server (it carries the engine) */
  /* a world is watched building once per version on this device; after that (a reload, back and forward) it opens as built, so progress
     never goes back to zero. "Watch it build again" and a new version still build in front of you. */
  const [builtSeen] = useState(() => { try { return +(localStorage.getItem(`promis:built:${id}`) ?? -1); } catch { return -1; } });
  useEffect(() => { if (!project || layout !== "world" || !creating || builtSeen >= project.current) return; try { localStorage.setItem(`promis:built:${id}`, String(project.current)); } catch { /* storage off */ } }, [project, layout, creating, builtSeen, id]);
  const [stagingSet, setStagingSet] = useState<Record<string, string> | null>(null), wantStaging = layout === "world" && !!creating && !!project && project.current === 0;
  useEffect(() => { if (!wantStaging || stagingSet) return; fetch(`/api/creation/${id}/staging`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => j?.files && setStagingSet(j.files)).catch(() => {}); }, [wantStaging, stagingSet, id]);
  useEffect(() => { if (!startPending || creating === null || !project || started.current) return;
    if (creating && layout === "world") { if (!creator.current) return; started.current = true; setStartPending(false); setView("preview"); void creator.current.send(project.prompt); }
    else { started.current = true; setStartPending(false); build(null); } }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (project && creating && layout === "world" && project.current === 0 && !live.building && view === "creation") setView("preview"); }); // eslint-disable-line react-hooks/exhaustive-deps
  const pickLayout = (l: "world" | "classic") => { setLayout(l); try { localStorage.setItem("promis:lab-layout", l); } catch { /* private mode */ } };
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [pane, setPane] = useState<"chat" | "canvas" | "activity">("canvas"); // phone only: which of the three panels fills the screen
  const [sheet, setSheet] = useState<null | "tools" | "more">(null); // phone only
  const { account: me } = useAccount();
  const [w, setW] = useState({ left: 340, right: 320 });
  const [advising, setAdvising] = useState<null | "next" | "hype">(null);
  const [adviceError, setAdviceError] = useState<string | null>(null);
  // Runtime review: after a build the page is run and inspected in the browser. Problems trigger exactly one automatic fix.
  /* Play-test: once a game version has been reviewed and its own 3D models are in (or will not come), a bot plays it in a hidden frame and the report is kept on the version */
  const [testing, setTesting] = useState<number | null>(null);
  /* 12 Dec 2026, the owner: creating on a phone crashed. The runtime review (two hidden copies of the world) and the play-test (a third)
     ran beside the world itself; a phone's browser cannot hold four 3D worlds at once and closes the tab. On a phone or a small device only
     the world itself runs: the review and the play-test are left to the server's own checks and to a computer. */
  const [lowDevice] = useState(() => { try { const n = navigator as Navigator & { deviceMemory?: number }; return matchMedia("(pointer: coarse)").matches || (n.deviceMemory ?? 8) <= 4 || innerWidth < 820; } catch { return false; } });
  /* A phone's browser that runs out of memory closes the tab with no error a page can catch. What the Lab was doing is kept as it goes;
     a Lab that opens and finds it still there (the last one never left cleanly) reports it, so the step that kills phones is known. */
  const crumbAt = useRef<string>("");
  useEffect(() => { if (!lowDevice) return; const key = "promis:lab-crumb";
    try { const was = JSON.parse(localStorage.getItem(key) || "null") as { path: string; at: number; s: string } | null; localStorage.removeItem(key);
      if (was && was.path === location.pathname && Date.now() - was.at < 180000) { const n = navigator as Navigator & { deviceMemory?: number }; void fetch("/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: location.pathname, message: `phone tab closed while: ${was.s}`, stack: `ua=${navigator.userAgent.slice(0, 160)} mem=${n.deviceMemory ?? "?"} dpr=${devicePixelRatio} w=${innerWidth}x${innerHeight} ${Math.round((Date.now() - was.at) / 1000)}s ago` }) }).catch(() => {}); } } catch { /* storage off */ }
    const bye = () => { try { localStorage.removeItem(key); } catch { /* storage off */ } };
    addEventListener("pagehide", bye); return () => { removeEventListener("pagehide", bye); bye(); }; }, [lowDevice]);
  const worldCrumb = useRef("");
  const crumb = (s: string) => { if (!lowDevice || crumbAt.current === s) return; crumbAt.current = s; try { localStorage.setItem("promis:lab-crumb", JSON.stringify({ path: location.pathname, at: Date.now(), s: `${s}${worldCrumb.current ? ` | world: ${worldCrumb.current}` : ""}` })); } catch { /* storage off */ } };
  useEffect(() => { if (!lowDevice) return; /* the world tells what it is doing (models in, what the renderer holds): kept with the Lab's own step */
    const on = (e: MessageEvent) => { const d = e.data as { promisCrumb?: unknown } | null; if (!d || typeof d.promisCrumb !== "string") return; worldCrumb.current = d.promisCrumb.slice(0, 200); const s = crumbAt.current; crumbAt.current = ""; crumb(s); };
    addEventListener("message", on); return () => removeEventListener("message", on); }); // eslint-disable-line react-hooks/exhaustive-deps
  const tested = useRef<Set<number>>(new Set());
  /* What the play-test finds broken is fixed by itself, once: a game that throws errors, will not start, drops the player out of the world
     or sinks them into the ground is repaired once, charged like a change. A fix of a fix is never chained (the server refuses it too). */
  const ptFixed = useRef<Set<number>>(new Set());
  const onPlaytest = async (r: PlaytestReport | null) => { const n = testing; setTesting(null); if (!n || !r) return; await fetch(`/api/projects/${id}/playtest`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: n, report: r }) }).catch(() => null); await load();
    const broken = playtestProblems(r).filter((p) => p.severity === "error" && !/3D models failed to load/.test(p.text));
    /* nothing is fixed behind the creator's back: what the play-test found is offered as one fix, built (and charged as a change) only when they press it */
    if (broken.length && !ptFixed.current.has(n) && !abort.current) { ptFixed.current.add(n);
      setFix({ problems: broken.map((p) => p.text), text: `A bot play-tested this game and found it broken: ${broken.map((p) => p.text).join("; ")}. Fix exactly these problems in the game code (collision, ground, spawn points, start flow, script errors) and change nothing else about how it looks or plays.` }); } };
  const [fix, setFix] = useState<{ problems: string[]; text: string } | null>(null);
  useEffect(() => { setFix(null); }, [project?.current]); // an offer belongs to the version it was found in
  const [review, setReview] = useState<{ state: "running" | "done"; problems: string[]; checked: number; fixed: boolean; report?: QualityReport; outcome?: string } | null>(null);
  const autoFix = useRef(false); // true while the current build is itself the automatic fix
  const serverCheck = useRef<string[]>([]); // what the server found when it opened the build in a real browser
  const serverReport = useRef<QualityReport | null>(null), rounds = useRef<QualityReport[]>([]); // the Quality Engine's reports for the build the person asked for and each automatic refinement of it
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}`, { cache: "no-store" });
    if (!res.ok) { setMissing(true); return null; }
    const j = await res.json();
    setProject(j.project); setAccount(j.account); dispatchEvent(new Event("promis:credits"));
    return j.project as Project;
  }, [id]);

  /** Follow a build that is already running (started in another tab, or before a reload). Progress comes from the stored job. */
  const watch = useCallback(async () => {
    if (abort.current) return;
    const ac = new AbortController(); abort.current = ac; let ok = false;
    setView("creation"); setPane("canvas"); setStage(null); setReview(null);
    try {
      for (;;) {
        const r = await fetch(`/api/projects/${id}/build`, { cache: "no-store" }); const j = (await r.json().catch(() => null))?.job as { live: boolean; status: string; error: string | null; events: BuildEvent[] } | null;
        if (!j) break;
        setLive(j.events.reduce(reduce, { ...emptyLive, building: j.live, phase: "understanding" as const })); setPulse((n) => n + 1);
        if (!j.live) { ok = j.status === "done"; break; }
        await new Promise((w) => setTimeout(w, 2500));
      }
    } catch {} finally {
      abort.current = null;
      await load();
      setLive((s) => ({ ...s, building: false, writing: null }));
      if (ok) { setReview(lowDevice ? null : { state: "running", problems: [], checked: 0, fixed: false }); setStage("settling"); setTimeout(() => { setView("preview"); setStage("opening"); setTimeout(() => setStage(null), 1600); }, 1900); }
    }
  }, [id, load]);
  const cancel = useCallback(() => { fetch(`/api/projects/${id}/build`, { method: "DELETE" }).catch(() => {}); }, [id]); // the build stops itself and returns the credits

  const build = useCallback(async (instruction: string | null, auto = false, reroll = false, marketing = false, step?: string, phase = false) => {
    if (abort.current) return;
    const ac = new AbortController(); abort.current = ac; let ok = false, handoff = false, saved = false;
    setView("creation"); setPane("canvas"); setStage(null); setReview(null); // on a phone the build is watched full screen
    resetForge(id); setOpened("");
    setLive({ ...emptyLive, building: true, phase: "understanding" });
    if (instruction) setProject((p) => p && { ...p, messages: [...p.messages, { id: `local_${Date.now()}`, role: auto ? "core" : "user", text: auto ? "I ran the page in a real browser and found problems. Fixing them now." : instruction, at: new Date().toISOString() }] });
    try {
      const res = await fetch(`/api/projects/${id}/build`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ instruction, auto, reroll, marketing, ...(step ? { step } : {}), ...(phase ? { phase: true } : {}) }), signal: ac.signal });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null);
        if (j?.code === "auth") openAuth(() => location.reload()); else if (j?.code === "credits") openBuy();
        if (j?.code === "running") { handoff = true; return; } // already building: follow it instead
        throw new Error(j?.error || `Build could not start (${res.status})`);
      }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n"); buf = parts.pop() ?? "";
        for (const part of parts) {
          if (!part.startsWith("data: ")) continue;
          const ev = JSON.parse(part.slice(6)) as BuildEvent;
          setPulse((n) => n + 1); // the entity moves because something actually happened
          if (ev.type === "saved") saved = true;
          if (ev.type === "done") { ok = true; serverCheck.current = ev.check?.problems ?? []; serverReport.current = ev.check?.report ?? null; }
          if (ev.type === "message") setProject((p) => p && { ...p, messages: [...p.messages, { id: `live_${Date.now()}_${Math.random()}`, role: "core", text: ev.text, at: new Date().toISOString() }] });
          if (ev.type === "dna") setProject((p) => p && { ...p, dna: ev.dna, name: ev.dna.identity.name });
          setLive((s) => reduce(s, ev));
        }
      }
    } catch (e) {
      const canceled = ac.signal.aborted;
      if (saved && !canceled) { ok = true; serverCheck.current = []; setLive((s) => ({ ...s, phase: "completed" })); } // the connection dropped after the version was stored: the build is done
      else setLive((s) => ({ ...s, phase: "error", error: canceled ? "Build canceled. Nothing was changed." : /network|fetch|load failed/i.test((e as Error).message) ? "The connection was lost. If the build was already running it continues, reload to follow it." : (e as Error).message }));
    } finally {
      abort.current = null;
      if (handoff) { watch(); return; } // eslint-disable-line no-unsafe-finally
      await load();
      setLive((s) => ({ ...s, building: false, writing: null }));
      if (ok) { // a transition between two real states, not simulated work
        setReview(lowDevice ? null : { state: "running", problems: [], checked: 0, fixed: autoFix.current });
        setStage("settling");
        setTimeout(() => { setView("preview"); setStage("opening"); setTimeout(() => setStage(null), 1600); }, 1900);
      }
    }
  }, [id, load, watch]);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setStatus).catch(() => {});
    load().then((p) => {
      if (p && p.current > 0) setView("preview");
      /* advice written while the game's models were still on their way is read again once they are made, so it never asks for them */
      if (p?.advice?.coming) fetch(`/api/projects/${id}/models`, { cache: "no-store" }).then((r) => r.json()).then((m: { total?: number; done?: number; failed?: unknown[] }) => { if (m.total && (m.done ?? 0) + (m.failed?.length ?? 0) >= m.total) void advise("next"); }).catch(() => {});
      if (p && p.current === 0 && params.get("start") === "1" && !started.current) { router.replace(`/lab/${id}`); setStartPending(true); return; }
      // A build may still be running from before this page was opened: pick it up.
      if (p) fetch(`/api/projects/${id}/build`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j?.job?.live) watch(); }).catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  useEffect(() => { document.documentElement.classList.add("app-lock"); return () => document.documentElement.classList.remove("app-lock"); }, []); // the Lab is one fixed screen: the page behind it never scrolls or bounces
  useEffect(() => { if (!typing) return; const t = setTimeout(() => setTyping(false), 1800); return () => clearTimeout(t); }, [typing, draft]);

  const [ctab, setCtab] = useState<string | undefined>(undefined); const [asking, setAsking] = useState(false);
  /** A step either is a change request, or happens in a place of the Lab that is opened for the creator. */
  const act = (go: Go | undefined, instruction: string) => {
    if (!go || go === "build") { if (instruction && !live.building) { autoFix.current = false; build(instruction); } return; }
    const [place, tab] = go.split(":"); if (tab) setCtab(tab); setView(place as View); setPane("canvas");
  };
  const ask = async (message: string) => {
    setAsking(true); setProject((p) => p && { ...p, messages: [...p.messages, { id: "pending", role: "user", text: message, at: new Date().toISOString() }] });
    try { const r = await fetch(`/api/projects/${id}/advise`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "ask", message }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Promis could not answer");
      setProject((p) => p && { ...p, messages: j.messages }); if (!j.card) act(j.go, j.go === "build" ? j.instruction : ""); }
    catch (e) { setProject((p) => p && { ...p, messages: [...p.messages.filter((m) => m.id !== "pending"), { id: "pending", role: "user", text: message, at: new Date().toISOString() }, { id: "failed", role: "core", text: (e as Error).message, at: new Date().toISOString() }] }); }
    finally { setAsking(false); }
  };
  // A question, or anything about contracts, tokens, wallets and going live, is something to think about first. A plain change to the site is built at once.
  const TALK = /\?\s*$|^(how|why|what|when|where|which|who|can|could|should|does|do i|is|are|explain|help|hur|varför|vad|när|var|vilken|kan|ska|bör|förklara|hjälp)\b|\b(deploy\w*|launch\w*|lansera\w*|contract\w*|kontrakt\w*|publish\w*|publicera\w*|telegram|wallet|airdrop\w*|vesting|lock tokens|go live|launch ready|next step|nästa steg)\b/i;
  const send = () => { if (live.building || asking || !project) return; autoFix.current = false; const t = draft.trim();
    /* with the Creation Director on, a message goes to it first: it makes worlds, pictures and models, places and edits them live, and hands code changes back to the build */
    if (creating && creator.current && !(TALK.test(t) && project.current > 0)) { const msg = project.current === 0 ? project.prompt : t; if (msg) { setView("preview"); void creator.current.send(msg); } setDraft(""); return; }
    if (project.current === 0) { build(null); } else if (t) { if (TALK.test(t) && status?.model.connected) ask(t); else build(t); } setDraft(""); };
  useEffect(() => {
    const v = project?.versions.find((x) => x.n === project.current);
    if (!project || !v || v.lite || v.playtest || live.building || review?.state === "running" || testing != null || tested.current.has(v.n) || lowDevice) return;
    if (!Object.keys(v.files ?? {}).some((k) => /(^|\/)game\.js$/.test(k))) return;
    let stop = false; const n = v.n, t0 = Date.now();
    const tick = async () => { if (stop) return; const m = await fetch(`/api/projects/${id}/models`).then((r) => r.json()).catch(() => null) as { total?: number; done?: number; failed?: unknown[]; open?: boolean; unpaid?: number } | null;
      const total = m?.total ?? 0, made = (m?.done ?? 0) + (m?.failed?.length ?? 0);
      if (stop) return; if (!m || !total || made >= total || m.open === false || m.unpaid || Date.now() - t0 > 360000) { tested.current.add(n); setTesting(n); return; } setTimeout(tick, 6000); };
    void tick(); return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.current, project?.versions.length, live.building, review?.state, testing]);
  const onReport = (r: RuntimeReport) => {
    const problems = [...new Set([...serverCheck.current, ...reportProblems(r)])], wasFix = autoFix.current; serverCheck.current = [];
    autoFix.current = false;
    // The Quality Engine: one report from everything that looked at this version, then one decision. The loop is bounded by rounds, by progress and by cost.
    const v = project?.versions.find((x) => x.n === project.current), findings = v?.findings ?? [];
    if (!wasFix) rounds.current = []; // a build the person asked for starts a new history
    const base = serverReport.current, round = rounds.current.length;
    const report = base ? merge({ ...base, round }, findings, reportProblems(r)) : assess({ version: project?.current ?? 0, round, findings, problems, inspected: true, pagesChecked: 1 });
    serverReport.current = null; rounds.current.push(report);
    const step = nextStep(rounds.current, { model: !!status?.model.connected });
    setReview({ state: "done", problems, checked: r.checked, fixed: wasFix, report, outcome: outcome(step) });
    if (step.action === "refine" && !abort.current) setFix((f) => ({ problems: [...new Set([...(f?.problems ?? []), ...problems])].slice(0, 8), text: f ? `${f.text}\n\nAlso: ${step.instruction}` : step.instruction })); // offered, never run by itself
    // The build is settled: recommend the next phase without being asked.
    if (status?.model.connected) advise("next");
  };
  const advise = async (mode: "next" | "hype") => {
    setAdvising(mode); setAdviceError(null);
    try { const r = await fetch(`/api/projects/${id}/advise`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setProject((p) => p && { ...p, advice: j.advice }); }
    catch (e) { setAdviceError((e as Error).message || "Could not get advice"); }
    finally { setAdvising(null); }
  };

  const restore = async (n: number) => { await fetch(`/api/projects/${id}/restore`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: n }) }); setLive(emptyLive); await load(); setView("preview"); };
  const drag = (side: "left" | "right") => (e: React.PointerEvent) => {
    const x0 = e.clientX, w0 = w[side];
    const move = (ev: PointerEvent) => setW((s) => ({ ...s, [side]: clampW(w0 + (side === "left" ? ev.clientX - x0 : x0 - ev.clientX)) }));
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); document.body.style.userSelect = ""; };
    document.body.style.userSelect = "none"; addEventListener("pointermove", move); addEventListener("pointerup", up);
  };

  /* a world the Creation Director is building stays open once shown (a hook, so it sits above the early returns below) */
  const unsealed = useRef<string | null>(null);

  if (missing) return (
    <main className="grid h-[100svh] place-items-center p-8 text-center"><div><Mark size={36} className="mx-auto" /><h1 className="display mt-8 text-4xl">This world is <em>not here.</em></h1><p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-dim">It may belong to another browser session, or storage on this host was reset.</p><Link href="/" className="btn btn-solid mt-8">Start a new project</Link></div></main>
  );
  if (!project || creating === null) return <main className="grid h-[100svh] place-items-center" style={{ background: HORIZON }}><div className="grid place-items-center gap-4 text-dim"><Mark size={36} className="text-ink" /><span className="flex items-center gap-3 text-sm"><span className="blocks text-ink"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>Opening the Lab</span></div></main>;

  const version = project.versions.find((v) => v.n === project.current);
  const needsSite = project.dna?.technical.kind === "game" && !!version?.files?.["play.html"] && !version?.files?.["docs.html"]; // a new game is the game alone until its creator asks for the site
  const files0 = live.building || (live.error && Object.keys(live.files ?? {}).length && !version) ? { ...(version?.files ?? {}), ...(live.files ?? {}) } : version?.files ?? {};
  /* a version that only changed what is placed in the world (promis-scene.js) was already applied to the running world by the creator panel: the preview is neither reloaded nor sealed again */
  const sceneOnly = (a: Record<string, string>, b: Record<string, string>) => { const k = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]); k.delete(SCENE_PATH); for (const x of k) if (a[x] !== b[x]) return false; return true; };
  /* nor is one where the world assistant changed only what lives in the world (people, foes, quests, vehicles, the sky, the hero): that went into the running world live (promis-life) */
  const lifeOnly = (a: Record<string, string>, b: Record<string, string>) => { const k = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]); k.delete(SCENE_PATH); let any = false;
    const noLife = (key: string, v: string | undefined) => { if (v === undefined) return v; try { if (key === "world/blueprint.json") { const o = JSON.parse(v); delete o.life; return JSON.stringify(o); } if (/(^|\/)game\.js$/.test(key)) return v.replace(/const BLUEPRINT = (\{.*\});\n/, (_, j) => { const o = JSON.parse(j); delete o.life; return `const BLUEPRINT = ${JSON.stringify(o)};\n`; }); } catch { return v; } return v; };
    for (const x of k) { if (a[x] === b[x]) continue; if (x !== "world/blueprint.json" && !/(^|\/)game\.js$/.test(x)) return false; if (noLife(x, a[x]) !== noLife(x, b[x])) return false; any = true; } return any; };
  /* and one the world assistant put into the running world live (promis-world-ops): it is there already, nothing reloads */
  /* each new version is weighed against the one before it, not against the one the frame last opened: after a live change the frame still
     runs the older files, and a scene-only change on top of a live one must not reload the world */
  if (files0 !== lastFiles.current) { const liveKept = !!creating && !!shownFiles.current && keepRunning(lastFiles.current, files0, (a, b) => sceneOnly(a, b) || lifeOnly(a, b), isLive(id, version?.n)), firstLook = /"instant"\s*:\s*true/.test(String(shownFiles.current?.["world/blueprint.json"] ?? "")), hold = !liveKept && (mode === "play" || (jobRunning && !firstLook)) && !!shownFiles.current && Object.keys(shownFiles.current).length > 0 && !!lastFiles.current && Object.keys(lastFiles.current).length > 0 && !live.error; /* the quick first look gives way at once to the real world; after that nothing reloads until the job is done */ /* 12 Dec 2026, the owner: the world no longer jumps out and in while it is made: the first world is built in front of the creator, what follows waits until the job is done and opens once */
    kept.current = liveKept || hold || (!!heldN.current && (mode === "play" || jobRunning)); if (hold) heldN.current = version?.n ?? 1; lastFiles.current = files0; }
  if (heldN.current && mode !== "play" && !jobRunning) { heldN.current = null; kept.current = !!creating && !!shownFiles.current && keepRunning(shownFiles.current, files0, (a, b) => sceneOnly(a, b) || lifeOnly(a, b), isLive(id, version?.n)); } /* leaving Play, or the job ending, loads what waited, unless it already went into the running world */
  const keepShown = kept.current;
  if (typeof window !== "undefined") crumb(`view=${view} stage=${stage ?? "-"} job=${jobRunning ? 1 : 0} v=${version?.n ?? 0} build=${live.building ? 1 : 0} held=${heldN.current ?? 0} mode=${mode}`);
  /* nothing built yet in the world layout: the world view runs a staging stage (sky, horizon, the spectator camera), labelled as staging */
  const staging = wantStaging && !live.building ? stagingSet : null;
  const files: Record<string, string> = (staging ?? (keepShown ? shownFiles.current! : (shownFiles.current = files0))) ?? {}; /* MAIN: a version saved without files (a Director chat action) crashed the whole Lab on Object.entries(undefined) */ if (!keepShown || !baseKey.current) baseKey.current = `${id}:${version?.n ?? 0}`; const shownN = Number(baseKey.current.split(":").pop()) || 0; if (!firstShown.current && shownN) firstShown.current = shownN; /* a world is watched being built once: every later version of it (a change, its models arriving, a repair) opens as it stands, never from empty ground again */ const seenBuilt = builtSeen >= 0 || (firstShown.current > 0 && shownN > firstShown.current); /* the version the running world shows: a thing placed in it (a scene-only change) keeps it running, never reloads it into a rebuild */
  // The Code view shows what the zip contains: the generated site plus docs, brand tokens, deploy config and records.
  const repo = view === "code" && !live.building && version ? scaffold(project) : files;
  // The forge stands in for the world until the world is whole: what is shown follows the real build, and the game is never seen half made.
  const gameSrc = Object.entries(files ?? {}).find(([k]) => /(^|\/)game\.js$/.test(k))?.[1] ?? "", asks3d = gameSrc.includes("PROMIS_3D") && !files["world/blueprint.json"] /* a Director world makes its own models in its job, shown in its status */, vkey = baseKey.current;
  /* a world the Creation Director just made is shown building itself at once, not sealed until its models are made: its stand-ins are marked as such */
  if (construct && creating && asks3d) unsealed.current = vkey;
  /* the world layout never hides the world behind its models: until they are made they stand in as the engine's drawings, and the
     offer to make them waits in a small card (worldModels) */
  const modelsDue = asks3d && opened !== vkey && unsealed.current !== vkey, sealed = modelsDue && !(layout === "world" && !!creating);
  const bytes = Object.values(live.files ?? {}).reduce((n, f) => n + f.length, 0), phase = live.phase ?? "understanding";
  const order = ["understanding", "planning", "creating", "reviewing", ...(asks3d ? ["models"] : [])], labels: Record<string, string> = { understanding: "Idea", planning: "Design", creating: "Build", reviewing: "Test", models: "Characters" };
  const atStep = live.building ? (phase === "completed" ? (asks3d ? order.length - 1 : order.length) : Math.max(0, order.indexOf(phase))) : version ? (sealed ? order.length - 1 : order.length) : 0;
  const forgeSteps: ForgeStep[] = order.map((s, i) => ({ id: s, label: labels[s], state: i < atStep ? "done" : i === atStep && (live.building || stage || sealed) ? "on" : "todo" }));
  const caption = live.building ? ({ understanding: "Reading your idea", planning: "Designing the world", creating: "Building the world", reviewing: "Testing every system", completed: asks3d ? "Sculpting the characters" : "Opening your world" } as Record<string, string>)[phase] ?? "Reading your idea"
    : sealed && version ? "Sculpting the characters" : stage ? "Opening your world" : live.error ? "The build stopped before the world was finished" : version ? "Your world is ready" : "Describe your world to begin";
  const forgeAt = live.building ? buildProgress(phase, bytes, asks3d) : version ? (sealed ? 0.55 : 1) : 0;
  // Entity state is a pure function of application state.
  const entity: EntityState = live.building ? ((live.phase === "completed" ? "completed" : live.phase) ?? "understanding") as EntityState
    : live.error ? "error" : typing ? "listening" : version ? "completed" : "dormant";
  const Handle = ({ side }: { side: "left" | "right" }) => <div role="separator" aria-orientation="vertical" aria-label={`Resize ${side} panel`} onPointerDown={drag(side)} className="group relative hidden w-px shrink-0 cursor-col-resize bg-[var(--line-soft)] lg:block"><span className="absolute inset-y-0 -left-1 w-2 transition-colors duration-200 group-hover:bg-line" /></div>;

  const label = VIEWS.find((v) => v.id === view)?.label ?? "";
  const canPublish = !!version && !live.building;
  const publishLabel = project.site ? (project.site.version !== project.current ? "Publish update" : "Live") : "Publish";
  const go = (v: View) => { setView(v); setPane("canvas"); setSheet(null); };
  const tab: "chat" | "preview" | "tools" | "activity" = sheet === "tools" ? "tools" : pane === "chat" ? "chat" : pane === "activity" ? "activity" : view === "preview" || view === "creation" ? "preview" : "tools";

  const world = layout === "world" && creating && (view === "preview" || view === "creation");
  const canvas = (
          <div className="relative min-h-0 flex-1">
            {review?.state === "running" && version && !live.building && !lowDevice && <Reviewer key={`${version.n}`} files={version.files} checkText={project.dna?.technical.kind !== "game"} onReport={onReport} />}
            {testing === version?.n && version && !live.building && !lowDevice && <Playtester key={`pt${version.n}`} files={version.files} onReport={onPlaytest} />}
            {(view === "creation" || stage === "opening") && <div className="absolute inset-x-0 top-0 z-30" style={{ bottom: "var(--hud-reserve, 0px)" }}><Forge id={id} progress={forgeAt} title={project.dna?.identity.name} dna={project.dna} caption={caption} steps={forgeSteps}>{view === "creation" && !live.building && !stage && version && <button type="button" className="btn btn-solid h-10 px-5" onClick={() => go("preview")}>Play</button>}</Forge></div>}
            {view === "preview" && heldN.current && (mode === "play" || jobRunning) && <button type="button" onClick={() => { heldN.current = null; kept.current = false; bumpHeld((x) => x + 1); }} className="absolute left-1/2 top-16 z-40 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 text-sm text-white backdrop-blur" style={{ pointerEvents: "auto" }}>{jobRunning ? "Promis is still finishing your world. Load the newest now" : "Promis improved your world. Load it"}</button>}
            {view === "preview" && <div className="absolute inset-0">{!sealed && <Preview key={id} id={id} files={files} viewport={viewport} building={live.building} opening={stage === "opening" || reveal} construct={construct || (world && !!files["world/blueprint.json"] ? 1 : 0)} instant={!construct && seenBuilt} />}{sealed && <Models id={id} source={gameSrc} busy={live.building} dna={project.dna} title={project.dna?.identity.name} steps={forgeSteps} onOpen={() => { setOpened(vkey); setReveal(true); setTimeout(() => setReveal(false), 1600); }} />}</div>}
            {creating && project && <div style={{ display: view === "preview" || world ? "contents" : "none" }}><Creator ref={creator} projectId={id} hud={world ? { panel, setPanel, mode, current: project.current, codeGame: project.current > 0 && !files["world/blueprint.json"] && /PROMIS_COPY|PROMIS_BLOCK_WORLD/.test(files["assets/js/game.js"] ?? ""), instant: !construct && seenBuilt && !!files["world/blueprint.json"], name: project.name, reference: project.visual?.references?.length ? `/api/creation/${id}/reference` : null, onSend: (t) => { setView("preview"); void creator.current?.send(t); } } : undefined} onChanged={async () => { await load(); }} onConstruct={() => { shownFiles.current = null; setConstruct(Date.now()); }} onRunning={setJobRunning} onBuild={(t) => { autoFix.current = false; build(project.current === 0 ? null : t); }} onRestore={(n) => { shownFiles.current = null; void restore(n); }} /></div>}
            {view !== "creation" && view !== "preview" && <div key={view} className="pane-in absolute inset-0 bg-void">
              {view === "code" && <Code files={repo} generated={files} writing={live.writing} exportHref={version ? `/api/projects/${id}/export` : undefined} />}
              {view === "assets" && <Assets files={files} dna={project.dna} projectId={project.id} />}
              {view === "dna" && <Dna dna={project.dna} />}
              {view === "versions" && <Versions project={project} onRestore={restore} busy={live.building} />}
              {view === "hype" && <Hype project={project} onGenerate={() => advise("hype")} busy={advising === "hype"} error={adviceError} />}
              {WEB3 && view === "token" && <Launch project={project} onLaunched={() => { load(); }} />}
              {view === "cloud" && <Cloud project={project} onChanged={() => { load(); }} canBuild={!!version && !live.building && !!status?.model.connected} onAddToSite={(t) => { autoFix.current = false; setView("creation"); build(t); }} />}
              {view === "publish" && <Publish project={project} onChanged={() => { load(); }} />}
              {WEB3 && view === "contracts" && <Contracts key={ctab ?? "c"} initial={ctab} project={project} onChanged={() => { load(); }} canBuild={!!version && !live.building && !!status?.model.connected} onAddToSite={(t) => { autoFix.current = false; setView("creation"); build(t); }} />}
            </div>}
          </div>
  );
  if (world) return <WorldFrame project={project} version={version?.n ?? null} live={live.building} balance={account?.balance ?? me?.balance ?? null} mode={mode} panel={panel} canPublish={canPublish} publishLabel={publishLabel}
    onMode={(m) => { setMode(m); setPanel(null); postWorld({ type: "promis-camera", mode: m === "play" ? "ground" : "explorer" }); }}
    onPanel={(p) => { setMode("create"); setPanel((x) => (x === p ? null : p)); }} onClassic={() => pickLayout("classic")} onPublish={() => setPubOpen(true)}>{canvas}
    {pubOpen && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) setPubOpen(false); }}><div className="relative max-h-[90svh] w-[min(52rem,96vw)] overflow-y-auto rounded-3xl bg-[rgba(10,11,13,0.96)] ring-1 ring-white/10"><Publish project={project} onChanged={() => { load(); }} /><button type="button" onClick={() => setPubOpen(false)} aria-label="Close" className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white">x</button></div></div>}
    {modelsDue && !live.building && !modelsOpen && <button type="button" onClick={() => setModelsOpen(true)} className="fixed right-4 top-[calc(var(--sat)+4rem)] z-40 max-w-[18rem] rounded-2xl bg-[rgba(10,11,13,0.74)] px-3.5 py-2.5 text-left text-xs text-white ring-1 ring-white/10 backdrop-blur-xl"><span className="block font-medium">The models are not made yet</span><span className="text-white/55">What you see stands in for them. Make them</span></button>}
    {modelsOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" onClick={(e) => { if (e.target === e.currentTarget) setModelsOpen(false); }}><div className="relative h-[min(46rem,90svh)] w-[min(40rem,94vw)] overflow-hidden rounded-3xl ring-1 ring-white/10"><Models id={id} source={gameSrc} busy={live.building} dna={project.dna} title={project.dna?.identity.name} steps={forgeSteps} onOpen={() => { setOpened(vkey); setModelsOpen(false); }} /><button type="button" onClick={() => setModelsOpen(false)} aria-label="Close" className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white">x</button></div></div>}
  </WorldFrame>;

  return (
    <div className="app-screen rise flex flex-col bg-void" style={{ animationDuration: "900ms" }}>
      <header className={`labtop flex h-[calc(3.5rem+var(--sat))] shrink-0 items-center gap-1.5 px-1.5 pt-[var(--sat)] lg:gap-3 lg:px-3 ${full ? "hidden" : ""}`}>
        <Link href="/projects" aria-label="Back to your projects" className="grid h-11 w-10 place-items-center rounded-full text-dim active:scale-90 lg:h-9 lg:w-9 lg:rounded-xl lg:bg-white/[0.05] lg:transition-colors lg:hover:bg-white/10 lg:hover:text-ink"><Icon name="back" size={20} /></Link>
        <Link href="/" aria-label="Promis home" className="hidden h-9 w-9 place-items-center rounded-xl transition-colors hover:bg-white/10 lg:grid"><Mark size={20} /></Link>
        <div className="min-w-0 flex-1 lg:max-w-[13rem] lg:flex-none">
          <div className="truncate text-sm text-ink">{project.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] text-faint">{live.building ? <><span className="blocks text-[var(--live)]"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span><span>Building</span></> : <span className="truncate">The Lab{version ? `, version ${version.n}` : ""}</span>}</div>
        </div>
        {creating && <button type="button" className="btn btn-sm btn-ghost hidden lg:inline-flex" onClick={() => { pickLayout("world"); setView("preview"); }} title="The world fills the screen, the Lab floats over it">World view</button>}
        <nav role="tablist" aria-label="Workspace views" className="labtabs mx-auto hidden lg:flex">
          {VIEWS.map((v) => <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)} className="tab" title={v.label}><Icon name={v.icon} size={15} /><span className="hidden 2xl:inline">{v.label}</span><span className="2xl:hidden">{v.label.replace("Live preview", "Preview")}</span></button>)}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 lg:ml-0 lg:gap-1.5">
          <a href={version ? `/api/projects/${id}/export` : undefined} aria-disabled={!version} aria-label="Download the project as a zip" title="Download zip" className={`btn btn-sm btn-ghost hidden !px-2.5 lg:inline-flex ${version ? "" : "pointer-events-none opacity-40"}`}><Icon name="download" size={16} /></a>
          {needsSite && <button className="btn btn-sm btn-ghost hidden xl:inline-flex" disabled={live.building || !status?.model.connected} title="Builds the game's marketing site, docs and whitepaper. It is a paid step of its own." onClick={() => { autoFix.current = false; build("Create my marketing page", false, false, true); }}>Marketing page</button>}
          <button className="btn btn-sm btn-ghost hidden lg:inline-flex" disabled={!version || live.building || !status?.model.connected} title="Same idea, a completely different design. The current version is kept." onClick={() => { autoFix.current = false; build(null, false, true); }}><Icon name="shuffle" size={15} /><span className="hidden xl:inline">New design</span></button>
          {live.building && <button type="button" className="btn btn-sm lg:hidden" onClick={cancel} aria-label="Cancel build"><span className="h-2 w-2 bg-ink" />Cancel</button>}
          <button className={`btn btn-sm btn-solid ${live.building ? "hidden lg:inline-flex" : ""}`} disabled={!canPublish} onClick={() => go("publish")}>{publishLabel === "Live" && <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#1f9d57" }} />}{publishLabel}</button>
          <span className="hidden lg:block">{me ? <button type="button" onClick={openBuy} title="Credits" className="btn btn-sm btn-ghost font-mono"><Icon name="bolt" size={14} />{account?.balance ?? me.balance}</button> : <WalletButton className="btn btn-sm btn-ghost" />}</span>
          <button type="button" aria-label="More" aria-haspopup="dialog" onClick={() => setSheet("more")} className="grid h-11 w-10 place-items-center rounded-full text-dim active:scale-90 lg:hidden"><Icon name="more" /></button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside aria-label="Conversation" className={`${pane === "chat" ? "pane-in flex" : "hidden"} min-w-0 flex-1 flex-col bg-deep lg:flex lg:flex-none ${full ? "lg:hidden" : ""}`} style={{ width: undefined, flexBasis: w.left }}>
          <Conversation project={project} live={live} entity={entity} draft={draft} setDraft={(v) => { setDraft(v); setTyping(!!v); }} onSend={send} onCancel={cancel} onAdvise={() => advise("next")} onInstruct={(t, step) => { if (!live.building) { autoFix.current = false; build(t, false, false, false, step); } }} phasePrice={account?.prices?.change} onPhase={() => { const next = project.phases?.rest[0]; if (!live.building && next) { autoFix.current = false; build(next, false, false, false, undefined, true); } }} onRestore={restore} testing={testing != null} onAct={act} onAsk={(t) => { if (!live.building && !asking) ask(t); }} onChanged={() => { load(); }} canBuild={!!version && !live.building && !!status?.model.connected} asking={asking} advising={advising === "next"} />
        </aside>
        {!full && <Handle side="left" />}

        <section aria-label="Creation canvas" className={`${pane === "canvas" ? "flex" : "hidden"} relative min-w-0 flex-1 flex-col lg:flex`}>
          {view === "preview" && (
            <div className="hidden h-11 shrink-0 items-center gap-2 border-b px-3 lg:flex" style={{ borderColor: "var(--line-soft)" }}>
              <span className="text-xs text-faint">Runs sandboxed in your browser</span>
              <div className="ml-auto flex items-center gap-0.5">
                {(["desktop", "tablet", "mobile"] as const).map((v) => <button key={v} aria-pressed={viewport === v} onClick={() => setViewport(v)} className="tab capitalize">{v}</button>)}
                <button onClick={() => setFull((f) => !f)} aria-pressed={full} className="tab" title="Fullscreen (Esc to exit)">{full ? "Exit" : "Fullscreen"}</button>
              </div>
            </div>
          )}
          {view !== "preview" && view !== "creation" && (
            <div className="flex h-11 shrink-0 items-center justify-between border-b pl-4 pr-2 lg:hidden" style={{ borderColor: "var(--line-soft)" }}>
              <span className="label label-ink flex items-center gap-2.5"><Icon name={VIEWS.find((v) => v.id === view)?.icon ?? "tools"} size={16} />{label}</span>
              <button type="button" className="label px-2 py-2 active:text-ink" onClick={() => go(version ? "preview" : "creation")}>Done</button>
            </div>
          )}
          {canvas}
          {/* Phone: the preview owns the whole screen, so its controls float on top of it */}
          {view === "preview" && version && <button type="button" aria-label={full ? "Exit full screen" : "Full screen"} onClick={() => setFull((f) => !f)} className="fab absolute right-3 z-20 lg:hidden" style={full ? { top: "calc(var(--sat) + 0.75rem)" } : { bottom: "0.75rem" }}><Icon name={full ? "close" : "expand"} size={18} /></button>}
        </section>

        {!full && <Handle side="right" />}
        <aside aria-label="Intelligence activity" className={`${pane === "activity" ? "pane-in block" : "hidden"} min-w-0 flex-1 bg-deep lg:block lg:flex-none ${full ? "lg:hidden" : ""}`} style={{ flexBasis: w.right }}>
          <Activity project={project} live={live} account={account} status={status} review={review} fix={live.building ? null : fix} onFix={() => { if (!fix || live.building) return; const t = fix.text; setFix(null); autoFix.current = false; build(t); }} />
        </aside>
      </div>

      <nav aria-label="Panels" className={`appbar shrink-0 lg:hidden ${full ? "hidden" : ""}`}>
        <div className="relative grid grid-cols-4">
          <span aria-hidden className="appbar-pip four" style={{ transform: `translateX(${["chat", "preview", "tools", "activity"].indexOf(tab) * 100}%)` }}><i /></span>
          <button type="button" className="appbar-tab" aria-pressed={tab === "chat"} onClick={() => { setSheet(null); setPane("chat"); }}><Icon name="chat" /><span>Promis</span>{asking && <i className="live-dot appbar-dot" />}</button>
          <button type="button" className="appbar-tab" aria-pressed={tab === "preview"} onClick={() => go(live.building || !version ? "creation" : "preview")}><Icon name={live.building || !version ? "genesis" : "preview"} /><span>{live.building ? "Building" : version ? "Preview" : "Genesis"}</span>{live.building && <i className="live-dot appbar-dot" />}</button>
          <button type="button" className="appbar-tab" aria-pressed={tab === "tools"} aria-haspopup="dialog" onClick={() => setSheet("tools")}><Icon name="tools" /><span>Tools</span></button>
          <button type="button" className="appbar-tab" aria-pressed={tab === "activity"} onClick={() => { setSheet(null); setPane("activity"); }}><Icon name="activity" /><span>Activity</span>{review?.state === "running" && <i className="live-dot appbar-dot" />}</button>
        </div>
      </nav>

      {sheet === "tools" && (
        <Sheet title="Tools" plain onClose={() => setSheet(null)}>
          <div className="label mb-3 mt-1">{project.name}</div>
          <div className="grid grid-cols-3 gap-2">
            {VIEWS.map((v, i) => <button key={v.id} type="button" aria-pressed={view === v.id && pane === "canvas"} onClick={() => go(v.id)} className="tile" style={{ ["--d" as string]: `${i * 22}ms` }}><Icon name={v.icon} size={24} /><span>{v.label}</span></button>)}
            <button type="button" className="tile" disabled={!version || live.building || !status?.model.connected} style={{ ["--d" as string]: `${VIEWS.length * 22}ms`, opacity: !version || live.building || !status?.model.connected ? 0.4 : undefined }} onClick={() => { setSheet(null); autoFix.current = false; build(null, false, true); }}><Icon name="shuffle" size={24} /><span>New design</span></button>
            {needsSite && <button type="button" className="tile" disabled={live.building || !status?.model.connected} style={{ ["--d" as string]: `${(VIEWS.length + 1) * 22}ms`, opacity: live.building || !status?.model.connected ? 0.4 : undefined }} onClick={() => { setSheet(null); autoFix.current = false; build("Create my marketing page", false, false, true); }}><Icon name="create" size={24} /><span>Marketing page</span></button>}
          </div>
          <p className="mt-4 text-[0.6875rem] leading-relaxed text-faint">New design keeps the idea and draws a completely different site. The current version stays in Versions.</p>
        </Sheet>
      )}
      {sheet === "more" && (
        <Sheet title="Project" plain onClose={() => setSheet(null)}>
          <div className="mt-1 flex items-baseline justify-between gap-4"><span className="min-w-0 truncate text-lg font-light tracking-tight">{project.name}</span><span className="label shrink-0">{version ? `v${version.n}` : "not built"}</span></div>
          <div className="mt-4 grid gap-2">
            <button type="button" className="row" disabled={!canPublish} onClick={() => go("publish")}><Icon name="publish" size={20} /><span>{publishLabel === "Live" ? "Published, open settings" : publishLabel}</span></button>
            <a className="row" aria-disabled={!version} href={version ? `/api/projects/${id}/export` : undefined} onClick={() => setSheet(null)}><Icon name="download" size={20} /><span>Download zip</span></a>
            <button type="button" className="row" disabled={!version} onClick={() => { setSheet(null); setView("preview"); setPane("canvas"); setFull(true); }}><Icon name="expand" size={20} /><span>Preview in full screen</span></button>
            <Link className="row" href="/projects"><Icon name="folder" size={20} /><span>Your projects</span></Link>
            <Link className="row" href="/"><Icon name="plus" size={20} /><span>New project</span></Link>
            {me ? <button type="button" className="row justify-between" onClick={() => { setSheet(null); openBuy(); }}><span className="flex items-center gap-[0.85rem]"><Icon name="credits" size={20} /><span>Credits</span></span><span className="font-mono text-sm text-dim">{account?.balance ?? me.balance} cr</span></button>
              : <button type="button" className="row" onClick={() => { setSheet(null); openAuth(() => location.reload()); }}><Icon name="user" size={20} /><span>Sign in</span></button>}
          </div>
          {me && <p className="mt-4 truncate font-mono text-[0.6875rem] text-faint">{me.label}</p>}
        </Sheet>
      )}
    </div>
  );
}

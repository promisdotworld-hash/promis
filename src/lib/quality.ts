import type { Finding } from "./events";
import { fixInstruction } from "./fix";

/**
 * Promis Quality Engine. One place that turns everything the checks saw into a verdict, and decides whether to refine again.
 *
 * It asks four separate questions about a version, because they are different things:
 *   runs       does it work at all (no script errors, the game starts)
 *   looks      is it visually finished (nothing hidden, nothing overflowing, and what a design judge thought, when one looked)
 *   usable     can a person actually use it (links lead somewhere, the wallet button exists, the player can move and win a fight)
 *   shippable  is it ready to publish (all of the above, and no static errors)
 * A question that nothing has tested yet is "unknown", never "pass". Compiling is not passing.
 *
 * What was measured in a browser and what a model judged are kept apart, and every verdict carries the evidence it rests on.
 * The engine is pure: it does no work itself. The inspector, the reviewer and the judge do the looking; this decides what it means.
 */
export type Severity = "blocker" | "major" | "minor";
export type Source = "static" | "browser" | "game" | "design";
export type Verdict = "pass" | "fail" | "unknown";
export type CriterionKey = "runs" | "looks" | "usable" | "shippable";
export interface Defect { id: string; severity: Severity; source: Source; where: string; problem: string; about: Exclude<CriterionKey, "shippable"> }
export interface Criterion { verdict: Verdict; evidence: string[] }
export interface QualityReport {
  schema: 1; at: string; version: number; round: number; // round 0 is the build the person asked for, 1 and up are automatic refinements of it
  criteria: Record<CriterionKey, Criterion>;
  measured: { inspected: boolean; pagesChecked: number; staticErrors: number; game: { started?: boolean; moved?: number; killed?: boolean | null } | null };
  judged: { overall: number; scores: Record<string, number> } | null; // a model's opinion of pictures of the page. Not a measurement.
  defects: Defect[];
}
export interface Limits { maxRounds: number; maxDefectsPerRound: number; maxCostUsd: number }
export const LIMITS: Limits = { maxRounds: 2, maxDefectsPerRound: 12, maxCostUsd: 3 };
export const CRITERIA: { key: CriterionKey; label: string }[] = [{ key: "runs", label: "Runs" }, { key: "looks", label: "Looks finished" }, { key: "usable", label: "Usable" }, { key: "shippable", label: "Ready to publish" }];

const RANK: Record<Severity, number> = { blocker: 0, major: 1, minor: 2 };
const norm = (s: string) => s.toLowerCase().replace(/"[^"]*"/g, '""').replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

/** The rules that read one problem sentence from the inspector, the reviewer or the judge. First match wins. */
const RULES: { test: RegExp; severity: Severity; about: Defect["about"] }[] = [
  { test: /does not start|the game does not|JavaScript error/i, severity: "blocker", about: "runs" },
  { test: /cannot walk away|no monsters/i, severity: "blocker", about: "usable" },
  { test: /no wallet button/i, severity: "major", about: "usable" },
  { test: /links to .* which does not exist|could not be defeated/i, severity: "major", about: "usable" },
  { test: /never becomes visible|scrolls sideways|image\(s\) do not load/i, severity: "major", about: "looks" },
  { test: /config has mistakes/i, severity: "minor", about: "runs" },
];

/** One problem sentence, as a defect with a stable id (the same problem keeps its id from round to round, so progress can be measured). */
export function classify(problem: string, source?: Source): Defect {
  const m = /^([\w./-]+\.(?:html|js|css))(?: \(design\))?:\s*/.exec(problem), where = m ? m[1] : "index.html", text = m ? problem.slice(m[0].length) : problem;
  const design = /\(design\):/.test(problem), src: Source = source ?? (design ? "design" : /^play\.html/.test(problem) ? "game" : "browser");
  const rule = RULES.find((r) => r.test.test(text));
  const severity: Severity = design ? "major" : rule?.severity ?? "minor", about: Defect["about"] = design ? "looks" : rule?.about ?? "looks";
  return { id: hash(`${src}|${where}|${norm(text).slice(0, 90)}`), severity, source: src, where, problem: text, about };
}

/** Most damaging first, each defect once. */
export function prioritize(defects: Defect[]): Defect[] {
  const seen = new Set<string>();
  return defects.filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true))).sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}

export interface Evidence {
  version: number; round?: number; at?: string;
  findings: Finding[]; // static checks of the files
  problems: string[]; // sentences from the browser inspector, the in-page reviewer and the judge
  inspected: boolean; // did a real browser open it at all
  pagesChecked?: number;
  game?: QualityReport["measured"]["game"];
  judged?: QualityReport["judged"];
}

/** Everything that was seen, as one report. */
export function assess(e: Evidence): QualityReport {
  const staticErrors = e.findings.filter((f) => f.severity === "error");
  const defects = prioritize([
    ...staticErrors.map((f): Defect => ({ id: hash(`static|${f.file ?? ""}|${norm(f.message).slice(0, 90)}`), severity: "blocker", source: "static", where: f.file ?? "project", problem: f.message, about: "runs" })),
    ...e.problems.map((p) => classify(p)),
  ]);
  const of = (about: Defect["about"], ...sev: Severity[]) => defects.filter((d) => d.about === about && sev.includes(d.severity));
  const say = (ds: Defect[]) => ds.slice(0, 4).map((d) => `${d.where}: ${d.problem}`.slice(0, 220));
  const crit = (bad: Defect[], pass: string[], tested: boolean, untested: string): Criterion => bad.length ? { verdict: "fail", evidence: say(bad) } : tested ? { verdict: "pass", evidence: pass } : { verdict: "unknown", evidence: [untested] };
  const pages = e.pagesChecked ?? 0, game = e.game ?? null, judged = e.judged ?? null;

  const runs = crit(of("runs", "blocker"), [`${pages || "The"} page${pages === 1 ? "" : "s"} ran in a real browser with no script errors`, ...(game?.started ? ["The game started"] : [])], e.inspected, "Not opened in a browser yet");
  const lookBad = of("looks", "blocker", "major");
  const looks: Criterion = lookBad.length ? { verdict: "fail", evidence: say(lookBad) }
    : judged && judged.overall < 6 ? { verdict: "fail", evidence: [`Design judge: ${judged.overall} of 10 (a model's opinion of pictures of the page)`] }
    : e.inspected ? { verdict: "pass", evidence: ["Nothing hidden and no sideways scrolling at desktop and phone width", judged ? `Design judge: ${judged.overall} of 10 (a model's opinion, not a measurement)` : "No design judge looked at this version"] }
    : { verdict: "unknown", evidence: ["Not looked at in a browser yet"] };
  const usable = crit(of("usable", "blocker", "major"), ["Links lead to pages that exist", ...(game?.started ? [`The robot player walked${game.killed ? " and won a fight" : ""}`] : [])], e.inspected, "Nobody has tried to use it yet");
  const three = [runs, looks, usable];
  const shippable: Criterion = three.some((c) => c.verdict === "fail") ? { verdict: "fail", evidence: CRITERIA.filter((c, i) => i < 3 && three[i].verdict === "fail").map((c) => `${c.label} failed`) }
    : three.some((c) => c.verdict === "unknown") ? { verdict: "unknown", evidence: ["Not everything has been tested yet"] }
    : { verdict: "pass", evidence: ["It runs, looks finished and can be used. Whether it is good is still for a person to judge"] };
  return { schema: 1, at: e.at ?? new Date().toISOString(), version: e.version, round: e.round ?? 0, criteria: { runs, looks, usable, shippable }, measured: { inspected: e.inspected, pagesChecked: pages, staticErrors: staticErrors.length, game }, judged, defects };
}

/** Adds what a later look found (the in-page reviewer, after the server's own check) to a report. */
export function merge(report: QualityReport, findings: Finding[], moreProblems: string[]): QualityReport {
  const known = report.defects.filter((d) => d.source !== "static").map((d) => `${d.where}${d.source === "design" ? " (design)" : ""}: ${d.problem}`);
  return assess({ version: report.version, round: report.round, at: report.at, findings, problems: [...known, ...moreProblems], inspected: true, pagesChecked: Math.max(1, report.measured.pagesChecked), game: report.measured.game, judged: report.judged });
}

export type Step =
  | { action: "refine"; round: number; defects: Defect[]; instruction: string }
  | { action: "stop"; reason: "clean" | "rounds" | "no progress" | "budget" | "no model"; remaining: Defect[] };

/**
 * The refinement loop's one decision: fix again, or stop and say what is left. It always ends:
 * when nothing serious is left, when the rounds are used up, when a round fixed nothing, or when the money is spent.
 */
export function nextStep(history: QualityReport[], o: { limits?: Partial<Limits>; spentUsd?: number; model?: boolean } = {}): Step {
  const limits = { ...LIMITS, ...o.limits }, last = history[history.length - 1];
  if (!last) return { action: "stop", reason: "clean", remaining: [] };
  const serious = last.defects.filter((d) => d.severity !== "minor");
  if (!serious.length) return { action: "stop", reason: "clean", remaining: last.defects };
  if (o.model === false) return { action: "stop", reason: "no model", remaining: serious };
  if (last.round >= limits.maxRounds) return { action: "stop", reason: "rounds", remaining: serious };
  if ((o.spentUsd ?? 0) >= limits.maxCostUsd) return { action: "stop", reason: "budget", remaining: serious };
  const before = history[history.length - 2];
  if (before && last.round > before.round) { // a refinement that left every serious defect in place is not worth repeating
    const had = new Set(before.defects.filter((d) => d.severity !== "minor").map((d) => d.id));
    if (serious.length >= had.size && serious.every((d) => had.has(d.id))) return { action: "stop", reason: "no progress", remaining: serious };
  }
  const defects = serious.slice(0, limits.maxDefectsPerRound);
  return { action: "refine", round: last.round + 1, defects, instruction: fixInstruction(defects.map((d) => `${d.where}${d.source === "design" ? " (design)" : ""}: ${d.problem}`)) };
}

const STOPPED: Record<Extract<Step, { action: "stop" }>["reason"], string> = {
  clean: "Nothing serious is left.", rounds: "The automatic refinements are used up.", "no progress": "The last refinement did not fix them, so repeating it would not either.",
  budget: "The refinement budget for this build is spent.", "no model": "No model is connected to fix them.",
};
/** One honest sentence about where the loop ended. */
export function outcome(step: Step): string {
  if (step.action === "refine") return `Refinement ${step.round}: fixing ${step.defects.length} problem${step.defects.length === 1 ? "" : "s"}, the most serious first.`;
  const n = step.remaining.filter((d) => d.severity !== "minor").length;
  return step.reason === "clean" ? STOPPED.clean : `${n} problem${n === 1 ? "" : "s"} remain${n === 1 ? "s" : ""}. ${STOPPED[step.reason]} You can keep refining by asking for a change.`;
}

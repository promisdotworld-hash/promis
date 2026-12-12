import { callTool, type ModelCall } from "./anthropic";
import type { ProjectDNA } from "./dna";
import type { Shot } from "./shots";

/**
 * The design judge: the model looks at pictures of a built page, taken in a real browser, reports what is visibly wrong,
 * and scores the page strictly. Used by the review button, by the check every build runs before it is shown, and by Promis Bench.
 */
export const SCORE_KEYS = ["layout", "typography", "color", "visual", "polish", "brief"] as const;
export type Scores = Record<(typeof SCORE_KEYS)[number], number>;
export interface Finding { severity: "high" | "medium" | "low"; where: string; problem: string; fix: string }
export interface Judgement { verdict: "good" | "needs work"; summary: string; findings: Finding[]; instruction: string; scores: Scores; overall: number }
const SCORE = (d: string) => ({ type: "integer", minimum: 1, maximum: 10, description: d });
const TOOL = { name: "report_review", description: "Report what the pictures show.", input_schema: { type: "object", required: ["verdict", "summary", "findings", "instruction", "scores"], properties: {
  verdict: { type: "string", enum: ["good", "needs work"] }, summary: { type: "string", description: "Two sentences: the overall impression of the page as a visitor would have it." },
  findings: { type: "array", maxItems: 8, items: { type: "object", required: ["severity", "where", "problem", "fix"], properties: { severity: { type: "string", enum: ["high", "medium", "low"] }, where: { type: "string", description: "Which picture and which part of the page." }, problem: { type: "string" }, fix: { type: "string", description: "The concrete change that solves it." } } } },
  instruction: { type: "string", description: "One change request, written to the engineer, that fixes every finding. Empty when the verdict is good." },
  scores: { type: "object", required: ["layout", "typography", "color", "visual", "polish", "brief"], description: "Strict scores from 1 to 10. 10 means as good as the best product sites of this year; 7 means a professional site you would ship; 5 means a decent template; 3 means visibly amateur; 1 means broken.", properties: {
    layout: SCORE("Grid, spacing, alignment, hierarchy, and how the page holds up on the phone."), typography: SCORE("Type choice, sizes, line lengths, contrast between levels."), color: SCORE("Palette, contrast and readability."),
    visual: SCORE("The signature visual and the motion design: does it impress and does it fit."), polish: SCORE("Finish: no clutter, no mistakes, consistent details."), brief: SCORE("How well it matches the art direction and the idea in the brief.") } } } } };
const SYSTEM = `You are the design reviewer of Promis. You are shown pictures of a page that was just built, taken in a real browser at desktop width (1440) and phone width (390), in order from the top of the page to the bottom. Judge it the way a demanding art director would look at a live site.
Report only what you can actually see in the pictures. Look for: text that overlaps other text or the visual, text that is cut off or runs outside its container, text too faint to read, elements stacked on top of each other, large empty or blank areas where content should be, a hero without its visual, sections that look unfinished, a layout that breaks or overflows sideways on the phone, tap targets too small on the phone, inconsistent spacing or alignment that looks like a mistake, and a design that does not match the art direction in the brief (for example a "clean" brief that produced something cluttered).
Be fair and specific. Do not invent problems, do not list matters of taste, and do not ask for new features or content. If the page is good, say so and return no findings.
Known and correct, never report these: animations are shown in their resting state; numbers read from the chain or from a backend (prices, balances, counts) show a dash or an "available on the published site" state in this preview; a wallet is not connected.`;


export async function judgeDesign(shots: Shot[], dna: ProjectDNA | null, page: string, o: { signal?: AbortSignal; sink: ModelCall[] }): Promise<Judgement> {
  const d = dna, brief = d ? `The brief. Project: ${d.identity.name}. ${d.identity.description} Art direction: ${d.creative.artDirection} Design level: ${d.creative.seed?.intensity ?? "bold"}. Layout principles: ${d.creative.layoutPrinciples.join("; ")}. Palette: background ${d.creative.palette.background}, text ${d.creative.palette.text}, accent ${d.creative.palette.accent}.` : "";
  const r = await callTool<{ verdict: string; summary: string; findings: Finding[]; instruction: string; scores: Partial<Scores> }>({ system: SYSTEM, user: `${brief}\n\nThe page is ${page}. The pictures, in order: ${shots.map((s, i) => `${i + 1}. ${s.label}`).join("; ")}.`, images: shots.map((s) => ({ mediaType: "image/jpeg" as const, data: s.data })), tool: TOOL, maxTokens: 2500, signal: o.signal, meter: { label: "Look at the page", sink: o.sink } });
  const findings = (Array.isArray(r.input.findings) ? r.input.findings : []).slice(0, 8).map((f) => ({ severity: (["high", "medium", "low"].includes(f.severity) ? f.severity : "medium") as Finding["severity"], where: String(f.where ?? "").slice(0, 160), problem: String(f.problem ?? "").slice(0, 400), fix: String(f.fix ?? "").slice(0, 400) })).filter((f) => f.problem);
  const scores = Object.fromEntries(SCORE_KEYS.map((k) => [k, Math.max(1, Math.min(10, Math.round(Number(r.input.scores?.[k]) || 5)))])) as Scores;
  return { verdict: findings.length ? "needs work" : "good", summary: String(r.input.summary ?? "").slice(0, 600), findings, scores, overall: +(SCORE_KEYS.reduce((a, k) => a + scores[k], 0) / SCORE_KEYS.length).toFixed(1),
    instruction: findings.length ? String(r.input.instruction ?? "").slice(0, 3000) || `Fix these visible problems on ${page}:\n${findings.map((f) => `- ${f.problem} ${f.fix}`).join("\n")}` : "" };
}

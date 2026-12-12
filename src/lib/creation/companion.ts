/**
 * FIX-COMP: the Lab's assistant talks like a creative companion. Every message gets a short, warm reply in the creator's own language
 * first: what it understood and what it will do, or the answer to a question. A question is answered and never turned into something
 * made or paid for. After the work, it says what it did. The model writes the words when there is one; the rules write them otherwise.
 */
import { publicError } from "@/lib/public-error";
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import type { Blueprint } from "@/lib/visual/blueprint";

export type Lang = "sv" | "en";
/** The creator's language, by their own words (Swedish letters and common Swedish words). */
export function langOf(text: string): Lang {
  const t = ` ${String(text || "").toLowerCase()} `;
  return /[åäö]/.test(t) || /\s(och|jag|är|vad|var|vart|hur|min|mina|mitt|fixa|gör|lägg|varför|när|kan|inte|det|den|en|ett|massa|bilar|samt)\s/.test(t) ? "sv" : "en";
}

const Q_START = /^(vad|var|vart|varför|hur|när|vem|vilken|vilka|vilket|kan|får|finns|är|har|ska|blir|what|where|why|how|when|who|which|can|could|is|are|do|does|did|will|would|should|have|has)\b/i;
const DO_VERB = /\b(add|make|build|create|put|place|give|change|remove|fix|lägg|gör|göra|bygg|skapa|sätt|ändra|ta bort|fixa)/i;
/** A question about the world or the work: it is answered, never built. "Kan du lägga till en bil?" is a request; "vart är bilarna?" is a question. */
export function isQuestion(message: string): boolean {
  const t = String(message || "").trim();
  if (!t) return false;
  const q = /\?\s*$/.test(t) || Q_START.test(t);
  if (!q) return false;
  /* a polite request phrased as a question ("can you add...", "kan du göra...") is a request */
  if (/^(can|could|would|will)\s+you\b|^(kan|skulle)\s+(du|ni)\b/i.test(t) && DO_VERB.test(t)) return false;
  return true;
}

/** Facts of the world and the latest work the reply may use: what is in the world, what failed and why. Never invented. */
export interface Facts { vehicles: number; vehicleKinds: string[]; madeModels: number; plannedModels: number; failed: string[]; done: string[] }
export function factsOf(bp: Blueprint | null, jobs: { steps: { label: string; state: string; error?: string | null }[] }[] = []): Facts {
  const life = (bp as unknown as { life?: { vehicles?: { kind?: string; asset?: { ref?: string } }[] } })?.life;
  const pmv = (bp as unknown as { playMode?: { move?: string; vehicle?: { kind?: string } } })?.playMode; /* the race's own car is the player's vehicle too (live: in a road race the companion said there were no vehicles) */
  const vs = [...(life?.vehicles ?? []), ...(pmv?.vehicle && (pmv.move === "drive" || pmv.move === "fly" || pmv.move === "boat") ? [{ kind: pmv.vehicle.kind || "car" }] : [])];
  const gens: { status?: string }[] = [];
  const add = (a?: { route?: string; status?: string }) => { if (a && a.route === "generate") gens.push(a); };
  for (const p of (bp?.props ?? []) as { asset?: { route?: string; status?: string } }[]) add(p.asset);
  for (const f of ((bp as unknown as { families?: { asset?: { route?: string; status?: string } }[] })?.families ?? [])) add(f.asset);
  add((bp as unknown as { hero?: { asset?: { route?: string; status?: string } } })?.hero?.asset);
  const failed: string[] = [], done: string[] = [];
  for (const j of jobs.slice(0, 3)) for (const s of j.steps) { if (s.state === "failed" || s.error) failed.push(`${s.label}${s.error ? `: ${s.error}` : ""}`.slice(0, 220)); else if (["done", "asset-ready", "applied"].includes(s.state)) done.push(s.label.slice(0, 80)); }
  return { vehicles: vs.length, vehicleKinds: [...new Set(vs.map((v) => v.kind || "car"))], madeModels: gens.filter((g) => g.status === "made").length, plannedModels: gens.filter((g) => g.status !== "made").length, failed: failed.slice(0, 4), done: done.slice(0, 6) };
}

const SYSTEM = `You are Promis, a warm, creative companion who builds games with the creator. Reply in the creator's language, in 1 to 3 short sentences, natural and friendly, never robotic, never a list.
If they ask a question, answer it honestly from the facts given (what is in the world, what was made, what failed and why); never pretend something exists. Offer one concrete next step if it helps.
If they ask for a change, say what you understood and what you will do and why it fits their world, in your own words.
Never use long dashes. Never invent prices or numbers that are not in the facts.`;
const TOOL = { name: "reply", description: "The reply to the creator", input_schema: { type: "object", required: ["text"], properties: { text: { type: "string" } } } };

const factLine = (f: Facts) => `Facts: vehicles in the world ${f.vehicles}${f.vehicleKinds.length ? ` (${f.vehicleKinds.join(", ")})` : ""}; own 3D models made ${f.madeModels}, not made yet ${f.plannedModels} (Promis's own models stand in for them; they are made only when the creator asks, so never call them waiting or stuck); recently failed: ${f.failed.join(" | ") || "nothing"}; recently done: ${f.done.join(", ") || "nothing"}.`;
const noDash = (t: string) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").trim();

/** The rules' reply, when no model answers: honest and short, from the facts only. */
export function ruleAnswer(message: string, f: Facts): string {
  const sv = langOf(message) === "sv", why = f.failed.find((x) => /fal|model|modell|3d/i.test(x));
  const parts: string[] = [];
  if (/bil|fordon|car|vehicle|kör|drive/i.test(message)) parts.push(f.vehicles ? (sv ? `Det finns ${f.vehicles} fordon i världen just nu (${f.vehicleKinds.join(", ")}); de står nära där hjälten började.` : `There are ${f.vehicles} vehicles in the world now (${f.vehicleKinds.join(", ")}), near where the hero started.`) : (sv ? "Det finns inga fordon i världen än." : "There are no vehicles in the world yet."));
  if (/modell|model|3d/i.test(message) || why) parts.push(why ? (sv ? `De egna 3D-modellerna blev inte gjorda: ${publicError(why.replace(/^.*?:\s*/, ""))}.` : `The world's own 3D models were not made: ${publicError(why.replace(/^.*?:\s*/, ""))}.`) : f.madeModels ? (sv ? `${f.madeModels} egna 3D-modeller är gjorda.` : `${f.madeModels} of its own 3D models are made.`) : (sv ? "Inga egna 3D-modeller är gjorda än." : "None of its own 3D models are made yet."));
  if (!parts.length) parts.push(sv ? "Bra fråga. Jag har inte allt underlag för att svara säkert än; säg gärna lite mer, så tar jag det därifrån." : "Good question. I do not have enough to answer that for sure yet; tell me a little more and I will take it from there.");
  return noDash(parts.join(" "));
}

/** The reply to a question: the model from the facts, or the rules. Never makes or pays for anything. */
export async function answerQuestion(message: string, f: Facts, o: { sink: ModelCall[]; call?: typeof callTool } = { sink: [] }): Promise<string> {
  if (!o.call && !hasModel()) return ruleAnswer(message, f);
  try { const r = await (o.call ?? callTool)<{ text: string }>({ system: SYSTEM, user: `${factLine(f)}\nThe creator asks: ${String(message).slice(0, 800)}`, tool: TOOL, maxTokens: 300, signal: AbortSignal.timeout(12000), meter: { label: "Companion reply", sink: o.sink } }); const t = noDash(String(r.input?.text ?? "")); return t || ruleAnswer(message, f); }
  catch { return ruleAnswer(message, f); }
}

/** The reply to a change: what it understood and will do, before the work. */
export async function introFor(message: string, summary: string, f: Facts, o: { sink: ModelCall[]; call?: typeof callTool } = { sink: [] }): Promise<string> {
  const sv = langOf(message) === "sv", rule = noDash(sv ? `Jag fattar. ${summary ? `Jag gör så här: ${summary.charAt(0).toLowerCase()}${summary.slice(1)}.` : "Jag sätter igång."}` : `Got it. ${summary ? `Here is what I will do: ${summary.charAt(0).toLowerCase()}${summary.slice(1)}.` : "I am on it."}`);
  if (!o.call && !hasModel()) return rule;
  try { const r = await (o.call ?? callTool)<{ text: string }>({ system: SYSTEM, user: `${factLine(f)}\nThe planned change: ${summary || "a change"}.\nThe creator writes: ${String(message).slice(0, 800)}\nSay what you understood and what you will do.`, tool: TOOL, maxTokens: 300, signal: AbortSignal.timeout(12000), meter: { label: "Companion reply", sink: o.sink } }); return noDash(String(r.input?.text ?? "")) || rule; }
  catch { return rule; }
}

/** After the work: what it did, and what did not work, in the creator's language. */
export function reportOf(message: string, steps: { label: string; state: string; error?: string | null }[], state: string): string | null {
  if (!["done", "failed"].includes(state) || !steps.length) return null;
  const sv = langOf(message) === "sv", ok = steps.filter((s) => ["done", "asset-ready", "applied"].includes(s.state) && !s.error).map((s) => s.label), bad = steps.filter((s) => s.state === "failed" || !!s.error).map((s) => `${s.label}${s.error ? ` (${s.error})` : ""}`);
  const a = ok.length ? (sv ? `Klart: ${ok.slice(0, 4).join(", ").toLowerCase()}.` : `Done: ${ok.slice(0, 4).join(", ").toLowerCase()}.`) : "";
  const b = bad.length ? (sv ? ` Det här gick inte: ${bad.slice(0, 2).join("; ")}.` : ` This did not work: ${bad.slice(0, 2).join("; ")}.`) : "";
  return noDash(`${a}${b}`.trim()) || null;
}

/** The same change asked many times over is one change: identical ops are merged (their counts added), so "lots of vehicles" is one step, not six. */
export function mergeOps<T extends { op: string; count?: number }>(ops: T[]): T[] {
  const out: T[] = [], key = (o: T) => JSON.stringify({ ...o, count: undefined, at: undefined, near: undefined });
  const COUNTED = ["vehicle_add", "foe_add", "pickup_add", "structure_add", "ride_add", "thing_add"];
  for (const o of ops) { const hit = out.find((x) => key(x) === key(o)); if (!hit) { out.push({ ...o }); continue; } if (COUNTED.includes(o.op)) hit.count = Math.min(12, (hit.count ?? 1) + (o.count ?? 1)); /* an identical op that is not counted is the same change said twice: once is enough */ }
  return out;
}

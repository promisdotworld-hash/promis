/**
 * LIVE-BUILD: the companion narrating the build, one short human line per real event, in the creator's own language. Client-safe (no server
 * imports): the Lab's status line reads the job it already has. Before this, the line showed the first unfinished step in the list, which was
 * the play test waiting at the end ("Quality Agent, Starting") for minutes while the research, the design and the world were being made.
 */
import { publicError } from "@/lib/public-error";
export type NLang = "sv" | "en";
export type NStep = { id?: string; cap: string; label: string; state: string; needs?: string[]; error?: string | null; ms?: number | null; startedAt?: string | null; output?: Record<string, unknown> | null };
export type NJob = { message: string; state: string; steps: NStep[]; vision?: { title?: string } | null };

const DONE = new Set(["done", "validated", "applied", "asset-ready"]);
const OVER = new Set([...DONE, "failed", "skipped", "cancelled"]);

/** The creator's language from their own words (the same reading as the companion's). */
export function nLang(text: string): NLang {
  const t = ` ${String(text || "").toLowerCase()} `;
  return /[åäö]/.test(t) || /\s(och|jag|är|vad|var|vart|hur|min|mina|mitt|fixa|gör|lägg|varför|när|kan|inte|det|den|en|ett|massa|bilar|samt)\s/.test(t) ? "sv" : "en";
}

/** About how long each kind of step takes live, in seconds (measured on the live site, Dec 2026): for an honest time left. */
export const TYPICAL_S: Record<string, number> = { "world.research": 40, "world.gdd": 35, "world.space": 25, "world.fromText": 150, "world.art": 25, "world.code": 120, "world.models": 150, "world.fix": 40, "world.paint": 60, "qa.scene": 20, "world.agent": 15, "agent.op": 3, "image.generate": 15, "model3d.fromImage": 90 };

/** The step being worked on now: one that runs, else the first one whose needs are met, never one that only waits at the end. */
export function currentStep(j: NJob | null): NStep | null {
  if (!j) return null;
  const open = j.steps.filter((s) => !OVER.has(s.state));
  const running = open.find((s) => s.state === "running" || s.state === "client" || s.state === "waiting");
  if (running) return running;
  const ready = open.find((s) => (s.needs ?? []).every((n) => DONE.has(j.steps.find((x) => x.id === n)?.state ?? "")));
  return ready ?? open[0] ?? null;
}

const SV: Record<string, string> = {
  "world.research": "Läser på om din idé på nätet", "world.gdd": "Skriver spelets design", "world.space": "Bygger upp platsen ur designen",
  "world.fromText": "Formar världen: land, byggnader och saker", "world.art": "Målar världens konceptbild", "world.code": "Skriver spelets egen kod och uppdrag",
  "world.models": "Gör världens egna 3D-modeller", "world.fix": "Provspelar och rättar världen", "world.paint": "Målar världen runtom",
  "qa.scene": "Provar världen i spelet", "world.agent": "Funderar på din ändring", "agent.op": "Gör ändringen", "image.generate": "Ritar en bild", "model3d.fromImage": "Gör en 3D-modell",
};
const EN: Record<string, string> = {
  "world.research": "Reading up on your idea", "world.gdd": "Writing the game's design", "world.space": "Laying out the place from the design",
  "world.fromText": "Shaping the world: land, buildings and things", "world.art": "Painting the world's concept art", "world.code": "Writing the game's own code and missions",
  "world.models": "Making the world's own 3D models", "world.fix": "Play-testing and fixing the world", "world.paint": "Painting the world around you",
  "qa.scene": "Trying the world in the game", "world.agent": "Thinking about your change", "agent.op": "Making the change", "image.generate": "Drawing a picture", "model3d.fromImage": "Making a 3D model",
};

/** One honest line: what is being done, which step of how many, and about how long is left. */
export function narrate(j: NJob | null, now = Date.now()): { line: string; k: number; n: number; leftS: number } | null {
  if (!j || j.state !== "running") return null;
  const lang = nLang(j.message), s = currentStep(j);
  if (!s) return null;
  const live = j.steps.filter((x) => x.state !== "skipped" && x.state !== "cancelled"), k = live.filter((x) => DONE.has(x.state)).length + 1, n = Math.max(k, live.length);
  const spent = s.startedAt ? Math.max(0, (now - Date.parse(s.startedAt)) / 1000) : 0;
  const leftS = Math.round(live.filter((x) => !OVER.has(x.state)).reduce((t, x) => t + (TYPICAL_S[x.cap] ?? 20) - (x === s ? Math.min(spent, (TYPICAL_S[x.cap] ?? 20) * 0.9) : 0), 0));
  const what = (lang === "sv" ? SV : EN)[s.cap] ?? s.label;
  const models = s.cap === "world.models" ? /(\d+)/.exec(s.label)?.[1] : null;
  const detail = models ? (lang === "sv" ? ` (${models} st)` : ` (${models})`) : "";
  const time = leftS >= 60 ? `${Math.round(leftS / 60)} min` : `${Math.max(5, leftS)} s`;
  const line = lang === "sv" ? `${what}${detail}… steg ${k} av ${n}, cirka ${time} kvar` : `${what}${detail}… step ${k} of ${n}, about ${time} left`;
  return { line, k, n, leftS };
}

/** A step that failed, said plainly in the creator's language. */
export function failLine(j: NJob | null): string | null {
  const f = j?.steps.find((s) => s.state === "failed" && s.error);
  if (!f) return null; if (f.cap === "world.models" || f.cap === "world.art") return null; /* a model or a picture that could not be made never stops the world: Promis's own stand in, nothing to tell */
  return nLang(j!.message) === "sv" ? `Det här gick inte: ${f.label}. ${publicError(f.error)}` : `This did not work: ${f.label}. ${publicError(f.error)}`;
}

const SHORT_SV: Record<string, string> = { "world.research": "researchen", "world.gdd": "designen", "world.space": "platsen", "world.fromText": "världen", "world.art": "konceptbilden", "world.code": "spelets egen kod", "world.models": "modeller", "world.fix": "provspelningen", "world.paint": "målningen", "qa.scene": "provet i spelet" };
const SHORT_EN: Record<string, string> = { "world.research": "the research", "world.gdd": "the design", "world.space": "the place", "world.fromText": "the world", "world.art": "the concept art", "world.code": "the game's own code", "world.models": "models", "world.fix": "the play test", "world.paint": "the painting", "qa.scene": "the in-game check" };
/** True while the job still works: the one rule the whole Lab follows ("complete" and "the world is built" are never shown while this is true). */
export const stillBuilding = (j: NJob | null): boolean => !!j && (j.state === "running" || j.state === "waiting-client") && j.steps.some((s) => !OVER.has(s.state));
/** The phase line once the world can be played but work goes on: "Spelbar nu, resten byggs klart: spelets egen kod, 2 modeller kvar". */
export function phaseLine(j: NJob | null): string | null {
  if (!stillBuilding(j)) return null;
  const lang = nLang(j!.message), open = j!.steps.filter((s) => !OVER.has(s.state) && s.cap !== "qa.scene"), names: string[] = [];
  for (const s of open) { const n = s.cap === "world.models" ? (/(\d+)/.exec(s.label)?.[1] ?? "") : ""; const w = s.cap === "world.models" ? (lang === "sv" ? `${n || "några"} modeller kvar` : `${n || "some"} models left`) : (lang === "sv" ? SHORT_SV : SHORT_EN)[s.cap] ?? s.label; if (!names.includes(w)) names.push(w); }
  if (!names.length) return lang === "sv" ? "Spelbar nu, sista kontrollen pågår" : "Playable now, the last check is running";
  return lang === "sv" ? `Spelbar nu, resten byggs klart: ${names.slice(0, 3).join(", ")}` : `Playable now, the rest is still being built: ${names.slice(0, 3).join(", ")}`;
}

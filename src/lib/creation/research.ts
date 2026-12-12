/**
 * CORE: the research step of the AI Creative Director. The model looks the request up on the web (the works it names, its slang,
 * its genre, its style and what makes games like it engaging) and returns notes the game design document is written from.
 * Generic only: no word lists, no special cases. Third-party names go to the never-list with an original stand-in the model invents.
 * Never throws: on failure it returns empty notes with the reason, and the GDD step still runs from the player's words.
 */
import { callToolSearch, hasModel, type ModelCall } from "@/lib/anthropic";

type Env = Record<string, string | undefined>;
export interface Original { instead: string; original: string }
export interface Research {
  feel: string[]; visual: string[]; mechanics: string[]; pacing: string[]; engaging: string[];
  /** names, characters, logos and places owned by others: never in the game */ never: string[];
  /** each protected thing the request names, with an original stand-in that keeps its role and feel */ originals: Original[];
  /** 2 to 4 short descriptions of what the reference works look and play like, in the model's own words */ refs: string[];
  sources: string[]; searches: number; note?: string; error?: string;
}

export const RESEARCH_SYSTEM = `You are the research lead of a small, very good game studio. A player describes a game in their own words, in any language, with any slang, memes, named works or absurd ideas. Before anyone designs it, you find out what they mean.
Use web search for anything you are not sure of: named shows, games, films, memes, internet culture, slang, styles, genres, and what makes games of this kind engaging (reviews, design talks, player discussions). Search at most a few times, then answer.
Write short, concrete notes a designer and an artist can act on:
- feel: the mood, humour and emotional promise of the idea;
- visual: the visual language (shapes, palette, materials, lighting, camera framing, signature effects) as generic design terms;
- mechanics: what players DO in games like this, the verbs and systems that make it work;
- pacing: how tension, rewards and escalation are paced;
- engaging: why players keep playing games like this;
- never: every name, character, logo, brand, place or exact design that belongs to someone else and the player named or implied;
- originals: for each item on the never-list that the game needs a role for, third_party is the protected name (short) and our_original is an ORIGINAL stand-in of your own: keep the role, the feel, the joke and the generic kind of thing (an animal stays the same kind of animal, a robot stays a robot), change the identity (name, face, colours, signature details) so nobody could mistake it for the original (describe it so a picture model can draw it). Generic roles, species, genres and types are never on the never-list: only what someone owns;
- refs: 2 to 4 short descriptions of what the reference works or genre look and play like, in your own words, without their names.
People in the idea are described by their role, job and attitude. A nationality, ethnicity or religion in the request never becomes a physical caricature or stereotype: keep the role, give the people mixed, ordinary appearances.
Never quote lyrics or text from sources. Never use a long dash.`;

export const RESEARCH_TOOL = { name: "research_notes", description: "What the request means and what makes it work, from the web.", input_schema: { type: "object", additionalProperties: false, required: ["feel", "visual", "mechanics", "pacing", "engaging", "never", "originals", "refs"], properties: {
  feel: { type: "array", items: { type: "string" } }, visual: { type: "array", items: { type: "string" } }, mechanics: { type: "array", items: { type: "string" } },
  pacing: { type: "array", items: { type: "string" } }, engaging: { type: "array", items: { type: "string" } }, never: { type: "array", items: { type: "string" } },
  originals: { type: "array", items: { type: "object", additionalProperties: false, required: ["third_party", "our_original"], properties: { third_party: { type: "string", description: "the protected name the player used, short (for example a character's name)" }, our_original: { type: "string", description: "our own original stand-in: a new name and a description a picture model can draw" } } } },
  refs: { type: "array", items: { type: "string" } } } } };

const noDash = (t: unknown) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").trim();
const list = (v: unknown, n: number, len = 240) => (Array.isArray(v) ? v : []).map((x) => noDash(x).slice(0, len)).filter(Boolean).slice(0, n);
export const emptyResearch = (note?: string, error?: string): Research => ({ feel: [], visual: [], mechanics: [], pacing: [], engaging: [], never: [], originals: [], refs: [], sources: [], searches: 0, note, error });

export function cleanResearch(raw: unknown, meta: { sources?: string[]; searches?: number } = {}): Research {
  const r = (raw ?? {}) as Record<string, unknown>;
  const originals = (Array.isArray(r.originals) ? r.originals : []).map((o) => { const q = (o ?? {}) as Record<string, unknown>; return { instead: noDash(q.third_party ?? q.instead).slice(0, 80), original: noDash(q.our_original ?? q.original).slice(0, 300) }; }).filter((o) => o.instead && o.original).slice(0, 8);
  const never = [...new Set([...list(r.never, 16, 80), ...originals.map((o) => o.instead)])].slice(0, 16);
  return { feel: list(r.feel, 8), visual: list(r.visual, 8), mechanics: list(r.mechanics, 8), pacing: list(r.pacing, 6), engaging: list(r.engaging, 6), never, originals, refs: list(r.refs, 4, 400), sources: (meta.sources ?? []).slice(0, 12), searches: meta.searches ?? 0 };
}

/** The research notes in a few lines: for the GDD writer, the job log and the Lab. */
export function researchLines(r: Research): string[] {
  const L = (k: string, v: string[]) => (v.length ? [`${k}: ${v.join("; ")}`] : []);
  return [...L("Feel", r.feel), ...L("Visual language", r.visual), ...L("Mechanics", r.mechanics), ...L("Pacing", r.pacing), ...L("What keeps players", r.engaging), ...L("References", r.refs),
    ...L("Never use", r.never), ...L("Original stand-ins", r.originals.map((o) => `instead of ${o.instead}: ${o.original}`))];
}

/** Research one request. Under 100 s by default (the step limit is 120 s). Never throws. */
export async function research(words: string, o: { env?: Env; sink: ModelCall[]; call?: typeof callToolSearch; timeoutMs?: number; signal?: AbortSignal }): Promise<Research> {
  const env = o.env ?? (process.env as Env);
  const call = o.call ?? (globalThis as { __PROMIS_RESEARCH_CALL?: typeof callToolSearch }).__PROMIS_RESEARCH_CALL /* tests only */;
  if (!call && !(o.env ? !!env.ANTHROPIC_API_KEY : hasModel())) return emptyResearch("no research (no model key)");
  const ms = Math.max(1000, Math.min(100000, Number(o.timeoutMs ?? env.PROMIS_RESEARCH_MS) || 95000));
  const search = env.PROMIS_WEB_SEARCH === "off" ? null : { maxUses: Math.max(1, Math.min(6, Number(env.PROMIS_RESEARCH_SEARCHES) || 4)) };
  const ac = new AbortController(); o.signal?.addEventListener("abort", () => ac.abort());
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<never>((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new Error(`no answer in ${Math.round(ms / 1000)} s`)); }, ms); });
    const r = await Promise.race([(call ?? callToolSearch)<Record<string, unknown>>({ system: RESEARCH_SYSTEM, user: `The player asks for: ${words.slice(0, 2000)}\n\nResearch it. Return the research_notes tool.`, tool: RESEARCH_TOOL, maxTokens: 6000, search, signal: ac.signal, meter: { label: "Research the idea", sink: o.sink } }), late]);
    const out = cleanResearch(r.input, { sources: r.sources, searches: r.searches });
    if (out.originals.length) out.note = `replaced with originals: ${out.originals.map((x) => `${x.instead} (third-party, never used)`).join(", ")}`;
    return out;
  } catch (e) {
    const msg = (e as Error)?.message ?? "no answer";
    return emptyResearch(`no research (${msg.slice(0, 80)})`, String((e as { detail?: string }).detail ?? msg).slice(0, 240));
  } finally { if (timer) clearTimeout(timer); }
}

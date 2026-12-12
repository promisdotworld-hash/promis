/**
 * CORE: the AI Creative Director's main path. A new world is researched on the web, designed in a game design document, built from
 * that document by the world designer, given its own code by the coder and looked at by the art critic. Nothing here picks a kit,
 * a recipe, a stage or a play by keywords: the model decides, and these helpers only carry its decisions to the steps that build.
 * Templates (kits, recipe land, first plays, rule games, world-life quests) are an emergency fallback, used only when no model
 * answered after its retries, and the job then says so in plain words.
 */
import { research, researchLines, type Research } from "@/lib/creation/research";
import { writeGdd, gddLines, type GDD } from "@/lib/creation/gdd";
import type { DesignBrief } from "@/lib/creation/designer";
import type { ModelCall } from "@/lib/anthropic";
import type { PlayMode } from "@/lib/creation/modes";
import { LIBRARY, words as libWords } from "@/lib/assets/library";

type Env = Record<string, string | undefined>;
/** The main path is on for an admin's test world, and for everyone with PROMIS_CORE=on; PROMIS_CORE=off turns it off. */
export function coreOn(o: { env?: Env; testTier?: boolean }): boolean {
  const v = (o.env ?? process.env).PROMIS_CORE; if (v === "off") return false; if (v === "on") return true; return !!o.testTier;
}
/** Measured live (Sonnet, a few web searches): the research 0.04 to 0.11 USD (0 to 2 searches), the GDD 0.04 to 0.08 USD. */
export const RESEARCH_USD = 0.1, GDD_USD = 0.06;
export const FALLBACK_NOTICE = "Promis could not reach its AI creative director after retrying, so this world was laid from its emergency templates. Ask again in a few minutes for a world designed from your idea.";

export interface CoreJob { research?: Research; gdd?: GDD; core?: { fallback?: string; researchNote?: string; gddFaults?: string[] } }

/** The research step: under 100 s, never throws. */
/** DETEMPLATE-2: research and the design read the player's words and the vision they approved, never the understand step's genre, stage or kit label (the "Brief:" line) */
export const withoutBrief = (t: string) => String(t || "").replace(/\nBrief: [^\n]*/g, "");
export async function runResearch(words: string, j: CoreJob, o: { sink: ModelCall[]; env?: Env; signal?: AbortSignal }): Promise<string> {
  const r = await research(withoutBrief(words), { sink: o.sink, env: o.env, signal: o.signal, timeoutMs: 95000 });
  j.research = r; j.core = { ...(j.core ?? {}), researchNote: r.note };
  if (r.error) return `Research could not finish (${r.error.slice(0, 100)}); the design is written from your words alone.`;
  return `Researched your idea${r.searches ? ` with ${r.searches} web searches` : ""}: ${[...r.feel.slice(0, 2), ...r.mechanics.slice(0, 2)].join("; ").slice(0, 200)}.${r.originals.length ? ` Replaced with originals of our own (third-party, never used): ${r.originals.map((x) => x.instead).join(", ")}.` : ""}`;
}

/** The GDD step: one writing and one repair. When no model answers, the job is marked for the emergency fallback. */
export async function runGdd(words: string, j: CoreJob, o: { sink: ModelCall[]; signal?: AbortSignal }): Promise<string> {
  const out = await writeGdd(withoutBrief(words), j.research ?? null, { sink: o.sink, signal: o.signal });
  if (!out.gdd) { j.core = { ...(j.core ?? {}), fallback: out.error ?? "no answer" }; return FALLBACK_NOTICE; }
  j.gdd = out.gdd; j.core = { ...(j.core ?? {}), gddFaults: out.faults };
  return `Game design written: ${out.gdd.title}. ${out.gdd.pitch} World: ${out.gdd.world.framing}, ${out.gdd.world.spaces.map((s) => s.name).join(", ").slice(0, 160)}. Hero: ${out.gdd.hero.role}.`;
}

/** How the game is seen and played, as the GDD says (never read from keywords). */
export function modeFromGdd(g: GDD): Partial<PlayMode> { return { camera: g.camera, move: g.move } as Partial<PlayMode>; }

/** The world designer's brief, from the GDD. */
export function designBriefFromGdd(g: GDD, words: string, o: { art?: string; style?: string | null; research?: Research | null } = {}): DesignBrief {
  const r = o.research;
  return { words, size: g.world.size, gdd: gddLines(g), research: r ? [...r.feel, ...r.visual].slice(0, 10) : undefined, never: g.never, art: o.art, style: o.style ?? null, spec: [g.world.framing, g.verbs.join(", "), g.players].join("; ") };
}

/** The coder's brief additions, from the GDD. */
export function codeBriefFromGdd(g: GDD, r?: Research | null) {
  return { gdd: gddLines(g), players: g.players, camera: g.camera, move: g.move, verbs: g.verbs, goal: g.win, never: g.never, ...(r ? { feel: [...r.feel, ...r.engaging].slice(0, 8) } : {}), title: g.title };
}

/** The art bible's feel, from the GDD's art direction. */
export function artFeelFromGdd(g: GDD): string[] {
  return [`palette ${g.art.palette.join(", ")}`, `materials ${g.art.materials.join(", ")}`, g.art.shapes, g.art.lighting, g.art.reference, g.world.time, g.world.weather].filter(Boolean);
}

/** What the art critic holds the screenshots to, from the GDD. */
export function criticLinesFromGdd(g: GDD): string[] {
  return [`Pitch: ${g.pitch}`, `World: ${g.world.framing}; ${g.world.spaces.map((s) => `${s.name}: ${s.look}`).join("; ")}`, `Hero: ${g.hero.look}`, `Art: palette ${g.art.palette.join(", ")}; ${g.art.shapes}; ${g.art.lighting}; ${g.art.reference}`, `UI: ${g.ui}`];
}

/** In the main path no template plays: no first play, no kit, no rules game, no world-life quests (their HUD panels never appear). The GDD's code is the game. */
export function stripTemplates<B extends object>(bp: B): B {
  const o = { ...(bp as Record<string, unknown>) };
  delete o.play; delete o.kit; delete o.stageKit;
  /* FIX-HERO: the old planner's house roles (inn, smithy...) and its "Visit the house" objectives are not the design's; the game code owns the goals */
  delete o.roles;
  const gp = o.gameplay as Record<string, unknown> | undefined; if (gp && typeof gp === "object") o.gameplay = { ...gp, objectives: [] };
  const life = o.life as Record<string, unknown> | undefined;
  if (life && typeof life === "object") { const l = { ...life }; delete l.rules; delete l.quests; o.life = l; }
  o.core = true; return o as B;
}

/** The plan in lines for the Lab and the job log. */
export function planLines(j: CoreJob): string[] {
  return [...(j.gdd ? gddLines(j.gdd) : []), ...(j.research ? researchLines(j.research).map((l) => `Research ${l}`) : [])];
}

/** FIX-HERO: the hero is the one the design describes. Its model is made from the GDD's hero look (kind, body, outfit, colours, silhouette) in
 * the world's art style, never from a stand-in phrase; and while it is being made the hero wears a CC0 library body of the same kind when the
 * library has one (a cat for a cat), else a plain casual person, never one of Promis's own named game heroes. */
const clean = (t: string, n: number) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-").replace(/\s+/g, " ").trim().slice(0, n);
export function heroStandIn(look: string): string {
  const people = LIBRARY.filter((x) => x.kind === "model" && (x.type === "character" || x.type === "creature") && x.rig);
  const head = (id: string) => { const t = libWords(id).filter((w) => !/^(cute|lowpoly|mini|male|female|young|old|golden)$/.test(w)); return t[t.length - 1] ?? ""; }; /* what the body IS (a green demon is a demon, not green) */
  for (const w of libWords(look).slice(0, 14)) { const hit = people.find((x) => head(x.id) === w); if (hit) return `cc0:${hit.id}`; }
  const casual = people.find((x) => x.id === "casual-male") ?? people[0]; return casual ? `cc0:${casual.id}` : "";
}
export function withGddHero<B extends object>(bp: B, hero: { look?: string; role?: string } | null | undefined, o: { look?: string } = {}): B {
  const look = clean(hero?.look ?? "", 260); if (!look) return bp;
  const b = bp as unknown as { hero?: { asset?: Record<string, unknown>; height?: number; standIn?: string } }, was = (b.hero?.asset ?? {}) as Record<string, unknown>;
  const prompt = clean(`${look}, full body, standing upright, original game character${o.look ? `, ${o.look}` : ""}`, 300);
  const standIn = heroStandIn(look);
  const out = { ...(bp as object), hero: { ...(b.hero ?? { height: 1.8 }), asset: { route: "generate", prompt, provider: typeof was.provider === "string" ? was.provider : "tripoV31", status: "planned" }, ...(standIn ? { standIn } : {}) } } as unknown as B;
  return withoutHeroCopies(out, look);
}
/** FIX-LOOK: the designer sometimes also lists the hero as one of the world's people ("Mizzy: small black cat..."), so the hero was made twice
 * (a second, cheaper body) and stood twice. A character family that names the hero, or reads as the hero's own look, is dropped with what places it. */
const wordsOf = (t: string) => new Set(String(t ?? "").toLowerCase().normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
export function heroNameOf(look: string): string { const m = /^\s*([\p{Lu}][\p{L}\p{N}'-]{1,24})(?:\s+[\p{Lu}][\p{L}\p{N}'-]{1,24})?\s*[.:,]/u.exec(String(look ?? "")); return m ? m[0].replace(/[.:,]\s*$/, "").trim() : ""; }
export function withoutHeroCopies<B extends object>(bp: B, look: string): B {
  const o = bp as unknown as { families?: { id: string; name?: string; kind?: string; look?: string; asset?: { prompt?: string } }[]; props?: { family?: string }[]; structures?: { family?: string }[] };
  if (!Array.isArray(o.families) || !look) return bp; const name = heroNameOf(look).toLowerCase(), hw = wordsOf(look);
  const same = (f: { id: string; name?: string; look?: string; asset?: { prompt?: string } }) => { const t = `${f.name ?? ""} ${f.look ?? ""} ${f.asset?.prompt ?? ""}`; if (name && (String(f.name ?? "").toLowerCase() === name || new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").test(`${f.name ?? ""} ${f.id}`.toLowerCase()) || t.toLowerCase().trimStart().startsWith(name + ":") || t.toLowerCase().trimStart().startsWith(name + "."))) return true;
    const fw = wordsOf(t); if (fw.size < 4) return false; let n = 0; for (const w of fw) if (hw.has(w)) n++; return n / Math.min(fw.size, hw.size) >= 0.7; };
  const drop = new Set(o.families.filter((f) => f.kind === "character" && same(f)).map((f) => f.id)); if (!drop.size) return bp;
  return { ...(bp as object), families: o.families.filter((f) => !drop.has(f.id)), ...(Array.isArray(o.props) ? { props: o.props.filter((p) => !drop.has(String(p.family))) } : {}), ...(Array.isArray(o.structures) ? { structures: o.structures.filter((p) => !drop.has(String(p.family))) } : {}) } as unknown as B;
}

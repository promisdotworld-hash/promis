/* Front Q2, round 1 (29 Nov 2026). The picture critic: before version 1 of a world is shown, the Lab renders four small views of the built
   world off the screen (the start view, the main place at three quarters, from above, the hero close up) and a model with eyes answers a
   strict list of FINE-DETAIL questions about them, one thing per question (docs/loop/concept.md part 3: SceneWeaver renders, critiques and
   fixes in a loop; LEGO-Eval shows a plain "does it match?" misses fine detail). Each "no" names the thing at fault, and the answer carries
   fixes the engine can make at once (take out, bring to size, stand as a plain block, face the start camera at the landmark, plan the land
   once more). At most two rounds; the creator never waits more than about ten seconds; a slow or failed critic reveals the world anyway.
   Pure here: the questions, the prompt, reading the answer, applying the fixes to a blueprint, the cost. The route is
   src/app/api/creation/[id]/critic/route.ts; the engine side is engine/src/99998q-critic.js; the Lab side src/components/lab/world-critic.ts. */
import { z } from "zod";
import { bandOf } from "./first-minute";
import { BLUEPRINT_PATH, GAME_PATH } from "@/lib/visual/world";

type AnyBp = Record<string, any>;
export const CRITIC_ROUNDS = 2, CRITIC_WAIT_MS = 10000, CRITIC_MODEL_MS = 7000;
export type CriticImage = { name: string; mediaType: "image/jpeg" | "image/png"; data: string };
export type Question = { id: string; ask: string };
export type Answer = { q: string; verdict: "yes" | "no" | "unsure"; thing?: string; note: string };
export type Fix = { kind: "remove" | "resize" | "massing" | "face" | "replan"; target?: string; size?: number; toward?: string; yaw?: number; reason: string };
export type Critique = { answers: Answer[]; fixes: Fix[]; score: number; left: string[] };

/** The critic is on unless PROMIS_CRITIC=off, and only for a world version that asked for it (a first world or a land planned again). */
export const criticOn = (env: Record<string, string | undefined> = process.env) => String(env.PROMIS_CRITIC ?? "on").toLowerCase() !== "off";
export const criticWanted = (bp: AnyBp | null | undefined) => !!bp && bp.quality?.critic === "pending";

const WATER_WORDS = /\b(river|stream|creek|lake|pond|sea|ocean|bay|harbou?r|port|coast|shore|beach|island|canal|waterfall|lagoon|delta|fjord|marsh|swamp|flod|sjö|hav|strand|älv|bäck)\b/i;
const textOf = (t: AnyBp) => `${t.kind ?? ""} ${t.family ?? ""} ${t.note ?? ""} ${t.kit ?? ""} ${t.name ?? ""} ${t.role ?? ""}`.replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
const things = (bp: AnyBp): AnyBp[] => [...(bp.structures ?? []), ...(bp.props ?? []), ...(bp.landmarks ?? [])].filter((t) => t && t.id && t.x != null && t.z != null);

/** The questions, one detail each. Water is asked only when the words or the world have water; the weapon only when the hero holds one. */
export function questions(bp: AnyBp, words: string): Question[] {
  const q: Question[] = [{ id: "words", ask: `Does the START view read at once as "${words.slice(0, 140)}" (the kind of place, its ground, its sky)?` }];
  /* fixer F7: a world on a creature must show the creature: the owner's whale world was a plain grass plateau in a void */
  { const beast = /(?:back of|on|upon|riding)\s+(?:(?:a|an|the)\s+)?(?:(?:giant|huge|colossal|great|sleeping|flying|swimming|ancient|old|big|enormous|massive|gentle|sky|sea|blue|white)\s+){0,3}(whale|turtle|tortoise|fish|manta|crab|kraken|leviathan|dragon|serpent|bird)\b/i.exec(words)?.[1]; if (beast) q.push({ id: "subject", ask: `Seen from ABOVE and from the START, does the land read as the ${beast} itself: a long curved back with its head and tail ends visible, its fins${/whale|turtle|fish|manta|crab|kraken|leviathan/i.test(beast) ? ", open sea round it" : ""}${/whale/i.test(beast) ? ", a blowhole or spout" : ""}? A plain plateau or island is a no.` }); }
  if (WATER_WORDS.test(words) || bp.water?.kind && bp.water.kind !== "none") q.push({ id: "water", ask: "Is water (the river, lake or sea the words ask for) visible in the START view?" });
  q.push(
    { id: "culture", ask: "Do the buildings look like they belong to this place and its era and culture (no pagoda in a desert town, no cottage on the moon)?" },
    { id: "floating", ask: "Is anything floating in the air or hanging off an edge with nothing under it (a building, a bridge, a plank run, a plant)?" },
    { id: "flat", ask: "Is any model flat like a card or a facade (a house with no depth, a plant made of crossed pictures)?" },
    { id: "scale", ask: "Does anything look out of scale against the hero (a stall or crate taller than a house, a tree the size of a tower at the start)?" },
    { id: "purpose", ask: "Is there anything that stands for no reason (a ladder or bridge leading nowhere, a ring on bare ground, a lone object in a field)?" },
    { id: "composition", ask: "Is the START view composed: a landmark or the main place on the axis ahead, the ground not filling the picture, no wall or tree blocking it?" },
  );
  if (bp.hero?.weapon || bp.hero?.weapons?.length || /sword|axe|spear|staff|blade|hammer|bow/i.test(JSON.stringify(bp.hero ?? {}))) q.push({ id: "weapon", ask: "In the HERO view, is the weapon held by its handle, the blade or head pointing away from the hand?" });
  return q;
}

/** Where a thing is from the start, in words the critic can match to a picture: "ahead-left 34 m". */
function bearing(bp: AnyBp, t: AnyBp): string {
  const sp = bp.spawn ?? { x: 0, z: 0, yaw: 0 }, dx = t.x - sp.x, dz = t.z - sp.z, d = Math.hypot(dx, dz), yaw = +(sp.yaw ?? 0);
  let a = Math.atan2(dx, dz) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const deg = (a * 180) / Math.PI;
  const side = Math.abs(deg) < 25 ? "ahead" : Math.abs(deg) > 150 ? "behind" : deg > 0 ? (Math.abs(deg) < 80 ? "ahead-right" : "right") : (Math.abs(deg) < 80 ? "ahead-left" : "left");
  return `${side} ${Math.round(d)} m`;
}

export const CRITIC_TOOL = { name: "critique", description: "Answer every numbered question about the pictures, then list the fixes the engine should make.", input_schema: { type: "object", required: ["answers", "fixes"], properties: {
  answers: { type: "array", items: { type: "object", required: ["q", "verdict", "note"], properties: { q: { type: "string", description: "the question's id" }, verdict: { type: "string", enum: ["yes", "no", "unsure"] }, thing: { type: "string", description: "the id of the thing at fault, from the list, when there is one" }, note: { type: "string", description: "one short concrete sentence of what you see" } } } },
  fixes: { type: "array", maxItems: 8, items: { type: "object", required: ["kind", "reason"], properties: { kind: { type: "string", enum: ["remove", "resize", "massing", "face", "replan"], description: "remove: take a thing out; resize: bring a thing to a height in metres; massing: stand a flat or wrong-culture building as a plain block in its colours; face: turn the start camera toward a thing or place id; replan: plan the land once more (only when the place itself is wrong)" }, target: { type: "string", description: "the id of the thing (remove, resize, massing)" }, size: { type: "number", description: "resize: the height in metres" }, toward: { type: "string", description: "face: the id or name of the thing or place to look at" }, reason: { type: "string" } } } },
} } } as const;

/** The prompt: the words, the game plan, what each picture is, the things by id with where they stand from the start, the questions. */
export function criticPrompt(bp: AnyBp, words: string, images: CriticImage[]): { system: string; user: string; asked: Question[] } {
  const asked = questions(bp, words), sp = bp.spawn ?? { x: 0, z: 0 };
  const list = things(bp).sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z)).slice(0, 40).map((t) => `${t.id}: ${textOf(t).slice(0, 60)} (${bearing(bp, t)}${t.size != null ? `, ${(+t.size).toFixed(1)} m` : t.h != null ? `, ${(+t.h).toFixed(1)} m` : ""})`);
  const places = (bp.named ?? []).slice(0, 10).map((n: AnyBp) => `${n.name} (${n.kind}, ${bearing(bp, n)})`);
  const game = bp.game ? `The game: ${bp.game.goal ?? bp.game.title ?? ""}`.slice(0, 200) : bp.play?.goal ? `The game: ${String(bp.play.goal).slice(0, 200)}` : "";
  const system = "You are the art director of Promis, judging a freshly built 3D game world from a few small pictures before the creator sees it. Be strict and concrete: judge only what is visible; answer each question about the ONE detail it asks; when the answer is no, name the thing at fault by its id from the list. Then list only fixes that clearly make the first sight better. Never ask to remove the hero, the main landmark or a building the words name. Use replan only when the place itself is plainly wrong for the words.";
  const user = [`The creator wrote: "${words.slice(0, 600)}"`, game, /* CORE */ Array.isArray((bp as { gdd?: { lines?: string[] } }).gdd?.lines) ? `The game design document this world was built from (judge against it):\n${((bp as { gdd?: { lines?: string[] } }).gdd!.lines as string[]).join("\n").slice(0, 2000)}` : "", `The pictures, in order: ${images.map((i, k) => `${k + 1}. ${PICTURE_NAMES[i.name] ?? i.name}`).join("; ")}.`,
    `Things in the world (id: what, where from the start):\n${list.join("\n") || "none"}`, places.length ? `Named places: ${places.join("; ")}.` : "",
    `Questions:\n${asked.map((q) => `${q.id}: ${q.ask}`).join("\n")}`].filter(Boolean).join("\n\n");
  return { system, user, asked };
}
const PICTURE_NAMES: Record<string, string> = { start: "the start view, as the player first sees it", place: "the main place at three quarters", top: "the world from above", hero: "the hero close up, from the front", reference: "a room", room2: "a second room" };

const Raw = z.object({ answers: z.array(z.object({ q: z.string(), verdict: z.enum(["yes", "no", "unsure"]), thing: z.string().optional(), note: z.string().default("") })).default([]),
  fixes: z.array(z.object({ kind: z.enum(["remove", "resize", "massing", "face", "replan"]), target: z.string().optional(), size: z.number().optional(), toward: z.string().optional(), reason: z.string().default("") })).default([]) });

/* a "no" means a fault for every question except floating, flat, scale and purpose, where "yes" is the fault */
const FAULT_WHEN_YES = new Set(["floating", "flat", "scale", "purpose"]);
export const isFault = (a: Answer) => a.verdict !== "unsure" && (FAULT_WHEN_YES.has(a.q) ? a.verdict === "yes" : a.verdict === "no");

/** Reads the model's answer: unknown questions and ids are dropped, sizes kept inside the thing's band, the hero and the landmark the words name are never removed. */
export function readCritique(raw: unknown, bp: AnyBp, asked: Question[], round = 1, words = ""): Critique {
  const r = Raw.safeParse(raw); if (!r.success) return { answers: [], fixes: [], score: 1, left: ["the critic's answer could not be read"] };
  const ids = new Set(asked.map((q) => q.id)), byId = new Map(things(bp).map((t) => [t.id, t]));
  const answers: Answer[] = r.data.answers.filter((a) => ids.has(a.q)).map((a) => ({ q: a.q, verdict: a.verdict, ...(a.thing && byId.has(a.thing) ? { thing: a.thing } : {}), note: a.note.slice(0, 200) }));
  const judged = answers.filter((a) => a.verdict !== "unsure"), faults = answers.filter(isFault);
  const score = judged.length ? +((judged.length - faults.length) / judged.length).toFixed(2) : 1, wordsWrong = faults.some((a) => a.q === "words" || a.q === "subject");
  const fixes: Fix[] = [], seen = new Set<string>();
  for (const f of r.data.fixes) {
    if (fixes.length >= 8) break; const reason = f.reason.slice(0, 160);
    if (f.kind === "replan") { if (round === 1 && wordsWrong && !fixes.some((x) => x.kind === "replan")) fixes.push({ kind: "replan", reason }); continue; }
    if (f.kind === "face") { const to = placeOf(bp, f.toward); if (to && !fixes.some((x) => x.kind === "face")) fixes.push({ kind: "face", toward: to.name, yaw: to.yaw, reason }); continue; }
    const t = f.target ? byId.get(f.target) : undefined; if (!t || seen.has(`${f.kind}:${t.id}`)) continue;
    if (f.kind === "remove" && protectedThing(t, words)) continue;
    if (f.kind === "resize") { if (!(f.size && f.size > 0)) continue; const b = bandOf(t); const size = b ? Math.min(b[1], Math.max(b[0], f.size)) : Math.min(60, Math.max(0.3, f.size)); fixes.push({ kind: "resize", target: t.id, size: +size.toFixed(2), reason }); seen.add(`${f.kind}:${t.id}`); continue; }
    if (f.kind === "massing" && !/house|hut|hall|home|shop|inn|temple|shrine|pagoda|chapel|church|tower|barn|mill|cottage|keep|station|building|tent|store|workshop|granary|caravanserai|lodge|cabin/i.test(textOf(t))) continue;
    fixes.push({ kind: f.kind, target: t.id, reason }); seen.add(`${f.kind}:${t.id}`);
  }
  /* fixer F7: when the start does not read as the words (or a world on a creature shows no creature) on the first round, the land is planned again even if the answer asked for no replan: the whale world was revealed as a plain plateau with a notice saying so */
  if (round === 1 && wordsWrong && !fixes.some((x) => x.kind === "replan")) fixes.push({ kind: "replan", reason: faults.find((a) => a.q === "subject" || a.q === "words")?.note || "the start does not read as the words" });
  const fixedQ = new Set(fixes.map((x) => x.target).filter(Boolean)), left = faults.filter((a) => !(a.thing && fixedQ.has(a.thing)) && !(a.q === "composition" && fixes.some((x) => x.kind === "face")) && !((a.q === "words" || a.q === "subject") && fixes.some((x) => x.kind === "replan"))).map((a) => a.note || a.q).slice(0, 4);
  return { answers, fixes, score, left };
}
/* the hero is never removed; nor the landmark the words name, nor a building the words name */
function protectedThing(t: AnyBp, words: string): boolean { if (t.id === "hero" || t.kind === "hero" || t.kind === "signature") return true; const name = String(t.name ?? "").toLowerCase().replace(/^the /, ""); return name.length > 3 && words.toLowerCase().includes(name); }
/** A thing or named place to face, as the yaw from the start (forward is (sin yaw, cos yaw), as the engine's camera and spawn use it). */
function placeOf(bp: AnyBp, ref?: string): { name: string; yaw: number } | null {
  if (!ref) return null; const sp = bp.spawn ?? { x: 0, z: 0 }, r = ref.toLowerCase();
  const t = things(bp).find((q) => q.id === ref) ?? (bp.named ?? []).find((n: AnyBp) => String(n.name).toLowerCase() === r) ?? things(bp).find((q) => String(q.name ?? q.note ?? "").toLowerCase() === r);
  if (!t || Math.hypot(t.x - sp.x, t.z - sp.z) < 3) return null; return { name: String(t.name ?? t.id), yaw: +Math.atan2(t.x - sp.x, t.z - sp.z).toFixed(4) };
}

/** Applies the fixes to a copy of the blueprint (the server's half; the engine applies the same live). Replan is left to the caller. */
export function applyCritique(bp0: AnyBp, fixes: Fix[]): { bp: AnyBp; applied: Fix[] } {
  const bp: AnyBp = JSON.parse(JSON.stringify(bp0)), applied: Fix[] = [];
  for (const f of fixes) {
    if (f.kind === "remove" && f.target) { let hit = false; for (const k of ["structures", "props", "landmarks"]) if (Array.isArray(bp[k]) && bp[k].some((q: AnyBp) => q.id === f.target)) { bp[k] = bp[k].filter((q: AnyBp) => q.id !== f.target); hit = true; } if (hit) applied.push(f); }
    else if (f.kind === "resize" && f.target && f.size) { const t = things(bp).find((q) => q.id === f.target); if (t) { if (t.size != null || t.h == null) t.size = f.size; else t.h = f.size; applied.push(f); } }
    else if (f.kind === "massing" && f.target) { if (things(bp).some((q) => q.id === f.target)) { bp.quality = { ...(bp.quality ?? {}), massing: [...new Set([...(bp.quality?.massing ?? []), f.target])] }; applied.push(f); } }
    else if (f.kind === "face" && f.yaw != null) { bp.spawn = { ...(bp.spawn ?? {}), yaw: f.yaw }; applied.push(f); }
  }
  return { bp, applied };
}

/** The money: about four small pictures (512 px wide, roughly 200 to 350 tokens each), the prompt and the answer, at most two rounds. */
export const CRITIC_USD_ROUND = 0.02, CRITIC_USD_WORLD = 0.04;
export const criticNotice = (c: Critique, fixed: number) => (c.left.length ? `Looked over before you saw it${fixed ? ` (${fixed} fixed)` : ""}, still not right: ${c.left.slice(0, 2).join("; ")}${c.left.length > 2 ? ` and ${c.left.length - 2} more` : ""}.` : "");

export const criticKey = (project: string) => `critic/${project.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
/** The same files with this blueprint (the json file and the copy inlined in the game), as the world assistant writes it. */
export function withBlueprintFiles(files: Record<string, string>, bp: AnyBp): Record<string, string> {
  const json = JSON.stringify(bp), out = { ...files }; if (out[BLUEPRINT_PATH]) out[BLUEPRINT_PATH] = JSON.stringify(bp, null, 1);
  if (out[GAME_PATH] && /const BLUEPRINT = (\{[\s\S]*?\});\n/.test(out[GAME_PATH])) out[GAME_PATH] = out[GAME_PATH].replace(/const BLUEPRINT = (\{[\s\S]*?\});\n/, () => `const BLUEPRINT = ${json};\n`); return out;
}


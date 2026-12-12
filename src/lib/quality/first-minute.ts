/* Front Q, round 1 (29 Nov 2026). The first-minute gate: nothing is shown to the creator as version 1 until the world has passed the checks
   of docs/loop/concept.md part 2 that can be judged before the engine draws it. The checks that need the drawn scene (sizes of made models,
   flat facades, picture cards, swimming, the hero's body, steady frames, living things) run in the engine itself before the loader lifts
   (engine/src/99998q-first-minute.js) and fix what they can there.
   Every check returns pass or fail with the things at fault. The gate then makes the free fixes (remove a thing with no purpose, bring a
   thing to its size, move a foe off the start, keep one game, choose the place's sound) and says in one honest line what is left. */
import { againstWords } from "@/lib/visual/worldscript-plan";
import { purposeFaults } from "@/lib/visual/purpose";
import type { Blueprint } from "@/lib/visual/blueprint";
import type { WorldScript } from "@/lib/visual/worldscript";

type AnyBp = Record<string, any>;
/** Foe camps stand at least this far from the start (a boss further): foes notice the hero at 30 to 40 m. The engine's campOf in 99999b-world-life.js uses the same two numbers. */
export const CAMP_SAFE_M = 44, BOSS_SAFE_M = 60;
export type CheckId = "words" | "view" | "purpose" | "size" | "water" | "walk" | "one-game" | "alive" | "body" | "steady" | "sound";
export type Check = { id: CheckId; pass: boolean; faults: string[]; where: "server" | "engine" };
export type GateResult = { bp: AnyBp; checks: Check[]; fixed: string[]; left: string[]; note: string; ms: number };

/* how tall a thing of each kind is, in metres, against a hero of 1.8 m (a made model is scaled to its thing's size as its height) */
export const SIZE_BANDS: [RegExp, number, number][] = [
  [/\bdoor\b/, 2, 2.6], [/\b(stall|kiosk|booth|stand)\b/, 2, 3.5], [/\b(well|fountain)\b/, 1.2, 4], [/\b(cart|wagon|barrow)\b/, 1, 3],
  [/\b(crate|barrel|sack|basket|pot|jar|urn|chest)\b/, 0.3, 1.4], [/\b(bench|stool|table|chair)\b/, 0.4, 1.2], [/\b(lantern|lamp|torch|brazier)\b/, 0.4, 3.5],
  [/\b(rack|sign|signpost|post|fence|trough)\b/, 0.5, 3], [/\b(ladder)\b/, 1.5, 6], [/\b(goat|sheep|dog|cat|pig|chicken|hen|duck|fox)\b/, 0.3, 1.3],
  [/\b(camel|horse|donkey|mule|cow|ox|deer)\b/, 1.3, 2.6], [/\b(tent|yurt)\b/, 2, 5], [/\b(boat|canoe|raft)\b/, 0.6, 3],
];
const textOf = (t: AnyBp) => `${t.kind ?? ""} ${t.family ?? ""} ${t.note ?? ""} ${t.kit ?? ""} ${t.name ?? ""} ${t.id ?? ""}`.toLowerCase().replace(/[-_]/g, " ");
/* a building is never held to the size of a small thing its name mentions: "the well house", "the goat pen house", "the lookout post" */
const BUILDING = /\b(house|home|hut|hall|shop|tower|post|pen|stable|barn|mill|workshop|store|inn|tavern|temple|shrine|lodge|cabin|keep|station|office|block|caravanserai|granary|church|chapel|manor|fort|castle)\b/;
export const bandOf = (t: AnyBp): [number, number] | null => { const w = textOf(t); if (t.kind === "house" || t.kind === "building" || BUILDING.test(w.replace(/\b(well|stall|cart|boat|goat|sheep|camel|horse|crate|barrel|lantern|ladder)\b/g, "").replace(/\s+/g, " ")) && !/\b(stall|ladder)\b/.test(String(t.family ?? "") + " " + String(t.kit ?? ""))) return null; for (const [re, lo, hi] of SIZE_BANDS) if (re.test(w)) return [lo, hi]; return null; };
const things = (bp: AnyBp): AnyBp[] => [...(bp.structures ?? []), ...(bp.props ?? []), ...(bp.landmarks ?? [])];
const dist = (a: AnyBp, b: AnyBp) => Math.hypot(a.x - b.x, a.z - b.z);
const scriptOf = (bp: AnyBp) => bp.terrain?.format?.script ?? null;

/* the river or lake nearest a point, as a distance to its water's edge (negative inside) */
function toWater(bp: AnyBp, x: number, z: number): number {
  const W = bp.water; if (!W) return Infinity; const r = W.r ?? 6;
  if (Array.isArray(W.points) && W.points.length > 1) { let best = Infinity; for (let i = 0; i < W.points.length - 1; i++) { const [ax, az] = W.points[i], [bx, bz] = W.points[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); best = Math.min(best, Math.hypot(x - (ax + k * dx), z - (az + k * dz))); } return best - r; }
  return Math.hypot(x - W.x, z - W.z) - r;
}

/** The checks that can be judged on the blueprint, before the engine draws it. */
export function serverChecks(bp: AnyBp, words: string): Check[] {
  const out: Check[] = [], push = (id: CheckId, faults: string[]) => out.push({ id, pass: faults.length === 0, faults, where: "server" });
  const s = scriptOf(bp); push("words", s ? againstWords(s, words) : []);
  /* purpose: ONE rule, fixer F4's purpose module (closer C2): ladders, bridges, squares, kit props on the wrong kind */
  const P: string[] = purposeFaults(bp as Blueprint, s as WorldScript | null, undefined, { toWater: (x, z) => toWater(bp, x, z) }).map((f) => `${f.id}: ${f.why}`);
  push("purpose", P);
  const S: string[] = []; for (const t of things(bp)) { const b = bandOf(t); if (!b || /\b(landmark)\b/.test(String(t.kind)) && !/ladder|stall|well|fountain/.test(textOf(t))) continue; const h = t.size ?? t.h ?? null; if (h != null && (h > b[1] * 1.15 || h < b[0] * 0.6)) S.push(`${t.id}: ${(+h).toFixed(1)} m for a ${b[0]} to ${b[1]} m thing`); }
  push("size", S);
  /* one game: one goal source on the first screen */
  const life = bp.life ?? {}, src: string[] = []; if ((life.quests ?? []).length) src.push("the quest"); if (life.rules?.script) src.push(`the rules game${life.rules.script.title ? ` "${life.rules.script.title}"` : ""}`); if (bp.play && !bp.play.shaped && !(life.quests ?? []).length && life.rules?.script) src.push("the first play");
  push("one-game", src.length > 1 ? [`${src.length} games at once: ${src.join(", ")}`] : []);
  /* alive at the start: no foe camp within 20 m of the start, nothing set to harm the hero there */
  const sp = bp.spawn ?? { x: 0, z: 0 }, A: string[] = []; for (const f of life.foes ?? []) if (f.x != null && dist(f, sp) < 20 + (f.r ?? 0)) A.push(`${f.id}: foes ${dist(f, sp).toFixed(0)} m from the start`);
  for (const z of life.zones ?? []) if (/harm|hurt|damage|lava|poison|fire/.test(`${z.kind ?? ""} ${z.effect ?? ""}`) && z.x != null && dist(z, sp) < (z.r ?? 4) + 3) A.push(`${z.id ?? "a zone"}: harms the hero at the start`);
  push("alive", A);
  /* sound: the place's own ambience is chosen (a river, wind in a canyon, the sea, a crowd, a cave, birds) */
  const want = ambienceFor(bp, words); push("sound", bp.ambience === want ? [] : [`the sound is ${bp.ambience ?? "the plain day"} where ${want} fits`]);
  return out;
}

/** The place's own sound, from its words and its features. */
export function ambienceFor(bp: AnyBp, words: string): string {
  const w = String(words || "").toLowerCase(), s = scriptOf(bp), waterKind = bp.water?.kind ?? s?.water?.[0]?.kind ?? "";
  if (/\b(station|spaceship|starship|orbit|space)\b/.test(w)) return "hum";
  if (bp.mode === "interior" || /\b(cave|cavern|mine|dungeon|underground|grotto)\b/.test(w)) return "cave";
  if (/\b(sea|ocean|harbou?r|beach|coast|island|pirate|port|bay|cove)\b/.test(w) || waterKind === "sea") return "sea";
  if (/\b(river|stream|creek|waterfall)\b/.test(w) || waterKind === "river") return "river";
  if (/\b(market|bazaar|city|town|street|plaza)\b/.test(w)) return "crowd";
  if (/\b(canyon|desert|dunes?|mesa|mountain|peak|tundra|steppe|wasteland)\b/.test(w)) return "wind";
  if (/\b(forest|jungle|woods?|grove|garden|meadow|tree)\b/.test(w)) return "birds";
  return "day";
}

/** The gate: the checks, the free fixes, the checks again, one line of what is left. Pure: the blueprint given is not changed. */
export function firstMinuteGate(bp0: AnyBp, words: string): GateResult {
  const t0 = Date.now(), bp: AnyBp = JSON.parse(JSON.stringify(bp0)), fixed: string[] = [];
  const before = serverChecks(bp, words), by = (id: CheckId) => before.find((c) => c.id === id)!;
  /* purpose: what has none is taken out */
  for (const f of by("purpose").faults) { const id = f.split(":")[0]; for (const k of ["structures", "props", "landmarks"]) if (Array.isArray(bp[k]) && bp[k].some((q: AnyBp) => q.id === id)) { bp[k] = bp[k].filter((q: AnyBp) => q.id !== id); fixed.push(`took out ${f.split(": ")[1]} (${id})`); } }
  /* size: brought into its kind's band, keeping its proportions (the size is the one number a thing is scaled by) */
  for (const t of things(bp)) { const b = bandOf(t); if (!b || /\b(landmark)\b/.test(String(t.kind)) && !/ladder|stall|well|fountain/.test(textOf(t))) continue; const k = t.size != null ? "size" : t.h != null ? "h" : null; if (!k) continue; const h = +t[k]; if (h > b[1] * 1.15) { t[k] = b[1]; fixed.push(`${t.id} from ${h.toFixed(1)} m to ${b[1]} m`); } else if (h < b[0] * 0.6) { t[k] = b[0]; fixed.push(`${t.id} from ${h.toFixed(1)} m to ${b[0]} m`); } }
  /* one game: the quest the life tells is the game; a rules game laid over it waits for the chat */
  if (!by("one-game").pass && bp.life) { if ((bp.life.quests ?? []).length && bp.life.rules?.script) { const title = bp.life.rules.script.title; bp.life.rules = { ...bp.life.rules }; delete bp.life.rules.script; if (bp.play) bp.play.shaped = true; fixed.push(`kept the quest as the one game${title ? ` (the second game "${title}" was set aside)` : ""}`); } }
  /* alive: a foe camp is moved off the start, past the distance at which foes notice the hero (the same 44 m and 60 m as the engine's campOf) */
  const sp = bp.spawn ?? { x: 0, z: 0 }; for (const f of bp.life?.foes ?? []) { if (f.x == null) continue; const d = dist(f, sp); const safe = (/boss/i.test(String(f.kind ?? "")) ? BOSS_SAFE_M : CAMP_SAFE_M) + (f.r ?? 0); if (d < safe) { const a = d > 0.1 ? Math.atan2(f.z - sp.z, f.x - sp.x) : 0, to = safe; f.x = +(sp.x + Math.cos(a) * to).toFixed(2); f.z = +(sp.z + Math.sin(a) * to).toFixed(2); fixed.push(`moved ${f.name ?? f.id} to ${to.toFixed(0)} m from the start`); } }
  if (bp.life?.zones) bp.life.zones = bp.life.zones.filter((z: AnyBp) => !(/harm|hurt|damage|lava|poison|fire/.test(`${z.kind ?? ""} ${z.effect ?? ""}`) && z.x != null && dist(z, sp) < (z.r ?? 4) + 3));
  /* sound */
  const amb = ambienceFor(bp, words); if (bp.ambience !== amb) { bp.ambience = amb; fixed.push(`the sound of the place: ${amb}`); }
  const after = serverChecks(bp, words), left = after.filter((c) => !c.pass).flatMap((c) => c.faults);
  const note = left.length ? `Still not right before the models: ${left.slice(0, 3).join("; ")}${left.length > 3 ? ` and ${left.length - 3} more` : ""}.` : "";
  return { bp, checks: after, fixed, left, note, ms: Date.now() - t0 };
}

/**
 * One game per world, written first (front G2b, 29 Nov 2026).
 *
 * Before this, a first world had three game writers that never saw each other: the quest of designPlay's first play (gather N, beat M),
 * the life the world assistant wrote from the words in a second model call (often a quest of its own: "The Dying River, talk to Elder Odra,
 * gather 8 water beads"), and the first shape laid by the rules on top (a caravan game with a clock). The owner's canyon showed two panels.
 *
 * Now one plan is written from the creator's sentence (and the vision) BEFORE the land: the kind of game, one goal line, its stages, the things
 * and people it needs (each with a size class and the named place it belongs to), the foes by place, one twist, the ending's visible change and
 * the one HUD panel it shows. Its places go to the land planner as required named places (`needs`), so the land provides "the bazaar" or
 * "the reactor" instead of the game dropping things on a ring round the start. The game laid, the people and their lines all read this plan;
 * nothing writes a second game. By rules only: no model call.
 */
import { shapeOf, nounsOf, type Shape } from "./shapes";
import { flavourOf, shapeByPlace, twistFor, type Twist, type FoeForm } from "./play-flavour";
import { composeRules, isWild } from "./rule-parts";
import { modeFromWords, modeGame } from "./modes";
import type { FirstPlay } from "./firstplay";

/** How big a thing of the game is against the hero (1.8 m): the engine and the made model are scaled into this band, never past it. */
export type SizeClass = "pickup" | "hand" | "knee" | "person" | "stall" | "cart" | "building" | "landmark";
export const SIZE_M: Record<SizeClass, { min: number; max: number; at: number }> = {
  pickup: { min: 0.3, max: 0.8, at: 0.6 }, hand: { min: 0.2, max: 0.6, at: 0.4 }, knee: { min: 0.4, max: 0.8, at: 0.6 }, person: { min: 1.5, max: 2.2, at: 1.8 },
  stall: { min: 2.0, max: 3.2, at: 2.4 }, cart: { min: 1.4, max: 2.6, at: 2.0 }, building: { min: 4, max: 14, at: 6 }, landmark: { min: 3, max: 14, at: 7 } };
/** A height inside its class's band. */
export const sized = (c: SizeClass, h?: number) => { const b = SIZE_M[c]; return Number.isFinite(h) ? Math.max(b.min, Math.min(b.max, h as number)) : b.at; };

/** A place the game needs the land to have. `hint` holds the words a land's own named place may carry to count as this one. */
export interface PlaceNeed { name: string; kind: "civic" | "water" | "height" | "wild"; hint: string[] }
export interface PlanThing { name: string; role: "gather" | "carry" | "machine" | "prize" | "marker" | "stall" | "cart" | "captive" | "altar"; size: SizeClass; height: number; at: string }
export interface PlanPerson { name: string; role: string; at: string; gives: boolean; lines: string[];
  /** front L1: what they want, the line they greet with by their role, the places they go in turn through the day, and (for the one who gives the game) their lines at each stage of the goal and when it is done */
  want?: string; greet?: string; routine?: string[]; stages?: string[][]; done?: string }
/** The world's voice bound to the plan (front L1): the hook is the plan's goal told in the world's words; rumours and signs only at places the plan holds. */
export interface PlanVoice { by: "model" | "rules"; hook: string; rumours: { line: string; at: string }[]; signs: { text: string; at: string }[] }
export interface PlanFoe { name: string; form: FoeForm; count: number; at: string; boss: boolean }
export interface GamePlan {
  v: 1; by: "rules";
  /** a ready shape (12) or a game composed from parts (rule-parts) */
  kind: "shape" | "composed"; shape?: Shape; parts?: string[]; twist: Twist | "none";
  /** how it is played, when the words say (first person, from above, driving...); null is third person on foot */
  mode: string | null; calm: boolean;
  title: string; goal: string; stages: { text: string; at: string }[];
  things: PlanThing[]; people: PlanPerson[]; foes: PlanFoe[];
  ending: string; hud: "objective";
  needs: PlaceNeed[];
  voice?: PlanVoice;
  /** after the land: each need's name to the land's own named place that holds it */
  bound?: Record<string, string>;
}

/* the kind of place a sentence describes, for the names of what the game needs there */
type Names = { market: string; gate: string; camp: string; lair: string; machine: string; lookout: string; vault: string; dock: string; shrine: string; kitchen: string; smithy: string; ruin: string; people: string[] };
const CULTURE: [RegExp, Names][] = [
  [/desert|dune|oasis|canyon|caravan|sand|mesa|öken|kanjon|karavan/, { market: "the bazaar", gate: "the canyon gate", camp: "the raiders' camp", lair: "the dry cave", machine: "the old water pump", lookout: "the high ledge", vault: "the strongroom", dock: "the river landing", shrine: "the domed shrine", kitchen: "the caravanserai", smithy: "the smithy", ruin: "the buried ruin", people: ["Zahir", "Mother Asel", "Idris", "Nour"] }],
  [/space|station|orbit|starship|moon|mars|alien|rymd|måne/, { market: "the trade deck", gate: "the airlock", camp: "the boarders' nest", lair: "the dark sector", machine: "the reactor", lookout: "the observation deck", vault: "the secure hold", dock: "the docking bay", shrine: "the memorial", kitchen: "the mess hall", smithy: "the workshop", ruin: "the derelict wing", people: ["Unit Vesper", "Dr Okoro", "Kestrel", "Ensign Mala"] }],
  [/pirate|ship|harbou?r|cove|sea\b|island|pirat|hamn|skepp/, { market: "the fish market", gate: "the sea gate", camp: "the smugglers' camp", lair: "the sea cave", machine: "the old crane", lookout: "the lighthouse", vault: "the captain's vault", dock: "the quay", shrine: "the sailors' shrine", kitchen: "the tavern", smithy: "the ropewalk", ruin: "the wreck", people: ["Old Marrow", "Captain Thessaly", "Finch", "Brine"] }],
  [/samurai|ninja|shogun|temple|shrine|dojo|cherry|tempel/, { market: "the market street", gate: "the castle gate", camp: "the bandits' camp", lair: "the hidden cave", machine: "the water mill", lookout: "the watchtower", vault: "the treasury", dock: "the river landing", shrine: "the shrine", kitchen: "the tea house", smithy: "the forge", ruin: "the old pagoda", people: ["Haruko", "Master Jin", "Sora", "Kenta"] }],
  [/neon|cyber|city|street|metro|highway|stad/, { market: "the night market", gate: "the checkpoint", camp: "the gang hideout", lair: "the tunnels", machine: "the power relay", lookout: "the rooftop", vault: "the data vault", dock: "the freight dock", shrine: "the old chapel", kitchen: "the noodle bar", smithy: "the chop shop", ruin: "the dead block", people: ["Vex", "Doc Ilsa", "Kiro", "Marlowe"] }],
  [/candy|sweets?\b|sugar|gingerbread|lollipop|chocolate|\bcakes?\b|cupcake|marshmallow|frosting|godis|socker|pepparkak/, { market: "the sweet market", gate: "the candy cane gate", camp: "the sour camp", lair: "the licorice cave", machine: "the chocolate fountain", lookout: "the lollipop tower", vault: "the sugar vault", dock: "the syrup pier", shrine: "the cake hall", kitchen: "the bakery", smithy: "the toffee works", ruin: "the melted tower", people: ["Taffy", "Old Marzipan", "Pip Gumdrop", "Nougat"] }],
  [/snow|ice|frost(?!ing)|winter|frozen|viking|fjord|snö|is\b|vinter/, { market: "the market square", gate: "the town gate", camp: "the raiders' camp", lair: "the ice cave", machine: "the frozen mill", lookout: "the watch hill", vault: "the jarl's hoard", dock: "the ice pier", shrine: "the rune stones", kitchen: "the mead hall", smithy: "the smithy", ruin: "the old barrow", people: ["Sigrun", "Old Hakon", "Liv", "Torvald"] }],
];
const COMMON: Names = { market: "the market square", gate: "the town gate", camp: "the bandits' camp", lair: "the old den", machine: "the old mill", lookout: "the lookout", vault: "the vault", dock: "the pier", shrine: "the shrine", kitchen: "the inn", smithy: "the smithy", ruin: "the old ruin", people: ["Aldith", "Brother Osric", "Marta", "Wynn"] };
const namesFor = (t: string): Names => CULTURE.find(([re]) => re.test(t))?.[1] ?? COMMON;

/* the words a land's place may carry to count as a need of this kind */
const HINTS: Record<string, string[]> = {
  market: ["market", "bazaar", "square", "plaza", "torg", "stall", "trade"], gate: ["gate", "airlock", "checkpoint", "port", "entrance", "wall"], camp: ["camp", "hideout", "nest", "den", "lair", "cave"],
  lair: ["cave", "den", "lair", "tunnel", "sector", "pit"], machine: ["pump", "mill", "reactor", "engine", "relay", "crane", "generator", "machine", "forge", "works"], lookout: ["lookout", "ledge", "tower", "peak", "hill", "roof", "deck", "lighthouse"],
  vault: ["vault", "hold", "treasury", "strongroom", "hoard", "bank"], dock: ["pier", "dock", "quay", "landing", "harbour", "harbor", "bay", "jetty", "wharf"], shrine: ["shrine", "temple", "altar", "chapel", "stones", "memorial"],
  kitchen: ["inn", "tavern", "kitchen", "hall", "caravanserai", "tea house", "bar", "mess"], smithy: ["smithy", "forge", "workshop", "shop", "ropewalk"], ruin: ["ruin", "wreck", "barrow", "pagoda", "derelict", "block"],
};
const KIND: Record<string, PlaceNeed["kind"]> = { market: "civic", gate: "civic", camp: "wild", lair: "wild", machine: "civic", lookout: "height", vault: "civic", dock: "water", shrine: "civic", kitchen: "civic", smithy: "civic", ruin: "wild" };
/* nouns a sentence may name for a place of its own ("repair the broken reactor", "light the lighthouse"): the need is then called by the sentence's word */
const OWN: [RegExp, keyof typeof HINTS][] = [[/\b(market|bazaar|square|plaza|torg)\b/, "market"], [/\b(gate|airlock)\b/, "gate"], [/\b(reactor|pump|mill|windmill|engine|generator|forge|crane)\b/, "machine"], [/\b(lighthouse|tower|lookout|peak|summit)\b/, "lookout"], [/\b(vault|treasury|bank|hoard)\b/, "vault"], [/\b(pier|dock|quay|harbou?r|jetty)\b/, "dock"], [/\b(temple|shrine|altar|chapel)\b/, "shrine"], [/\b(inn|tavern|kitchen|caravanserai)\b/, "kitchen"], [/\b(cave|den|lair)\b/, "lair"], [/\b(ruins?|wreck)\b/, "ruin"]];

/* which places each ready shape is played at */
const SHAPE_NEEDS: Record<Shape, (keyof typeof HINTS)[]> = {
  delivery: ["market"], escort: ["market", "gate"], rescue: ["camp"], hunt: ["lair"], repair: ["machine"], beacons: ["lookout"], race: [],
  heist: ["vault"], defend: ["gate"], explore: ["lookout", "ruin"], trade: ["market", "dock"], ritual: ["shrine"] };
/* which places a composed game's parts are played at (the same words rule-parts looks for in a place's name) */
const PART_NEEDS: [RegExp, keyof typeof HINTS][] = [[/cook|bake|stew|feast|recipe|laga mat|baka/, "kitchen"], [/forge|smith|craft|anvil|smid/, "smithy"], [/\bsell|\bbuy|trade|shop|merchant|market|köp|sälj|handla/, "market"], [/fish|pier|boat|fiska/, "dock"], [/steal|heist|rob|guard|stjäl|kupp/, "vault"], [/shrine|ritual|altar|spell|offer/, "shrine"], [/herd|sheep|pen|får|fåll/, "market"], [/defend|hold|siege|försvara/, "gate"]];

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const sing = (s: string) => s.replace(/(?<=[a-z]{3})s$/, "");

/** The one game of a new world, from its words, before the land exists. `play` is designPlay's answer (names of the thing, the foe, the weapon), when there is one. */
export function planGame(words: string, o: { vision?: VisionLike | null; play?: FirstPlay | null } = {}): GamePlan {
  const t = ` ${String(words || "").toLowerCase().replace(/\s+/g, " ").slice(0, 600)} `, N = namesFor(t), f = flavourOf(words);
  const mode = modeFromWords(words), mg = modeGame(words), calm = !!mode && (mode.hero === "vehicle" || mode.hero === "none");
  const W = { spawn: { x: 0, z: 0 }, size: 300, calm };
  const wild = isWild(words, W);
  /* the need names: a place the sentence itself names is called by its own word, the rest by the place's culture */
  const own = new Map<string, string>(); for (const [re, k] of OWN) { const m = re.exec(t); if (m && !own.has(k)) own.set(k, `the ${m[1]}`); }
  const need = (k: keyof typeof HINTS): PlaceNeed => { const name = own.get(k) ?? (N as unknown as Record<string, string>)[k] ?? `the ${k}`; return { name, kind: KIND[k] ?? "civic", hint: [...new Set([...name.replace(/^the /, "").split(/[\s']+/).filter((w) => w.length > 2), ...HINTS[k]])] }; };
  let kind: GamePlan["kind"], shape: Shape | undefined, parts: string[] | undefined, keys: (keyof typeof HINTS)[], goal: string, title: string;
  if (wild && !mg.only) { kind = "composed"; const c = composeRules(words, W); parts = c?.parts ?? []; keys = [...new Set(PART_NEEDS.filter(([re]) => re.test(t)).map(([, k]) => k))].slice(0, 3); goal = c?.script.rules[0]?.do.find((a) => a.a === "objective")?.text as string ?? "Do what this place asks"; title = c?.script.title ?? "A game of its own"; }
  else { kind = "shape"; shape = (mg.only ? (mg.only.includes(shapeOf(words) as never) ? shapeOf(words) : mg.only[0]) : shapeOf(words) ?? shapeByPlace(words, f, 0)) as Shape; keys = SHAPE_NEEDS[shape] ?? []; goal = ""; title = ""; }
  const needs = keys.map(need);
  /* the vision's own places, when it named some the game can be played at, come before the culture's stock */
  for (const p of o.vision?.places ?? []) { const nm = String(p?.name || "").toLowerCase(); for (const n of needs) if (!own.has(n.name) && n.hint.some((h) => nm.includes(h))) { n.name = String(p.name).slice(0, 40).replace(/^(?!the )/i, "the "); n.hint = [...new Set([...n.hint, ...nm.split(/[\s']+/).filter((w) => w.length > 2)])]; } }
  const at = (i: number) => needs[i]?.name ?? needs[0]?.name ?? "the start";
  const twist: Twist | "none" = kind === "shape" && shape ? (calm ? "none" : twistFor(words, shape, 0)) : "none";
  const things: PlanThing[] = [], foes: PlanFoe[] = [], stages: { text: string; at: string }[] = [];
  const fp = o.play ?? null, good = fp?.collect?.name ?? f.goods;
  if (kind === "shape" && shape) {
    const S: Record<Shape, () => void> = {
      delivery: () => { things.push({ name: cap(f.good), role: "carry", size: "knee", height: sized("knee"), at: "the way" }); stages.push({ text: `Gather the ${f.goods}`, at: "the way" }, { text: `Bring them to ${at(0)}`, at: at(0) }); goal = `Bring the ${f.goods} to ${at(0)}`; },
      escort: () => { things.push({ name: cap(f.cart.replace(/^the /, "")), role: "cart", size: "cart", height: sized("cart"), at: at(1) }); stages.push({ text: `Meet ${f.cart} at ${at(1)}`, at: at(1) }, { text: `See it safe to ${at(0)}`, at: at(0) }); goal = `See ${f.cart} safe to ${at(0)}`; foes.push({ name: f.foe, form: f.form, count: 3, at: "the road", boss: false }); },
      rescue: () => { things.push({ name: cap(f.captives), role: "captive", size: "person", height: sized("person"), at: at(0) }); stages.push({ text: `Find ${at(0)}`, at: at(0) }, { text: `Free the ${f.captives}`, at: at(0) }); goal = `Free the ${f.captives} held at ${at(0)}`; foes.push({ name: f.foe, form: f.form, count: 3, at: at(0), boss: false }); },
      hunt: () => { stages.push({ text: `Track the ${f.boss} to ${at(0)}`, at: at(0) }, { text: `Beat the ${f.boss}`, at: at(0) }); goal = `Hunt down the ${f.boss} at ${at(0)}`; foes.push({ name: f.boss, form: f.form, count: 1, at: at(0), boss: true }, { name: f.foe, form: f.form, count: 2, at: at(0), boss: false }); },
      repair: () => { things.push({ name: cap(f.machine), role: "machine", size: "cart", height: sized("cart"), at: at(0) }, { name: "Spare part", role: "gather", size: "hand", height: sized("hand"), at: "round about" }); stages.push({ text: "Find the parts", at: "round about" }, { text: `Mend ${f.machine.replace(/^(?!the )/, "the ")} at ${at(0)}`, at: at(0) }); goal = `Mend the broken ${f.machine.replace(/^the /, "")} at ${at(0)}`; },
      beacons: () => { for (let i = 0; i < 3; i++) things.push({ name: cap(sing(f.light)), role: "marker", size: "person", height: sized("person", 2.2), at: i === 0 ? at(0) : "the heights" }); stages.push({ text: `Light every ${sing(f.light)}`, at: at(0) }); goal = `Light the ${f.light}, the first at ${at(0)}`; },
      race: () => { stages.push({ text: "Race the course", at: "the course" }); goal = "Race the clock round the course"; },
      heist: () => { things.push({ name: cap(f.prize.replace(/^the /, "")), role: "prize", size: "hand", height: sized("hand"), at: at(0) }); stages.push({ text: `Slip into ${at(0)}`, at: at(0) }, { text: `Take ${f.prize} unseen`, at: at(0) }); goal = `Take ${f.prize} from ${at(0)} unseen`; foes.push({ name: f.guard, form: "biped", count: 2, at: at(0), boss: false }); },
      defend: () => { stages.push({ text: `Hold ${at(0)}`, at: at(0) }); goal = `Hold ${at(0)} against the ${f.foes}`; foes.push({ name: f.foe, form: f.form, count: 6, at: "the road", boss: false }); },
      explore: () => { for (const p of [at(0), at(1)]) things.push({ name: "Marker", role: "marker", size: "person", height: sized("person"), at: p }); stages.push({ text: `Reach ${at(0)}`, at: at(0) }, { text: `Find ${at(1)}`, at: at(1) }); goal = `Explore: reach ${at(0)} and find ${at(1)}`; },
      trade: () => { things.push({ name: "Stall", role: "stall", size: "stall", height: sized("stall"), at: at(0) }, { name: cap(f.good), role: "carry", size: "knee", height: sized("knee"), at: at(1) }); stages.push({ text: `Fetch ${f.goods} from ${at(1)}`, at: at(1) }, { text: `Sell them at ${at(0)}`, at: at(0) }); goal = `Trade ${f.goods} from ${at(1)} at ${at(0)}`; },
      ritual: () => { things.push({ name: "Altar", role: "altar", size: "knee", height: sized("knee", 0.9), at: at(0) }); stages.push({ text: `Wake the stones in order`, at: at(0) }); goal = `Finish the rite at ${at(0)}`; },
    };
    S[shape](); title = goal;
    if (!foes.length && !calm) foes.push({ name: f.foe, form: f.form, count: 3, at: needs[0]?.name ?? "round about", boss: false });
  } else { stages.push({ text: goal, at: at(0) }); things.push({ name: cap(String(good)), role: "gather", size: "pickup", height: sized("pickup", fp?.collect?.height), at: at(0) }); }
  if (calm) foes.length = 0;
  /* the people: the one who gives the game stands where it is played, a second at the next place; their lines are the plan's own */
  const giver = N.people[(nounsOf(words).length + t.length) % N.people.length], second = N.people[(t.length + 1) % N.people.length];
  const people: PlanPerson[] = [{ name: giver, role: "the one who asks", at: at(0), gives: true, lines: [`Good that you came. ${goal}.`, stages[1] ? `First: ${stages[0].text.toLowerCase()}.` : "Come back when it is done.", "Come back when it is done."].slice(0, 3) }];
  if (needs[1] && second !== giver) people.push({ name: second, role: "a local", at: needs[1].name, gives: false, lines: [`This is ${needs[1].name}.`, "Mind how you go."] });
  const ending = kind === "shape" ? "The way on opens and the weather clears" : "The way on opens";
  const plan: GamePlan = { v: 1, by: "rules", kind, ...(shape ? { shape } : {}), ...(parts ? { parts } : {}), twist, mode: mode ? `${mode.camera}/${mode.move}/${mode.hero}` : null, calm, title: title.slice(0, 80), goal: goal.slice(0, 140), stages, things, people, foes, ending, hud: "objective", needs };
  return giveVoice(plan, words, o.vision ?? null, N);
}

/* ---- the world's voice (front L1) ---- */
type VoiceIn = { hook?: string; people?: { name: string; role: string; want?: string; place: string; lines: string[]; gives?: boolean }[]; rumours?: { line: string; place: string }[]; signs?: { text: string; place: string }[] };
/** What planGame reads of a vision: its places, its world line and its voice. */
export type VisionLike = { places?: { name: string; what: string }[]; world?: string; logline?: string; voice?: VoiceIn | null; by?: string };
const norm = (x: string) => String(x || "").toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9åäö ]+/g, " ").replace(/\s+/g, " ").trim();
const stop = new Set(["the", "old", "high", "low", "great", "little", "of", "and", "a", "an", "far", "near"]);
const keyWords = (x: string) => norm(x).split(" ").filter((w) => w.length > 2 && !stop.has(w));
const theName = (x: string) => { const t = String(x || "").replace(/\s+/g, " ").trim().slice(0, 40); return /^the\s/i.test(t) || /^[A-ZÅÄÖ]/.test(t) && !/^the$/i.test(t.split(" ")[0]) && t.split(" ").length > 1 ? t : t ? `the ${t}` : t; };
/** Greeting by role, in plain words of the place: a trader calls you over, a guard stops you, an elder blesses you. */
export function greetFor(role: string): string {
  const r = role.toLowerCase();
  if (/trad|sell|merchant|vendor|monger|cook|keeper|shop|stall|bazaar|market/.test(r)) return "Come closer, traveller, have a look.";
  if (/guard|watch|soldier|captain|warden|sentry|ranger|lookout/.test(r)) return "Hold there. State your business.";
  if (/elder|priest|monk|mother|father|healer|teacher|master|seer|keeper of/.test(r)) return "Peace on you, stranger.";
  if (/child|boy|girl|apprentice|kid/.test(r)) return "Are you new here? Nobody new ever comes.";
  if (/smith|engineer|mechanic|carpenter|builder|miner|farmer|fisher|diver/.test(r)) return "Mind the work. What do you need?";
  return "Well met.";
}
/** A person's day: their own place, then the place everyone goes (the market, the water, the fire), then back. */
const dayOf = (own: string, needs: PlaceNeed[]) => { const common = needs.find((n) => n.name !== own && (n.kind === "civic" || n.kind === "water"))?.name; return common ? [own, common, own] : [own]; };
/** The voice bound to the plan. With the model's voice: its people keep their names, roles, wants and lines; each stands at a place the plan
    holds (a place they name that the plan lacks becomes a need of the plan, so the land holds it; at most five needs); the one who gives the
    hook stands where the game is played and their last line is the plan's goal, so the quest IS the game; rumours and signs at places that
    are not held are dropped. Without it: people of the place's culture whose lines are the vision's own words about its places. */
export function giveVoice(plan: GamePlan, words: string, vision: VisionLike | null, N?: { people: string[] }): GamePlan {
  const needs = plan.needs.map((n) => ({ ...n, hint: [...n.hint] }));
  const goalAt = plan.stages[0]?.at ?? needs[0]?.name ?? "the start";
  const visionPlaces = (vision?.places ?? []).map((p) => ({ name: theName(p.name), what: String(p.what || "") })).filter((p) => p.name);
  /* a place said by a person or a rumour: an existing need first (by name or a shared word), then a place of the vision (added as a need while there is room) */
  const placeOf = (said: string): string | null => {
    const k = norm(said); if (!k) return null; const ws = keyWords(said);
    const hit = needs.find((n) => norm(n.name) === k) ?? needs.find((n) => ws.some((w) => n.hint.includes(w) || keyWords(n.name).includes(w)));
    if (hit) return hit.name;
    const vp = visionPlaces.find((p) => norm(p.name) === k) ?? visionPlaces.find((p) => ws.length && ws.every((w) => keyWords(p.name).includes(w)));
    if (vp && needs.length < 5) { const kw = keyWords(vp.name); needs.push({ name: vp.name, kind: /shore|bank|river|lake|pier|dock|harbou?r|bay|spring|well|water/.test(norm(vp.name + " " + vp.what)) ? "water" : /peak|ledge|cliff|tower|hill|summit|wall|lookout/.test(norm(vp.name + " " + vp.what)) ? "height" : /cave|wild|flats|ruin|den|camp|wood|forest|dunes?/.test(norm(vp.name + " " + vp.what)) ? "wild" : "civic", hint: kw.length ? kw : [norm(vp.name)] }); return vp.name; }
    return null; };
  const v = vision?.voice ?? null, people: PlanPerson[] = [];
  const stagesLines = (first: string[]): string[][] => plan.stages.map((st, i) => (i === 0 ? first : [`${cap(st.text)}. That is what is left.`, `Go on, ${st.at === "the way" || st.at === "round about" ? "it is out there" : `to ${st.at}`}.`]));
  const doneLine = `It is done. ${plan.ending}.`;
  if (v?.people?.length) {
    const ppl = v.people.slice(0, 4); let gi = ppl.findIndex((p) => p.gives); if (gi < 0) gi = 0;
    ppl.forEach((p, i) => {
      const gives = i === gi, role = String(p.role || (gives ? "the one who asks" : "a local")).slice(0, 60);
      const at = gives ? goalAt : placeOf(p.place) ?? needs[(people.length) % Math.max(1, needs.length)]?.name ?? goalAt;
      const own = (p.lines ?? []).map((l) => String(l).slice(0, 200)).filter(Boolean).slice(0, 4);
      /* the giver says the hook in the world's words and then the goal itself, so what they ask is exactly the game the panel shows */
      const lines = gives ? [...own.slice(0, 3), `${plan.goal}.`] : own;
      people.push({ name: String(p.name).slice(0, 40), role, at, gives, lines, want: p.want ? String(p.want).slice(0, 160) : undefined, greet: greetFor(role), routine: gives ? [at] : dayOf(at, needs), ...(gives ? { stages: stagesLines(lines), done: doneLine } : {}) });
    });
  } else {
    /* by rules: names of the culture, lines from the vision's own words about the places, the giver at the game's place */
    const pool = N?.people ?? ["Aldith", "Brother Osric", "Marta", "Wynn"], t = words.toLowerCase();
    const seed = (nounsOf(words).length + t.length) % pool.length, worldLine = String(vision?.world || vision?.logline || "").split(/(?<=[.!?])\s+/)[0]?.slice(0, 200) ?? "";
    const giverLines = [worldLine || "Good that you came.", plan.stages[1] ? `First: ${plan.stages[0].text.toLowerCase()}.` : "", `${plan.goal}.`].filter(Boolean);
    people.push({ name: pool[seed], role: plan.people[0]?.role ?? "the one who asks", at: goalAt, gives: true, lines: giverLines, greet: greetFor("elder"), routine: [goalAt], stages: stagesLines(giverLines), done: doneLine });
    const others = needs.filter((n) => n.name !== goalAt).slice(0, 2);
    others.forEach((n, i) => { const vp = visionPlaces.find((p) => norm(p.name) === norm(n.name)) ?? visionPlaces.find((p) => keyWords(p.name).some((w) => n.hint.includes(w))); const nm = pool[(seed + 1 + i) % pool.length]; if (nm === pool[seed]) return;
      people.push({ name: nm, role: plan.people[1]?.role ?? "a local", at: n.name, gives: false, lines: [`This is ${n.name}.`, vp?.what ? vp.what.split(/(?<=[.!?])\s+/)[0].slice(0, 200) : "Mind how you go."], greet: greetFor("local"), routine: dayOf(n.name, needs) }); });
  }
  /* rumours: what people say that points to a place the plan holds; given to the locals (or the giver if alone) */
  const rumours = (v?.rumours ?? []).map((r) => ({ line: String(r.line).slice(0, 200), at: placeOf(r.place) ?? "" })).filter((r) => r.at);
  rumours.forEach((r, i) => { const locals = people.filter((p) => !p.gives); const p = locals.length ? locals[i % locals.length] : people[0]; if (p && p.lines.length < 5) p.lines.push(r.line); });
  const signs = (v?.signs ?? []).map((g) => ({ text: String(g.text).slice(0, 80), at: placeOf(g.place) ?? "" })).filter((g) => g.at);
  const hook = String(v?.hook || "").slice(0, 200) || plan.goal;
  return { ...plan, needs, people: people.length ? people : plan.people, voice: { by: v?.people?.length ? "model" : "rules", hook, rumours, signs } };
}

/** After the land: each need to the land's own named place that holds it, by the need's name first, then by its hint words; one place serves one need where it can. */
export function bindPlan(plan: GamePlan, places: { name: string; x: number; z: number; kind?: string }[]): GamePlan {
  const bound: Record<string, string> = {}, used = new Set<string>();
  for (const n of plan.needs) {
    const exact = places.find((p) => p.name.toLowerCase() === n.name.toLowerCase() && !used.has(p.name));
    const byHint = exact ?? places.find((p) => !used.has(p.name) && n.hint.some((h) => new RegExp(`(^|[^a-zåäö])${h.replace(/[^a-zåäö ]/g, "")}`).test(p.name.toLowerCase())));
    if (byHint) { bound[n.name] = byHint.name; used.add(byHint.name); }
  }
  const to = (s: string) => bound[s] ?? s;
  const say = (l: string) => Object.entries(bound).reduce((a, [k, v]) => a.split(k).join(v), l);
  return { ...plan, bound, stages: plan.stages.map((s) => ({ ...s, at: to(s.at) })), things: plan.things.map((x) => ({ ...x, at: to(x.at) })), people: plan.people.map((p) => ({ ...p, at: to(p.at), ...(p.routine ? { routine: p.routine.map(to) } : {}), lines: p.lines.map(say), ...(p.stages ? { stages: p.stages.map((ls) => ls.map(say)) } : {}) })), foes: plan.foes.map((x) => ({ ...x, at: to(x.at) })), goal: say(plan.goal), ...(plan.voice ? { voice: { ...plan.voice, hook: say(plan.voice.hook), rumours: plan.voice.rumours.map((r) => ({ line: say(r.line), at: to(r.at) })), signs: plan.voice.signs.map((g) => ({ ...g, at: to(g.at) })) } } : {}) };
}

/** The names a shape should treat as the sentence's own places (it stands its game there first). */
export const preferred = (plan: GamePlan): string[] => plan.needs.map((n) => plan.bound?.[n.name] ?? n.name);

/** The life the plan asks for, as world-assistant ops (by rules, no model call): its people at their places with their lines. Foes are the game's own (its rules spawn them); extra foes, rides, powers and weather the words name come from the reviewer's free fixes. */
export function lifeOps(plan: GamePlan): { op: string; [k: string]: unknown }[] {
  return plan.people.map((p) => ({ op: "npc_add", name: p.name, role: p.role, near: p.at, wander: p.routine && p.routine.length > 1 ? 2 : 3, lines: p.lines,
    ...(p.want ? { want: p.want } : {}), ...(p.greet ? { greet: p.greet } : {}), ...(p.routine && p.routine.length > 1 ? { routine: p.routine } : {}), ...(p.stages ? { stages: p.stages, done: p.done } : {}), ...(p.gives ? { gives: true } : {}) }));
}

/** Whether a world holds more than one game a player sees a panel for: a rules game and a quest with steps. */
export function gamesIn(bp: unknown): { rules: boolean; quests: number } {
  const life = (bp as { life?: { rules?: { script?: unknown }; quests?: { steps?: unknown[] }[] } })?.life;
  return { rules: !!life?.rules?.script, quests: (life?.quests ?? []).filter((q) => (q?.steps?.length ?? 0) >= 1).length };
}

const BOTH = /\b(also|as well|too|in addition|on top|both|alongside|besides|och också|också|dessutom|även|plus)\b/i;
/**
 * One game at a time after a change in the chat: the game this change added replaces the one there was, unless the creator asked for both
 * ("also", "as well", "också"); then the added one is labelled as a second objective. Returns the world and the line to say, or no line when
 * nothing had to change.
 */
export function oneGame<B>(before: B, after: B, message: string): { bp: B; note?: string } {
  const b = gamesIn(before), a = gamesIn(after);
  const life = (after as unknown as { life?: { rules?: { script?: { title?: string; rules?: unknown[] } }; quests?: { title?: string; steps?: unknown[] }[] } }).life;
  if (!life || !(a.rules && a.quests)) return { bp: after };
  const sb = JSON.stringify((before as unknown as { life?: { rules?: { script?: unknown } } }).life?.rules?.script ?? null), sa = JSON.stringify(life.rules?.script ?? null);
  const addedRules = sa !== sb && sa !== "null", addedQuest = a.quests > b.quests;
  if (!addedRules && !addedQuest) return { bp: after };
  const out = JSON.parse(JSON.stringify(after)) as B, L = (out as unknown as { life: { rules?: { script?: { title?: string } }; quests?: { title?: string; steps?: unknown[] }[] }; play?: Record<string, unknown> });
  if (BOTH.test(message)) {
    if (addedRules && L.life.rules?.script) L.life.rules.script.title = `Also: ${L.life.rules.script.title ?? "a new game"}`.slice(0, 80);
    else if (L.life.quests?.length) { const q = L.life.quests[L.life.quests.length - 1]; q.title = `Also: ${q.title ?? "a new task"}`.slice(0, 80); }
    return { bp: out, note: "Both games stand, the new one marked as a second objective." };
  }
  /* rules that move a quest on (F3) keep their quest */
  if (addedRules && !/"quest/.test(sa)) { const gone = L.life.quests?.filter((q) => (q?.steps?.length ?? 0) >= 1).map((q) => q.title).filter(Boolean) ?? []; L.life.quests = (L.life.quests ?? []).filter((q) => !((q?.steps?.length ?? 0) >= 1)); return { bp: out, note: `The new game takes the place of the old one${gone.length ? ` (${gone.join(", ")})` : ""}: one goal at a time.` }; }
  if (addedQuest && !addedRules) { const title = L.life.rules?.script?.title; if (L.life.rules) delete L.life.rules.script; if (L.play) { L.play.shaped = true; L.play.quest = true; } return { bp: out, note: `The new task takes the place of the old game${title ? ` (${title})` : ""}: one goal at a time.` }; }
  return { bp: after };
}

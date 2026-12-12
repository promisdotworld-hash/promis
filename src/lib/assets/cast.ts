/* The figures of a world (front L2): who stands in for a foe or a person until the world's own figure is made (chosen by kind and by the
   library, never one goblin for everything), a cast of two to four people named from the idea, how a figure is rigged at the best quality per
   dollar, and the gates a figure passes before more money is spent on it. No provider is called here. */
import type { LibraryEntry } from "@/lib/visual/blueprint";

const OWN = "https://promis.world/games/spirebreak/";
/** Promis's own rigged figures, each with the kinds of foe or person it can honestly play. The first that matches plays; the goblin is last. */
export const STAND_FIGURES: { id: string; ref: string; kind: "character" | "creature"; plays: RegExp; /** front L1: the places this figure can honestly stand in (era and culture); absent: anywhere */ fits?: RegExp }[] = [
  { id: "dragon", ref: OWN + "dragon.glb", kind: "creature", plays: /dragon|wyvern|wyrm|drake\b|serpent|hydra/i },
  { id: "golem", ref: OWN + "golem.glb", kind: "creature", plays: /golem|robot|mech|droid|drone|construct|automaton|sentinel|sentry|statue|stone|machine|turret|giant|troll|ogre|titan|colossus/i },
  { id: "boar", ref: OWN + "boar.glb", kind: "creature", plays: /boar|pig|hog|wolf|wolves|hound|dog|bear|beast|rat|lion|tiger|bull|ox|fox|hyena|jackal|panther|vildsvin|varg/i },
  { id: "raptor", ref: OWN + "raptor.glb", kind: "creature", plays: /raptor|lizard|dino|reptile|bird|crow|vulture|crab|insect|bug|beetle|spider|scorpion|alien|mutant|creature|monster|shark|eel|squid|bat\b/i },
  { id: "bramble", ref: OWN + "bramble.glb", kind: "character", plays: /plant|tree|vine|thorn|root|moss|fung|mushroom|spore|wood(land)? spirit|ent\b|treant|dryad/i, fits: /forest|wood|swamp|jungle|grove|marsh|fantasy|magic|fairy|elf|druid|skog/i },
  { id: "frostine", ref: OWN + "frostine.glb", kind: "character", plays: /\bice\b|frost|snow|witch|mage|sorcer|wizard|warlock|priest|cultist|necromancer|queen/i, fits: /ice|frost|snow|winter|frozen|witch|mage|magic|wizard|sorcer|fantasy|castle|kingdom|tower|arcane|snö|vinter/i },
  { id: "minion-red", ref: OWN + "minion-red.glb", kind: "creature", plays: /imp\b|minion|demon|devil|slime|blob|gremlin|sprite|wisp|ghost|spirit|shade|phantom|ember|fire/i },
  { id: "nyx", ref: OWN + "nyx.glb", kind: "character", plays: /ninja|assassin|shadow|thief|rogue|spy|hacker|agent|smuggler/i, fits: /samurai|ninja|shogun|japan|temple|shrine|dojo|cherry|neon|cyber|city|metro|street|heist|stealth|thief|spy|tempel/i },
  { id: "kael", ref: OWN + "kael.glb", kind: "character", plays: /knight|soldier|guard|warrior|samurai|raider|pirate|bandit|mercenary|trooper|gladiator|viking|captain|thug|enforcer/i, fits: /medieval|castle|knight|kingdom|keep|fantasy|pirate|viking|fjord|desert|canyon|dune|oasis|samurai|war|arena|raider|bandit|harbou?r|island|village|valley|mountain|ruin|medeltid|öken|kanjon/i },
  { id: "grimble", ref: OWN + "grimble.glb", kind: "character", plays: /goblin|orc|kobold|gnoll|skeleton|zombie|ghoul/i, fits: /^(?![\s\S]*\b(space|station|orbit|starship|cyber|neon|metro)\b)/i },
];
const STOPW = new Set(["the", "a", "an", "of", "and", "with", "in", "on", "that", "this", "small", "big", "old", "young", "angry", "evil", "wild", "enemy", "foe", "foes"]);
const wordsOf = (t: string) => [...new Set(String(t).toLowerCase().replace(/[^a-z0-9åäö\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !STOPW.has(w)).map((w) => w.replace(/(es|s)$/, "")))];
/** Who plays a figure that has no model of its own yet. A rigged figure this creator (or the shared library) already made that is the same
    kind of thing comes first: it is in a made style and free. Else one of Promis's own, chosen by what the figure is. */
export function standFor(what: string, o: { library?: LibraryEntry[]; owner?: string; style?: string; place?: string } = {}): { ref: string; from: "library" | "own"; id: string } {
  const ws = wordsOf(what); let best = null as { e: LibraryEntry; n: number } | null;
  for (const e of o.library ?? []) { if (!/^(character|creature)$/.test(e.kind) || !(e.shared || (o.owner && e.owner === o.owner))) continue; if (!e.maker || !/^tripo/i.test(e.maker)) continue; /* CHAR-Q: never a hollow figure from a lesser maker; every one made before the maker was written is out */ const have = new Set([...wordsOf(e.name), ...e.tags.flatMap(wordsOf)]); if (o.style && !e.tags.includes(o.style)) continue; /* another look would break the world's one style */ const n = ws.filter((w) => have.has(w)).length; if (!n) continue; if (!best || n > best.n) best = { e, n }; }
  if (best) return { ref: best.e.ref, from: "library", id: best.e.id };
  /* front L1: with the place known, a figure plays only where it fits (no ninja in a canyon village); the creatures fit anywhere */
  const okHere = (s: (typeof STAND_FIGURES)[number]) => !o.place || !s.fits || s.fits.test(o.place);
  const f = STAND_FIGURES.find((s) => s.plays.test(what) && okHere(s)) ?? STAND_FIGURES.find((s) => s.kind === "character" && okHere(s) && s.id === "kael") ?? (o.place ? STAND_FIGURES.find((s) => s.id === "golem") : undefined) /* a far-future place: a machine stands in, not a goblin */ ?? STAND_FIGURES[STAND_FIGURES.length - 1]; return { ref: f.ref, from: "own", id: f.id }; }

/** How people of a place dress, for the engine's plain figure (the same words as the engine's pkPlainCulture). */
export function plainCulture(t: string): "desert" | "space" | "japan" | "city" | "snow" | "harbour" | "medieval" | "village" {
  const s = String(t || "").toLowerCase();
  if (/desert|dune|oasis|canyon|caravan|sand|mesa|nomad|bazaar|öken|kanjon/.test(s)) return "desert";
  if (/space|station|orbit|starship|moon|mars|colony|rymd/.test(s)) return "space";
  if (/samurai|ninja|shogun|temple|shrine|dojo|cherry|kimono|tempel/.test(s)) return "japan";
  if (/neon|cyber|city|street|metro|highway|stad/.test(s)) return "city";
  if (/snow|ice|frost|winter|frozen|viking|fjord|arctic|tundra|snö|vinter/.test(s)) return "snow";
  if (/pirate|harbou?r|port|ship|sailor|cove|sea\b|island|pirat|hamn/.test(s)) return "harbour";
  if (/medieval|castle|knight|kingdom|mill|keep|abbey|monk|medeltid/.test(s)) return "medieval";
  return "village";
}
/** Who stands in for a person of the world until their own figure is made (front L1). A made figure of this creator or the shared library
    that is the same kind of person comes first; then one of Promis's own only if it plays that role AND fits the place (a guard in a castle
    town is the knight); otherwise the engine's plain figure dressed as people of the place dress. Never a goblin or an anime hero for a nomad. */
export function personLook(role: string, place: string, o: { library?: LibraryEntry[]; owner?: string; style?: string } = {}): { route: "library"; ref: string } | { route: "procedural"; builder: string } {
  const lib = (o.library ?? []).length ? standFor(role, { ...o, place }) : null; if (lib && lib.from === "library") return { route: "library", ref: lib.ref };
  const own = STAND_FIGURES.find((s) => s.kind === "character" && s.id !== "grimble" && s.plays.test(role) && (!s.fits || s.fits.test(place)));
  return own ? { route: "library", ref: own.ref } : { route: "procedural", builder: `person:${plainCulture(`${place} ${role}`)}` };
}

/** The people of a place, two to four, named from the idea's own words: who you would meet there. Each is drawn first (picture, then model,
    then rig) when the creator asks for the cast; until then each is played by a stand-in chosen the same way as a foe's. */
const PEOPLE: [RegExp, string[]][] = [
  [/neon|cyber|city|street|metro|maglev|noodle/i, ["noodle cook", "courier on foot", "street mechanic", "night market vendor"]],
  [/pirate|harbou?r|port|ship|island|sea|coast/i, ["harbour master", "fishmonger", "old sailor", "ship carpenter"]],
  [/medieval|village|valley|castle|mill|market|kingdom/i, ["miller", "blacksmith", "market trader", "watchman"]],
  [/desert|canyon|oasis|dune|mesa/i, ["water seller", "caravan guide", "prospector", "well keeper"]],
  [/space|station|orbit|moon|mars|colony|starship/i, ["dock engineer", "hydroponics keeper", "quartermaster", "pilot"]],
  [/forest|wood|grove|jungle|swamp/i, ["herbalist", "woodcutter", "ranger", "hermit"]],
  [/snow|ice|frozen|arctic|glacier|mountain/i, ["sled driver", "ice fisher", "mountain guide", "innkeeper"]],
  [/school|academy|temple|monastery|shrine|dojo/i, ["teacher", "gardener", "apprentice", "gatekeeper"]],
  [/whale|sky|cloud|floating|airship/i, ["wind-chime tuner", "rope bridge keeper", "cloud fisher", "lookout"]],
  [/underwater|reef|coral|kelp|abyss/i, ["pearl diver", "kelp farmer", "lamp keeper", "current reader"]],
];
export interface CastMember { id: string; name: string; prompt: string; stand: string }
export function castByRules(text: string, o: { library?: LibraryEntry[]; owner?: string; style?: string; count?: number } = {}): CastMember[] {
  const names: string[] = []; for (const [re, list] of PEOPLE) if (re.test(text)) for (const n of list) if (!names.includes(n)) names.push(n); for (const n of ["shopkeeper", "traveller", "guide"]) if (names.length < 2 && !names.includes(n)) names.push(n);
  /* two matching places share the cast in turn, so a pirate village has a sailor and a miller */
  const hits = PEOPLE.filter(([re]) => re.test(text)).map(([, l]) => l), mixed: string[] = []; for (let i = 0; i < 4; i++) for (const l of hits) if (l[i] && !mixed.includes(l[i])) mixed.push(l[i]); const pick = (mixed.length ? mixed : names).slice(0, Math.max(2, Math.min(4, o.count ?? 3)));
  while (pick.length < 2) pick.push(names[pick.length] ?? "traveller");
  return pick.map((n) => ({ id: `cast-${n.replace(/[^a-z0-9]+/g, "-")}`, name: n, prompt: `a ${n} of this place, standing, whole body, a clear face, plain everyday clothes of the place, empty hands`, stand: standFor(n, o).ref })); }

/** How a figure gets its skeleton. Measured on Promis's own seven bipeds (loop L2, cycle 2): the in-house rigger gives 14 bones and 34 clips in
    under a second with a worst strain of 0.01 to 0.05 and both arms skinned (arm share 0.13 to 0.24), for nothing; Tripo's rig is 0.25 USD.
    The hero is what the player looks at all the time and holds the weapon: Tripo. Everyone else: in house when its own gate passes. */
export const OWN_RIG_ARMS = 0.02;
export function rigRoute(g: { hero?: boolean; kind3d: string }, own: { rigged: boolean; arms: number; warn?: string } | null, env: Record<string, string | undefined> = {}): { by: "tripo" | "own"; why: string; savedUsd: number } {
  if (g.hero) return { by: "tripo", why: "the hero is rigged by Tripo: always in view, and holds the weapon", savedUsd: 0 };
  if (env.PROMIS_FOE_RIG !== "own") return { by: "tripo", why: "PROMIS_FOE_RIG is not own", savedUsd: 0 };
  if (!own || !own.rigged) return { by: "tripo", why: "the in-house rig did not take", savedUsd: 0 };
  if (g.kind3d === "character" && own.arms < OWN_RIG_ARMS) return { by: "tripo", why: `the in-house rig left the arms stiff (${own.arms.toFixed(3)})`, savedUsd: 0 };
  if (own.warn) return { by: "tripo", why: `the in-house rig warns: ${own.warn.slice(0, 80)}`, savedUsd: 0 };
  return { by: "own", why: "rigged in house: its arms and legs move, nothing tears", savedUsd: 0.25 }; }

/** A figure's GLB before it is rigged (0.25 USD) or kept: a real body, not a slab, a crumb or a monster of triangles. Pure numbers in. */
export function figureGate(r: { triangles: number; size: [number, number, number]; meshes?: number; bytes?: number }, kind3d = "character"): { ok: boolean; why?: string } {
  const [w, h, d] = r.size; if (!(r.triangles >= 800)) return { ok: false, why: `only ${r.triangles} triangles: not a whole figure` }; if (r.triangles > 400000) return { ok: false, why: `${r.triangles} triangles: too heavy for the web before simplifying` };
  if (!(h > 0 && w > 0 && d > 0)) return { ok: false, why: "it has no size" }; if (kind3d === "character") { if (h / Math.max(w, d) < 0.6) return { ok: false, why: `it is wider than tall (${(h / Math.max(w, d)).toFixed(2)}): lying down, or not a standing figure` }; if (Math.min(w, d) / h < 0.06) return { ok: false, why: "it is a flat card, not a body" }; }
  if (r.bytes != null && r.bytes > 30e6) return { ok: false, why: `${(r.bytes / 1e6).toFixed(0)} MB: too heavy` }; return { ok: true }; }
/** A figure's picture before 0.30 USD of modelling: the figure fills the frame upright, on a plain ground, whole (not cut by the edge). Reads
    the cut-out's numbers (the same measures the sheet cutter makes): share of the frame covered, bounding box, how much touches the edge. */
export function pictureGate(p: { cover: number; box: [number, number, number, number]; edge: number; w: number; h: number }): { ok: boolean; why?: string } {
  const bw = (p.box[2] - p.box[0]) / p.w, bh = (p.box[3] - p.box[1]) / p.h; if (p.cover < 0.06) return { ok: false, why: "the figure is tiny or missing in its picture" }; if (p.cover > 0.8) return { ok: false, why: "the picture has no plain ground round the figure" };
  if (bh < 0.5) return { ok: false, why: "the figure does not fill the height of its picture" }; if (bh / Math.max(bw, 1e-6) < 0.8) return { ok: false, why: "the figure is wider than tall: not standing in an A-pose" }; if (p.edge > 0.12) return { ok: false, why: "the figure is cut by the edge of its picture" }; return { ok: true }; }

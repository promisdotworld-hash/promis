/**
 * Fixer F7: how the game FEELS, asked in the chat, in English or Swedish ("more like Mario Kart", "not like GTA", "mer som Minecraft",
 * "gör det gulligare", "less dark", "faster"). Such a request changes the way the game is played (mode_set), the vehicle kind, the light and
 * weather (env_set), the pace (hero_set) and the race; it never adds people, buildings, foes or vehicles the creator did not name.
 * A named game is a reference for feel only: no names, characters or tracks of it are made. What follows "not", "less", "inte", "mindre"
 * or "instead of" is what to move away from, never something to add. The owner's "kan vi få det o kännas mycket mer som mario cart med
 * bilarna, karaktärer, race och inte som gta" was read by the keyword rules as GTA (cars, a truck, townsfolk, warehouses, bandits) and the
 * cars were then turned into horses because a candy kingdom counted as an old world.
 */
export type FeelOp = Record<string, unknown> & { op: string };
export interface Feel { feel: boolean; refs: string[]; away: string[]; ops: FeelOp[]; said: string[]; answer: string; ask?: string; rest: string; sv: boolean }

const SV = /[åäö]|\b(och|det|som|inte|mer|mindre|kan|vi|jag|gör|lite|mycket|känns|kännas|gärna|vill)\b/;
/* "not like X", "less X", "inte som X", "mindre X", "instead of X", "istället för X": the phrase runs to the next comma, "and", "och" or "but" */
const AWAY = /(?:\bnot (?:so much )?(?:like|as)|\bless(?: like)?|\bno more|\binstead of|\binte (?:lika (?:mycket )?)?(?:som|likt)|\binte så|\bmindre(?: som| likt)?|\bistället för|\bi stället för|\bsluta vara)\s+((?:[\p{L}0-9'.]+\s?){1,4})/giu;
/* "more like X", "feel like X", "like in X", "mer som X", "kännas som X", "i stil med X", "som i X" */
const TOWARD = /(?:\bmore like|\bfeels? (?:more )?like|\blike in|\bas in|\bin the style of|\bstyle of|\bmer (?:som|likt)|\bkänna[s]? (?:mycket )?(?:mer )?som|\bkänns (?:mer )?som|\bi stil med|\bsom i|\blike a|\blike)\s+((?:[\p{L}0-9'.]+\s?){1,4})/giu;
const CUT = /\s+(?:and|och|but|men|with|med|so|så att|please|tack)\b.*$/iu;

type Ref = { re: RegExp; name: string; ops: FeelOp[]; said: string; sv: string; cannot?: boolean };
const KART_OPS: FeelOp[] = [
  { op: "mode_set", view: "chase", movement: "drive", hero_as: "vehicle", vehicle_kind: "kart", laps: 3 },
  { op: "env_set", time: "day", weather: "clear", particles: "sparkles", music: "upbeat" },
];
/* original content only: each reference is a kind of game and a feel, never its names */
const REFS: Ref[] = [
  { re: /mario\s*-?\s*c?k?arts?|kart ?rac\w*|go-?karts?|gokart\w*|crash team rac\w*/i, name: "arcade kart racing", ops: KART_OPS, said: "arcade kart racing: small karts with their drivers in the seat, drift, boosts and laps in bright daylight", sv: "arkadracing med karter: små karter med föraren i sätet, drift, boost och varv i klart dagsljus" },
  { re: /\bgta\b|grand theft( auto)?|open[- ]world (city|driving)/i, name: "realistic open-world driving", ops: [{ op: "mode_set", view: "third", movement: "walk", hero_as: "figure" }, { op: "vehicle_add", kind: "car", count: 2, near: "village" }], said: "realistic open-world driving: walk, and cars to take", sv: "realistisk öppen värld: gå, och bilar att ta" },
  { re: /zelda|breath of the wild|tears of the kingdom/i, name: "open adventure", ops: [{ op: "mode_set", view: "third", movement: "walk", hero_as: "figure" }, { op: "env_set", time: "day", weather: "clear", particles: "leaves" }, { op: "hero_set", glide: true }], said: "an open adventure seen from behind the hero, with gliding and wide daylight", sv: "ett öppet äventyr bakom hjälten, med glidflykt och brett dagsljus" },
  { re: /minecraft|voxel|block(y|ig\w*)|kubig\w*/i, name: "blocky building", ops: [], said: "a world of blocks is its own kind of game: start a new world and ask for a block world (dig, build, survive)", sv: "en kubvärld är ett eget slags spel: starta en ny värld och be om en kubvärld (gräva, bygga, överleva)", cannot: true },
  { re: /pixar|disney|dreamworks|ghibli|cartoon\w*|tecknad\w*|animerad\w*/i, name: "soft animated film look", ops: [{ op: "env_set", time: "day", weather: "clear", sky: ["#bfe6ff", "#fff1d8"], particles: "motes" }], said: "a soft, warm animated-film light", sv: "ett mjukt, varmt ljus som i en animerad film" },
  { re: /dark souls|elden ring|soulslike|bloodborne/i, name: "grim challenge", ops: [{ op: "env_set", weather: "fog", fogDensity: 0.012, music: "grim" }, { op: "rules_set", respawn: true }], said: "grey fog, a grim mood and harder foes", sv: "grå dimma, en dyster stämning och svårare fiender" },
  { re: /animal crossing|stardew|cozy|mysig\w*|myspys/i, name: "cosy life game", ops: [{ op: "env_set", time: "day", weather: "clear", particles: "petals", music: "calm" }, { op: "mode_set", view: "third", movement: "walk", hero_as: "figure" }], said: "a cosy, calm day with petals in the air", sv: "en mysig, lugn dag med kronblad i luften" },
  { re: /\bsonic\b/i, name: "high speed", ops: [{ op: "hero_set", speed: 15, jump: 14 }], said: "much more speed and higher jumps", sv: "mycket mer fart och högre hopp" },
  { re: /super mario|platform(er|spel)|plattformsspel|side.?scroll\w*/i, name: "platformer", ops: [{ op: "mode_set", view: "side", movement: "walk", hero_as: "figure" }, { op: "hero_set", doubleJump: true }], said: "a side-on platformer with a double jump", sv: "ett plattformsspel från sidan med dubbelhopp" },
  { re: /\bdoom\b|call of duty|\bcod\b|counter.?strike|first.person shooter|\bfps\b|förstapersonsskjut\w*/i, name: "first-person action", ops: [{ op: "mode_set", view: "first", movement: "walk", hero_as: "hands" }], said: "first-person action", sv: "action i förstaperson" },
  { re: /sim ?city|city.?build\w*|stadsbygg\w*|cities skylines/i, name: "city builder", ops: [{ op: "mode_set", view: "god", movement: "click", hero_as: "none" }], said: "a builder seen from above with no hero", sv: "ett byggspel ovanifrån utan hjälte" },
];
/* how it should feel, without a named game */
type Mood = { re: RegExp; ops: FeelOp[]; said: string; sv: string };
const MOODS: Mood[] = [
  { re: /\b(cuter|cute|sweeter|gulligare|gullig\w*|sötare|söt)\b/iu, ops: [{ op: "env_set", time: "day", weather: "clear", sky: ["#ffd6ec", "#fff3d6"], particles: "petals", music: "playful" }], said: "a softer, cuter light with petals in the air", sv: "ett mjukare, gulligare ljus med kronblad i luften" },
  { re: /\b(less dark|brighter|lighter|happier|cheerful\w*|ljusare|gladare|mindre mörk\w*|inte så mörk\w*)\b/iu, ops: [{ op: "env_set", time: "day", weather: "clear", fogDensity: 0 }], said: "clear daylight and no fog", sv: "klart dagsljus och ingen dimma" },
  { re: /\b(darker|gloomier|moodier|mörkare|dystrare)\b/iu, ops: [{ op: "env_set", weather: "fog", fogDensity: 0.01, music: "grim" }], said: "a darker mood with fog (still daytime)", sv: "en mörkare stämning med dimma (fortfarande dag)" },
  { re: /\b(scarier|creepier|spookier|läskigare|kusligare)\b/iu, ops: [{ op: "env_set", weather: "fog", fogDensity: 0.014, particles: "wisps", music: "eerie" }], said: "fog, drifting wisps and an eerie sound", sv: "dimma, svävande irrbloss och ett kusligt ljud" },
  { re: /\b(faster|quicker|more speed|speedier|snabbare|mer fart)\b/iu, ops: [{ op: "hero_set", speed: 12 }], said: "more speed", sv: "mer fart" },
  { re: /\b(slower|calmer pace|långsammare|lugnare tempo)\b/iu, ops: [{ op: "hero_set", speed: 6 }], said: "a slower pace", sv: "ett lugnare tempo" },
  { re: /\b(calmer|more relaxing|peaceful|lugnare|avslappnad\w*|fridfull\w*)\b/iu, ops: [{ op: "env_set", weather: "clear", music: "calm" }], said: "a calmer mood", sv: "en lugnare stämning" },
  { re: /\b(more epic|epic|grander|episk\w*|mäktig\w*)\b/iu, ops: [{ op: "env_set", music: "epic", particles: "motes" }], said: "a grander sound and light", sv: "ett mäktigare ljud och ljus" },
  { re: /\b(more chaotic|chaotic|crazier|wilder|kaotisk\w*|mer kaos|galnare|vildare)\b/iu, ops: [{ op: "foe_add", name: "Swarm", kind: "swarm", count: 6, near: "edge" }, { op: "rules_set", score: true }], said: "a swarm to deal with and a score", sv: "en svärm att hantera och poäng" },
  { re: /\b(easier|lättare)\b/iu, ops: [{ op: "hero_set", hearts: 8 }], said: "more hearts", sv: "fler hjärtan" },
  { re: /\b(harder|more difficult|svårare)\b/iu, ops: [{ op: "rules_set", respawn: true }, { op: "foe_add", name: "Elite foes", kind: "melee", count: 3, near: "edge", hp: 6 }], said: "tougher foes", sv: "tuffare fiender" },
];
const FEELISH = /\b(feel|feels|feeling|vibe|style|look|looks|mood|more|less|like|känn\w*|stil|stämning|mer|mindre|som|känsla|vibb)\b/iu;
const ADDISH = /\b(add|build|put|place|give me|spawn|create|lägg (?:till|ut)|bygg|sätt (?:ut|dit)|ge mig|skapa|placera)\b/iu;

const phrases = (re: RegExp, t: string) => { const out: string[] = []; re.lastIndex = 0; let m: RegExpExecArray | null; while ((m = re.exec(t))) out.push(m[1].replace(CUT, "").trim()); return out; };
/** The message with every "not like X" and "more like X" phrase cut out: what is left is what the keyword rules may read. */
export function stripFeel(message: string): string { const cut = (m: string, lead: string, ph: string) => { const keep = ph.replace(CUT, ""); return " " + ph.slice(keep.length); };
  return message.replace(AWAY, (m, ph: string) => cut(m, "", ph)).replace(STRONG_TOWARD, (m, ph: string) => cut(m, "", ph)).replace(/\s{2,}/g, " ").trim(); }
/* the phrases that say outright the creator speaks of feel: "more like", "feel like", "mer som", "kännas som", "i stil med" (a plain "like" is not: "I'd like a castle") */
const STRONG_TOWARD = /(?:\bmore like|\bfeels? (?:more |much more )?like|\blook(?:s)? like|\bin the style of|\bmer (?:som|likt)|\bkänna[s]? (?:mycket )?(?:mer )?som|\bkänns (?:mer )?som|\bi stil med)\s+((?:[\p{L}0-9'.-]+\s?){1,4})/giu;

export function feelOf(message: string): Feel {
  const t = message.toLowerCase(), sv = SV.test(t), away = phrases(AWAY, t), toward = phrases(TOWARD, t).filter((p) => !away.some((a) => a.includes(p) || p.includes(a)));
  const hitRef = (p: string) => REFS.find((r) => r.re.test(p));
  const refs: Ref[] = [], awayRefs: Ref[] = [];
  for (const p of toward) { const r = hitRef(p); if (r && !refs.includes(r)) refs.push(r); }
  for (const p of away) { const r = hitRef(p); if (r && !awayRefs.includes(r)) awayRefs.push(r); }
  /* a named game anywhere, not in a "not like" phrase, with feel words round it, is a reference too ("mario kart vibes") */
  if (!refs.length && FEELISH.test(t)) for (const r of REFS) { if (awayRefs.includes(r) || !r.re.test(t)) continue; const inAway = away.some((a) => r.re.test(a)); if (!inAway) refs.push(r); }
  /* asked for MORE of GTA ("make it like GTA") is a plain ask for its things: cars, a truck, people, warehouses, bandits; the keyword rules make them */
  if (refs.length && refs.every((r) => /realistic/.test(r.name)) && !awayRefs.length) refs.length = 0;
  const moods = MOODS.filter((m) => m.re.test(t)), short = t.trim().split(/\s+/).length <= 3, strong = new RegExp(STRONG_TOWARD.source, "iu").test(t);
  const gtaAsked = !refs.length && !awayRefs.length && REFS[1].re.test(t);
  const feel = !gtaAsked && (refs.length > 0 || awayRefs.length > 0 || strong || (moods.length > 0 && (FEELISH.test(t) || short || /\b(make it|make the|gör det|gör den|gör allt|a bit|lite)\b/.test(t))));
  const ops: FeelOp[] = [], said: string[] = [];
  for (const r of refs) { if (r.cannot) { said.push(sv ? r.sv : r.said); continue; } for (const o of r.ops) ops.push({ ...o }); said.push(sv ? r.sv : r.said); }
  /* moving away from realistic driving toward nothing named: an arcade feel is the plain opposite */
  if (!refs.length && awayRefs.some((r) => /realistic/.test(r.name)) && /\b(car|cars|bil|bilar|bilarna|race|lopp|kart|cart|driv|kör|arcade|arkad)\w*/.test(t)) { for (const o of KART_OPS) ops.push({ ...o }); said.push(sv ? "ett lättare arkadkänsla med karter, drift och boost" : "a lighter arcade feel with karts, drift and boosts"); }
  for (const m of moods) { for (const o of m.ops) ops.push({ ...o }); said.push(sv ? m.sv : m.said); }
  /* one op of a kind: the later piece of the same kind adds to the earlier (mode_set and env_set merge) */
  const merged: FeelOp[] = []; for (const o of ops) { const same = (o.op === "mode_set" || o.op === "env_set" || o.op === "hero_set") ? merged.find((q) => q.op === o.op) : undefined; if (same) Object.assign(same, { ...o, ...same, op: o.op }); else merged.push(o); }
  const rest = stripFeel(message), awayNames = awayRefs.map((r) => r.name);
  let answer = "", ask: string | undefined;
  if (feel && !merged.length) { ask = sv ? "Vad ska ändras mest: hur det spelas, hur det ser ut eller tempot?" : "What should change most: how it is played, how it looks, or the pace?"; answer = [said.join("; "), ask].filter(Boolean).join(". "); }
  else if (feel) answer = (sv ? `Gjort: ${said.join("; ")}` : `Done: ${said.join("; ")}`) + (awayNames.length ? (sv ? `, bort från ${awayNames.join(" och ")}.` : `, away from ${awayNames.join(" and ")}.`) : ".");
  return { feel, refs: refs.map((r) => r.name), away: awayNames, ops: merged, said, answer, ask, rest, sv };
}
/** A feel request may also ask for a thing ("make it more like Mario Kart and add a castle"): only then do the keyword rules read the rest. */
export const asksForThings = (rest: string) => ADDISH.test(rest);
/** The kinds of things a feel request never adds unless the creator named them. */
export const UNASKED = new Set(["npc_add", "structure_add", "foe_add", "ride_add", "vehicle_add", "pickup_add", "shop_add", "interior_add", "make"]);

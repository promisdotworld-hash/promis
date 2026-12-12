/**
 * Front LOOK2: what each game kit asks the asset pipeline to make, so its people, foes, animals and key things become made models in the
 * world's own style instead of the engine's block figures. A kit declares its cast here: each entry says what it is, how it is made (a
 * figure or a creature is drawn first and made from four views, a humanoid is rigged, a small thing rides a sheet), the words it is drawn
 * from (the world's own words and the kit's own names, never another game's), which engine stand-ins it replaces in the running world, and
 * whether it belongs to the first world's money or waits until it is first seen or asked for. The pipeline itself is the one every world
 * uses (generationsOf, planAssets, produce): this file only adds the kit's entries to the blueprint as ordinary "generate" assets.
 */
import type { Blueprint } from "@/lib/visual/blueprint";

export type CastKind = "character" | "creature" | "prop" | "building" | "vehicle";
export type CastMethod = "figure-views" | "creature-views" | "views" | "sheet";
export interface CastEntry {
  /** stable per kit and role: the cache and the swap key */ id: string;
  name: string;
  kind3d: CastKind;
  method: CastMethod;
  /** a humanoid is rigged so the motion clip set can play on it */ rig: boolean;
  /** what the picture is drawn from: the kit's own subject plus the world's words */ prompt: string;
  height: number;
  /** the engine stand-ins it replaces: pksDressGeo kinds (geometry.userData.dressed) or a kit's own tag (userData.kitCast) */ dress: string[];
  /** made with the first world's money when it fits; otherwise when first seen or by "make the models" */ first: boolean;
  /** which way the made model's front points: "len-z" turns a vehicle so its length lies along z (the made car comes front +x, the stand-in faces +z) */ forward?: string;
}
export interface KitCastAsset { route: "generate"; prompt: string; provider: "tripo" | "trellis"; status?: string; ref?: string }
export interface KitCastItem extends CastEntry { asset: KitCastAsset }

type Seed = Omit<CastEntry, "prompt" | "method" | "rig"> & { subject: string };
const H = (id: string, name: string, subject: string, dress: string[], first = true, height = 2): Seed => ({ id, name, kind3d: "character", subject, height, dress, first });
const C = (id: string, name: string, subject: string, dress: string[], first = false, height = 1.4): Seed => ({ id, name, kind3d: "creature", subject, height, dress, first });
const P = (id: string, name: string, subject: string, dress: string[], first = false, height = 1.2, kind3d: CastKind = "prop"): Seed => ({ id, name, kind3d, subject, height, dress, first });

/** The cast of each kit, in the order money is spent on it. Names and looks are Promis's own. */
const SEEDS: Record<string, (w: string) => Seed[]> = {
  moba: () => [
    H("moba-ember", "Ember Witch", "a fire mage hero with a tall staff and a flowing robe", ["figure-mage"]),
    H("moba-warden", "Iron Warden", "an armoured tank hero with a great shield and a heavy helm", ["figure-tank"]),
    H("moba-tide", "Tidecaller", "a support healer hero with a coral staff and a shell pendant", ["figure-healer"]),
    H("moba-gale", "Gale Archer", "a marksman hero with a longbow and a light cloak", ["figure-scout"]),
    H("moba-shade", "Shade Dancer", "an assassin hero with twin curved blades and a hood", ["figure-rogue"]),
    H("moba-grove", "Grove Keeper", "a bruiser hero of living wood with a stone hammer", ["figure-fighter"]),
    H("moba-minion", "Lane Minion", "a small helmeted foot soldier with a short spear", ["minion"], false, 1.2),
    H("moba-caster", "Caster Minion", "a small robed minion with a glowing orb", ["caster"], false, 1.2),
  ],
  dungeon: () => [
    H("dungeon-bulwark", "Bulwark", "a heavily armoured shield guardian", ["figure-tank"]),
    H("dungeon-mender", "Mender", "a healer in light robes with a lantern staff", ["figure-healer"]),
    H("dungeon-duskblade", "Duskblade", "a nimble rogue with two daggers and a scarf over the face", ["figure-rogue"]),
    H("dungeon-stormcaller", "Stormcaller", "a storm mage with a crackling staff", ["figure-mage"]),
    C("dungeon-brute", "Cave Brute", "a hulking horned cave brute with a club", ["brute"], true, 2.4),
    C("dungeon-skulker", "Bone Skulker", "a skeletal lurker with a rusty blade", ["skeleton"], false, 1.8),
    C("dungeon-hexer", "Hexer", "a hunched cave shaman with a bone charm", ["caster"], false, 1.6),
    H("dungeon-captive", "Captive", "a frightened miner in work clothes", ["villager"], false, 1.8),
  ],
  horde: (w) => [
    C("horde-runner", "Runner", `a fast lean ${/zombie/i.test(w) ? "zombie" : "creature"} of the place`, ["figure"], true, 1.8),
    C("horde-brute", "Brute", `a hulking slow ${/zombie/i.test(w) ? "zombie" : "brute"}`, ["brute"], true, 2.4),
    C("horde-spitter", "Spitter", "a robed spitting caster", ["caster"], false, 1.8),
    C("horde-blob", "Blob", "a bouncing jelly blob with eyes", ["blob", "bot"], false, 1.2),
  ],
  towers: () => [
    C("towers-runner", "Runner", "a quick four-legged raider beast", ["quad"], true, 1.2),
    C("towers-brute", "Armoured Brute", "an armoured brute foe", ["brute"], true, 2.2),
    C("towers-flyer", "Flyer", "a winged flying raider", ["flyer"], false, 1.4),
    C("towers-blob", "Splitter", "a jelly blob that splits", ["blob", "bot"], false, 1.2),
  ],
  royale: () => [H("royale-player", "Contender", "a bright arena contender in sporty gear", ["hero"]), H("royale-rival", "Rival", "a rival contender in a contrasting outfit", ["figure-scout"])],
  western: () => [
    C("western-deer", "Deer", "a wild deer", ["deer"], true, 1.5), C("western-boar", "Boar", "a wild boar with tusks", ["boar"], false, 1.0),
    C("western-rabbit", "Rabbit", "a wild rabbit", ["rabbit"], false, 0.4), C("western-wolf", "Wolf", "a grey wolf", ["wolf", "quad"], false, 1.0),
  ],
  "anime-arena": () => [H("arena-rival", "Rival", "a rival martial artist in a dramatic fighting outfit", ["arena-rival"])],
  horror: (w) => [C("horror-stalker", "Stalker", `a tall pale stalking horror of the ${/lab/i.test(w) ? "lab" : /hospital/i.test(w) ? "hospital" : "mansion"}`, ["horror-stalker"], true, 2.4), C("horror-crawler", "Crawler", "a low crawling horror", ["horror-crawler"], false, 0.8), C("horror-mimic", "Mimic", "a mimic disguised as furniture", ["horror-mimic"], false, 1.2), /* POLISH-C: relics and keys */ P("horror-relic", "Relic", `a small old relic from the ${/lab/i.test(w) ? "lab" : /hospital/i.test(w) ? "hospital" : "mansion"}, an heirloom you can carry in one hand`, ["horror-relic"], false, 0.4), P("horror-relic-heavy", "Heavy relic", `a heavy old chest or statue from the ${/lab/i.test(w) ? "lab" : /hospital/i.test(w) ? "hospital" : "mansion"}, carried with both hands`, ["horror-relic-heavy"], false, 0.7), P("horror-key", "Key", "an old iron door key", ["horror-key"], false, 0.3)],
  farm: () => [C("farm-hen", "Hen", "a plump farm hen", ["farm-hen", "farm-chicken"], true, 0.5), C("farm-cow", "Cow", "a friendly farm cow", ["farm-cow"], true, 1.5)],
  /* OWN-FIRST: a road race (not a kart race) gives the player a car of its own, unique to this world, made first and at full quality */
  kart: (w) => (KART_WORDS.test(w) ? [P("kart-kart", "Kart", "a small open racing kart with big chunky wheels and a low seat", ["kart-kart"], true, 0.9, "vehicle"), H("kart-racer", "Racer", "a kart racer in a padded racing suit and a round helmet", ["kart-driver"], false, 1.6)]
    : [{ ...P("race-car", "Your car", "one unique sleek sports race car of its own design, low and wide, a bold original livery with a racing number, four big wheels clearly separate from the body, seen from the side, no driver", ["race-car"], true, 1.2, "vehicle"), forward: "len-z" }]),
  obby: () => [],
  adventure: () => [],
};
/** a kart race (the same words as the track's KART_ASKED, src/lib/stage/track.ts); any other road race is driven in a car */
const KART_WORDS = /\b(go-?karts?|karts?|karting|mario ?kart|item (box|boxes)|power-?ups?|gokart)\b/i;
/** What the engine can wear today: an entry with no stand-in to replace is declared but not paid for (its model would never be seen). */
export const wearable = (e: CastEntry) => e.dress.length > 0;
/** OWN-FIRST: what the player owns and looks at all game, made first and always by the best maker: the player's own car or kart */
export const OWN_FIRST = /^w-kit-(race-car|kart-kart)$/;

/** The world's setting in its own words: what follows its last "in", "on" or "at" ("a jungle temple"), else its first words. Only the setting and the
 * style go into a picture, so two worlds of one style and setting ask for the same figure and the cache gives the second one for free. */
export const settingOf = (w: string) => { const t = w.replace(/\s+/g, " ").trim().toLowerCase(), m = t.match(/\b(?:in|on|at|inside)\s+((?:an?|the)\s+)?([^,.;]+)$/); return (m ? m[2] : t).replace(/\b(game|world|map|level)s?\b/g, "").replace(/\s+/g, " ").trim().slice(0, 48); };
const words = (bp: Blueprint, w: string) => { const style = (bp as { render?: { style?: string } }).render?.style; return [settingOf(w), style ? `${style} style` : ""].filter(Boolean).join(", "); };
const methodOf = (k: CastKind): CastMethod => (k === "character" ? "figure-views" : k === "creature" ? "creature-views" : k === "vehicle" ? "views" : "sheet");

/** The cast a kit asks for in this world, each entry's picture words carrying the world's words and style. */
export function kitCast(kit: string, bp: Blueprint, w: string): CastEntry[] {
  const seeds = (SEEDS[kit] ?? (() => []))(w), ctx = words(bp, w);
  return seeds.map((s) => ({ id: s.id, name: s.name, kind3d: s.kind3d, method: methodOf(s.kind3d), rig: s.kind3d === "character", prompt: `${s.subject}, for ${ctx}`.slice(0, 260), height: s.height, dress: s.dress, first: s.first, ...((s as { forward?: string }).forward ? { forward: (s as { forward?: string }).forward } : {}) }));
}

/** The kit's cast set on the blueprint as ordinary assets to make (generationsOf picks them up), first-world entries first. */
export function withKitCast(bp: Blueprint, w: string): Blueprint {
  const kit = (bp as { kit?: string }).kit; if (!kit || (bp as { kitCast?: unknown[] }).kitCast) return bp;
  const cast = kitCast(kit, bp, w).filter(wearable).sort((a, b) => Number(b.first) - Number(a.first));
  if (!cast.length) return bp;
  const item = (c: CastEntry): KitCastItem => ({ ...c, asset: { route: "generate", prompt: c.prompt, provider: c.kind3d === "character" || c.kind3d === "creature" || OWN_FIRST.test("w-kit-" + c.id) ? "tripo" : "trellis" } });
  /* the first world pays only for what the player meets first; the rest waits on the blueprint until "make the models" asks for it */
  (bp as { kitCast?: KitCastItem[] }).kitCast = cast.filter((c) => c.first).map(item);
  (bp as { kitCastLater?: KitCastItem[] }).kitCastLater = cast.filter((c) => !c.first).map(item);
  return bp;
}

/** "make the models": the waiting cast (all, or the ids given) joins what is made. Returns how many joined. */
export function promoteKitCast(bp: Blueprint, ids?: string[]): number {
  const b = bp as { kitCast?: KitCastItem[]; kitCastLater?: KitCastItem[] }, later = b.kitCastLater ?? []; if (!later.length) return 0;
  const take = later.filter((c) => !ids || ids.includes(c.id)); if (!take.length) return 0;
  b.kitCast = [...(b.kitCast ?? []), ...take]; b.kitCastLater = later.filter((c) => !take.includes(c)); return take.length;
}

/** The kit's money plan: what the first world makes (in order, while it fits) and what waits, with the cost of each by the given prices. */
export interface CastPrices { picture: number; turnaround: number; tripo: number; rig: number; sheetPicture: number; trellis: number }
export interface CastPlanLine { id: string; method: CastMethod; usd: number; when: "first" | "later" }
export function planKitCast(cast: CastEntry[], p: CastPrices, budgetUsd: number, spentUsd = 0): { lines: CastPlanLine[]; firstUsd: number; laterUsd: number } {
  const cost = (c: CastEntry) => +(c.method === "figure-views" ? p.turnaround + p.tripo + (c.rig ? p.rig : 0) : c.method === "creature-views" ? p.turnaround + p.tripo : c.method === "views" ? p.turnaround + p.trellis : p.sheetPicture / 6 + p.trellis).toFixed(3);
  const lines: CastPlanLine[] = []; let used = spentUsd, firstUsd = 0, laterUsd = 0;
  for (const c of [...cast].sort((a, b) => Number(b.first) - Number(a.first))) { const usd = cost(c), fits = c.first && used + usd <= budgetUsd + 1e-9; if (fits) { used += usd; firstUsd += usd; } else laterUsd += usd; lines.push({ id: c.id, method: c.method, usd, when: fits ? "first" : "later" }); }
  return { lines, firstUsd: +firstUsd.toFixed(3), laterUsd: +laterUsd.toFixed(3) };
}

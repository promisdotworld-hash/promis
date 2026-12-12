/* LIVE-FIX 3: a kit's own land wins over the generic island.
   Live test worlds (a sky obby, a candy kart race, an anime duel on a floating rock) were all laid on the same green or pink island with a
   village, a harbour with piers and stone lanterns, because the land is planned from the words before the kit is laid and nothing took the
   village away again. A kit that is its own place (a course, a track, an arena) keeps only what its words ask for: no houses, piers or
   shrines unless asked, and a course in the sky is the whole world, with nothing under it but the drop. */
import type { Blueprint } from "@/lib/visual/blueprint";
import { landmarkAsked } from "@/lib/visual/blueprint";

/** kits whose game is their own place: the open world round them is scenery only (LIVE-FIX 5: the MOBA map and the tower defence road too) */
export const KIT_OWNS_LAND = new Set(["obby", "kart", "anime-arena", "moba", "towers"]);
/** LIVE-FIX 5: kits whose game wants a settled place, kept, but only the kind of place their words and kit are: a frontier town, a farmstead,
    a place to loot. Shrines, torii and pagodas only where asked; piers and quays only by named water; the farm a farmstead, not a village. */
export const KIT_KEEPS_TOWN = new Set(["western", "royale", "horde", "farm"]);
/** kits whose game is one building (the haunted house, the dungeon): the land round it is quiet, no village or harbour unless asked */
export const KIT_ONE_PLACE = new Set(["horror", "dungeon"]);
/** the words name a waterfront (then piers and quays stay) */
export const ASKS_WATERFRONT = /\b(harbou?r|port|docks?|piers?|quay|wharf|jetty|fishing|boats?|marina|hamn|brygga|kaj)\b/i;
/** the words ask for a castle or fort (tower defence keeps its keep) */
const ASKS_KEEP = /\b(castle|fort\w*|keep|citadel|stronghold|walls?|slott|borg|fästning)\b/i;
const FOREIGN = /shrine|temple|pagoda|torii/i, WATERFRONT = /pier|dock|jetty|quay|harbou?r|mooring|bollard|boat/i, HOME = /house|home|cottage|hut|inn|tavern/i, KEEP = /tower|hall|gate|wall|keep|castle|fort/i;
/** the words ask for a settled place (then the village stays) */
export const ASKS_TOWN = /\b(village|town|city|hamlet|houses?|homes?|harbou?r|port|docks?|piers?|market|bazaar|street|shops?|by|byn|stad|staden|hamn|hus|marknad|gata)\b/i;
/** the words put the game in the sky with no ground (then the land goes too) */
export const ASKS_SKY = /\b(in the sky|in the clouds|above the clouds|sky ?(course|obby|island|islands|platforms?|world|parkour)|no ground|floating (platforms?|blocks?|course)|i himlen|i luften|i molnen|ovanför molnen)\b/i;
/** built things that make a place a village, a harbour or a shrine */
const SETTLED = /house|home|cottage|hut|inn|tavern|shop|stall|warehouse|hall|manor|pier|dock|jetty|quay|harbou?r|market|barn|chapel|shrine|temple|pagoda|torii|lantern|banner|well\b|fence|bench|cart\b|crate|barrel|boat|mooring|bollard/i;
const settled = (t: { kind?: string; family?: string; id?: string }) => SETTLED.test(`${t.kind ?? ""} ${t.family ?? ""}`);

type Script = { settle?: { kind?: string }[]; void?: boolean; sea?: number | null; base?: number };

/** The land a kit's world stands on: the village taken away unless asked; a sky course alone in the sky. A no-op for other kits. */
export function kitLand(bp: Blueprint, words: string): Blueprint {
  const kit = (bp as { kit?: string }).kit; if (!kit || bp.mode === "interior") return bp;
  if (KIT_KEEPS_TOWN.has(kit) || KIT_ONE_PLACE.has(kit)) return townLand(bp, words, kit);
  if (!KIT_OWNS_LAND.has(kit)) return bp;
  const w = String(words), town = ASKS_TOWN.test(w), sky = kit === "obby" && (ASKS_SKY.test(w) || (bp as { frame?: { edge?: string } }).frame?.edge === "void");
  const out = { ...bp, terrain: { ...bp.terrain } } as Blueprint; const fmt = (out.terrain as { format?: { script?: Script } }).format;
  const script = fmt?.script ? ({ ...fmt.script } as Script) : null;
  if (!town) {
    const keep = kit === "towers" && ASKS_KEEP.test(w) ? (t: { kind?: string; family?: string }) => KEEP.test(`${t.kind ?? ""} ${t.family ?? ""}`) && !HOME.test(`${t.kind ?? ""}`) : () => false; /* the castle the goblins march on stays */
    out.structures = (bp.structures ?? []).filter((t) => !settled(t) || keep(t));
    out.props = (bp.props ?? []).filter((t) => !settled(t));
    out.landmarks = (bp.landmarks ?? []).filter((t) => !settled(t) || keep(t));
    out.paths = (bp.paths ?? []).filter((p) => p.kind !== "quay");
    if (script) script.settle = [];
    const fam = new Set([...out.structures, ...out.props, ...out.landmarks].map((t) => t.family));
    out.families = (bp.families ?? []).filter((f) => fam.has(f.id) || !SETTLED.test(`${f.kind} ${f.id} ${f.name}`));
  }
  if (sky) {
    /* the course is the world: nothing to build round it, no sea under it, no far land, and a clear sky to see the next platform */
    out.structures = []; out.props = []; out.landmarks = []; out.paths = []; out.water = null;
    out.vegetation = (bp.vegetation ?? []).map((v) => ({ ...v, spots: [] }));
    if (script) { script.settle = []; script.void = true; script.sea = null; }
    (out as { skyline?: unknown }).skyline = undefined;
    const P = out.palette as unknown as Record<string, string>;
    (out as { frame?: unknown }).frame = { kind: "void", edge: "void", low: P.grass ?? "#cfe8ff", high: P.rock ?? "#ffffff" };
    out.style = { ...out.style, fogDensity: Math.min(out.style.fogDensity ?? 0.002, 0.0012) };
    out.effects = { ...out.effects, clouds: true, grass: false };
    const ob = (out as { obby?: { sky?: boolean } }).obby; if (ob) (out as { obby?: unknown }).obby = { ...ob, sky: true };
  }
  if (script && fmt) (out.terrain as { format?: unknown }).format = { ...fmt, script };
  return out;
}

/** LIVE-FIX 5: the land of a kit that keeps a settled place, or that is one building. Before, every kit's world was the same island village with
    a harbour, stone lanterns and a shrine: a haunted hospital stood in 45 houses round a harbour, a farm was a village of 17 houses. */
function townLand(bp: Blueprint, words: string, kit: string): Blueprint {
  const w = String(words), town = ASKS_TOWN.test(w), water = ASKS_WATERFRONT.test(w), one = KIT_ONE_PLACE.has(kit);
  const out = { ...bp, terrain: { ...bp.terrain } } as Blueprint; const fmt = (out.terrain as { format?: { script?: Script } }).format;
  const script = fmt?.script ? ({ ...fmt.script } as Script) : null;
  const txt = (t: { kind?: string; family?: string }) => `${t.kind ?? ""} ${t.family ?? ""}`;
  let homes = 0; const cap = one && !town ? 0 : kit === "farm" && !town ? 3 : Infinity; /* a farmstead is a farmhouse and a cottage or two, not a village */
  const ok = (t: { kind?: string; family?: string }) => {
    const k = txt(t);
    if (FOREIGN.test(k) && !landmarkAsked("shrine", w)) return false;
    if (WATERFRONT.test(k) && !water) return false;
    if (one && !town && SETTLED.test(k)) return false;
    if (HOME.test(t.kind ?? "") && !/barn|farm\b|stable|silo|mill/i.test(t.kind ?? "")) { homes++; return homes <= cap; } /* by its kind: a barn's family can read "farmhouse" */
    return true;
  };
  out.structures = (bp.structures ?? []).filter(ok);
  out.props = (bp.props ?? []).filter((t) => { const k = txt(t); return !(FOREIGN.test(k) && !landmarkAsked("shrine", w)) && !(WATERFRONT.test(k) && !water) && !(one && !town && SETTLED.test(k)); });
  out.landmarks = (bp.landmarks ?? []).filter((t) => { const k = txt(t); return !(FOREIGN.test(k) && !landmarkAsked("shrine", w)) && !(WATERFRONT.test(k) && !water) && !(one && !town && SETTLED.test(k)); });
  if (!water) out.paths = (bp.paths ?? []).filter((p) => p.kind !== "quay");
  if (script) {
    const st = (script as { settle?: { kind?: string }[] }).settle ?? [];
    script.settle = one && !town ? [] : st.filter((x) => (water || x.kind !== "harbour") && (kit !== "farm" || town || x.kind === "farms"));
  }
  const fam = new Set([...out.structures, ...out.props, ...out.landmarks].map((t) => t.family));
  out.families = (bp.families ?? []).filter((f) => fam.has(f.id) || !SETTLED.test(`${f.kind} ${f.id} ${f.name}`));
  if (script && fmt) (out.terrain as { format?: unknown }).format = { ...fmt, script };
  return out;
}

/**
 * Front W, round 8: a place is not three house types cloned. Every house of a planned world gets a role of the place (the inn, the smithy,
 * the bakery, a barn; a lab, a hangar, a canteen), read from the world's own words and its era, and a shape of its own by seed:
 * storeys, roof form and one add-on. Nothing is recoloured: the variation is in form only. The engine shapes its stand-in by them
 * (bpwBuilding in engine/src/99999-blueprint-world.js) and the kit can make one model per role (structures[].role).
 */
import type { Blueprint } from "./blueprint";
import type { WorldScript } from "./worldscript";

type Role = { role: string; kind?: "hall" | "warehouse" | "tower" | "shrine"; storeys: [number, number]; roof: ("hip" | "gable" | "flat" | "dome" | "shed")[]; addon: string[]; scale: number; where: "centre" | "rim" | "any"; once?: boolean };
const OLD: Role[] = [
  { role: "inn", storeys: [2, 3], roof: ["gable", "hip"], addon: ["sign", "porch", "chimney"], scale: 1.12, where: "centre", once: true },
  { role: "smithy", storeys: [1, 1], roof: ["shed", "gable"], addon: ["chimney", "lean-to"], scale: 0.95, where: "centre", once: true },
  { role: "bakery", storeys: [1, 2], roof: ["gable"], addon: ["chimney", "awning"], scale: 0.92, where: "centre", once: true },
  { role: "chapel", kind: "shrine", storeys: [1, 1], roof: ["gable"], addon: ["steeple"], scale: 1.0, where: "centre", once: true },
  { role: "market hall", kind: "hall", storeys: [1, 2], roof: ["hip"], addon: ["porch"], scale: 1.1, where: "centre", once: true },
  { role: "workshop", storeys: [1, 2], roof: ["gable", "shed"], addon: ["lean-to", "awning"], scale: 0.98, where: "any" },
  { role: "townhouse", storeys: [2, 3], roof: ["gable", "hip"], addon: ["chimney", "dormer"], scale: 0.96, where: "centre" },
  { role: "cottage", storeys: [1, 1], roof: ["hip", "gable"], addon: ["chimney", "porch", "none"], scale: 0.88, where: "any" },
  { role: "storehouse", kind: "warehouse", storeys: [1, 2], roof: ["gable"], addon: ["none"], scale: 1.05, where: "rim" },
  { role: "barn", kind: "warehouse", storeys: [1, 1], roof: ["gable"], addon: ["lean-to"], scale: 1.1, where: "rim" },
  { role: "stable", storeys: [1, 1], roof: ["shed"], addon: ["lean-to", "none"], scale: 0.95, where: "rim", once: true },
  { role: "watch house", kind: "tower", storeys: [2, 3], roof: ["hip"], addon: ["none"], scale: 0.8, where: "rim", once: true },
];
/* fixer F3: a dry land has its own houses (clay, flat and domed roofs), never the inn, bakery and chapel of a northern village: the owner's desert canyon was made a smithy, a chapel and a barn */
const DRY: Role[] = [
  { role: "caravanserai", kind: "hall", storeys: [1, 2], roof: ["flat"], addon: ["porch"], scale: 1.15, where: "centre", once: true },
  { role: "well house", storeys: [1, 1], roof: ["dome", "flat"], addon: ["awning"], scale: 0.85, where: "centre", once: true },
  { role: "clay house", storeys: [1, 2], roof: ["flat"], addon: ["awning", "none"], scale: 0.92, where: "any" },
  { role: "potter's house", storeys: [1, 1], roof: ["flat"], addon: ["lean-to"], scale: 0.9, where: "any", once: true },
  { role: "weaver's house", storeys: [1, 2], roof: ["flat"], addon: ["awning"], scale: 0.95, where: "centre", once: true },
  { role: "granary", kind: "warehouse", storeys: [1, 2], roof: ["dome"], addon: ["none"], scale: 1.0, where: "rim", once: true },
  { role: "domed shrine", kind: "shrine", storeys: [1, 1], roof: ["dome"], addon: ["none"], scale: 1.0, where: "centre", once: true },
  { role: "goat pen house", storeys: [1, 1], roof: ["shed", "flat"], addon: ["lean-to"], scale: 0.9, where: "rim", once: true },
  { role: "lookout post", kind: "tower", storeys: [2, 3], roof: ["flat"], addon: ["none"], scale: 0.8, where: "rim", once: true },
];
/* fixer F7: a candy place has its own houses (gingerbread, cake towers, sweet shops), never the inn, chapel and cottage of a northern village: the owner's candy kingdom stood as cached cottages and a chapel */
const CANDY: Role[] = [
  { role: "cake hall", kind: "hall", storeys: [2, 3], roof: ["dome", "hip"], addon: ["none"], scale: 1.15, where: "centre", once: true },
  { role: "sweet shop", storeys: [1, 2], roof: ["gable"], addon: ["awning", "sign"], scale: 0.95, where: "centre" },
  { role: "gingerbread house", storeys: [1, 2], roof: ["gable"], addon: ["chimney", "porch"], scale: 0.9, where: "any" },
  { role: "candy workshop", storeys: [1, 2], roof: ["shed", "gable"], addon: ["chimney"], scale: 1.0, where: "any", once: true },
  { role: "lollipop tower", kind: "tower", storeys: [2, 3], roof: ["dome"], addon: ["none"], scale: 0.85, where: "rim", once: true },
  { role: "toffee mill", kind: "warehouse", storeys: [1, 2], roof: ["gable"], addon: ["lean-to"], scale: 1.05, where: "rim", once: true },
  { role: "cupcake cottage", storeys: [1, 1], roof: ["dome"], addon: ["none"], scale: 0.85, where: "any" },
  { role: "chocolate store", kind: "warehouse", storeys: [1, 1], roof: ["flat"], addon: ["none"], scale: 1.0, where: "rim", once: true },
];
const NOW: Role[] = [
  { role: "shop", storeys: [1, 2], roof: ["flat"], addon: ["awning", "sign"], scale: 0.95, where: "centre" },
  { role: "cafe", storeys: [1, 1], roof: ["flat", "shed"], addon: ["awning"], scale: 0.9, where: "centre", once: true },
  { role: "apartments", storeys: [3, 4], roof: ["flat"], addon: ["tank", "antenna"], scale: 1.05, where: "centre" },
  { role: "office", storeys: [3, 4], roof: ["flat"], addon: ["antenna"], scale: 1.1, where: "centre", once: true },
  { role: "garage", kind: "warehouse", storeys: [1, 1], roof: ["flat"], addon: ["none"], scale: 1.0, where: "rim" },
  { role: "school", kind: "hall", storeys: [2, 2], roof: ["flat", "hip"], addon: ["porch"], scale: 1.1, where: "any", once: true },
  { role: "clinic", storeys: [1, 2], roof: ["flat"], addon: ["sign"], scale: 1.0, where: "any", once: true },
  { role: "warehouse", kind: "warehouse", storeys: [1, 2], roof: ["shed"], addon: ["none"], scale: 1.12, where: "rim" },
  { role: "house", storeys: [1, 2], roof: ["gable", "hip"], addon: ["chimney", "porch", "none"], scale: 0.9, where: "any" },
  { role: "diner", storeys: [1, 1], roof: ["flat"], addon: ["sign", "awning"], scale: 0.95, where: "any", once: true },
];
const FUTURE: Role[] = [
  { role: "hab module", storeys: [1, 2], roof: ["dome", "flat"], addon: ["antenna", "none"], scale: 0.92, where: "any" },
  { role: "lab", storeys: [1, 2], roof: ["flat"], addon: ["dish", "antenna"], scale: 1.0, where: "centre", once: true },
  { role: "canteen", storeys: [1, 1], roof: ["dome"], addon: ["none"], scale: 1.05, where: "centre", once: true },
  { role: "greenhouse", storeys: [1, 1], roof: ["dome"], addon: ["none"], scale: 1.0, where: "any", once: true },
  { role: "hangar", kind: "warehouse", storeys: [1, 2], roof: ["shed"], addon: ["none"], scale: 1.15, where: "rim" },
  { role: "depot", kind: "warehouse", storeys: [1, 1], roof: ["flat"], addon: ["tank"], scale: 1.05, where: "rim" },
  { role: "comms post", kind: "tower", storeys: [2, 3], roof: ["flat"], addon: ["dish"], scale: 0.8, where: "rim", once: true },
  { role: "clinic", storeys: [1, 2], roof: ["flat"], addon: ["sign"], scale: 0.98, where: "any", once: true },
  { role: "workshop", storeys: [1, 2], roof: ["flat", "shed"], addon: ["tank", "antenna"], scale: 1.0, where: "any" },
  { role: "tower block", storeys: [4, 5], roof: ["flat"], addon: ["antenna"], scale: 1.0, where: "centre" },
];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const FIXED = /^lm-|wall|gate|tower|pier|quay|dock|lift|mast|sign|bridge|stall/;
/** The roles a place of these words would have, in the order they are handed out. A word of the sentence that names a building comes first. */
export function rolesFor(words: string, theme: string[] = []): Role[] { const t = `${words} ${theme.join(" ")}`.toLowerCase(), era = /candy|sweets?\b|sugar|gingerbread|lollipop|chocolate|\bcakes?\b|cupcake|marshmallow|gumdrop|godis|socker|pepparkak/.test(t) ? CANDY : /future|neon|cyber|space|moon|mars|martian|lunar|colony|station|robot|sci/.test(t) ? FUTURE : /desert|canyon|oasis|dunes?\b|sahara|bazaar|caravan|\bmesa\b|badlands|arid|adobe|pueblo|egypt|arabian/.test(t) && !/medieval|viking|samurai|castle|snow/.test(t) ? DRY : /modern|\bcity\b|suburb|motel|highway|diner|\bmall\b|skyscraper|subway/.test(t) && !/medieval|ancient|viking|samurai|pirate|castle/.test(t) ? NOW : OLD;
  const named = era.filter((r) => t.includes(r.role)); return [...named, ...era.filter((r) => !named.includes(r))]; }
export function withRoles(bp: Blueprint, s: WorldScript, words = ""): Blueprint { if (s.rooms?.length) return bp;
  const st = bp.structures as unknown as { id: string; kind: string; x: number; z: number; size?: number; note?: string; role?: string; variant?: { storeys: number; roof: string; addon: string } }[], houses = st.filter((b) => b.kind === "house" && !FIXED.test(b.id) && !b.role); if (houses.length < 3) return bp;
  const roles = rolesFor(`${words.split(/\n(?:Vision|Places|Hero|Look|Build first|Brief): /)[0]} ${s.name ?? ""}`, ((s as unknown as { theme?: string[] }).theme) ?? []), seed = (bp.seed ?? 1) | 0, settle = (s.settle ?? []) as unknown as { x: number; z: number; r: number }[];
  const centreOf = (b: { x: number; z: number }) => { let best = { d: 1e9, r: 40 }; for (const t of settle) { const d = Math.hypot(t.x - b.x, t.z - b.z); if (d < best.d) best = { d, r: t.r }; } return best.d / Math.max(10, best.r); };
  const order = [...houses].sort((a, b) => centreOf(a) - centreOf(b) || (a.id < b.id ? -1 : 1)), used = new Map<string, number>(), n = order.length;
  order.forEach((b, i) => { const zone = i < n * 0.4 ? "centre" : i >= n * 0.7 ? "rim" : "any", pool = roles.filter((r) => (r.where === zone || r.where === "any" || zone === "any") && !(r.once && used.has(r.role)));
    /* the least used role that fits where the house stands: at least eight roles in a place of ten houses */ pool.sort((p, q) => (used.get(p.role) ?? 0) - (used.get(q.role) ?? 0) || (p.where === zone ? -1 : 0) - (q.where === zone ? -1 : 0)); const r = pool[0] ?? roles[i % roles.length], h = hash(`${b.id}|${seed}|${r.role}`);
    used.set(r.role, (used.get(r.role) ?? 0) + 1); b.role = r.role; b.variant = { storeys: r.storeys[0] + (h % (r.storeys[1] - r.storeys[0] + 1)), roof: r.roof[(h >>> 4) % r.roof.length], addon: r.addon[(h >>> 9) % r.addon.length] };
    /* the kind stays what the plan gave (the engine's ways, the kit's pools and the walker know a house as a house); the role says what it is */ if (b.size) b.size = Math.round(b.size * Math.min(1, r.scale) * (0.92 + ((h >>> 14) % 9) / 100) * 100) / 100; /* a role never grows a house past its lot: the lots, the lanes and the first view were laid for the size the plan gave */ if (r.once && !b.note) b.note = `the ${r.role}`; });
  (bp as unknown as { roles?: string[] }).roles = [...used.keys()]; return bp; }

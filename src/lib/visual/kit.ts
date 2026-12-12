import type { AssetRoute, Blueprint } from "./blueprint";
import type { StyleLock } from "./schema";
import { kitFromLibrary } from "./library";

/**
 * A world's kit: the kinds of things it is built of (its trees, bushes, rocks, buildings), each made once as the world's own model, drawn
 * from the world's own painting (or the creator's picture), so everything in it shares one look. The kit replaces the engine's generic and
 * library things; copies of a kind share its model, so a world of a hundred trees costs one tree. Kinds past the budget keep what they had.
 */
const VEG: Record<string, string> = { round: "tree", tall: "tall tree", pine: "pine tree", giant: "great ancient tree", bush: "bush" };
export function kitify(bp: Blueprint, provider: string, max = 8, total = 10, o: { keepLibrary?: boolean } = {}): { bp: Blueprint; kinds: string[] } {
  const made = new Map<string, AssetRoute>(), kinds: string[] = [];
  /* what is air, light or weather in the picture (falling petals, mist, rays) is an effect of the engine, never a model */
  const FX = /petal|mist|fog|smoke|haze|light|ray|beam|sparkle|glow|cloud|rain|snow|leaves? fall|falling|dust|bubble|firefl/i;
  bp.props = bp.props.filter((p) => !(FX.test(p.kind) || FX.test(p.family)));
  const get = (key: string, prompt: string): AssetRoute | null => { const had = made.get(key); if (had) return had; if (made.size >= max) return null; const a: AssetRoute = { route: "generate", prompt, provider, status: "planned" }; made.set(key, a); kinds.push(key); return a; };
  /* the plants first (they are most of what is seen), then the buildings, then the rocks */
  for (const v of [...bp.vegetation].sort((a, b) => b.spots.length - a.spots.length)) { if (v.model || !v.spots.length) continue; const name = VEG[v.kind] ?? "tree", a = get(`plant:${v.kind}`, `${name}, exactly as the ${v.kind === "bush" ? "bushes" : "trees"} look in the reference picture`); if (a) (v as { model?: AssetRoute }).model = a; }
  for (const s of bp.structures) { if (s.kind === "bridge" || s.asset.route === "generate" || (o.keepLibrary && s.asset.route === "library")) continue; const a = get(`building:${s.kind}`, `${s.kind}, a building exactly in the style of the buildings in the reference picture`); if (a) s.asset = a; }
  for (const p of bp.props) { if (p.asset.route === "generate" || (o.keepLibrary && p.asset.route === "library")) continue; const k = p.kind === "rocks" ? "rocks" : p.kind; const a = get(`prop:${k}`, k === "rocks" ? "a cluster of rocks, exactly as the rocks look in the reference picture" : `${k}, exactly in the style of the reference picture`); if (a) p.asset = a; }
  /* the whole world stays within a budget of made kinds (the hero and the first play apart): kinds planned before the kit, past it, are built by the engine */
  const prompts = new Set([...made.values()].map((a) => (a as { prompt: string }).prompt)), keep = (a: AssetRoute) => { if (a.route !== "generate") return true; if (prompts.has(a.prompt)) return true; if (prompts.size >= total) return false; prompts.add(a.prompt); return true; };
  for (const s of bp.structures) if (!keep(s.asset)) s.asset = { route: "procedural", builder: s.kind };
  for (const p of bp.props) if (!keep(p.asset)) p.asset = { route: "procedural", builder: p.kind === "rocks" ? "rock" : p.kind };
  for (const v of bp.vegetation) { const m = (v as { model?: AssetRoute }).model; if (m && !keep(m)) delete (v as { model?: AssetRoute }).model; }
  for (const f of bp.families ?? []) if (f.kind !== "character" && f.asset && !keep(f.asset)) f.asset = { route: "procedural", builder: f.kind };
  return { bp, kinds };
}
/** How a world is painted on this deployment: not at all (default), as its horizon with its own kit, or as a whole painted place. */
/* off unless asked for (PROMIS_PAINT=horizon or full): a painted horizon turned the engine's own sky, mountains and birds off and left a small island in a painting */
/* the painting was made with fal, which Promis does not use any more: worlds are never painted */
export const paintMode = (_env: Record<string, string | undefined>): "horizon" | "full" | "off" => "off";

/** Whether worlds are built from the library first on this deployment (PROMIS_KIT=library); otherwise every kind is made new. */
export const libraryKit = (env: Record<string, string | undefined>) => env.PROMIS_KIT === "library";
/** A world's kit: from the library first (recoloured to the world, new models only for what the library lacks, two at most), or all made new. */
export function buildKit(bp: Blueprint, provider: string, o: { lock?: StyleLock | null; words?: string; env?: Record<string, string | undefined> } = {}): { bp: Blueprint; kinds: string[]; library?: string[] } {
  if (o.lock && libraryKit(o.env ?? process.env)) { const lib = kitFromLibrary(bp, o.lock, o.words ?? ""); const made = kitify(bp, provider, 0, 0, { keepLibrary: true }); /* nothing of the kit is made new: what the library lacks the engine builds, and the first generation's money goes to what makes the world its own (firstGeneration) */ return { ...made, library: lib.used }; }
  return kitify(bp, provider);
}

/**
 * A world assistant change, planned before anything is paid or applied: the operations applied to a copy of the world, what a capped free
 * account's budget leaves made and what stands in, the 3D models it will make, their price, and one line saying what will happen. The same
 * plan is applied after the creator says yes, so what was quoted is what is made.
 */
import type { Blueprint } from "@/lib/visual/blueprint";
import { generationsOf, type Generation } from "@/lib/visual/world";
import { standInFor } from "@/lib/visual/library";
import { produceQuote, makeUsd } from "@/lib/visual/produce";
import type { SceneItem } from "./scene";
import { applyOps, orderOps, untouched, type Applied, type Op } from "./world-agent";

/** The ops applied one after another, their effects merged. */
export function applyAll(bp: Blueprint, items: SceneItem[], ops: Op[], sel: unknown): Applied {
  let a: Applied = { bp, sceneOps: [], grow: false, nextPlace: false, lifeOnly: true, changed: [], touched: untouched() };
  for (const o of orderOps(ops)) { const ai = applyOps(a.bp, items, [o], sel), t = a.touched, u = ai.touched;
    a = { bp: ai.bp, sceneOps: [...a.sceneOps, ...ai.sceneOps], grow: a.grow || ai.grow, nextPlace: a.nextPlace || ai.nextPlace, lifeOnly: a.lifeOnly && ai.lifeOnly, changed: [...a.changed, ...ai.changed],
      touched: { sAdd: [...t.sAdd, ...u.sAdd], pAdd: [...t.pAdd, ...u.pAdd], sRemove: [...t.sRemove, ...u.sRemove], pRemove: [...t.pRemove, ...u.pRemove], sMove: [...t.sMove, ...u.sMove], pMove: [...t.pMove, ...u.pMove], vegAdd: [...t.vegAdd, ...u.vegAdd], vegRemove: [...t.vegRemove, ...u.vegRemove], water: t.water || u.water, land: [...t.land, ...u.land], paths: [...t.paths, ...u.paths] } }; }
  if (!ops.length) a.lifeOnly = false;
  return a;
}

/** A capped account gets as many new models as its budget pays for; the rest stand in as Promis's own (cast, cars, things from the library). */
export function capModels(a: Applied, cap: number): void {
  if (!Number.isFinite(cap)) return; let left = Math.max(0, cap); const keep = new Set<string>();
  for (const g of generationsOf(a.bp)) { if (g.uses.every((u) => u.ref)) continue; const u = makeUsd(g.kind3d, process.env, g.id); if (left >= u - 1e-9) { keep.add(g.prompt); left -= u; } } /* a figure costs its picture and rig too */
  type Has = { asset?: { route: string; prompt?: string; ref?: string } };
  const drop = (x: Has) => { if (x.asset && x.asset.route === "generate" && !x.asset.ref && !keep.has(x.asset.prompt ?? "")) delete x.asset; };
  for (const k of ["npcs", "foes", "vehicles", "pickups", "rides"] as const) for (const x of (a.bp.life?.[k] ?? []) as Has[]) drop(x);
  for (const p of a.bp.props) if (p.asset.route === "generate" && !(p.asset as { ref?: string }).ref && !keep.has((p.asset as { prompt?: string }).prompt ?? "")) p.asset = standInFor(p.note ?? p.family, p.kind === "made-building" ? "building" : "prop");
}

/** The models the change will make (not made before). */
export const freshModels = (bp: Blueprint): Generation[] => generationsOf(bp).filter((g) => g.uses.some((u) => !u.ref));

const nameOf = (prompt: string) => { const t = prompt.replace(/^(a single|one|a|an)\s+/i, "").replace(/^(small |tall |drivable )?(game )?(pickup item|character|creature|vehicle|asset|ride)[:,]?\s*/i, "").split(/[,.:]/)[0].trim(); return t.slice(0, 40); };
const a1 = (n: number, one: string, many: string) => (n === 1 ? `a ${one}` : `${n} ${many}`);

/** One line of what will happen, for the approval card: "A captain, 5 chests, 3 skeletons in 3D, a jeep, a dragon, night with a storm". */
export function summaryOf(ops: Op[], fresh: Generation[]): string {
  const parts: string[] = [];
  for (const o of ops) switch (o.op) {
    case "npc_add": parts.push(o.name || "a person"); break;
    case "foe_add": parts.push(o.kind === "boss" ? `a boss (${o.name})` : `${o.count ?? 5} ${o.name}`); break;
    case "pickup_add": parts.push(`${o.count ?? 8} ${o.name}`); break;
    case "quest_add": parts.push(`the quest "${o.title}"`); break;
    case "vehicle_add": parts.push(a1(o.count ?? 1, o.kind ?? "car", `${o.kind ?? "car"}s`)); break;
    case "ride_add": parts.push(a1(o.count ?? 1, o.kind ?? "glider", `${o.kind ?? "glider"}s`)); break;
    case "hammer_set": parts.push(o.remove ? "the hammer taken away" : "a hammer that smashes, shifts and restores"); break;
    case "thing_add": parts.push(o.type === "restorable" ? `a broken ${o.kind ?? "bridge"} to restore` : o.type === "shiftable" ? `a ${o.kind ?? "block"} to shift` : a1(o.count ?? 1, o.kind ?? "crate", `${o.kind ?? "crate"}s`)); break;
    case "puzzle_add": parts.push(o.kind === "plates" ? "a puzzle of two plates" : "a beam puzzle"); break;
    case "env_set": parts.push([o.time, o.weather && o.weather !== "clear" ? `a ${o.weather}` : ""].filter(Boolean).join(" with ") || "a new sky"); break;
    case "hero_set": parts.push("new moves for the hero"); break;
    case "rules_script": parts.push(o.genre ? ({ race: "a race with laps", waves: "waves to hold off", deliver: "deliveries against the clock", survive: "a survival timer", stealth: "a stealth run", ctf: "capture the flag", farm: "a farm", puzzle: "a lever puzzle" } as Record<string, string>)[o.genre] : "its own rules of play"); break;
    case "rules_set": parts.push(o.timeLimit ? `a ${o.timeLimit} s timer` : "new rules"); break;
    case "structure_add": parts.push(a1(o.count ?? 1, o.kind, `${o.kind}s`)); break;
    case "make": parts.push(o.subject.slice(0, 40)); break;
    case "remove": parts.push(`removing ${o.target.slice(0, 30)}`); break;
    case "move": parts.push(`moving ${o.target.slice(0, 30)}`); break;
    case "scene_edit": parts.push(`changing ${o.target.slice(0, 30)}`); break;
    case "vegetation_remove": parts.push("clearing plants"); break;
    case "vegetation_add": parts.push("planting"); break;
    case "water_set": parts.push("new water"); break;
    case "hazard_add": parts.push(o.water ? `${o.kind ?? "lava"} water` : `a ${o.kind ?? "lava"} zone`); break;
    case "shop_add": parts.push("a shop"); break;
    case "economy_set": parts.push("money"); break;
    case "interior_add": parts.push(`a way inside${o.target ? ` the ${o.target.slice(0, 20)}` : ""}`); break;
    case "grow": parts.push("a larger world"); break;
    case "next_place": parts.push("the next place"); break;
  }
  const made = fresh.length ? `; made in 3D: ${fresh.slice(0, 4).map((g) => nameOf(g.prompt)).join(", ")}${fresh.length > 4 ? ` and ${fresh.length - 4} more` : ""}` : "";
  const line = (parts.join(", ") || "a change") + made; return (line.charAt(0).toUpperCase() + line.slice(1)).slice(0, 240);
}

/** The whole plan of a change: applied to a copy, capped, its models and their price in USD (the same function the world's models step uses). */
export function planChange(bp: Blueprint, items: SceneItem[], ops: Op[], sel: unknown, cap: number): { a: Applied; fresh: Generation[]; modelsUsd: number; summary: string } {
  const a = applyAll(bp, items, ops, sel); capModels(a, cap); const fresh = freshModels(a.bp);
  return { a, fresh, modelsUsd: fresh.length ? produceQuote(fresh).directUsd : 0, summary: summaryOf(ops, fresh) };
}

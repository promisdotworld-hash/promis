/**
 * A world assistant change as live operations for the running world (src/lib/creation/live-ops.ts): what was added, removed or moved, the
 * plants planted or cleared, the water, and what lives in the world. Null when the change needs new land (a larger world, the next place):
 * then the world is opened again.
 */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { LiveOp } from "./live-ops";
import type { Applied } from "./world-agent";

export function liveOpsOf(a: Applied, before: Blueprint): LiveOp[] | null {
  if (a.grow || a.nextPlace) return null;
  const t = a.touched, bp = a.bp, ops: LiveOp[] = [], sById = new Map(bp.structures.map((s) => [s.id, s])), pById = new Map(bp.props.map((p) => [p.id, p]));
  /* new land first: the bridge and what stands on the island come after it */
  for (const f of t.land ?? []) ops.push({ op: "land", kind: f.kind, x: f.x, z: f.z, r: f.r, ...(f.h !== undefined ? { h: f.h } : {}) }); /* the same edit the saved version keeps in bp.terrain.edits; new paths show after a reload */
  for (const id of t.sRemove) ops.push({ op: "structure_remove", id });
  for (const id of t.pRemove) ops.push({ op: "prop_remove", id });
  for (const id of t.sAdd) { const s = sById.get(id); if (s) ops.push({ op: "structure_add", s }); }
  for (const id of t.pAdd) { const p = pById.get(id); if (p) ops.push({ op: "prop_add", p }); }
  for (const id of new Set(t.sMove)) { const s = sById.get(id); if (s && !t.sAdd.includes(id)) ops.push({ op: "structure_move", id, x: s.x, z: s.z, yaw: s.yaw, size: s.size }); }
  for (const id of new Set(t.pMove)) { const p = pById.get(id); if (p && !t.pAdd.includes(id)) ops.push({ op: "prop_move", id, x: p.x, z: p.z, yaw: p.yaw, s: p.s }); }
  for (const r of t.vegRemove) ops.push({ op: "veg_remove", x: r.x, z: r.z, r: r.r, ...(r.families ? { families: r.families } : {}) });
  for (const v of t.vegAdd) { const fam = bp.vegetation.find((x) => x.family === v.family); if (fam && v.spots.length) ops.push({ op: "veg_add", v: { ...fam, spots: v.spots } }); }
  if (t.water && bp.water) ops.push({ op: "water", color: bp.water.color, level: bp.water.level });
  if (JSON.stringify(before.life ?? {}) !== JSON.stringify(bp.life ?? {})) ops.push({ op: "life", life: bp.life ?? {} });
  return ops;
}

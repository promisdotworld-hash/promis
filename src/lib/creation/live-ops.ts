import type { AssetRoute, Blueprint, WorldLife } from "@/lib/visual/blueprint";

/**
 * Live changes to a running engine world. The Lab posts { type: "promis-world-ops", ops, id } to the world frame; the engine applies them in
 * place (nothing reloads, the hero keeps playing) and answers { type: "promis-world-ops-applied", id, ok, applied, failed }. The saved version
 * holds the same changes, so a later reload shows the same world. Made models arrive later through promis-models-ready and swap in.
 */
type S = Blueprint["structures"][0]; type P = Blueprint["props"][0]; type V = Blueprint["vegetation"][0];
export type LiveOp =
  | { op: "structure_add"; s: S } | { op: "structure_remove"; id: string } | { op: "structure_move"; id: string; x: number; z: number; yaw?: number; size?: number }
  | { op: "prop_add"; p: P } | { op: "prop_remove"; id: string } | { op: "prop_move"; id: string; x: number; z: number; yaw?: number; s?: number }
  | { op: "veg_add"; v: V } | { op: "veg_remove"; x: number; z: number; r: number; families?: string[] }
  | { op: "water"; color?: string; level?: number }
  | { op: "life"; life: WorldLife }
  /** a new hero: the current one plays on until the made model arrives (promis-models-ready), then it is swapped in where it stands */
  | { op: "hero"; asset: AssetRoute }
  /** live terrain: raise an island from the sea, add a hill, sink a lake or level an area; r and h in metres */
  | { op: "land"; kind: "island" | "hill" | "lake" | "flatten"; x: number; z: number; r: number; h?: number }
  | { op: "palette"; grass?: string; foliage?: string; ground?: string };
export interface LiveOpsMessage { type: "promis-world-ops"; id: string; ops: LiveOp[] }
export interface LiveOpsApplied { type: "promis-world-ops-applied"; id: string; ok: boolean; applied: number; failed: { op: string; why: string }[] }

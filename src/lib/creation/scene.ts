/**
 * The World Composer's saved state: promis-scene.js in the project, setting globalThis.PROMIS_SCENE = { version, look, items }. The
 * engine (engine/src/99998-composer.js) loads it in any kit game, places each item on the ground, makes it solid and keeps it
 * editable by id. Every change here is a new project version, so undo and rollback are the version history.
 */
export const SCENE_PATH = "promis-scene.js";
export type BehaviorKind = "training" | "drive";
export interface SceneItem { id: string; name: string; ref: string; x: number; z: number; y?: number | null; yaw: number; height: number; scale: number; tint?: string | null; solid: boolean; behaviors: { kind: BehaviorKind; count?: number }[]; asset?: string }
export interface Scene { version: 1; look?: string; items: SceneItem[] }

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export function cleanItem(it: Partial<SceneItem> & { id?: string; ref?: string }): SceneItem | null {
  const id = String(it.id ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 48); if (!id || typeof it.ref !== "string" || !it.ref) return null;
  const ref = it.ref.slice(0, 300); if (!/^(assets\/3d\/[a-z0-9][a-z0-9-]{0,39}\.glb|https:\/\/promis\.world\/games\/[a-z0-9/_-]+\.glb)$/.test(ref)) return null;
  return { id, name: String(it.name ?? id).slice(0, 80), ref, x: num(it.x, 0, -5000, 5000), z: num(it.z, 0, -5000, 5000), y: typeof it.y === "number" ? num(it.y, 0, -500, 2000) : null, yaw: num(it.yaw, 0, -100, 100), height: num(it.height, 1.8, 0.05, 400), scale: num(it.scale, 1, 0.05, 50), tint: typeof it.tint === "string" && /^#[0-9a-f]{6}$/i.test(it.tint) ? it.tint : null, solid: it.solid !== false, behaviors: (it.behaviors ?? []).filter((b) => b && (b.kind === "training" || b.kind === "drive")).slice(0, 4).map((b) => ({ kind: b.kind, count: num(b.count, 4, 1, 12) })), ...(it.asset ? { asset: String(it.asset).slice(0, 48) } : {}) };
}
export function readScene(files: Record<string, string>): Scene {
  const src = files[SCENE_PATH]; if (!src) return { version: 1, items: [] };
  const m = /PROMIS_SCENE\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(src.trim()); if (!m) return { version: 1, items: [] };
  try { const j = JSON.parse(m[1]) as Scene; return { version: 1, look: typeof j.look === "string" ? j.look.slice(0, 20) : undefined, items: (Array.isArray(j.items) ? j.items : []).map(cleanItem).filter((x): x is SceneItem => !!x) }; } catch { return { version: 1, items: [] }; }
}
export const sceneSource = (s: Scene) => `/* The World Composer's placements: written by Promis, editable in the Lab. */\nglobalThis.PROMIS_SCENE = ${JSON.stringify({ version: 1, ...(s.look ? { look: s.look } : {}), items: s.items })};\n`;
/** The project's files with the scene written in, and the page loading it before the game. */
export function withScene(files: Record<string, string>, s: Scene): Record<string, string> {
  const out: Record<string, string> = { ...files, [SCENE_PATH]: sceneSource(s) };
  for (const page of Object.keys(out).filter((k) => /(^|\/)(index|play)\.html$/.test(k))) { const h = out[page]; if (!h.includes(SCENE_PATH) && /<script[^>]+type=["']module["']/i.test(h)) out[page] = h.replace(/<script[^>]+type=["']module["']/i, (m: string) => `<script src="${SCENE_PATH}"></script>\n${m}`); }
  return out;
}

/** The edits a live instruction may make to one placed thing. Applied here, then sent to the running game, then saved. */
export type SceneOp = { op: "add"; item: SceneItem } | { op: "update"; id: string; patch: Partial<Omit<SceneItem, "id">> } | { op: "remove"; id: string };
export function applySceneOps(s: Scene, ops: SceneOp[]): { scene: Scene; changed: string[]; errors: string[] } {
  const items = [...s.items], changed: string[] = [], errors: string[] = [];
  for (const o of ops) {
    if (o.op === "add") { const c = cleanItem(o.item); if (!c) { errors.push(`could not add ${o.item?.id}`); continue; } const i = items.findIndex((x) => x.id === c.id); if (i >= 0) items[i] = c; else items.push(c); changed.push(c.id); }
    else if (o.op === "update") { const i = items.findIndex((x) => x.id === o.id); if (i < 0) { errors.push(`nothing placed is called ${o.id}`); continue; } const c = cleanItem({ ...items[i], ...o.patch, id: o.id }); if (!c) { errors.push(`that change to ${o.id} is not valid`); continue; } items[i] = c; changed.push(c.id); }
    else if (o.op === "remove") { const i = items.findIndex((x) => x.id === o.id); if (i < 0) { errors.push(`nothing placed is called ${o.id}`); continue; } items.splice(i, 1); changed.push(o.id); }
  }
  return { scene: { ...s, items }, changed, errors };
}

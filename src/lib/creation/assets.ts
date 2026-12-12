/**
 * Asset Registry: every image, model and placed thing a project owns, with a stable id, where it came from and where it is stored.
 * One document per project (creation-assets/<project>.json). Images made by Vision Studio are stored as docs and served at
 * /api/assets/<project>/<id>; 3D models are stored where the game loads them (modelFileKey, served at /api/models/<project>/<id>.glb,
 * referenced in the game as assets/3d/<id>.glb). A model keeps the id of the image it was made from, so a picture made in Vision Studio
 * can become a 3D asset, and a 3D asset can be placed in the world, without anyone moving files.
 */
import crypto from "node:crypto";
import { store } from "@/lib/store";

export type AssetType = "image" | "character" | "environment" | "weapon" | "building" | "prop" | "vehicle" | "creature" | "texture" | "material" | "audio" | "animation" | "vfx" | "terrain";
export type AssetSource = "vision-studio" | "image-to-3d" | "visual-world" | "game-models" | "library-promis" | "upload";
export interface AssetVersion { n: number; at: string; storage: string; bytes?: number; note?: string }
export interface Asset {
  id: string; projectId: string; type: AssetType; name: string; prompt?: string;
  source: AssetSource; references: string[]; /** ids of the assets it was made from */ styleId?: string;
  provider?: string; costUsd: number; storage: { kind: "doc" | "model" | "url"; key: string; url: string };
  versions: AssetVersion[]; dependencies: string[]; approval: "draft" | "approved" | "rejected";
  runtime: { format: "png" | "glb" | "url"; triangles?: number; rigged?: boolean; ready: boolean };
  hash: string; /** of what was asked for: the same ask again reuses this asset instead of paying twice */ createdAt: string; updatedAt: string; /** a picture of it for the Asset HUD (the drawing it was made from) */ thumb?: string;
}
const KEY = (p: string) => `creation-assets/${p.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
export const imageKey = (p: string, id: string) => `creation-files/${p.replace(/[^a-zA-Z0-9_-]/g, "_")}/${id.replace(/[^a-z0-9-]/g, "")}.json`;
export const askHash = (...parts: unknown[]) => crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 24);
/** A model id the game accepts in assets/3d/<id>.glb: lower case, digits and dashes, up to 40. */
export const assetId = (name: string, taken: Set<string> = new Set()) => { const base = (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "") || "asset"); let id = base, k = 2; while (taken.has(id)) id = `${base}-${k++}`.slice(0, 40); return id; };

export async function listAssets(project: string): Promise<Asset[]> { return (await store.getDoc<Asset[]>(KEY(project))) ?? []; }
export async function getAsset(project: string, id: string) { return (await listAssets(project)).find((a) => a.id === id) ?? null; }
/** Adds or updates one asset (by id); keeps every earlier version it had. */
export async function putAsset(a: Asset): Promise<Asset> {
  const all = await listAssets(a.projectId), i = all.findIndex((x) => x.id === a.id), now = new Date().toISOString();
  if (i >= 0) { const was = all[i]; a = { ...was, ...a, versions: [...was.versions, ...a.versions.filter((v) => !was.versions.some((w) => w.n === v.n))], createdAt: was.createdAt, updatedAt: now }; all[i] = a; } else all.push({ ...a, createdAt: a.createdAt || now, updatedAt: now });
  await store.putDoc(KEY(a.projectId), all.slice(-2000)); return a;
}
/** The asset made before for exactly this ask, if any: generation is never paid twice for the same thing. */
export async function findByHash(project: string, hash: string) { return (await listAssets(project)).find((a) => a.hash === hash && a.runtime.ready) ?? null; }
export async function findByName(project: string, name: string, types?: AssetType[]) {
  const w = name.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2); if (!w.length) return null;
  const all = (await listAssets(project)).filter((a) => a.runtime.ready && (!types || types.includes(a.type)));
  let best: { a: Asset; s: number } | null = null; for (const a of all) { const aw = a.name.toLowerCase(); const s = w.filter((x) => aw.includes(x)).length / w.length; if (s >= 0.6 && (!best || s > best.s)) best = { a, s }; }
  return best?.a ?? null;
}
export const assetView = (a: Asset) => ({ id: a.id, type: a.type, name: a.name, thumb: a.thumb ?? null, source: a.source, references: a.references, provider: a.provider ?? null, costUsd: a.costUsd, url: a.storage.url, versions: a.versions.length, approval: a.approval, runtime: a.runtime, createdAt: a.createdAt });

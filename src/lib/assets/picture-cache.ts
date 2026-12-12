/* The figure's picture, kept: a picture that passed the gate is stored under its style and its subject (rule 4 of the asset rules: check the
   cache before anything is made new). A hero made again in the same style from the same words is modelled from the picture already drawn,
   so the drawing is paid for once. A creator's own pictures only: a figure's picture is never taken from another creator.
   PROMIS_PICTURE_CACHE=off draws anew every time (as does `fresh`, for a creator who asks for another look). */
import crypto from "node:crypto";
import { store } from "@/lib/store";
import { assetKey, pick, readCache, remember, type CacheEntry } from "./cache";

export interface PictureStore { get(): Promise<Buffer | null>; put(png: Buffer): Promise<void> }
export const pictureCacheOn = (env: Record<string, string | undefined>) => String(env.PROMIS_PICTURE_CACHE ?? "").toLowerCase() !== "off";
export const pictureKey = (lock: { styleId?: string; engineArt?: string }, kind3d: string, prompt: string) => assetKey(lock, `picture-${kind3d}`, prompt);
const docOf = (owner: string, key: string) => `asset-cache/pictures/${crypto.createHash("sha256").update(`${owner}|${key}`).digest("hex").slice(0, 32)}.json`;
type IO = { read: () => Promise<Record<string, CacheEntry[]>>; note: (e: CacheEntry) => Promise<void>; getDoc: (k: string) => Promise<{ base64?: string } | null>; putDoc: (k: string, d: unknown) => Promise<void> };
const live: IO = { read: readCache, note: remember, getDoc: (k) => store.getDoc<{ base64?: string }>(k), putDoc: (k, d) => store.putDoc(k, d) };
/** The kept picture of this figure in this style for this creator: get() before drawing, put() after a picture passed the gate. */
export function figurePictures(lock: { styleId?: string; engineArt?: string }, kind3d: string, prompt: string, owner: string, env: Record<string, string | undefined> = process.env, o: { fresh?: boolean; io?: IO } = {}): PictureStore | undefined {
  if (!pictureCacheOn(env) || !owner) return undefined; const io = o.io ?? live, key = pictureKey(lock, kind3d, prompt), doc = docOf(owner, key);
  return { async get() { if (o.fresh) return null; try { const e = pick(await io.read(), key, owner, { hero: true }); if (!e || e.kind !== "picture" || e.doc !== doc) return null; const d = await io.getDoc(doc); return d?.base64 ? Buffer.from(d.base64, "base64") : null; } catch { return null; } },
    async put(png) { try { if (!png?.length || png.length > 6_000_000) return; await io.putDoc(doc, { base64: png.toString("base64"), bytes: png.length, at: new Date().toISOString() }); await io.note({ key, kind: "picture", doc, owner, shared: false, hero: true, at: new Date().toISOString() }); } catch { /* a picture that cannot be kept is drawn again next time */ } } }; }

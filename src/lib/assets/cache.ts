/**
 * The asset cache: every model, picture and icon Promis has made, under a key of its style and its motif. Looked up before anything is made
 * new, so the same crate in the same look is never paid for twice. It sits beside the style library (the library lists what a creator may
 * place by hand; the cache answers "was exactly this made before?") and keeps the library's rule of ownership: a creator's own always, another
 * creator's only when it was shared or made by Promis for a theme. A hero is never taken from another creator.
 */
import { store } from "@/lib/store";

export interface CacheEntry { key: string; kind: "model" | "icon" | "picture"; /** where it lives: the project and id of a model, or the store key of an icon or picture */ project?: string; id?: string; doc?: string; owner: string; shared: boolean; hero?: boolean; rigged?: boolean; /** who made it (tripoV31, trellis, hunyuan3d...): a figure is reused only when Tripo made it */ maker?: string; at: string }
const KEY = "asset-cache/index.json", MAX = 6000;
const STOP = new Set(["a", "an", "the", "of", "with", "and", "in", "on", "for", "to", "this", "that", "its", "it", "is", "are", "by", "at", "from", "as", "single", "one", "game", "world", "worlds", "style", "whole", "some", "very", "small", "little", "big", "large"]);
const fold = (w: string) => (w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + "y" : w.length > 4 && /(ches|shes|sses|xes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w);
/** The motif of a thing: its kind and the words that say what it is, without filler, plurals folded, in one order. */
export const motifKey = (kind3d: string, prompt: string) => `${kind3d}:${[...new Set(String(prompt).toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(fold))].sort().slice(0, 24).join("-")}`;
export const styleKey = (lock: { styleId?: string; engineArt?: string }) => `${lock.styleId ?? "any"}/${lock.engineArt ?? "any"}`;
export const assetKey = (lock: { styleId?: string; engineArt?: string }, kind3d: string, prompt: string) => `${styleKey(lock)}|${motifKey(kind3d, prompt)}`;

export async function readCache(): Promise<Record<string, CacheEntry[]>> { return (await store.getDoc<Record<string, CacheEntry[]>>(KEY).catch(() => null)) ?? {}; }
/** The entry this creator may use for a key, or null: their own first, then a shared one; never another creator's hero. */
export function pick(cache: Record<string, CacheEntry[]>, key: string, owner: string, o: { hero?: boolean } = {}): CacheEntry | null {
  /* CHAR-Q: a figure made by a lesser maker (cheap scenery makers, an in-house rig of a thin mesh) came out hollow, legs in shreds: only a figure Tripo made
     is ever taken again, for the hero or as anyone's stand-in; every figure cached before this rule had no maker written and is never reused */
  const ok = (e: CacheEntry) => !e.rigged || (!!e.maker && /^tripo/i.test(e.maker));
  const l = (cache[key] ?? []).filter(ok), mine = l.filter((e) => e.owner === owner), open = o.hero ? [] : l.filter((e) => e.shared && e.owner !== owner && !e.hero);
  return mine[mine.length - 1] ?? open[open.length - 1] ?? null; }
/* C33: FIXLIVE40 made the model step run four things at once, and remember() is a read, change and write of one doc: two models
   finishing together each read the old cache and the last write lost the other's entry (asset-rules and audit4-flows caught it). The
   writes now go one after another. */
let rememberChain: Promise<unknown> = Promise.resolve();
export function remember(e: CacheEntry): Promise<void> { const next = rememberChain.then(() => rememberNow(e)); rememberChain = next.catch(() => {}); return next; }
async function rememberNow(e: CacheEntry): Promise<void> {
  const c = await readCache(), l = (c[e.key] ?? []).filter((q) => !(q.owner === e.owner && q.project === e.project && q.id === e.id && q.doc === e.doc)); l.push(e); c[e.key] = l.slice(-6);
  const keys = Object.keys(c); if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete c[k]; await store.putDoc(KEY, c); }

/** What the cache holds, for the report: how many models, icons and pictures, in how many styles, how many open to every creator. */
export function cacheReport(cache: Record<string, CacheEntry[]>): { keys: number; models: number; icons: number; pictures: number; shared: number; styles: number } { const all = Object.values(cache).flat(); return { keys: Object.keys(cache).length, models: all.filter((e) => e.kind === "model").length, icons: all.filter((e) => e.kind === "icon").length, pictures: all.filter((e) => e.kind === "picture").length, shared: all.filter((e) => e.shared).length, styles: new Set(Object.keys(cache).map((k) => k.split("|")[0])).size }; }

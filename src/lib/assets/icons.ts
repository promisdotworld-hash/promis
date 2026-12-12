/**
 * Icons: sixteen at a time on ONE picture, a 4 by 4 grid in the world's style, cut apart and kept. Powers, items and abilities get their icon
 * from here; an icon made before in this style (the cache) is never drawn again.
 */
import sharp from "sharp";
import { store } from "@/lib/store";
import type { StyleLock } from "@/lib/visual/schema";
import { cutSheet } from "./sheet";
import { readCache, pick, remember, assetKey } from "./cache";
import { openaiPictures, openaiPicture, OPENAI_PICTURE_USD, falOn, FAL, urlOf } from "@/lib/creation/fal3d";

type Env = Record<string, string | undefined>;
export const ICONS_MAX = 16;
export const slug = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "icon";
export const iconDoc = (project: string, name: string) => `icons/${project.replace(/[^a-zA-Z0-9_-]/g, "_")}/${slug(name)}.json`;
export const iconUrl = (project: string, name: string) => `/api/projects/${project}/icons?name=${slug(name)}`;
export function iconsPrompt(names: string[], look: string, transparent: boolean): string {
  const rows: string[] = []; for (let r = 0; r < 4; r++) { const row = names.slice(r * 4, r * 4 + 4).map((n, i) => `column ${i + 1}: ${n.replace(/\s+/g, " ").slice(0, 60)}`); if (row.length) rows.push(`Row ${r + 1}: ${row.join("; ")}.`); }
  return `A sheet of game ability and item icons: a perfectly even 4 by 4 grid of square cells, one bold, simple, readable icon centred in each cell with a clear margin round it, one clear symbol per icon, strong silhouette, no text, no letters, no numbers, no frames, no grid lines. ${rows.join(" ")} Cells not named stay empty. ${transparent ? "Fully transparent background." : "Pure flat dark background."} All in one consistent style: ${look}`.slice(0, 3000); }

export interface IconResult { icons: { name: string; url: string; cached: boolean }[]; missing: string[]; usd: number; artist: "openai" | "fal" | "cache" | "none" }
/** Makes (or finds) the icons for up to sixteen names. One picture at most. */
export async function makeIcons(project: string, owner: string, names0: string[], lock: StyleLock, o: { env?: Env; fetcher?: typeof fetch } = {}): Promise<IconResult> {
  const env = o.env ?? process.env, f = o.fetcher ?? fetch, names = [...new Set(names0.map((n) => String(n).trim()).filter(Boolean))].slice(0, ICONS_MAX), cache = await readCache().catch(() => ({})), out: IconResult["icons"] = [], want: string[] = [];
  for (const n of names) { const e = pick(cache, assetKey(lock, "icon", n), owner); const d = e?.doc ? await store.getDoc<{ base64?: string }>(e.doc).catch(() => null) : null; if (d?.base64) { if (e!.doc !== iconDoc(project, n)) await store.putDoc(iconDoc(project, n), d); out.push({ name: n, url: iconUrl(project, n), cached: true }); } else want.push(n); }
  if (!want.length) return { icons: out, missing: [], usd: 0, artist: names.length ? "cache" : "none" };
  const look = [lock.engineArt ? `${lock.engineArt} look.` : "", ...lock.rules.filter((r) => /^(Fidelity|Shapes|Palette):/.test(r))].filter(Boolean).join(" "), clear = openaiPictures(env); let png: Buffer | null = null, usd = 0, artist: IconResult["artist"] = "none";
  if (clear) { try { png = await openaiPicture(iconsPrompt(want, look, true), env, f, { size: "1024x1024", transparent: true }); usd = OPENAI_PICTURE_USD; artist = "openai"; } catch { png = null; } }
  if (!png && falOn(env)) { const r = await f(`https://fal.run/${FAL.draw}`, { method: "POST", headers: { authorization: `Key ${env.FAL_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ prompt: iconsPrompt(want, look, false), num_images: 1, output_format: "png" }) }), u = urlOf(((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>); if (r.ok && u) { png = Buffer.from(await (await f(u)).arrayBuffer()); usd = 0.04; artist = "fal"; } }
  if (!png) return { icons: out, missing: want, usd: 0, artist: "none" };
  const cells = await cutSheet(png, want.length, { grid: 4, size: 128 }), missing: string[] = [];
  for (let i = 0; i < want.length; i++) { const c = cells[i]; if (!c) { missing.push(want[i]); continue; } const small = await sharp(c).png({ compressionLevel: 9 }).toBuffer(), doc = iconDoc(project, want[i]); await store.putDoc(doc, { base64: small.toString("base64"), mime: "image/png", at: new Date().toISOString() });
    await remember({ key: assetKey(lock, "icon", want[i]), kind: "icon", doc, owner, shared: false, at: new Date().toISOString() }).catch(() => {}); out.push({ name: want[i], url: iconUrl(project, want[i]), cached: false }); }
  return { icons: out, missing, usd, artist }; }
export async function readIcon(project: string, name: string): Promise<Buffer | null> { if (!/^[a-zA-Z0-9_-]{6,80}$/.test(project) || !/^[a-z0-9-]{1,40}$/.test(name)) return null; const d = await store.getDoc<{ base64?: string }>(iconDoc(project, name)).catch(() => null); return d?.base64 ? Buffer.from(d.base64, "base64") : null; }

/** Every name a world needs an icon for, on ONE picture of up to sixteen: the hero's powers first (the bar is always in view), then what the
    player gathers, the weapon, what lies about to pick up and what quests ask for. Names only, no doubles. */
export function iconNamesFor(bp: { play?: unknown; life?: unknown }): { names: string[]; powers: number; items: number } { const out: string[] = [], add = (n: unknown) => { const t = String(n ?? "").replace(/\s+/g, " ").trim().slice(0, 40); if (t && !out.some((q) => slug(q) === slug(t)) && out.length < ICONS_MAX) out.push(t); };
  const life = (bp.life ?? {}) as { hero?: { powers?: { name?: string }[] }; pickups?: { name?: string; kind?: string }[]; quests?: { item?: string; collect?: string }[] }, play = (bp.play ?? {}) as { collect?: { name?: string }; weapon?: { name?: string; kind?: string }; key?: { name?: string } };
  for (const q of life.hero?.powers ?? []) add(q.name); const powers = out.length; add(play.collect?.name); add(play.weapon?.name ?? play.weapon?.kind); add(play.key?.name); for (const q of life.pickups ?? []) add(q.name ?? q.kind); for (const q of life.quests ?? []) add(q.item ?? q.collect); return { names: out, powers, items: out.length - powers }; }

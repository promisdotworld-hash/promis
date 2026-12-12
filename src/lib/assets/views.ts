/**
 * Several views (front A, 28 Nov 2026). A figure or a key thing is drawn ONCE as a turnaround: the same subject from the front, its right
 * side, the back and its left side, in a 2 by 2 grid on one picture, so four views cost one drawing. The picture is cut into the four views
 * at one shared scale, judged (four cells, same size, sides that mirror each other, nothing cut), drawn once more when refused, and the model
 * is made from all four: Tripo's multiview-to-model for figures and key things, fal's Trellis multi for a thing made cheaply. When anything
 * on the way fails, the front view alone is used (as before this file), and the log says so.
 * What the makers' own documents say (read 28 Nov 2026):
 *  - Tripo v3 POST /generation/multiview-to-model: inputs is a list of objects with exactly one of front, left, back, right (a URL or a file
 *    token); front is required, at least two views; order does not matter. Priced as image-to-model (H3.1: 30 credits with standard texture).
 *  - fal-ai/hunyuan3d-v3/image-to-3d: input_image_url plus optional back_image_url, left_image_url, right_image_url; multi-view adds 0.15 USD.
 *  - fal-ai/trellis/multi: image_urls (a list), multiimage_algo stochastic or multidiffusion; 0.02 USD a unit.
 * NOT said by Tripo: which side "left" and "right" mean. Here "right" is the subject's own right side. PROMIS_VIEWS_SWAP=on swaps the two.
 */
import sharp from "sharp";
import { styleLine } from "./sheet";
import { gateMode } from "./picture-gate";
import type { PictureStore } from "./picture-cache";
import { TRIPO, FAL, falQueue, falOn, facesFor, openaiPicture, openaiPictures, OPENAI_PICTURE_USD, startModelFromPng, isFigure, type MakerJob } from "@/lib/creation/fal3d";

type Env = Record<string, string | undefined>;
export type ViewName = "front" | "right" | "back" | "left";
/** The cells of the turnaround, row by row: top left the front, top right its right side, bottom left the back, bottom right its left side. */
export const CELL_ORDER: ViewName[] = ["front", "right", "back", "left"];
/** The order Tripo names its views in. */
export const TRIPO_ORDER: ViewName[] = ["front", "left", "back", "right"];
export type Views = Record<ViewName, Buffer>;
type G = { id?: string; hero?: boolean; kind3d: string };
/** A figure is tall: its four views stand side by side in one row on a wide picture (each view twice as tall as in a 2 by 2 grid). Anything else: 2 by 2 on a square. */
export type Layout = "row" | "grid";
export const layoutFor = (kind3d: string): Layout => (kind3d === "character" ? "row" : "grid");
export const sheetSize = (l: Layout) => (l === "row" ? "1536x1024" : "1024x1024");

/** What Tripo makes: the hero, every figure, the weapon, the world's signature thing. */
export const tripoKey = (g: G) => !!g.hero || isFigure(g.kind3d) || /^w-(play-weapon|signature)$/.test(g.id ?? "") || /weapon|hammer|sword|staff/.test(g.id ?? "") || /^w-kit-(race-car|kart-kart)$/.test(g.id ?? "") /* OWN-FIRST: the player's own car */;
/** What makes a place its own beside those: a named landmark, a vehicle or a mount. Made cheaply (Trellis), from four views when drawn alone. */
export const midKey = (g: G) => !tripoKey(g) && (/^(w-)?(kit-)?lm-|landmark|vehicle|ride|mount|\bcar\b|boat|ship|cart/.test(g.id ?? "") || g.kind3d === "vehicle");
/** Four views need an artist that draws a whole sheet (OpenAI's image model) and a maker that takes several views. */
export const viewsCan = (g: G, env: Env) => openaiPictures(env) && (tripoKey(g) ? !!env.TRIPO_API_KEY : falOn(env));
/** How many views a thing is made from. PROMIS_VIEWS=one: always one. Unset: figures and key things four, small things one.
    PROMIS_VIEWS=four: everything that is drawn alone is made from four. A project's own choice (o.project) comes before the env. */
export function viewsFor(g: G, env: Env = process.env, o: { project?: string | null } = {}): 1 | 4 {
  const v = String(o.project ?? env.PROMIS_VIEWS ?? "").toLowerCase(); if (v === "one" || !viewsCan(g, env)) return 1;
  if (isFigure(g.kind3d) && v !== "four") return 1; /* CHAR-Q: a figure is drawn alone on the whole picture, as the showcase heroes were: four views on one sheet left each view a quarter of the picture, the face a few pixels, and the made figures came out crude */
  return tripoKey(g) || midKey(g) || v === "four" ? 4 : 1; }
/** The cache key carries the view count: a model made from four views is not the same thing as one made from one. */
export const viewsSuffix = (n: number) => (n === 4 ? "|v4" : "");

/** What the artist is asked for: the same subject four times, orthographic, same size, each in its own cell. */
export function turnaroundPrompt(kind3d: string, desc: string, look: string, o: { hero?: boolean; layout?: Layout } = {}): string {
  const fig = kind3d === "character", beast = kind3d === "creature", row = (o.layout ?? layoutFor(kind3d)) === "row", what = fig ? "game character" : beast ? "game creature" : kind3d === "building" ? "building" : kind3d === "vehicle" ? "vehicle" : "game object";
  const pose = fig ? "standing upright in a relaxed A-pose in every cell: both arms angled down and out from the body with a clear gap between each arm and the body (never a T-pose), empty hands, legs a little apart, a real face with eyes, eyebrows, a nose and a mouth" : beast ? "standing still on all its feet in the same neutral pose in every cell, mouth closed, legs and head clearly drawn" : "standing upright, whole, exactly the same in every cell";
  return `A turnaround model sheet of ONE ${what}: ${desc.replace(/\s+/g, " ").slice(0, 600)}. ${row ? "One row of four equal upright cells side by side on one wide flat plain light grey picture." : "A perfectly even 2 by 2 grid of four equal cells on one flat plain light grey background."} The SAME ${what} is drawn once in each cell, identical in design, colours, proportions and size, ${pose}. Orthographic views with no perspective, the camera level with the middle of the subject, even neutral daylight with no cast shadows. ${row ? "First cell from the left" : "Top left cell"}: seen straight from the FRONT. ${row ? "Second cell" : "Top right cell"}: its RIGHT side in exact profile (the subject faces the right edge of the picture). ${row ? "Third cell" : "Bottom left cell"}: seen straight from the BACK. ${row ? "Fourth cell" : "Bottom right cell"}: its LEFT side in exact profile (the subject faces the left edge of the picture). Each drawing is whole${fig || beast ? ", from the top of the head to the soles of the feet" : ""}, centred in its cell and fills about three quarters of the cell's height, with a wide band of empty background between any two drawings and round the edge of the picture. Nothing crosses from one cell into another. No grid lines, no frames, no labels, no letters, no arrows, no text, no ground, no base or stand under the subject, no effects round it${fig ? ", no weapon in the hands" : ""}. ${styleLine(look)} In this look: ${look.slice(0, 380)}`.slice(0, 2900); }

export interface CellNumbers { cover: number; bw: number; bh: number; edge: number; /** the outline on a 24 by 24 grid stretched to the drawing's own bounds */ mask: Uint8Array }
const MASK = 24;
/** Cuts a turnaround into its four views. Each view is the drawing found in its quarter of the picture, set in the middle of a square of ONE
    shared size (the largest drawing's, with a margin), so all four views keep the same scale. Returns the views and what the gate reads. */
export async function cutViews(png: Buffer, o: { size?: number; layout?: Layout } = {}): Promise<{ views: Views; numbers: Record<ViewName, CellNumbers> }> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height; if (W < 128 || H < 128) throw new Error("the turnaround is too small to cut");
  const at = (x: number, y: number) => (y * W + x) * 4, corners = [at(1, 1), at(W - 2, 1), at(1, H - 2), at(W - 2, H - 2)], clear = corners.every((i) => data[i + 3] < 16), bg = [0, 1, 2].map((c) => Math.round(corners.reduce((s, i) => s + data[i + c], 0) / 4));
  const solid = (x: number, y: number) => { const i = at(x, y); return clear ? data[i + 3] > 40 : data[i + 3] > 40 && Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 60; };
  const cols = (o.layout ?? (W > H * 1.25 ? "row" : "grid")) === "row" ? 4 : 2, rows = 4 / cols, hw = Math.floor(W / cols), hh = Math.floor(H / rows), cells = CELL_ORDER.map((name, k) => { const x0 = (k % cols) * hw, y0 = Math.floor(k / cols) * hh; let n = 0, bx0 = hw, by0 = hh, bx1 = -1, by1 = -1, rim = 0;
    for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { if (!solid(x0 + x, y0 + y)) continue; n++; if (x < 2 || y < 2 || x >= hw - 2 || y >= hh - 2) rim++; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    return { name, x0, y0, n, bx0, by0, bw: n ? bx1 - bx0 + 1 : 0, bh: n ? by1 - by0 + 1 : 0, rim }; });
  const side = Math.max(16, Math.min(Math.max(hw, hh) * 2, Math.ceil(Math.max(...cells.map((c) => Math.max(c.bw, c.bh))) * 1.18))), size = o.size ?? 1024, ground = clear ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: bg[0], g: bg[1], b: bg[2], alpha: 1 };
  const views = {} as Views, numbers = {} as Record<ViewName, CellNumbers>;
  for (const c of cells) { const mask = new Uint8Array(MASK * MASK); if (c.n) for (let my = 0; my < MASK; my++) for (let mx = 0; mx < MASK; mx++) { const x = c.x0 + c.bx0 + Math.min(c.bw - 1, Math.floor(((mx + 0.5) / MASK) * c.bw)), y = c.y0 + c.by0 + Math.min(c.bh - 1, Math.floor(((my + 0.5) / MASK) * c.bh)); if (solid(x, y)) mask[my * MASK + mx] = 1; }
    numbers[c.name] = { cover: c.n / Math.max(1, hw * hh), bw: c.bw / hw, bh: c.bh / hh, edge: c.rim / Math.max(1, 2 * (hw + hh) * 2), mask };
    if (!c.n) { views[c.name] = await sharp({ create: { width: size, height: size, channels: 4, background: ground } }).png().toBuffer(); continue; }
    const w = Math.min(c.bw, side), h = Math.min(c.bh, side), crop = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).extract({ left: c.x0 + c.bx0, top: c.y0 + c.by0, width: w, height: h }).png().toBuffer();
    const left = Math.floor((side - w) / 2), top = Math.floor((side - h) / 2), canvas = await sharp({ create: { width: side, height: side, channels: 4, background: ground } }).composite([{ input: crop, left, top }]).png().toBuffer();
    views[c.name] = await sharp(canvas).resize(size, size, { fit: "fill" }).png().toBuffer(); }
  return { views, numbers }; }
const flip = (m: Uint8Array) => { const o = new Uint8Array(m.length); for (let y = 0; y < MASK; y++) for (let x = 0; x < MASK; x++) o[y * MASK + x] = m[y * MASK + (MASK - 1 - x)]; return o; };
const iou = (a: Uint8Array, b: Uint8Array) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return u ? i / u : 0; };
/** Whether a cut turnaround is fit to model from: four drawings, none cut, all one size, the back matching the front and the two sides
    mirroring each other (two side views that face the same way are refused). Whether a cell truly shows the side it should cannot be read
    from an outline alone: that is left to the maker and to the eye. */
export function viewsGate(n: Record<ViewName, CellNumbers>, o: { figure?: boolean } = {}): { ok: boolean; why?: string } {
  for (const v of CELL_ORDER) { if (n[v].cover < 0.02) return { ok: false, why: `the ${v} view is missing or tiny` }; if (n[v].edge > 0.02) return { ok: false, why: `the ${v} view is cut by the edge of its cell` }; }
  const hs = CELL_ORDER.map((v) => n[v].bh); if (Math.max(...hs) / Math.max(1e-6, Math.min(...hs)) > 1.2) return { ok: false, why: "the four views are not drawn at the same size" };
  if (o.figure && n.front.bh / Math.max(1e-6, n.front.bw) < 0.8) return { ok: false, why: "the figure is wider than tall: not standing in an A-pose" };
  const wr = (a: number, b: number) => Math.max(a, b) / Math.max(1e-6, Math.min(a, b)); if (wr(n.front.bw, n.back.bw) > 1.3) return { ok: false, why: "the back view does not match the front" }; if (wr(n.left.bw, n.right.bw) > 1.3) return { ok: false, why: "the two side views do not match each other" };
  if (iou(n.front.mask, flip(n.back.mask)) < 0.6) return { ok: false, why: "the back view does not match the front" };
  const mirrored = iou(n.left.mask, flip(n.right.mask)), same = iou(n.left.mask, n.right.mask); if (mirrored < 0.6) return { ok: false, why: "the two side views do not match each other" }; if (same > mirrored + 0.1) return { ok: false, why: "both side views face the same way" };
  return { ok: true }; }
/** Draw the turnaround and judge it; a refused one is drawn once more with the reason said. Each drawing is paid for. */
export async function gatedTurnaround(draw: (prompt: string) => Promise<Buffer>, prompt: string, env: Env, o: { figure?: boolean; layout?: Layout } = {}): Promise<{ sheet: Buffer; views: Views; drawn: number; ok: boolean; why?: string }> {
  const mode = gateMode(env), judge = async (png: Buffer) => { const c = await cutViews(png, { layout: o.layout }); return { views: c.views, g: mode === "off" ? { ok: true as const, why: undefined } : viewsGate(c.numbers, o) }; };
  const first = await draw(prompt), a = await judge(first); if (a.g.ok) return { sheet: first, views: a.views, drawn: 1, ok: true };
  let second: Buffer; try { second = await draw(`${prompt}\nThe last sheet was refused: ${a.g.why}. Draw exactly four separate drawings of the same subject at the same size, one in each quarter of the picture: front, right side, back, left side, each whole with empty background all round it.`.slice(0, 3900)); } catch { return { sheet: first, views: a.views, drawn: 1, ok: false, why: a.g.why }; }
  const b = await judge(second); return b.g.ok ? { sheet: second, views: b.views, drawn: 2, ok: true, why: `first sheet refused: ${a.g.why}` } : { sheet: second, views: b.views, drawn: 2, ok: false, why: `two sheets refused (${b.g.why})` }; }

const tripoName = (v: ViewName, env: Env): ViewName => (env.PROMIS_VIEWS_SWAP === "on" ? (v === "left" ? "right" : v === "right" ? "left" : v) : v);
/** The body Tripo's multiview-to-model takes, as its document writes it: one object per view, front first. */
export const multiviewBody = (tokens: Partial<Record<ViewName, string>>, model: string, faces: number, env: Env = {}) => ({ inputs: TRIPO_ORDER.filter((v) => tokens[v]).map((v) => ({ [tripoName(v, env)]: tokens[v] })), model, texture: true, pbr: true, face_limit: faces });
/** The body fal's Hunyuan3D v3 takes with the extra views (the fallback when Tripo will not take a figure). */
export const hunyuanViewsBody = (u: Record<ViewName, string>, env: Env = {}) => ({ input_image_url: u.front, back_image_url: u.back, left_image_url: u[tripoName("left", env)], right_image_url: u[tripoName("right", env)] });
/** The body fal's Trellis multi takes: the views as a list, front first. */
export const trellisMultiBody = (u: Record<ViewName, string>) => ({ image_urls: [u.front, u.right, u.back, u.left], multiimage_algo: "stochastic" as const });
export const TRELLIS_MULTI = "fal-ai/trellis/multi";
const uri = (png: Buffer) => `data:image/png;base64,${png.toString("base64")}`, b64 = (t: string) => Buffer.from(t, "utf8").toString("base64url");
const tripoModelOf = (p: string) => (p === "tripoP2" ? "P2-20260801" : "v3.1-20260211");
async function tripoUpload(png: Buffer, name: string, env: Env, f: typeof fetch): Promise<string> { const fd = new FormData(); fd.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), `${name}.png`);
  const up = (await (await f(`${TRIPO}/files`, { method: "POST", headers: { authorization: `Bearer ${env.TRIPO_API_KEY}` }, body: fd })).json().catch(() => null)) as { data?: { file_token?: string } } | null; if (!up?.data?.file_token) throw new Error("Tripo did not take the picture"); return up.data.file_token; }
/** Starts a Tripo model from four views (multiview to model). The job is an ordinary Tripo job: polled, prepared and rigged as any other. */
export async function startMultiview(g: MakerJob, views: Views, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  if (!env.TRIPO_API_KEY) throw new Error("Making models is not connected on this deployment. Missing: TRIPO_API_KEY.");
  const p = g.provider === "tripoP2" ? "tripoP2" : "tripoV31", tokens: Partial<Record<ViewName, string>> = {}; for (const v of TRIPO_ORDER) tokens[v] = await tripoUpload(views[v], v, env, f);
  const r = await f(`${TRIPO}/generation/multiview-to-model`, { method: "POST", headers: { authorization: `Bearer ${env.TRIPO_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify(multiviewBody(tokens, tripoModelOf(p), facesFor(g), env)) }), j = (await r.json().catch(() => null)) as { code?: number; message?: string; data?: { task_id?: string } } | null;
  if (j?.code === 0 && j.data?.task_id) return { job: `tripo|${j.data.task_id}`, provider: p }; throw new Error(j?.code === 2000 || r.status === 429 ? "Tripo is busy; tried again shortly" : `Tripo did not take the views (${j?.message ?? r.status})`); }
/** Starts a Trellis model from four views (fal). When Trellis fails later, Tripo makes the thing from its words (the job carries them). */
export async function startTrellisMulti(g: MakerJob, views: Views, words: string, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  const q = await falQueue(TRELLIS_MULTI, trellisMultiBody({ front: uri(views.front), right: uri(views.right), back: uri(views.back), left: uri(views.left) }), env, f), [, , status, response] = q.split("|"); return { job: `falmodel|x|${status}|${response}|${b64(words.slice(0, 1000))}|${facesFor(g)}`, provider: "trellis" }; }

/** Starts a Hunyuan model from four views (fal): the maker that takes over when Tripo will not take the views, so a figure still has a back that was drawn. */
export async function startHunyuanViews(g: MakerJob, views: Views, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  const q = await falQueue(FAL.hunyuan3d, hunyuanViewsBody({ front: uri(views.front), right: uri(views.right), back: uri(views.back), left: uri(views.left) }, env), env, f), [, , status, response] = q.split("|"); return { job: `falmodel|x|${status}|${response}||${facesFor(g)}`, provider: "hunyuan3d" }; }
/** fal's page for Hunyuan3D v3: multi-view pictures add this to a generation. Not a measured bill. */
export const HUNYUAN_VIEWS_EXTRA_USD = 0.15;
export const VIEWS_PICTURE_USD = OPENAI_PICTURE_USD; /* one drawing holds all four views */
export const TRELLIS_MULTI_USD = 0.02; /* fal's page: 0.02 USD a unit; what a unit is for four pictures is not said, so this is not a measured bill */
/** What four views add to a thing's price: nothing for a figure (it was drawn once before, it is drawn once now; Tripo prices multiview as
    image to model), one drawing for a key thing that was made from words before, a drawing for a thing that was one cell of a sheet. */
export const viewsExtraUsd = (g: G, env: Env = process.env, o: { project?: string | null } = {}) => (viewsFor(g, env, o) !== 4 || isFigure(g.kind3d) ? 0 : VIEWS_PICTURE_USD);
/**
 * One way in for every place a figure or a key thing is made (the world's models, a game's Models step, the director's own model step):
 * four views first, and when they are not to be had, the way that place made it before. What the drawings cost comes back as usd.
 */
export async function viaViews(g: G & MakerJob & { prompt: string }, look: string, words: string, env: Env, f: typeof fetch, old: () => Promise<{ job: string; provider: string; note?: string; usd?: number }>, o: { project?: string | null; pictures?: PictureStore; draw?: (prompt: string) => Promise<Buffer> } = {}): Promise<{ job: string; provider: string; note?: string; usd?: number; views: 1 | 4 }> {
  const v = await viewsFirst(g, look, words, env, f, o); if (v.m) return { ...v.m, usd: v.usd, views: v.views };
  const m = await old(); return { ...m, usd: +((m.usd ?? 0) + v.usd).toFixed(4), note: [v.note, m.note].filter(Boolean).join("; ") || undefined, views: 1 }; }
export interface ViewsStart { m: { job: string; provider: string; note?: string } | null; /** what the drawings cost, also when the views were given up */ usd: number; views: 1 | 4; note?: string }
/** The way with four views, tried first. Returns m: null (and what was spent, and why) when the thing must be made the old way; throws only
    when the maker is busy (tried again shortly; the drawn sheet is kept in `pictures`, so it is not paid for twice). */
export async function viewsFirst(g: G & MakerJob & { prompt: string }, look: string, words: string, env: Env, f: typeof fetch, o: { project?: string | null; pictures?: PictureStore; draw?: (prompt: string) => Promise<Buffer> } = {}): Promise<ViewsStart> {
  if (viewsFor(g, env, o) !== 4) return { m: null, usd: 0, views: 1 };
  const fig = isFigure(g.kind3d), layout = layoutFor(g.kind3d), draw = o.draw ?? ((p: string) => openaiPicture(p, env, f, { size: sheetSize(layout) })), job = { ...g, figure: fig || g.figure };
  let usd = 0, sheet: Awaited<ReturnType<typeof gatedTurnaround>> | null = null, note: string | undefined;
  try { const kept = o.pictures ? await o.pictures.get().catch(() => null) : null;
    if (kept) { const c = await cutViews(kept, { layout }); sheet = { sheet: kept, views: c.views, drawn: 0, ok: true }; note = "turnaround from the cache: not drawn again"; }
    else { sheet = await gatedTurnaround(draw, turnaroundPrompt(g.kind3d, g.prompt, look, { hero: g.hero, layout }), env, { figure: g.kind3d === "character", layout }); usd = +(VIEWS_PICTURE_USD * sheet.drawn).toFixed(4); if (sheet.ok && o.pictures) await o.pictures.put(sheet.sheet).catch(() => {}); if (sheet.why) note = sheet.why; }
  } catch (e) { return { m: null, usd, views: 1, note: `four views not drawn (${(e as Error).message.slice(0, 90)}): made from one view` }; }
  const busy = (e: unknown) => /busy/i.test((e as Error).message);
  if (sheet.ok) { try { const m = tripoKey(g) ? await startMultiview(job, sheet.views, env, f) : await startTrellisMulti(job, sheet.views, words, env, f); return { m: { ...m, note: [note, "made from four views"].filter(Boolean).join("; ") }, usd, views: 4 }; }
    catch (e) { if (busy(e)) throw e; note = [note, `the maker did not take four views (${(e as Error).message.slice(0, 80)})`].filter(Boolean).join("; ");
      /* Tripo would not take them: Hunyuan (fal) takes the same four views, so the back and the sides are still the drawn ones */
      if (tripoKey(g) && falOn(env)) { try { const m = await startHunyuanViews(job, sheet.views, env, f); return { m: { ...m, note: [note, "made from four views by the second maker"].filter(Boolean).join("; ") }, usd: +(usd + HUNYUAN_VIEWS_EXTRA_USD).toFixed(4), views: 4 }; } catch (e2) { if (busy(e2)) throw e2; } } } }
  /* the views were refused or not taken: the front view alone still gives a model from a picture (never from words for a figure), if Tripo is there */
  if (env.TRIPO_API_KEY && tripoKey(g)) { try { const m = await startModelFromPng(job, sheet.views.front, env, f); return { m: { ...m, note: [note, "made from the front view alone"].filter(Boolean).join("; ") }, usd, views: 1 }; } catch (e) { if (busy(e)) throw e; } }
  return { m: null, usd, views: 1, note: [note, "made from one view"].filter(Boolean).join("; ") }; }

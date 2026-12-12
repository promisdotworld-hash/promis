import sharp from "sharp";
import { store } from "@/lib/store";
import { falQueue, falPoll, urlOf } from "@/lib/creation/fal3d";
import type { Env } from "@/lib/creation/providers";

/**
 * A painted world: Promis paints the whole world around the player, in the look asked for (from the creator's words, or from their picture),
 * then gives the painting its depth, so the engine can make it a place (engine: pkPaintWorld).
 *
 *   concept   words: one wide view of the world, painted in its look           picture: the creator's picture with its people taken out
 *   panorama  that view carried all the way round, the ground near the viewer kept open (that is where the game is played)
 *   seam      the painting turned half way round and its join repainted, so it closes without a seam
 *   depth     how far away everything in the painting is
 *
 * Every stage is one job at fal: started, then asked after, so no request waits on a painter. The painting and its depth are kept with the
 * project (paint/<project>/...) and served at /api/paint/<project>/<file>.
 */
export const PAINT_APPS = { draw: "fal-ai/nano-banana-pro", edit: "fal-ai/nano-banana-pro/edit", depth: "fal-ai/image-preprocessors/depth-anything/v2" } as const;
/** what each stage costs at the provider (USD), as priced when this was written; the job is quoted from these and records what it spent */
export const PAINT_USD = { concept: 0.15, clean: 0.15, panorama: 0.3, seam: 0.3, depth: 0.01 } as const;
export const paintQuote = (from: "words" | "picture") => +((from === "words" ? PAINT_USD.concept : PAINT_USD.clean) + PAINT_USD.panorama + PAINT_USD.seam + PAINT_USD.depth).toFixed(3);
export type PaintStage = "concept" | "panorama" | "seam" | "depth" | "done";
export interface Paint { stage: PaintStage; from: "words" | "picture"; brief: string; look: string; /** which place of the world ("" the first, "p2-" the second...): its files are named with it */ place?: string; /** the creator's picture, as kept with the project */ ref?: string; job?: string; usd: number; tries: number; front: number; error?: string }
export const PAINT_FILES = ["pano.jpg", "depth.png", "preview.jpg", "meta.json"] as const;
const keyOf = (project: string, file: string) => `paint/${project.replace(/[^a-zA-Z0-9_-]/g, "_")}/${file}`;
const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", json: "application/json" };
export const placeOf = (n: number) => (n <= 1 ? "" : `p${n}-`);
export async function readPaint(project: string, file: string): Promise<{ mime: string; buf: Buffer } | null> {
  const m = /^(p\d{1,2}-)?(.+)$/.exec(file); if (!m || !(PAINT_FILES as readonly string[]).includes(m[2])) return null; const d = await store.getDoc<{ mime: string; base64: string }>(keyOf(project, file)).catch(() => null);
  return d?.base64 ? { mime: d.mime, buf: Buffer.from(d.base64, "base64") } : null;
}
const keep = (project: string, file: string, buf: Buffer) => store.putDoc(keyOf(project, file), { mime: MIME[file.split(".").pop()!] ?? "application/octet-stream", base64: buf.toString("base64"), bytes: buf.length, at: new Date().toISOString() });
const dataUri = (buf: Buffer, mime: string) => `data:${mime};base64,${buf.toString("base64")}`;
async function fetchBuf(url: string, f: typeof fetch) { const r = await f(url); if (!r.ok) throw new Error(`the painting could not be fetched (${r.status})`); return Buffer.from(await r.arrayBuffer()); }
/** turns a painting half way round: what was at its edges is in the middle, so its join can be seen and repainted */
async function halfTurn(buf: Buffer) { const im = sharp(buf), m = await im.metadata(), W = m.width!, H = m.height!, a = Math.floor(W / 2);
  const left = await sharp(buf).extract({ left: 0, top: 0, width: a, height: H }).toBuffer(), right = await sharp(buf).extract({ left: a, top: 0, width: W - a, height: H }).toBuffer();
  return sharp({ create: { width: W, height: H, channels: 3, background: "#000" } }).composite([{ input: right, left: 0, top: 0 }, { input: left, left: W - a, top: 0 }]).jpeg({ quality: 92 }).toBuffer(); }

/** whatever the repainter left at the join (the middle of a half-turned painting), a narrow strip there goes smoothly from one side to the other: never a hard line */
async function softJoin(buf: Buffer, k = 18) { const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, ch = info.channels, c = Math.floor(W / 2);
  for (let y = 0; y < H; y++) { const a = (y * W + (c - k - 1)) * ch, b = (y * W + (c + k)) * ch; for (let x = c - k; x < c + k; x++) { const t = (x - (c - k - 1)) / (2 * k + 1), o = (y * W + x) * ch; for (let q = 0; q < ch; q++) data[o + q] = Math.round(data[a + q] * (1 - t) + data[b + q] * t); } }
  return sharp(data, { raw: { width: W, height: H, channels: ch } }).jpeg({ quality: 93 }).toBuffer(); }
/** where in the panorama the first view went (the painter does not always keep it in the middle): the view, made small, slid along the
    panorama (all the way round) at a few sizes, and the best match taken. 0..1 across the panorama, the middle of the view. */
export async function locateView(pano: Buffer, view: Buffer): Promise<number> {
  const PW = 384, p = await sharp(pano).greyscale().resize({ width: PW }).raw().toBuffer({ resolveWithObject: true }), PH = p.info.height, vm = await sharp(view).metadata(); let best = { e: Infinity, x: 0.5 };
  for (let s = 0.18; s <= 0.52; s += 0.04) { const cw = Math.round(PW * s), chh = Math.round((cw * vm.height!) / vm.width!); if (chh > PH || cw < 16) continue; const v = await sharp(view).greyscale().resize(cw, chh, { fit: "fill" }).raw().toBuffer();
    for (let y0 = 0; y0 + chh <= PH; y0 += 3) for (let x0 = 0; x0 < PW; x0 += 3) { let e = 0, n = 0; for (let y = 0; y < chh; y += 2) { const row = (y0 + y) * PW; for (let x = 0; x < cw; x += 2) { e += Math.abs(p.data[row + ((x0 + x) % PW)] - v[y * cw + x]); n++; } if (e / n > best.e * 1.15 && y > chh / 3) break; }
      e /= n; if (e < best.e) best = { e, x: ((x0 + cw / 2) / PW) % 1 }; } }
  return +best.x.toFixed(4); }
const NOBODY = "No people, no characters, no creatures, no text, no letters, no logos, no frame, no UI.";
export function conceptPrompt(brief: string, look: string) {
  return `A breathtaking wide view of a game world, painted as concept art for a top quality game, seen from the eye level of a person standing in the middle of a wide open space in it (a clearing, a plaza, a field, a shore, a courtyard: whatever this world has), with nothing within thirty metres of the viewer: ${brief.slice(0, 1400)} ` +
    `Art direction: ${look.slice(0, 600)} Rich detail, depth and atmosphere, a clear sense of near, middle and far, a horizon across the picture. Wide 16:9 view of the place itself. ${NOBODY}`;
}
export const CLEAN_PROMPT = `Take every person, character and creature out of this picture and paint what is behind them, so only the world itself remains. Keep everything else exactly as it is: the same art style, the same light, the same colours, the same composition. ${NOBODY}`;
export const PANORAMA_PROMPT = "Turn this picture into one seamless 360 degree panorama of the same world, seen from the eye level of a person standing on its ground. " +
  "The viewer stands in the middle of a wide open area: for at least thirty metres all around the viewer there is only open, walkable ground of this world (its grass, sand, stone, snow or floor, a path), nothing tall, no objects, no rocks, no plants and no buildings close by. " +
  "Everything else this world has begins further away and fills the world all around: each thing only once, never repeated. The view in this picture is the middle of the panorama; the world continues all the way round to the left and the right, and the far left edge joins the far right edge seamlessly. " +
  `Sky above, ground below, the horizon straight across at eye level. Exactly the same art style, light and colours as the picture. ${NOBODY}`;
export const SEAM_PROMPT = "There is a hard vertical seam down the middle of this panorama where two edges meet. Repaint only a narrow band around that seam so the land, the sky and the ground continue smoothly across it, as one place. Change nothing else at all: keep every other part exactly as it is, the same art style, light and colours.";

export function newPaint(from: "words" | "picture", brief: string, look: string, ref?: string, place = ""): Paint { return { stage: "concept", from, brief: brief.slice(0, 2000), look: look.slice(0, 800), ref, usd: 0, tries: 0, front: 0.5, place }; }

/** Moves a painting on by one stage (or asks after the stage at work). Safe to call again and again. */
export async function stepPaint(p: Paint, project: string, env: Env, f: typeof fetch): Promise<Paint> {
  if (p.stage === "done") return p; const pl = p.place ?? ""; if (!env.FAL_KEY) throw new Error("Painting is not connected on this deployment. Missing: FAL_KEY.");
  if (!p.job) {
    if (p.stage === "concept") {
      if (p.from === "picture") { const r = p.ref ? await store.getDoc<{ mime: string; base64: string }>(p.ref).catch(() => null) : null; if (!r?.base64) throw new Error("the creator's picture is missing");
        p.job = await falQueue(PAINT_APPS.edit, { prompt: CLEAN_PROMPT, image_urls: [`data:${r.mime};base64,${r.base64}`], aspect_ratio: "16:9", resolution: "2K", num_images: 1 }, env, f); }
      else p.job = await falQueue(PAINT_APPS.draw, { prompt: conceptPrompt(p.brief, p.look), aspect_ratio: "16:9", resolution: "2K", num_images: 1 }, env, f);
      return p; }
    const prev = await readPaint(project, pl + (p.stage === "panorama" ? "preview.jpg" : "pano.jpg")); if (!prev) { p.stage = p.stage === "panorama" ? "concept" : "panorama"; return p; }
    if (p.stage === "panorama") p.job = await falQueue(PAINT_APPS.edit, { prompt: PANORAMA_PROMPT, image_urls: [dataUri(prev.buf, prev.mime)], aspect_ratio: "21:9", resolution: "4K", num_images: 1 }, env, f);
    else if (p.stage === "seam") p.job = await falQueue(PAINT_APPS.edit, { prompt: SEAM_PROMPT, image_urls: [dataUri(await halfTurn(prev.buf), "image/jpeg")], aspect_ratio: "21:9", resolution: "4K", num_images: 1 }, env, f);
    else if (p.stage === "depth") { const small = await sharp(prev.buf).resize({ width: 3168 }).jpeg({ quality: 90 }).toBuffer(); p.job = await falQueue(PAINT_APPS.depth, { image_url: dataUri(small, "image/jpeg") }, env, f); }
    return p; }
  const r = await falPoll(p.job, env, f); if (!r.done) return p;
  const url = urlOf(r.result); p.job = undefined; if (!url) { p.tries++; if (p.tries >= 2) throw new Error(`the painter gave nothing back at the ${p.stage} stage`); return p; }
  const buf = await fetchBuf(url, f); p.tries = 0;
  if (p.stage === "concept") { p.usd += p.from === "words" ? PAINT_USD.concept : PAINT_USD.clean; await keep(project, pl + "preview.jpg", await sharp(buf).resize({ width: 2048, withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer()); p.stage = "panorama"; return p; }
  if (p.stage === "panorama") { p.usd += PAINT_USD.panorama; const first = await readPaint(project, pl + "preview.jpg"); if (first) { p.front = await locateView(buf, first.buf).catch(() => 0.5); await keep(project, pl + "meta.json", Buffer.from(JSON.stringify({ front: p.front }))); } await keep(project, pl + "pano.jpg", await sharp(buf).resize({ width: 4096, withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer()); await keep(project, pl + "preview.jpg", await sharp(buf).resize({ width: 2048 }).jpeg({ quality: 86 }).toBuffer()); p.stage = "seam"; return p; }
  if (p.stage === "seam") { p.usd += PAINT_USD.seam; const before = await readPaint(project, pl + "pano.jpg"); if (!before) { p.stage = "panorama"; return p; }
    /* only the band over the join is taken from the repainted picture, faded in at both sides: the rest stays exactly as painted, so the
       repainter's small shifts never make a new join in front of the player */
    const turned = await halfTurn(before.buf), m = await sharp(turned).metadata(), W = m.width!, H = m.height!, bw = Math.round(W * 0.22), x0 = Math.round(W / 2 - bw / 2);
    const rep = await sharp(buf).resize(W, H, { fit: "fill" }).extract({ left: x0, top: 0, width: bw, height: H }).removeAlpha().toBuffer(), alpha = Buffer.alloc(bw * H);
    for (let x = 0; x < bw; x++) { const t = x / (bw - 1), a = Math.round(255 * Math.min(1, Math.min(t, 1 - t) / 0.3)); for (let y = 0; y < H; y++) alpha[y * bw + x] = a; }
    const band = await sharp(rep).joinChannel(alpha, { raw: { width: bw, height: H, channels: 1 } }).png().toBuffer(), joined = await softJoin(await sharp(turned).composite([{ input: band, left: x0, top: 0 }]).jpeg({ quality: 93 }).toBuffer());
    await keep(project, pl + "pano.jpg", await sharp(await halfTurn(joined)).resize({ width: 4096, withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer()); p.stage = "depth"; return p; }
  if (p.stage === "depth") { p.usd += PAINT_USD.depth; await keep(project, pl + "depth.png", await sharp(buf).greyscale().toColourspace("b-w").resize({ width: 2048 }).png({ compressionLevel: 9 }).toBuffer()); p.stage = "done"; return p; }
  return p;
}

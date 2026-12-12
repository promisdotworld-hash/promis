/* The figure's picture is judged before 0.30 USD of modelling and 0.25 USD of rigging are spent on it (rule 1 of the asset rules: a strong
   figure picture first). The numbers are read from the picture itself: what is not the ground's colour is the figure. A picture that fails
   (tiny, cut by the edge, lying down, no plain ground) is drawn once more with the reason said; the second is used as it is unless
   PROMIS_PICTURE_GATE=strict (then nothing is modelled from a bad picture), and PROMIS_PICTURE_GATE=off skips the check. */
import { pictureGate } from "./cast";

export interface PictureNumbers { cover: number; box: [number, number, number, number]; edge: number; w: number; h: number }
/** What the gate reads, from raw pixels (RGBA or RGB rows): the ground is the colour of the corners (or what is transparent). */
export function numbersFromPixels(data: Uint8Array | Buffer, w: number, h: number, channels: number): PictureNumbers {
  const at = (x: number, y: number) => (y * w + x) * channels, corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)], alpha = channels === 4;
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + data[i + c], 0) / 4), clear = alpha && corners.every((i) => data[i + 3] < 16);
  let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, rim = 0, rimAll = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y), fig = clear ? data[i + 3] > 40 : Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 60 && (!alpha || data[i + 3] > 40);
    const onRim = x < 2 || y < 2 || x >= w - 2 || y >= h - 2; if (onRim) rimAll++; if (!fig) continue; n++; if (onRim) rim++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { cover: n / Math.max(1, w * h), box: n ? [x0, y0, x1 + 1, y1 + 1] : [0, 0, 0, 0], edge: rim / Math.max(1, rimAll), w, h }; }
/** The same, from a PNG or JPEG as it came from the artist (read small: 160 px wide is enough to judge a pose). */
export async function pictureNumbers(png: Buffer): Promise<PictureNumbers> { const sharp = (await import("sharp")).default, { data, info } = await sharp(png).resize({ width: 160, withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return numbersFromPixels(data, info.width, info.height, info.channels); }
export type GateMode = "on" | "off" | "strict";
export const gateMode = (env: Record<string, string | undefined>): GateMode => { const v = String(env.PROMIS_PICTURE_GATE ?? "").toLowerCase(); return v === "off" ? "off" : v === "strict" ? "strict" : "on"; };
/** Draw the figure's picture and judge it; a bad one is drawn once more with the reason said. Returns the picture to model from, how many were drawn (each is paid for) and what was said about them. */
export async function gatedPicture(draw: (prompt: string) => Promise<Buffer>, prompt: string, env: Record<string, string | undefined>, measure: (png: Buffer) => Promise<PictureNumbers> = pictureNumbers): Promise<{ png: Buffer; drawn: number; ok: boolean; why?: string }> {
  const mode = gateMode(env), first = await draw(prompt); if (mode === "off") return { png: first, drawn: 1, ok: true };
  const judge = async (png: Buffer) => { try { return pictureGate(await measure(png)); } catch { return { ok: true as const, why: undefined }; } /* a picture that cannot be read is not held back by the reader's fault */ };
  const a = await judge(first); if (a.ok) return { png: first, drawn: 1, ok: true };
  let second: Buffer; try { second = await draw(`${prompt}\nThe last picture was refused: ${a.why}. Draw the whole figure standing upright in an A-pose, centred, filling most of the height, with empty plain ground all round it, nothing cut by the edge.`.slice(0, 3900)); } catch { if (mode === "strict") throw new Error(`the figure's picture was refused (${a.why}) and could not be drawn again`); return { png: first, drawn: 1, ok: false, why: a.why }; }
  const b = await judge(second); if (b.ok) return { png: second, drawn: 2, ok: true, why: `first picture refused: ${a.why}` };
  if (mode === "strict") throw new Error(`the figure's picture was refused twice (${b.why}): nothing was modelled from it`);
  return { png: second, drawn: 2, ok: false, why: `two pictures refused (${b.why}): the second is used` }; }

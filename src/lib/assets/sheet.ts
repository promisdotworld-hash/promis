/**
 * Object sheets: the things round about (crates, lamps, rocks, plants, things to gather) are drawn four to nine at a time on ONE picture, in a
 * grid, cut apart here and made into models one by one by Trellis. One picture for nine things instead of nine pictures.
 */
import sharp from "sharp";

export const SHEET_MAX = 9, SHEET_MIN = 2;
/** The side of the grid for a number of things: 2 by 2 up to four, 3 by 3 up to nine. */
export const gridOf = (n: number) => (n <= 4 ? 2 : 3);
/** What the artist is asked for: every cell its own thing, alone, with room round it. */
export function sheetPrompt(cells: string[], look: string, transparent: boolean): string {
  const n = gridOf(cells.length), rows: string[] = []; for (let r = 0; r < n; r++) { const row = cells.slice(r * n, r * n + n).map((c, i) => `column ${i + 1}: ${c.replace(/\s+/g, " ").slice(0, 110)}`); rows.push(`Row ${r + 1}: ${row.length ? row.join("; ") : "empty"}${row.length < n ? "; the remaining cells empty" : ""}.`); }
  return `A sprite sheet of game assets: a perfectly even ${n} by ${n} grid of square cells, one separate object in each cell, each object whole, centred in its cell and filling only about two thirds of the cell's width and height, so a wide band of empty background lies between any two objects and between every object and the edge of the picture, no object touching or crossing into another cell, nothing cut off by the picture's edge, no grid lines, no frames, no labels, no text, no shadows on the ground, no bases or stands. ${rows.join(" ")} Every object seen from a front three-quarter view, evenly lit in neutral daylight with its true colours. ${transparent ? "Fully transparent background." : "Pure flat white background."} ${styleLine(look)} Rendering: ${look}`.slice(0, 3000); }
/** Cuts a sheet into its cells (row by row). A drawn sheet is never exact: a thing leans a little over its cell's line, a neighbour's roof pokes
    in. So each cell is read from a window a little larger than the cell, the one thing that sits over the cell's middle is kept (what belongs to
    a neighbour is cleared away), it is trimmed to its own bounds and set on a 768 px square with a margin. A cell with nothing in it is null.
    Only real clipping counts as clipped: the thing running along the window's edge (it was drawn past where a cut can follow it). */
/** The sheet's ground colour: the commonest colour along its border (a corner pixel may be a vignette, a frame or a thing drawn to the edge). */
function borderColour(px: Buffer, W: number, H: number): [number, number, number] { const seen = new Map<number, { n: number; r: number; g: number; b: number }>(), add = (x: number, y: number) => { const i = (y * W + x) * 4, k = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4), e = seen.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }; e.n++; e.r += px[i]; e.g += px[i + 1]; e.b += px[i + 2]; seen.set(k, e); };
  const sx = Math.max(1, Math.floor(W / 200)), sy = Math.max(1, Math.floor(H / 200)); for (const y of [1, Math.floor(H * 0.02), H - 1 - Math.floor(H * 0.02), H - 2]) for (let x = 0; x < W; x += sx) add(x, Math.max(0, Math.min(H - 1, y))); for (const x of [1, Math.floor(W * 0.02), W - 1 - Math.floor(W * 0.02), W - 2]) for (let y = 0; y < H; y += sy) add(Math.max(0, Math.min(W - 1, x)), y);
  let best = { n: 0, r: 255, g: 255, b: 255 }; for (const e of seen.values()) if (e.n > best.n) best = e; return best.n ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : [255, 255, 255]; }
/** A line for the artist by the world's look, so a sheet of voxel things is voxels and a painted world's things are painted (never one house style). */
export function styleLine(look: string): string { const l = look.toLowerCase(); return /voxel|block|minecraft/.test(l) ? "Every object built from clear cubes of one size, hard edges, flat colours." : /pixel|8-?bit|16-?bit/.test(l) ? "Every object in crisp pixel art with a limited palette, hard pixel edges, no blur." : /low.?poly|faceted|flat.?shad/.test(l) ? "Every object low-poly: large flat facets, clear silhouettes, flat colours, no fine texture." : /anime|cel|toon|cartoon|ghibli|manga/.test(l) ? "Every object cel-shaded with clean outlines, two tones of shade and bright clear colours." : /real|photo|pbr|cinematic/.test(l) ? "Every object with real materials, worn edges and true scale detail, as a photographed prop." : /clay|toy|plastic|felt|paper|craft/.test(l) ? "Every object as a hand-made miniature of that material, slightly uneven, with soft even light." : /paint|watercolou?r|ink|gouache|storybook/.test(l) ? "Every object hand-painted with visible brushwork and a soft edge, colours as in the painting." : "Every object in exactly one shared style, the same line, shading and level of detail."; }
const VERDICTS = new WeakMap<Buffer, CellVerdict>();
export async function cutSheet(png: Buffer, count: number, o: { size?: number; grid?: number } = {}): Promise<(Buffer | null)[]> {
  const n = o.grid ?? gridOf(count), meta = await sharp(png).metadata(), W = meta.width ?? 0, H = meta.height ?? 0; if (W < n * 16 || H < n * 16) throw new Error("the sheet is too small to cut");
  const cw = Math.floor(W / n), ch = Math.floor(H / n), ex = Math.floor(cw * 0.08), ey = Math.floor(ch * 0.08), out: (Buffer | null)[] = [], size = o.size ?? 768;
  const whole = await sharp(png).ensureAlpha().raw().toBuffer(); let clearAll = 0; for (let i = 3; i < whole.length; i += 4 * 97) if (whole[i] < 40) clearAll++; const byAlpha = clearAll > (whole.length / (4 * 97)) * 0.05, bg = borderColour(whole, W, H);
  const rawSolid = (x: number, y: number) => { const i = (y * W + x) * 4; return byAlpha ? whole[i + 3] > 40 : Math.abs(whole[i] - bg[0]) + Math.abs(whole[i + 1] - bg[1]) + Math.abs(whole[i + 2] - bg[2]) > 50; };
  /* an artist does not always keep to the grid: lines drawn between the cells (they would join every thing into one), a margin round the whole
     sheet, columns of uneven width. So the drawn lines are found and ignored, and each cut runs down the emptiest gutter near where it should be. */
  const ps = Math.max(1, Math.floor(Math.min(W, H) / 400)), colP = new Float32Array(W), rowP = new Float32Array(H); { let ny = 0; for (let y = 0; y < H; y += ps) { ny++; for (let x = 0; x < W; x++) if (rawSolid(x, y)) colP[x]++; } for (let x = 0; x < W; x++) colP[x] /= ny; let nx = 0; for (let x = 0; x < W; x += ps) { nx++; for (let y = 0; y < H; y++) if (rawSolid(x, y)) rowP[y]++; } for (let y = 0; y < H; y++) rowP[y] /= nx; }
  const lineX = new Uint8Array(W), lineY = new Uint8Array(H); for (let x = 0; x < W; x++) if (colP[x] > 0.8) lineX[x] = 1; for (let y = 0; y < H; y++) if (rowP[y] > 0.8) lineY[y] = 1; /* a line is a column or row solid nearly all the way; a pixel on one is background */
  for (let x = 1; x < W - 1; x++) if (!lineX[x] && (lineX[x - 1] || lineX[x + 1]) && colP[x] > 0.4) lineX[x] = 2; for (let y = 1; y < H - 1; y++) if (!lineY[y] && (lineY[y - 1] || lineY[y + 1]) && rowP[y] > 0.4) lineY[y] = 2; /* its soft edge too */
  const solidAt = (x: number, y: number) => !lineX[x] && !lineY[y] && rawSolid(x, y);
  const cuts = (prof: Float32Array, line: Uint8Array, L: number) => { const c = [0]; for (let k = 1; k < n; k++) { const mid = Math.round((k * L) / n), reach = Math.round((L / n) * 0.22); let best = mid, bv = Infinity; for (let q = Math.max(1, mid - reach); q <= Math.min(L - 2, mid + reach); q++) { let v = 0, m = 0; for (let d = -3; d <= 3; d++) { const t = q + d; if (t >= 0 && t < L) { v += line[t] ? 0 : prof[t]; m++; } } v = v / m + (Math.abs(q - mid) / (reach || 1)) * 0.004; if (v < bv) { bv = v; best = q; } } c.push(best); } c.push(L); return c; }, CX = cuts(colP, lineX, W), CY = cuts(rowP, lineY, H);
  for (let k = 0; k < count; k++) { const r = Math.floor(k / n), c = k % n, x0 = Math.max(0, CX[c] - ex), y0 = Math.max(0, CY[r] - ey), x1 = Math.min(W, CX[c + 1] + ex), y1 = Math.min(H, CY[r + 1] + ey), ww = x1 - x0, wh = y1 - y0, cwk = CX[c + 1] - CX[c], chk = CY[r + 1] - CY[r];
    /* the mask at a coarse step, its pieces found by flood fill */
    const step = Math.max(1, Math.floor(Math.min(ww, wh) / 160)), mw = Math.ceil(ww / step), mh = Math.ceil(wh / step), on = new Uint8Array(mw * mh); for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (solidAt(Math.min(W - 1, x0 + x * step), Math.min(H - 1, y0 + y * step))) on[y * mw + x] = 1;
    const label = new Int32Array(mw * mh), parts: { n: number; x0: number; y0: number; x1: number; y1: number; mid: number; border: number }[] = [];
    const cx0 = (CX[c] + cwk * 0.25 - x0) / step, cx1 = (CX[c] + cwk * 0.75 - x0) / step, cy0 = (CY[r] + chk * 0.25 - y0) / step, cy1 = (CY[r] + chk * 0.75 - y0) / step;
    for (let s0 = 0; s0 < mw * mh; s0++) { if (!on[s0] || label[s0]) continue; const id = parts.length + 1, P = { n: 0, x0: mw, y0: mh, x1: 0, y1: 0, mid: 0, border: 0 }, st = [s0]; label[s0] = id;
      while (st.length) { const q = st.pop()!, x = q % mw, y = (q / mw) | 0; P.n++; if (x < P.x0) P.x0 = x; if (x > P.x1) P.x1 = x; if (y < P.y0) P.y0 = y; if (y > P.y1) P.y1 = y; if (x >= cx0 && x <= cx1 && y >= cy0 && y <= cy1) P.mid++; if (x === 0 || y === 0 || x === mw - 1 || y === mh - 1) P.border++;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= mw || Y >= mh) continue; const t = Y * mw + X; if (on[t] && !label[t]) { label[t] = id; st.push(t); } } } parts.push(P); }
    const mine = parts.map((P, i) => ({ P, id: i + 1 })).filter((q) => q.P.mid > 0).sort((a, b) => b.P.mid - a.P.mid || b.P.n - a.P.n);
    if (!mine.length || mine[0].P.n < mw * mh * 0.004) { out.push(null); continue; } /* nothing over the middle of the cell: empty */
    const main = mine[0], keep = new Set<number>([main.id]); /* small bits close by belong to it too (a spark, a hanging sign): anything that also reaches the middle */ for (const q of mine.slice(1)) if (q.P.n < main.P.n * 0.3) keep.add(q.id);
    const rival = mine.slice(1).find((q) => q.P.n >= main.P.n * 0.3), verdict: CellVerdict = main.P.border > (mw + mh) * 2 * 0.1 ? "clipped" : rival ? "many" : "ok";
    /* the kept thing alone, trimmed to its bounds, on a clear (or white) square with a margin */
    let bx0 = mw, by0 = mh, bx1 = 0, by1 = 0; for (const q of mine) if (keep.has(q.id)) { bx0 = Math.min(bx0, q.P.x0); by0 = Math.min(by0, q.P.y0); bx1 = Math.max(bx1, q.P.x1); by1 = Math.max(by1, q.P.y1); }
    const fx0 = x0 + bx0 * step, fy0 = y0 + by0 * step, fw = Math.min(W - fx0, (bx1 - bx0 + 1) * step), fh = Math.min(H - fy0, (by1 - by0 + 1) * step), cut = Buffer.alloc(fw * fh * 4);
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const mx = Math.min(mw - 1, Math.floor((fx0 + x - x0) / step)), my = Math.min(mh - 1, Math.floor((fy0 + y - y0) / step)), l = label[my * mw + mx], si = ((fy0 + y) * W + fx0 + x) * 4, di = (y * fw + x) * 4;
      /* its own pixels, and the soft edge round them (unlabelled pixels next to it); a neighbour's pixels are cleared */ const other = l !== 0 && !keep.has(l);
      if (other) { if (byAlpha) cut[di + 3] = 0; else { cut[di] = bg[0]; cut[di + 1] = bg[1]; cut[di + 2] = bg[2]; cut[di + 3] = 255; } } else { cut[di] = whole[si]; cut[di + 1] = whole[si + 1]; cut[di + 2] = whole[si + 2]; cut[di + 3] = whole[si + 3]; } }
    const inner = Math.round(size * 0.84), fitted = await sharp(cut, { raw: { width: fw, height: fh, channels: 4 } }).resize(inner, inner, { fit: "contain", background: byAlpha ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: bg[0], g: bg[1], b: bg[2], alpha: 1 } }).png().toBuffer(), pad = Math.round((size - inner) / 2);
    const buf = await sharp(fitted).extend({ top: pad, bottom: size - inner - pad, left: pad, right: size - inner - pad, background: byAlpha ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: bg[0], g: bg[1], b: bg[2], alpha: 1 } }).png().toBuffer(); VERDICTS.set(buf, verdict); out.push(buf); }
  return out; }
/** What one thing of a sheet costs: its share of the one picture, plus its own model (and its cut-out when one is made). */
export const sheetItemUsd = (count: number, pictureUsd: number, modelUsd: number, cutoutUsd = 0) => +(pictureUsd / Math.max(1, count) + modelUsd + cutoutUsd).toFixed(4);

/**
 * Whether a cut cell is fit to become a model, judged without a human: "clipped" when the thing runs into the edge of its cell (part of it is
 * in the next cell), "many" when the cell holds more than one separate thing (two things of like size with background between them); else "ok".
 * Read on a 64 px copy: what is the thing is what is not clear (a transparent sheet) or not the corner colour (a white one).
 */
export type CellVerdict = "ok" | "clipped" | "many";
export async function cellVerdict(cell: Buffer): Promise<CellVerdict> {
  { const v = VERDICTS.get(cell); if (v) return v; } /* a cell cut here was already judged where the whole sheet could be seen */
  const N = 64, raw = await sharp(cell).ensureAlpha().resize(N, N, { fit: "fill" }).raw().toBuffer(), px = (x: number, y: number) => (y * N + x) * 4;
  let clear = 0; for (let i = 3; i < raw.length; i += 4) if (raw[i] < 40) clear++; const byAlpha = clear > N * N * 0.05, c0 = [raw[0], raw[1], raw[2]];
  const on = new Uint8Array(N * N); let area = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = px(x, y), solid = byAlpha ? raw[i + 3] > 60 : Math.abs(raw[i] - c0[0]) + Math.abs(raw[i + 1] - c0[1]) + Math.abs(raw[i + 2] - c0[2]) > 60; if (solid) { on[y * N + x] = 1; area++; } }
  if (!area) return "ok"; /* an empty cell is cutSheet's to say */
  let edge = 0; for (let k = 0; k < N; k++) edge += on[k] + on[(N - 1) * N + k] + on[k * N] + on[k * N + N - 1]; if (edge > N * 4 * 0.06) return "clipped";
  const seen = new Uint8Array(N * N), sizes: number[] = []; for (let s = 0; s < N * N; s++) { if (!on[s] || seen[s]) continue; let n = 0; const st = [s]; seen[s] = 1; while (st.length) { const q = st.pop()!; n++; const x = q % N, y = (q / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const t = Y * N + X; if (on[t] && !seen[t]) { seen[t] = 1; st.push(t); } } } sizes.push(n); }
  sizes.sort((a, b) => b - a); return sizes.length > 1 && sizes[1] > sizes[0] * 0.3 && sizes[1] > N * N * 0.015 ? "many" : "ok"; }

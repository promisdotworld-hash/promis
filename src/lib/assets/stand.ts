/**
 * Whether a made building stands as a building should, read off its mesh without a human: upright (taller than a slab lying down would be,
 * for what it is) and on a flat base (its lowest points spread over most of its footprint, not a single corner or a rounded underside).
 * prepare() has already stood the model up with the upright tool; this says what is still wrong so it is seen in the log, never shipped silently.
 */
import { readGlb } from "../../../scripts/rig-figure.mjs";

export interface StandReport { ok: boolean; height: number; width: number; depth: number; baseCover: number; why?: string }
export function standReport(glb: Buffer, o: { tall?: boolean } = {}): StandReport | null {
  let json: { nodes?: { mesh?: number }[]; meshes?: { primitives: { attributes: { POSITION?: number } }[] }[]; accessors?: { bufferView: number; byteOffset?: number; count: number; componentType: number }[]; bufferViews?: { byteOffset?: number; byteStride?: number }[] }, bin: Buffer;
  try { const r = readGlb(glb) as { json: typeof json; bin: Buffer }; json = r.json; bin = r.bin; } catch { return null; }
  const pts: number[] = []; for (const m of json.meshes ?? []) for (const p of m.primitives) { const ai = p.attributes.POSITION; if (ai === undefined) continue; const a = json.accessors![ai], v = json.bufferViews![a.bufferView]; if (a.componentType !== 5126) return null; const st = v.byteStride || 12, o0 = (v.byteOffset || 0) + (a.byteOffset || 0), step = Math.max(1, Math.floor(a.count / 4000)); for (let i = 0; i < a.count; i += step) pts.push(bin.readFloatLE(o0 + i * st), bin.readFloatLE(o0 + i * st + 4), bin.readFloatLE(o0 + i * st + 8)); }
  if (pts.length < 9) return null; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pts[i + k]); mx[k] = Math.max(mx[k], pts[i + k]); }
  const W = mx[0] - mn[0], H = mx[1] - mn[1], D = mx[2] - mn[2]; if (!(H > 0) || !(W > 0) || !(D > 0)) return null;
  /* the base: the points in the lowest twentieth of the height, and how much of the footprint they reach across */
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; let n = 0; for (let i = 0; i < pts.length; i += 3) if (pts[i + 1] <= mn[1] + H * 0.05) { n++; lo[0] = Math.min(lo[0], pts[i]); hi[0] = Math.max(hi[0], pts[i]); lo[1] = Math.min(lo[1], pts[i + 2]); hi[1] = Math.max(hi[1], pts[i + 2]); }
  const cover = n ? Math.min((hi[0] - lo[0]) / W, (hi[1] - lo[1]) / D) : 0, flat = H < Math.max(W, D) * (o.tall ? 0.9 : 0.22);
  const why = flat ? (o.tall ? "a tower that is wider than it is tall: it may lie on its side" : "it is a flat slab: it may lie on its side") : cover < 0.45 ? "it has no flat base to stand on" : undefined;
  return { ok: !why, height: +H.toFixed(3), width: +W.toFixed(3), depth: +D.toFixed(3), baseCover: +cover.toFixed(2), ...(why ? { why } : {}) }; }

/* fixer F4: a model with no depth. Trellis makes a thing from one picture; sometimes it returns the picture itself as a raised card (a palm
   as a flat sheet, a chapel as a facade a hand thick). thin is the shorter side of the footprint over the longer (1 = square, 0.1 = a card);
   card is the share of the upright surface that faces only four directions (two crossed sheets face exactly four). */
export interface ShapeReport { width: number; height: number; depth: number; thin: number; card: number; /** fixer F7: the thinnest of its own three axes over the middle one (a tower is not thin, a card leaning in its file is still a card: its box is deep, its body is not) */ flat?: number; /** how far apart a thing's front and back faces lie, over its size: 0 for a sheet, about 1 for a solid */ sheet: number }
export function shapeReport(glb: Buffer): ShapeReport | null {
  let json: { meshes?: { primitives: { attributes: { POSITION?: number }; indices?: number }[] }[]; accessors?: { bufferView: number; byteOffset?: number; count: number; componentType: number }[]; bufferViews?: { byteOffset?: number; byteStride?: number; extensions?: unknown }[] }, bin: Buffer;
  try { const r = readGlb(glb) as { json: typeof json; bin: Buffer }; json = r.json; bin = r.bin; } catch { return null; }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], bins = new Float64Array(36), offs: { bin: number; ar: number; cx: number; cz: number }[] = []; let side = 0, tris = 0; const pts: number[][] = [];
  for (const m of json.meshes ?? []) for (const p of m.primitives) { const ai = p.attributes.POSITION; if (ai === undefined) continue; const a = json.accessors![ai], v = json.bufferViews![a.bufferView]; if (a.componentType !== 5126 || v.extensions) return null;
    const st = v.byteStride || 12, o0 = (v.byteOffset || 0) + (a.byteOffset || 0), P = (i: number) => [bin.readFloatLE(o0 + i * st), bin.readFloatLE(o0 + i * st + 4), bin.readFloatLE(o0 + i * st + 8)];
    const sv = Math.max(1, Math.floor(a.count / 8000)); for (let i = 0; i < a.count; i++) { const q = P(i); if (i % sv === 0) pts.push(q); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); } }
    let idx: ((i: number) => number) | null = null, n = a.count; if (p.indices !== undefined) { const ia = json.accessors![p.indices], ib = json.bufferViews![ia.bufferView], io = (ib.byteOffset || 0) + (ia.byteOffset || 0), sz = ia.componentType === 5125 ? 4 : ia.componentType === 5123 ? 2 : 1; n = ia.count; idx = (i) => (sz === 4 ? bin.readUInt32LE(io + i * 4) : sz === 2 ? bin.readUInt16LE(io + i * 2) : bin.readUInt8(io + i)); }
    const step = Math.max(1, Math.floor(n / 3 / 20000)) * 3; for (let i = 0; i + 2 < n; i += step) { const A = P(idx ? idx(i) : i), B = P(idx ? idx(i + 1) : i + 1), C = P(idx ? idx(i + 2) : i + 2), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0], ar = Math.hypot(nx, ny, nz) / 2; tris++; if (!ar || Math.abs(ny) / (2 * ar) > 0.7) continue; side += ar; const bin = Math.floor(((Math.atan2(nz, nx) + Math.PI) / (2 * Math.PI)) * 36) % 36; bins[bin] += ar; if (offs.length < 60000) offs.push({ bin, ar, cx: (A[0] + B[0] + C[0]) / 3, cz: (A[2] + B[2] + C[2]) / 3 }); } }
  if (!tris) return null; const W = mx[0] - mn[0], H = mx[1] - mn[1], D = mx[2] - mn[2]; if (!(W > 0) || !(H > 0) || !(D > 0)) return null;
  const s = [...bins].sort((x, y) => y - x), card = side > 0 ? (s[0] + s[1] + s[2] + s[3]) / side : 0;
  /* the sheet measure: the faces of the strongest direction and those facing the opposite way; on a solid they lie a body's width apart, on a sheet in one plane (or there are none) */
  const top = bins.indexOf(Math.max(...bins)), opp = (top + 18) % 36, near = (b: number, c: number) => Math.min((b - c + 36) % 36, (c - b + 36) % 36) <= 1, ang = ((top + 0.5) / 36) * 2 * Math.PI - Math.PI, dx = Math.cos(ang), dz = Math.sin(ang);
  let a1 = 0, o1 = 0, a2 = 0, o2 = 0; for (const f of offs) { const d = f.cx * dx + f.cz * dz; if (near(f.bin, top)) { a1 += f.ar; o1 += f.ar * d; } else if (near(f.bin, opp)) { a2 += f.ar; o2 += f.ar * d; } }
  const sheet = a1 > 0 && a2 > a1 * 0.2 ? Math.abs(o1 / a1 - o2 / a2) / Math.max(W, D) : 0;
  return { width: +W.toFixed(3), height: +H.toFixed(3), depth: +D.toFixed(3), thin: +(Math.min(W, D) / Math.max(W, D)).toFixed(3), card: +card.toFixed(3), sheet: +sheet.toFixed(3), flat: +principalOf(pts).flat.toFixed(3) }; }
/** fixer F7: the three own axes of a set of points (principal components): their extents, the thinnest over the middle one, and how far the axis nearest to up leans from it, in degrees */
export function principalOf(pts: number[][]): { ext: number[]; flat: number; lean: number } {
  if (pts.length < 4) return { ext: [0, 0, 0], flat: 1, lean: 0 }; const c = [0, 0, 0]; for (const p of pts) for (let k = 0; k < 3; k++) c[k] += p[k] / pts.length;
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += ((p[i] - c[i]) * (p[j] - c[j])) / pts.length;
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let sweep = 0; sweep < 30; sweep++) { let off = 0; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) off += A[i][j] * A[i][j]; if (off < 1e-14) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) { if (Math.abs(A[p][q]) < 1e-12) continue; const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), co = 1 / Math.sqrt(t * t + 1), si = t * co;
      for (let k = 0; k < 3; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = co * akp - si * akq; A[k][q] = si * akp + co * akq; } for (let k = 0; k < 3; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = co * apk - si * aqk; A[q][k] = si * apk + co * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = co * vkp - si * vkq; V[k][q] = si * vkp + co * vkq; } } }
  const axes = [0, 1, 2].map((j) => [V[0][j], V[1][j], V[2][j]]), ext = axes.map((ax) => { let lo = Infinity, hi = -Infinity; for (const p of pts) { const d = (p[0] - c[0]) * ax[0] + (p[1] - c[1]) * ax[1] + (p[2] - c[2]) * ax[2]; lo = Math.min(lo, d); hi = Math.max(hi, d); } return hi - lo; });
  const up = axes.reduce((b, ax) => (Math.abs(ax[1]) > Math.abs(b[1]) ? ax : b)), lean = (Math.acos(Math.min(1, Math.abs(up[1]))) * 180) / Math.PI, sorted = [...ext].sort((x, y) => y - x);
  return { ext: sorted, flat: sorted[1] > 0 ? sorted[2] / sorted[1] : 1, lean }; }
/** Why a made model is not used, or null when it may stand. Buildings: a footprint under 35 % deep is a facade. Plants: a card (a footprint under 30% deep, or sides that face four ways and lie in sheets with no body between them). Gates, walls,
 * bridges, fences, signs and banners are thin by nature and are not judged. */
export function shapeRefusal(r: ShapeReport | null, kind3d: string, words = ""): string | null {
  if (!r) return null;
  if (kind3d === "building" && !/\b(gate|wall|bridge|fence|arch|sign|banner|torii|pier|dock|jetty|screen|billboard)\b/i.test(words) && (r.thin < 0.35 || (r.flat !== undefined && r.flat < 0.2))) return `refused: a building with no depth (a facade ${Math.round(r.thin * 100)}% as deep as it is wide); the stand-in stays`;
  if (kind3d === "nature" && (r.thin < 0.3 || (r.card > 0.9 && r.sheet < 0.06))) return `refused: a picture card, not a plant (${Math.round(r.thin * 100)}% deep, ${Math.round(r.card * 100)}% of its sides face four ways); the engine's own plant stands in`;
  return null; }

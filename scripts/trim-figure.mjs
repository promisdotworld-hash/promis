// A made figure comes back from the model maker like a tabletop miniature more often than not: standing on a round base (often painted with a
// magic circle) and with loose effect pieces hanging in the air round it (swirls, sparks, shards). Neither belongs to a hero in a game: the base
// is skinned to a foot and slides about, the swirls ride the arms. Both are cut out of the mesh here, before the figure is rigged, and once for
// a figure that was already made (trimFigure marks the file so it is done once).
//   base: the bottom rows are a disc clearly wider and deeper than the legs above them
//   loose pieces: shells with air between them and the body (the body is the biggest shell plus all that touches it)
import { readGlb, writeGlb } from "./rig-figure.mjs";

export const TRIM_VERSION = 1;
const acc = (json, bin, ai) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView]; return { a, o: (v.byteOffset || 0) + (a.byteOffset || 0), st: v.byteStride || 0 }; };

/** Returns the trimmed file, or null when there is nothing to cut or the file is not one this can read. info says what went. */
export function trimFigure(buf, opt = {}) {
  let json, bin; try { ({ json, bin } = readGlb(Buffer.from(buf))); } catch { return null; }
  const mi = (json.nodes || []).findIndex((x) => x.mesh !== undefined); if (mi < 0) return null; const prims = json.meshes[json.nodes[mi].mesh].primitives; if (prims.length !== 1) return null;
  const prim = prims[0]; if (prim.attributes.POSITION === undefined || prim.indices === undefined || (prim.mode !== undefined && prim.mode !== 4)) return null;
  const P = acc(json, bin, prim.attributes.POSITION), I = acc(json, bin, prim.indices); if (P.a.componentType !== 5126 || ![5123, 5125].includes(I.a.componentType)) return null;
  const n = P.a.count, st = P.st || 12, w32 = I.a.componentType === 5125, rd = (i, k) => bin.readFloatLE(P.o + i * st + k * 4), m = I.a.count, idx = new Uint32Array(m); for (let t = 0; t < m; t++) idx[t] = w32 ? bin.readUInt32LE(I.o + t * 4) : bin.readUInt16LE(I.o + t * 2);
  const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = rd(i, k);
  let y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { y0 = Math.min(y0, pos[i * 3 + 1]); y1 = Math.max(y1, pos[i * 3 + 1]); } const H = y1 - y0; if (!(H > 1e-6)) return null;
  // shells: points that share a place are one point; triangles join them
  const key = new Map(), id = new Int32Array(n); let u = 0; for (let i = 0; i < n; i++) { const k = Math.round((pos[i * 3] / H) * 2e4) + "," + Math.round((pos[i * 3 + 1] / H) * 2e4) + "," + Math.round((pos[i * 3 + 2] / H) * 2e4); let v = key.get(k); if (v === undefined) { v = u++; key.set(k, v); } id[i] = v; }
  const par = new Int32Array(u); for (let i = 0; i < u; i++) par[i] = i; const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t + 2 < m; t += 3) { const a = find(id[idx[t]]), b = find(id[idx[t + 1]]), c = find(id[idx[t + 2]]); if (b !== a) par[b] = a; const c2 = find(c); if (c2 !== a) par[c2] = a; }
  const shellOf = new Int32Array(n), size = new Map(); for (let i = 0; i < n; i++) { const r = find(id[i]); shellOf[i] = r; size.set(r, (size.get(r) || 0) + 1); }
  let main = -1, big = 0; for (const [r, c] of size) if (c > big) { big = c; main = r; }
  // the body grows by every shell that touches it (hair on the head, a belt on the coat); what is left hangs in the air
  const cell = H * (opt.gap || 0.018), ck = (x, y, z) => Math.floor(x / cell) + "," + Math.floor(y / cell) + "," + Math.floor(z / cell), grid = new Set(), inBody = new Set([main]);
  const addShell = (r) => { for (let i = 0; i < n; i++) if (shellOf[i] === r) grid.add(ck(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])); }; addShell(main);
  const touches = (i) => { const x = Math.floor(pos[i * 3] / cell), y = Math.floor(pos[i * 3 + 1] / cell), z = Math.floor(pos[i * 3 + 2] / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (grid.has((x + a) + "," + (y + b) + "," + (z + c))) return true; return false; };
  const byShell = new Map(); for (let i = 0; i < n; i++) { const r = shellOf[i]; if (r === main) continue; let l = byShell.get(r); if (!l) byShell.set(r, (l = [])); l.push(i); }
  for (let round = 0, grew = true; grew && round < 8; round++) { grew = false; for (const [r, l] of byShell) { if (inBody.has(r)) continue; let hit = 0; for (const i of l) if (touches(i)) { hit++; if (hit >= Math.min(3, l.length)) break; } if (hit >= Math.min(3, l.length)) { inBody.add(r); for (const i of l) grid.add(ck(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])); grew = true; } } }
  let loose = 0; const gone = new Uint8Array(n); for (const [r, l] of byShell) if (!inBody.has(r)) { for (const i of l) gone[i] = 1; loose += l.length; }
  if (loose > n * 0.35) { gone.fill(0); loose = 0; } /* too much of it: this is not a body with bits round it, leave it be */
  // the base: bottom rows that are a disc wider and deeper than the legs over them
  const R = 50, lo = [new Float32Array(R).fill(1e9), new Float32Array(R).fill(1e9)], hi = [new Float32Array(R).fill(-1e9), new Float32Array(R).fill(-1e9)];
  for (let i = 0; i < n; i++) { if (gone[i]) continue; const r = Math.min(R - 1, Math.max(0, Math.floor(((pos[i * 3 + 1] - y0) / H) * R))); for (const [k, ax] of [[0, 0], [1, 2]]) { lo[k][r] = Math.min(lo[k][r], pos[i * 3 + ax]); hi[k][r] = Math.max(hi[k][r], pos[i * 3 + ax]); } }
  const ext = (k, r) => (hi[k][r] > lo[k][r] ? hi[k][r] - lo[k][r] : 0); let legW = 0, legD = 0; for (let r = Math.floor(R * 0.12); r <= Math.floor(R * 0.3); r++) { legW = Math.max(legW, ext(0, r)); legD = Math.max(legD, ext(1, r)); }
  let top = 0; if (legW > 0 && legD > 0) for (let r = 0; r < Math.floor(R * 0.11); r++) { const a = ext(0, r), b = ext(1, r), wide = Math.max(a, b), slim = Math.min(a, b); if (!(wide > 0)) continue; /* a row with no points (the flat side of a base) */ if (slim / Math.max(1e-9, wide) > 0.72 && wide > Math.max(legW, legD) * 1.15 && slim > Math.min(legW, legD) * 1.5) top = r + 1; else break; }
  const baseY = top ? y0 + (top / R) * H : null; let baseTris = 0;
  // write: triangles of loose shells and of the base go; points that are left over move into the body so they do not stretch its box
  const keep = []; for (let t = 0; t + 2 < m; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (gone[a] || gone[b] || gone[c]) continue; if (baseY != null && pos[a * 3 + 1] <= baseY && pos[b * 3 + 1] <= baseY && pos[c * 3 + 1] <= baseY) { baseTris++; continue; } keep.push(a, b, c); }
  if (keep.length === m || keep.length < m * 0.5) return null;
  const used = new Uint8Array(n); for (const v of keep) used[v] = 1; const anchor = keep[0], skinned = !!(json.skins && json.skins.length), shift = !skinned && baseY != null ? baseY - y0 : 0; /* an unrigged figure is set back on its feet; a rigged one keeps its bones where they are */
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { const s = used[i] ? i : anchor; for (let k = 0; k < 3; k++) { const v = pos[s * 3 + k] - (k === 1 ? shift : 0); bin.writeFloatLE(v, P.o + i * st + k * 4); mn[k] = Math.min(mn[k], v); mx[k] = Math.max(mx[k], v); } }
  P.a.min = mn; P.a.max = mx; keep.forEach((v, k) => (w32 ? bin.writeUInt32LE(v, I.o + k * 4) : bin.writeUInt16LE(v, I.o + k * 2))); I.a.count = keep.length;
  json.asset = { ...(json.asset || { version: "2.0" }), extras: { ...((json.asset && json.asset.extras) || {}), promisTrim: TRIM_VERSION } };
  return { glb: writeGlb(json, bin), info: { loosePoints: loose, baseTriangles: baseTris, baseTop: baseY == null ? 0 : +((baseY - y0) / H).toFixed(3), triangles: keep.length / 3 } };
}
/** Whether a file was already looked at (so a figure is trimmed once). */
export const trimmed = (buf) => { try { const { json } = readGlb(Buffer.from(buf)); return !!(json.asset && json.asset.extras && json.asset.extras.promisTrim >= TRIM_VERSION); } catch { return true; } };
/** Marks a file as looked at without changing its mesh. */
export const markTrimmed = (buf) => { try { const { json, bin } = readGlb(Buffer.from(buf)); json.asset = { ...(json.asset || { version: "2.0" }), extras: { ...((json.asset && json.asset.extras) || {}), promisTrim: TRIM_VERSION } }; return writeGlb(json, bin); } catch { return buf; } };

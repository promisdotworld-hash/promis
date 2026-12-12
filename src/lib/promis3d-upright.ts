/**
 * Stands a generated model up straight. A model guessed from a picture taken at an angle often comes out leaning;
 * this tries small tilts and keeps the one where the most of the underside touches the ground, then sets it back on y = 0.
 * The same rule as scripts/upright.py. A figure with a skeleton, or a tilt too large to trust, is returned unchanged.
 */
type Acc = { bufferView: number; byteOffset?: number; componentType: number; count: number; min?: number[]; max?: number[] };
type View = { byteOffset?: number; byteStride?: number };
const rot = (rx: number, rz: number) => { const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz); return [cz, -sz * cx, sz * sx, sz, cz * cx, -cz * sx, 0, sx, cx]; };
const turn = (p: Float64Array, R: number[]) => { const o = new Float64Array(p.length); for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; o[i] = R[0] * x + R[1] * y + R[2] * z; o[i + 1] = R[3] * x + R[4] * y + R[5] * z; o[i + 2] = R[6] * x + R[7] * y + R[8] * z; } return o; };
function score(p: Float64Array): number {
  let lo = Infinity, hi = -Infinity; for (let i = 1; i < p.length; i += 3) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; }
  const h = hi - lo, cut = lo + 0.03 * h; let n = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] < cut) { n++; if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 2] < z0) z0 = p[i + 2]; if (p[i + 2] > z1) z1 = p[i + 2]; }
  return n < 3 ? 0 : (((x1 - x0) * (z1 - z0)) / (h * h + 1e-9)) * Math.min(1, n / (0.004 * (p.length / 3)));
}
export function upright(glb: Buffer): { glb: Buffer; turned: number; note: string } {
  const keep = (note: string) => ({ glb, turned: 0, note });
  if (glb.length < 28 || glb.readUInt32LE(0) !== 0x46546c67) return keep("not a model file");
  const jl = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + jl).toString("utf8")) as { skins?: unknown[]; meshes: { primitives: { attributes: Record<string, number> }[] }[]; accessors: Acc[]; bufferViews: View[] }, bo = 20 + jl + 8;
  if (j.skins?.length) return keep("has a skeleton");
  const parts: { key: string; a: Acc; o: number; n: number }[] = [];
  for (const m of j.meshes) for (const p of m.primitives) for (const key of ["POSITION", "NORMAL"]) { const ai = p.attributes[key]; if (ai === undefined) { if (key === "POSITION") return keep("no positions"); continue; } const a = j.accessors[ai], v = j.bufferViews[a.bufferView]; if ((v.byteStride ?? 12) !== 12 || a.componentType !== 5126) return keep("unexpected layout"); parts.push({ key, a, o: bo + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n: a.count }); }
  const read = (o: number, n: number) => { const f = new Float64Array(n * 3); for (let i = 0; i < n * 3; i++) f[i] = glb.readFloatLE(o + i * 4); return f; };
  const pos = parts.filter((q) => q.key === "POSITION"), total = pos.reduce((s, q) => s + q.n, 0), P = new Float64Array(total * 3); let at = 0; for (const q of pos) { P.set(read(q.o, q.n), at); at += q.n * 3; }
  const step = Math.max(1, Math.floor(total / 6000)), sub = new Float64Array(Math.ceil(total / step) * 3); for (let i = 0, k = 0; i < total; i += step, k += 3) { sub[k] = P[i * 3]; sub[k + 1] = P[i * 3 + 1]; sub[k + 2] = P[i * 3 + 2]; }
  const s0 = score(sub); let best = { s: s0, ax: 0, az: 0 }; const rad = Math.PI / 180;
  for (const [st, span] of [[4, 32], [1, 4], [0.25, 1]] as const) { const cx = best.ax, cz = best.az; for (let ax = cx - span; ax <= cx + span + 1e-9; ax += st) for (let az = cz - span; az <= cz + span + 1e-9; az += st) { const s = score(turn(sub, rot(ax * rad, az * rad))); if (s > best.s * 1.02) best = { s, ax, az }; } }
  const tilt = Math.hypot(best.ax, best.az); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  const tall = y1 - y0 > 1.3 * Math.max(x1 - x0, z1 - z0);
  if (tilt > (tall ? 20 : 37)) return keep("would turn too far to trust");
  if (tilt < 1.5 || best.s < s0 * 1.25) return keep("straight already");
  const R = rot(best.ax * rad, best.az * rad), Q = turn(P, R); let qx0 = Infinity, qx1 = -Infinity, qy0 = Infinity, qz0 = Infinity, qz1 = -Infinity; for (let i = 0; i < Q.length; i += 3) { qx0 = Math.min(qx0, Q[i]); qx1 = Math.max(qx1, Q[i]); qy0 = Math.min(qy0, Q[i + 1]); qz0 = Math.min(qz0, Q[i + 2]); qz1 = Math.max(qz1, Q[i + 2]); }
  const shift = [(qx0 + qx1) / 2, qy0, (qz0 + qz1) / 2], out = Buffer.from(glb);
  for (const q of parts) { const v = turn(read(q.o, q.n), R), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i++) { if (q.key === "POSITION") { v[i] -= shift[i % 3]; const f = Math.fround(v[i]); mn[i % 3] = Math.min(mn[i % 3], f); mx[i % 3] = Math.max(mx[i % 3], f); } out.writeFloatLE(v[i], q.o + i * 4); } if (q.key === "POSITION") { q.a.min = mn; q.a.max = mx; } }
  let js = Buffer.from(JSON.stringify(j), "utf8"); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
  const rest = out.subarray(20 + jl), head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + rest.length, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  return { glb: Buffer.concat([head, js, rest]), turned: Math.round(tilt * 10) / 10, note: "stood up" };
}

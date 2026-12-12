// Gives a generated figure a skeleton, skin weights and its own clips, so it walks, strikes and falls with real joints.
// The figure is a single still mesh facing +Z with its feet on y = 0. Nothing is downloaded: the joints are found by
// measuring the mesh itself (where the legs part, where the arms hang free of the body).
//   node scripts/rig-figure.mjs <in.glb> <out.glb> <biped|wing|blob|crawler> [json options]
import fs from "node:fs"; import { bake, unpackLib } from "./motion-lib.mjs"; import LIBRARY from "./motion-lib-data.mjs"; import { normalize } from "./norm-glb.mjs";
let LIB = null; export const libraryClips = () => (LIB ??= unpackLib(LIBRARY.clips));

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
const quat = (x, y, z) => { const c1 = Math.cos(x / 2), s1 = Math.sin(x / 2), c2 = Math.cos(y / 2), s2 = Math.sin(y / 2), c3 = Math.cos(z / 2), s3 = Math.sin(z / 2); return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]; };

export function readGlb(buf) {
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.slice(20, 20 + jl).toString("utf8")), bo = 20 + jl, bl = buf.readUInt32LE(bo);
  return { json, bin: Buffer.from(buf.slice(bo + 8, bo + 8 + bl)) };
}
export function writeGlb(json, bin) {
  let j = Buffer.from(JSON.stringify(json), "utf8"); if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]);
  if (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(4 - (bin.length % 4))]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, j, bh, bin]);
}
/**
 * A figure made with its arms straight out to the sides (a T pose) is given arms that hang before it is rigged: each arm is turned
 * down about its shoulder, in the mesh itself, so the rest pose is a relaxed A pose. The rigger finds an arm by the air between it and
 * the body; an arm held out has none below it, so without this the arm is skinned to the chest and never moves.
 * Read off the silhouette: a band at shoulder height at least two and a half times as wide as the body under it. Returns the angle used, or 0.
 */
export function lowerArms(json, bin, prim, pos, opt = {}) { const F = !!opt.forceLower; /* forced: a second try for a figure whose arms came out unskinned (a cape or a wide coat under them) */
  const n = pos.length / 3; let x0 = 1e9, x1 = -1e9, H = 0; for (let i = 0; i < n; i++) { x0 = Math.min(x0, pos[i * 3]); x1 = Math.max(x1, pos[i * 3]); H = Math.max(H, pos[i * 3 + 1]); }
  const R = 40, lo = new Float32Array(R).fill(1e9), hi = new Float32Array(R).fill(-1e9); for (let i = 0; i < n; i++) { const r = Math.min(R - 1, Math.max(0, Math.floor((pos[i * 3 + 1] / H) * R))); lo[r] = Math.min(lo[r], pos[i * 3]); hi[r] = Math.max(hi[r], pos[i * 3]); }
  const w = (r) => (hi[r] > lo[r] ? hi[r] - lo[r] : 0); let top = -1, wmax = 0; for (let r = Math.floor(R * 0.45); r < Math.floor(R * 0.92); r++) if (w(r) > wmax) { wmax = w(r); top = r; }
  if (top < 0 || wmax < H * (F ? 0.5 : 0.6)) return 0;
  let b0 = top, b1 = top; while (b0 > 0 && w(b0 - 1) > wmax * 0.6) b0--; while (b1 < R - 1 && w(b1 + 1) > wmax * 0.6) b1++;
  if ((b1 - b0 + 1) / R > (F ? 0.3 : 0.2) || b0 < 3) return 0; const below = Math.max(w(b0 - 2), w(b0 - 3)); if (below > wmax * (F ? 0.85 : 0.4)) return 0;
  const mid = (lo[b0 - 2] + hi[b0 - 2]) / 2, half = (F ? Math.min(below / 2, H * 0.16) : below / 2) + H * 0.015, sy = ((b0 + b1 + 1) / 2 / R) * H, ang = (50 * Math.PI) / 180, blend = H * 0.05;
  const nrm = prim.attributes.NORMAL !== undefined ? floats(json, bin, prim.attributes.NORMAL, 3) : null, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], d = x - mid, sg = d >= 0 ? 1 : -1, ad = Math.abs(d); if (ad < half - blend || y < sy - (b1 - b0 + 3) / R * H) continue;
    const k = sm(half - blend, half + blend, ad), th = -sg * ang * k, c = Math.cos(th), s = Math.sin(th), px = mid + sg * half, rx = x - px, ry = y - sy;
    pos[i * 3] = px + rx * c - ry * s; pos[i * 3 + 1] = sy + rx * s + ry * c; if (nrm) { const nx = nrm[i * 3], ny = nrm[i * 3 + 1]; nrm[i * 3] = nx * c - ny * s; nrm[i * 3 + 1] = nx * s + ny * c; } }
  const put = (ai, arr) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) bin.writeFloatLE(arr[i * 3 + k], o + i * st + k * 4); };
  put(prim.attributes.POSITION, pos); if (nrm) put(prim.attributes.NORMAL, nrm);
  const a = json.accessors[prim.attributes.POSITION]; a.min = [0, 1, 2].map((k) => { let m = 1e9; for (let i = 0; i < n; i++) m = Math.min(m, pos[i * 3 + k]); return m; }); a.max = [0, 1, 2].map((k) => { let m = -1e9; for (let i = 0; i < n; i++) m = Math.max(m, pos[i * 3 + k]); return m; });
  return 50;
}
function floats(json, bin, ai, n) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || n * 4, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = bin.readFloatLE(o + i * st + k * 4); return out; }
function indices(json, bin, ai) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Uint32Array(a.count); for (let i = 0; i < a.count; i++) out[i] = a.componentType === 5125 ? bin.readUInt32LE(o + i * 4) : a.componentType === 5123 ? bin.readUInt16LE(o + i * 2) : bin.readUInt8(o + i); return out; }

// How the figure is built, read off its silhouette from the front: one row per height, each row a list of the spans the body covers.
function measure(pos, idx, opt) {
  const n = pos.length / 3; let x0 = 1e9, x1 = -1e9, H = 0, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, pos[i * 3]); x1 = Math.max(x1, pos[i * 3]); H = Math.max(H, pos[i * 3 + 1]); z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2]); }
  const W = x1 - x0, R = 72, B = 120, occ = Array.from({ length: R }, () => new Uint8Array(B)), bx = (x) => Math.min(B - 1, Math.max(0, Math.floor(((x - x0) / W) * B))), ry = (y) => Math.min(R - 1, Math.max(0, Math.floor((y / H) * R)));
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3; for (let s = 0; s <= 6; s++) for (let u = 0; u + s <= 6; u++) { const wa = s / 6, wb = u / 6, wc = 1 - wa - wb; occ[ry(pos[a + 1] * wa + pos[b + 1] * wb + pos[c + 1] * wc)][bx(pos[a] * wa + pos[b] * wb + pos[c] * wc)] = 1; } }
  const rows = occ.map((row) => { const sp = []; let s = -1; for (let i = 0; i <= B; i++) { const on = i < B && row[i]; if (on && s < 0) s = i; if (!on && s >= 0) { sp.push([x0 + (s / B) * W, x0 + (i / B) * W]); s = -1; } } const m = []; for (const q of sp) { if (m.length && q[0] - m[m.length - 1][1] < W * 0.012) m[m.length - 1][1] = q[1]; else m.push(q); } return m; });
  const yOf = (r) => ((r + 0.5) / R) * H, mid = (x0 + x1) / 2;
  // the legs part where a gap runs up the middle from the ground
  let crotch = 0, miss = 0; for (let r = 1; r < R * 0.56; r++) { const gap = rows[r].length >= 2 && rows[r].some((q, i) => i && rows[r][i - 1][1] < mid + W * 0.1 && q[0] > mid - W * 0.1 && rows[r][i - 1][1] <= q[0]); if (gap) { crotch = yOf(r) + H / R / 2; miss = 0; } else if (++miss > 3 && r > R * 0.12) break; }
  const robe = crotch < H * 0.1; if (robe) crotch = H * (opt.crotch || 0.24); if (opt.crotch) crotch = H * opt.crotch;
  // an arm is whatever hangs outside the body with air between: per side, the lowest unbroken run of rows that has it
  const arm = { l: null, r: null };
  for (const side of ["l", "r"]) { const sg = side === "l" ? 1 : -1, inner = new Float32Array(R).fill(NaN);
    for (let r = Math.floor(R * (opt.armFloor || 0.18)); r < R * 0.8; r++) { const sp = rows[r].filter((q) => (q[0] + q[1]) / 2 * sg > mid * sg || (q[0] <= mid && q[1] >= mid)).sort((p, q) => Math.abs((p[0] + p[1]) / 2 - mid) - Math.abs((q[0] + q[1]) / 2 - mid)); if (sp.length < 2) continue; const core = sp[0], out = sp[1]; if (yOf(r) < crotch && !rows[r].some((q) => q[0] <= mid && q[1] >= mid) && sp.length < 2) continue; inner[r] = sg > 0 ? (core[1] + out[0]) / 2 : (core[0] + out[1]) / 2; }
    let best = null, s = -1, hole = 0; for (let r = 0; r <= R; r++) { const on = r < R && !Number.isNaN(inner[r]); if (on) { if (s < 0) s = r; hole = 0; } else if (s >= 0 && ++hole > 2) { const e = r - hole; if (e - s + 1 >= R * 0.07 && (!best || (yOf(s) < H * 0.62 && e - s > best[1] - best[0]))) best = [s, e]; s = -1; hole = 0; } }
    if (best) { for (let r = best[0]; r <= best[1]; r++) if (Number.isNaN(inner[r])) inner[r] = inner[r - 1]; arm[side] = { from: best[0], to: best[1], inner }; } }
  return { n, H, W, x0, x1, z0, z1, mid, R, rows, yOf, crotch, robe, arm };
}

function biped(pos, idx, M, opt) {
  const { H, W, mid, R, crotch } = M, n = M.n, names = ["root", "hips", "spine", "head", "arm_l", "forearm_l", "hand_l", "arm_r", "forearm_r", "hand_r", "leg_l", "shin_l", "leg_r", "shin_r"], parent = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 1, 10, 1, 12];
  const sides = {}; let shoulder = 0; const arms = { l: M.arm.l, r: M.arm.r };
  for (const [s, o] of [["l", "r"], ["r", "l"]]) if (!arms[s] && M.arm[o] && !opt.noMirror) arms[s] = { from: M.arm[o].from, to: M.arm[o].to, inner: M.arm[o].inner.map((v) => 2 * mid - v) }; // one arm hidden against the body: it sits where the other one does
  const stiff = opt.noArms || (!arms.l && !arms.r && !opt.armAt); /* armAt: where the arms begin, as a share of the width, for a figure whose cape fills the air under its arms */
  for (const side of ["l", "r"]) { const sg = side === "l" ? 1 : -1, a = arms[side]; let top, bot, thr, innerAt;
    if (a && !stiff) { top = M.yOf(a.to) + H / R / 2; bot = M.yOf(a.from) - H / R / 2; thr = Math.abs(a.inner[a.to] - mid); innerAt = (y) => { const r = Math.min(a.to, Math.max(a.from, Math.floor((y / H) * R))); return Math.abs(a.inner[r] - mid); }; }
    else { top = H * (opt.shoulder || 0.66) - H * 0.07; bot = H * (opt.armBot || 0.34); thr = W * (opt.armAt || 0.3); innerAt = () => thr; }
    const sh = Math.min(H * 0.9, top + H * 0.07); shoulder = Math.max(shoulder, sh); sides[side] = { sg, top, bot, thr, innerAt, sh }; }
  if (opt.shoulder) shoulder = H * opt.shoulder; const neck = opt.neck ? H * opt.neck : Math.min(H * 0.93, shoulder + H * 0.035), hipsY = crotch + H * 0.03, knee = crotch * 0.52;
  // where each arm bends and ends: the middle of the arm's own points at those heights
  for (const side of ["l", "r"]) { const S = sides[side]; let cx = [0, 0, 0], cz = [0, 0, 0], cn = [0, 0, 0], lo = 1e9; S.is = (x, y) => { const d = (x - mid) * S.sg; if (stiff || d <= 0 || y > S.sh + H * 0.04) return 0; const t = y <= S.top ? S.innerAt(y) : S.thr; return ss(t - W * 0.02, t + W * 0.02, d) * (1 - ss(S.sh, S.sh + H * 0.04, y)) * ss(S.bot - H * 0.06, S.bot - H * 0.02, y); };
    for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1]; if (S.is(x, y) > 0.6) lo = Math.min(lo, y); } if (lo > 1e8) lo = S.bot; S.lo = lo; const el = (lo + S.sh) / 2; S.elbow = el;
    for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1]; if (S.is(x, y) < 0.6) continue; const k = y > S.sh - H * 0.05 ? 0 : Math.abs(y - el) < H * 0.04 ? 1 : y < lo + H * 0.05 ? 2 : -1; if (k < 0) continue; cx[k] += x; cz[k] += pos[i * 3 + 2]; cn[k]++; }
    const at = (k, fx) => (cn[k] ? [cx[k] / cn[k], cz[k] / cn[k]] : [mid + S.sg * fx, 0]); S.p0 = [mid + S.sg * S.thr, S.sh - H * 0.02, at(0, S.thr)[1]]; S.p1 = [at(1, S.thr * 1.2)[0], el, at(1, 0)[1]]; S.p2 = [at(2, S.thr * 1.3)[0], lo + H * 0.03, at(2, 0)[1]]; }
  // legs: the middle of each foot side at the hip
  const legX = { l: 0, r: 0 }, lc = { l: 0, r: 0 }; for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1]; if (y > crotch || y < crotch * 0.6) continue; const s = x > mid ? "l" : "r"; if (sides[s].is(x, y) > 0.3) continue; legX[s] += x; lc[s]++; } for (const s of ["l", "r"]) legX[s] = lc[s] ? legX[s] / lc[s] : mid + (s === "l" ? 1 : -1) * W * 0.12;
  const L = sides.l, Rr = sides.r, joints = [[mid, 0, 0], [mid, hipsY, 0], [mid, (hipsY + shoulder) / 2, 0], [mid, neck, 0], L.p0, L.p1, L.p2, Rr.p0, Rr.p1, Rr.p2, [legX.l, crotch + H * 0.02, 0], [legX.l, knee, 0], [legX.r, crotch + H * 0.02, 0], [legX.r, knee, 0]];
  const w = new Float32Array(n * names.length);
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], o = i * names.length, al = L.is(x, y), ar = Rr.is(x, y), body = Math.max(0, 1 - al - ar);
    for (const [S, a, b0] of [[L, al, 4], [Rr, ar, 7]]) { if (a <= 0) continue; const up = ss(S.elbow - H * 0.03, S.elbow + H * 0.03, y); w[o + b0] += a * up; w[o + b0 + 1] += a * (1 - up); }
    const h = ss(neck - H * 0.035, neck + H * 0.035, y), leg = (1 - ss(crotch - H * 0.03, crotch + H * 0.05, y)) * (1 - h), left = ss(mid - W * 0.025, mid + W * 0.025, x), shin = 1 - ss(knee - H * 0.035, knee + H * 0.035, y), sp = ss(hipsY, hipsY + (shoulder - hipsY) * 0.55, y), rest = (1 - h) * (1 - leg);
    w[o + 3] += body * h; w[o + 10] += body * leg * left * (1 - shin); w[o + 11] += body * leg * left * shin; w[o + 12] += body * leg * (1 - left) * (1 - shin); w[o + 13] += body * leg * (1 - left) * shin; w[o + 2] += body * rest * sp; w[o + 1] += body * rest * (1 - sp); }
  /* A coat, a skirt or baggy trousers: the cloth that hangs around and between the legs. Weighted wholly to a thigh, it is torn
     between the two when the legs move apart and sags behind like a full nappy. So what lies well outside a leg, or between
     the legs just under the crotch, follows the hips as much as the leg. */
  { const ax = { l: [legX.l, 0, 0], r: [legX.r, 0, 0] }, ds = { l: [], r: [] }; for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1]; if (y < knee * 0.95 || y > knee + (crotch - knee) * 0.5) continue; const sd = pos[i * 3] > mid ? "l" : "r"; ax[sd][1] += pos[i * 3 + 2]; ax[sd][2]++; ds[sd].push(i); }
    const legR = {}; for (const sd of ["l", "r"]) { const zc = ax[sd][2] ? ax[sd][1] / ax[sd][2] : 0; ax[sd][1] = zc; const d = ds[sd].map((i) => Math.hypot(pos[i * 3] - ax[sd][0], pos[i * 3 + 2] - zc)).sort((p, q) => p - q); legR[sd] = d.length ? d[Math.floor(d.length * 0.6)] : W * 0.08; }
    const gap = Math.abs(legX.l - legX.r) || W * 0.2, k = opt.skirt ?? 0.75;
    for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], o = i * names.length, lw = w[o + 10] + w[o + 11] + w[o + 12] + w[o + 13]; if (lw <= 0 || y < knee * 0.9) continue; const sd = x > mid ? "l" : "r", d = Math.hypot(x - ax[sd][0], z - ax[sd][1]);
      const out = ss(legR[sd] * 1.3, legR[sd] * 2.1, d), between = (1 - ss(gap * 0.12, gap * 0.45, Math.abs(x - mid))) * ss(crotch - H * 0.12, crotch - H * 0.01, y), m = Math.min(0.9, Math.max(out, between) * k); if (m <= 0) continue;
      for (const b of [10, 11, 12, 13]) w[o + b] *= 1 - m; w[o + 1] += lw * m; } }
  const A = H, clips = [], K = (dur, frames, fn) => { const times = [], ch = {}; for (let f = 0; f <= frames; f++) { const t = f / frames; times.push(t * dur); const pose = fn(t); for (const [k, v] of Object.entries(pose)) (ch[k] = ch[k] || []).push(v); } return { dur, times, ch }; }, TAU = Math.PI * 2;
  const stride = opt.robe || M.robe ? 0.34 : 0.62, hipR = joints[1];
  const walk = (amp, lean, bob) => (t) => { const p = t * TAU, s = Math.sin(p), c = Math.cos(p); return { "leg_l.r": quat(-s * stride * amp, 0, 0), "leg_r.r": quat(s * stride * amp, 0, 0), "shin_l.r": quat(Math.max(0, c) * 0.75 * amp, 0, 0), "shin_r.r": quat(Math.max(0, -c) * 0.75 * amp, 0, 0), "arm_l.r": quat(s * 0.5 * amp, 0, 0), "arm_r.r": quat(-s * 0.5 * amp, 0, 0), "forearm_l.r": quat(-0.25 * amp - Math.max(0, s) * 0.3 * amp, 0, 0), "forearm_r.r": quat(-0.25 * amp - Math.max(0, -s) * 0.3 * amp, 0, 0), "spine.r": quat(lean, s * 0.07 * amp, 0), "head.r": quat(-lean * 0.5, -s * 0.05 * amp, 0), "hips.r": quat(0, -s * 0.06 * amp, Math.sin(p) * 0.025 * amp), "hips.t": [hipR[0], hipR[1] - Math.abs(c) * bob * A + bob * A * 0.5, 0] }; };
  clips.push(["Idle", K(2.6, 16, (t) => { const s = Math.sin(t * TAU); return { "spine.r": quat(s * 0.022, 0, 0), "head.r": quat(-s * 0.02, Math.sin(t * TAU * 0.5) * 0.06, 0), "arm_l.r": quat(0, 0, s * 0.03), "arm_r.r": quat(0, 0, -s * 0.03), "hips.t": [hipR[0], hipR[1] + s * 0.004 * A, 0] }; })]);
  clips.push(["Walk", K(0.9, 16, walk(1, 0.05, 0.016))]); clips.push(["Run", K(0.62, 16, walk(1.5, 0.2, 0.03))]);
  const bell = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
  clips.push(["Attack", K(0.52, 13, (t) => { const up = bell(t, 0, 0.55), hit = ss(0.3, 0.52, t) * (1 - ss(0.7, 1, t)); return { "arm_r.r": quat(-2.5 * up + -1.25 * hit, 0, -0.25 * up), "forearm_r.r": quat(-0.7 * up * (1 - hit), 0, 0), "spine.r": quat(-0.12 * up + 0.3 * hit, 0.35 * up - 0.5 * hit, 0), "arm_l.r": quat(0.3 * hit, 0, 0.15 * hit), "leg_r.r": quat(-0.25 * hit, 0, 0), "leg_l.r": quat(0.2 * hit, 0, 0) }; })]);
  if (stiff) { clips.pop(); clips.push(["Attack", K(0.55, 13, (t) => { const back = bell(t, 0, 0.4), k = bell(t, 0.25, 1); return { "spine.r": quat(-0.22 * back + 0.5 * k, 0.25 * back - 0.3 * k, 0), "head.r": quat(0.2 * k, 0, 0), "hips.t": [hipR[0], hipR[1] - k * 0.03 * A, (k * 0.16 - back * 0.06) * A], "hips.r": quat(0.12 * k, 0, 0), "leg_r.r": quat(-0.45 * k, 0, 0), "shin_r.r": quat(0.3 * k, 0, 0), "leg_l.r": quat(0.3 * k, 0, 0) }; })]); }
  clips.push(["Attack2", K(0.5, 13, (t) => { const k = bell(t, 0, 1), sw = ss(0.2, 0.7, t); return { "arm_r.r": quat(-1.45 * k, (0.9 - 1.9 * sw) * k, 0), "forearm_r.r": quat(-0.3 * k, 0, 0), "spine.r": quat(0.12 * k, (-0.5 + 1.0 * sw) * k, 0), "arm_l.r": quat(0.25 * k, 0, 0.2 * k) }; })]);
  clips.push(["Attack3", K(0.6, 13, (t) => { const up = bell(t, 0, 0.6), hit = ss(0.35, 0.55, t) * (1 - ss(0.75, 1, t)); return { "arm_r.r": quat(-2.7 * up - 1.0 * hit, 0, -0.3 * up), "arm_l.r": quat(-2.7 * up - 1.0 * hit, 0, 0.3 * up), "spine.r": quat(-0.25 * up + 0.5 * hit, 0, 0), "hips.t": [hipR[0], hipR[1] - hit * 0.05 * A, 0], "leg_l.r": quat(-0.3 * hit, 0, 0), "shin_l.r": quat(0.4 * hit, 0, 0), "leg_r.r": quat(-0.3 * hit, 0, 0), "shin_r.r": quat(0.4 * hit, 0, 0) }; })]);
  clips.push(["Cast", K(0.7, 13, (t) => { const k = bell(t, 0, 1), push = ss(0.3, 0.5, t); return { "arm_r.r": quat((-2.2 + 0.8 * push) * k, 0, -0.2 * k), "arm_l.r": quat((-2.2 + 0.8 * push) * k, 0, 0.2 * k), "forearm_r.r": quat(-0.5 * k * (1 - push), 0, 0), "forearm_l.r": quat(-0.5 * k * (1 - push), 0, 0), "spine.r": quat((-0.18 + 0.32 * push) * k, 0, 0), "head.r": quat(-0.1 * k, 0, 0) }; })]);
  // holding and firing a weapon: both hands come forward to the same point, the shot kicks the arms and shoulders back
  const aim = (kick, drop) => ({ "arm_r.r": quat(-1.38 - kick * 0.22 + drop * 0.5, 0.18, 0), "forearm_r.r": quat(-0.12 - kick * 0.2, 0, 0), "arm_l.r": quat(-1.25 - kick * 0.16 + drop * 0.9, -0.5, 0), "forearm_l.r": quat(-0.3 - drop * 0.6, -0.25, 0), "spine.r": quat(0.05 - kick * 0.1, -0.16, 0), "head.r": quat(-0.03, 0.14, 0) });
  if (!stiff) { clips.push(["Pistol_Idle_Loop", K(2.2, 12, (t) => { const s = Math.sin(t * TAU), o = aim(0, 0); o["spine.r"] = quat(0.05 + s * 0.012, -0.16, 0); return o; })]);
    clips.push(["Pistol_Shoot", K(0.22, 8, (t) => aim(Math.exp(-t * 5) * Math.sin(Math.min(1, t * 6) * Math.PI * 0.5), 0))]);
    clips.push(["Pistol_Reload", K(1.3, 14, (t) => aim(0, bell(t, 0.05, 0.95)))]); }
  clips.push(["Hurt", K(0.35, 8, (t) => { const k = bell(t, 0, 1); return { "spine.r": quat(-0.3 * k, 0.1 * k, 0), "head.r": quat(-0.25 * k, 0, 0), "arm_l.r": quat(0.2 * k, 0, 0.3 * k), "arm_r.r": quat(0.2 * k, 0, -0.3 * k) }; })]);
  clips.push(["Jump", K(0.8, 10, (t) => { const s = Math.sin(t * TAU) * 0.05; return { "leg_l.r": quat(-0.7 + s, 0, 0), "shin_l.r": quat(1.0, 0, 0), "leg_r.r": quat(-0.25 - s, 0, 0), "shin_r.r": quat(0.6, 0, 0), "arm_l.r": quat(-0.4, 0, 0.7 + s), "arm_r.r": quat(-0.4, 0, -0.7 - s), "spine.r": quat(0.08, 0, 0) }; })]);
  clips.push(["Death", K(1.1, 14, (t) => { const f = ss(0, 0.75, t), e = f * f; return { "root.r": quat(-e * Math.PI / 2, 0, 0), "root.t": [0, e * (M.z1 - M.z0) * 0.5, 0], "arm_l.r": quat(-0.6 * f, 0, 0.9 * f), "arm_r.r": quat(-0.6 * f, 0, -0.9 * f), "leg_l.r": quat(-0.2 * f, 0, 0.12 * f), "leg_r.r": quat(-0.1 * f, 0, -0.12 * f), "head.r": quat(-0.3 * f, 0.3 * f, 0), "spine.r": quat(-0.15 * bell(t, 0, 0.6), 0, 0) }; })]);
  /* the clips above are this rigger's own, made here; nothing comes from an outside animation library. Tripo's rig and motion (src/lib/creation/tripo-motion.ts) replace them when Tripo is on */
  return { names, parent, joints, w, clips, info: { crotch: +(crotch / H).toFixed(2), robe: M.robe, shoulder: +(shoulder / H).toFixed(2), neck: +(neck / H).toFixed(2), arms: { l: !!M.arm.l, r: !!M.arm.r }, stiff, armAt: [+(L.thr / W).toFixed(2), +(Rr.thr / W).toFixed(2)] } };
}

function wing(pos, idx, M, opt) {
  const { H, W, mid, n } = M, names = ["root", "body", "wing_l", "tip_l", "wing_r", "tip_r", "head"], parent = [-1, 0, 1, 2, 1, 4, 1], at = W * (opt.wingAt || 0.16), tipAt = W * (opt.tipAt || 0.32), cy = H * (opt.wingY || 0.55), headY = H * (opt.head || 0.7);
  const joints = [[mid, 0, 0], [mid, H * 0.4, 0], [mid + at, cy, 0], [mid + tipAt, cy, 0], [mid - at, cy, 0], [mid - tipAt, cy, 0], [mid, headY, 0]], w = new Float32Array(n * names.length);
  for (let i = 0; i < n; i++) { const x = pos[i * 3] - mid, y = pos[i * 3 + 1], o = i * names.length, d = Math.abs(x), a = ss(at - W * 0.03, at + W * 0.05, d), tp = ss(tipAt - W * 0.04, tipAt + W * 0.04, d), b = x > 0 ? 2 : 4, hd = opt.noHead ? 0 : ss(headY - H * 0.03, headY + H * 0.04, y) * (1 - a);
    w[o + b] += a * (1 - tp); w[o + b + 1] += a * tp; w[o + 6] += hd; w[o + 1] += (1 - a) - hd; }
  const clips = [], TAU = Math.PI * 2, K = keyer(), up = opt.hover === false ? 0 : 1, body = joints[1], amp = opt.flap || 0.55;
  const flap = (speed, a, lean) => (t) => { const s = Math.sin(t * TAU * speed), s2 = Math.sin(t * TAU * speed - 0.9); return { "wing_l.r": quat(0, 0, s * a), "wing_r.r": quat(0, 0, -s * a), "tip_l.r": quat(0, 0, s2 * a * 0.7), "tip_r.r": quat(0, 0, -s2 * a * 0.7), "body.r": quat(lean, 0, 0), "body.t": [body[0], body[1] - s * 0.03 * H * up, 0], "head.r": quat(-lean * 0.6, 0, 0) }; };
  clips.push(["Idle", K(1.2, 16, flap(1, amp * 0.7, 0))]); clips.push(["Walk", K(0.8, 16, flap(2, amp, 0.14))]); clips.push(["Run", K(0.5, 16, flap(2, amp * 1.2, 0.26))]);
  const bell = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
  clips.push(["Attack", K(0.5, 12, (t) => { const k = bell(t, 0.1, 1), back = bell(t, 0, 0.35); return { "body.r": quat(0.5 * k - 0.25 * back, 0, 0), "body.t": [body[0], body[1], (0.22 * k - 0.08 * back) * H], "wing_l.r": quat(0, -0.5 * k, 0.5 * back), "wing_r.r": quat(0, 0.5 * k, -0.5 * back), "head.r": quat(0.3 * k, 0, 0) }; })]);
  clips.push(["Hurt", K(0.3, 6, (t) => { const k = bell(t, 0, 1); return { "body.r": quat(-0.35 * k, 0, 0.1 * k) }; })]);
  clips.push(["Death", K(1.0, 12, (t) => { const f = ss(0, 0.7, t), e = f * f; return { "root.r": quat(-e * Math.PI / 2, 0, 0), "root.t": [0, e * (M.z1 - M.z0) * 0.5, 0], "wing_l.r": quat(0, 0, -0.6 * f), "wing_r.r": quat(0, 0, 0.6 * f), "tip_l.r": quat(0, 0, -0.5 * f), "tip_r.r": quat(0, 0, 0.5 * f) }; })]);
  return { names, parent, joints, w, clips, info: { wingAt: at / W } };
}

function blob(pos, idx, M, opt) {
  const { H, mid, n } = M, names = ["root", "low", "mid", "top"], parent = [-1, 0, 1, 2], joints = [[mid, 0, 0], [mid, H * 0.02, 0], [mid, H * 0.38, 0], [mid, H * 0.68, 0]], w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1], o = i * 4, a = ss(H * 0.25, H * 0.5, y), b = ss(H * 0.55, H * 0.8, y); w[o + 1] = 1 - a; w[o + 2] = a * (1 - b); w[o + 3] = a * b; }
  const clips = [], TAU = Math.PI * 2, K = keyer(), sq = (k) => [1 + k, 1 - k, 1 + k], bell = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI)), float = opt.float ? 1 : 0;
  clips.push(["Idle", K(1.8, 16, (t) => { const s = Math.sin(t * TAU); return { "low.s": sq(s * 0.05), "mid.r": quat(0, 0, s * 0.03), "top.r": quat(Math.cos(t * TAU) * 0.04, 0, -s * 0.05), "root.t": [0, float * (0.04 + s * 0.03) * H, 0] }; })]);
  const hop = (h, k) => (t) => { const s = Math.sin(t * TAU), air = Math.max(0, s); return { "low.s": sq(-air * k + Math.max(0, -s) * k * 1.3), "root.t": [0, (float * 0.05 + air * h) * H, 0], "mid.r": quat(0.1 * air, 0, 0), "top.r": quat(-0.16 * s, 0, Math.cos(t * TAU) * 0.06) }; };
  clips.push(["Walk", K(0.8, 16, hop(float ? 0.03 : 0.12, 0.12))]); clips.push(["Run", K(0.55, 16, hop(float ? 0.04 : 0.18, 0.16))]);
  clips.push(["Attack", K(0.5, 12, (t) => { const back = bell(t, 0, 0.4), k = bell(t, 0.25, 1); return { "low.s": sq(back * 0.18 - k * 0.14), "mid.r": quat(0.5 * k - 0.2 * back, 0, 0), "top.r": quat(0.4 * k - 0.2 * back, 0, 0), "root.t": [0, float * 0.05 * H, k * 0.2 * H] }; })]);
  clips.push(["Hurt", K(0.3, 6, (t) => { const k = bell(t, 0, 1); return { "low.s": sq(k * 0.15), "top.r": quat(-0.3 * k, 0, 0) }; })]);
  clips.push(["Death", K(0.9, 12, (t) => { const f = ss(0, 0.8, t); return { "low.s": [1 + f * 0.7, 1 - f * 0.86, 1 + f * 0.7], "top.r": quat(0, 0, 0.3 * f), "root.t": [0, 0, 0] }; })]);
  return { names, parent, joints, w, clips, info: {} };
}

function crawler(pos, idx, M, opt) {
  const { H, W, mid, n } = M, D = M.z1 - M.z0, names = ["root", "body", "leg_fl", "leg_bl", "leg_fr", "leg_br"], parent = [-1, 0, 1, 1, 1, 1], at = W * (opt.legAt || 0.2), hy = H * (opt.legY || 0.35), zc = (M.z0 + M.z1) / 2;
  const joints = [[mid, 0, 0], [mid, hy, zc], [mid + at, hy, zc + D * 0.2], [mid + at, hy, zc - D * 0.2], [mid - at, hy, zc + D * 0.2], [mid - at, hy, zc - D * 0.2]], w = new Float32Array(n * names.length), top = H * (opt.legTop || 0.62);
  for (let i = 0; i < n; i++) { const x = pos[i * 3] - mid, y = pos[i * 3 + 1], z = pos[i * 3 + 2] - zc, o = i * names.length, a = ss(at - W * 0.02, at + W * 0.06, Math.abs(x)) * (1 - ss(top - H * 0.05, top + H * 0.05, y)), f = ss(-D * 0.08, D * 0.08, z), b = x > 0 ? 2 : 4; w[o + b] += a * f; w[o + b + 1] += a * (1 - f); w[o + 1] += 1 - a; }
  const clips = [], TAU = Math.PI * 2, K = keyer(), body = joints[1], bell = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
  const gait = (a, bob) => (t) => { const p = t * TAU, s = Math.sin(p), c = Math.cos(p), up1 = Math.max(0, c), up2 = Math.max(0, -c); return { "leg_fl.r": quat(0, s * a, up1 * a * 0.6), "leg_br.r": quat(0, s * a, -up1 * a * 0.6), "leg_fr.r": quat(0, s * a, -up2 * a * 0.6), "leg_bl.r": quat(0, s * a, up2 * a * 0.6), "body.t": [body[0], body[1] + Math.abs(s) * bob * H, body[2]], "body.r": quat(0, 0, s * 0.03) }; };
  clips.push(["Idle", K(2.0, 16, (t) => { const s = Math.sin(t * TAU); return { "body.t": [body[0], body[1] + s * 0.012 * H, body[2]], "leg_fl.r": quat(0, 0, s * 0.03), "leg_fr.r": quat(0, 0, -s * 0.03) }; })]);
  clips.push(["Walk", K(0.6, 16, gait(0.3, 0.02))]); clips.push(["Run", K(0.4, 16, gait(0.42, 0.03))]);
  clips.push(["Attack", K(0.5, 12, (t) => { const back = bell(t, 0, 0.4), k = bell(t, 0.25, 1); return { "body.r": quat(-0.3 * back + 0.25 * k, 0, 0), "body.t": [body[0], body[1] + back * 0.06 * H, body[2] + (k * 0.2 - back * 0.08) * D], "leg_fl.r": quat(-0.6 * back, 0, 0.5 * back), "leg_fr.r": quat(-0.6 * back, 0, -0.5 * back) }; })]);
  clips.push(["Hurt", K(0.3, 6, (t) => { const k = bell(t, 0, 1); return { "body.r": quat(-0.2 * k, 0, 0.08 * k) }; })]);
  clips.push(["Death", K(1.0, 12, (t) => { const f = ss(0, 0.7, t); return { "root.r": quat(0, 0, f * Math.PI), "root.t": [0, f * H * 0.95, 0], "leg_fl.r": quat(0, 0, -0.7 * f), "leg_bl.r": quat(0, 0, -0.7 * f), "leg_fr.r": quat(0, 0, 0.7 * f), "leg_br.r": quat(0, 0, 0.7 * f) }; })]);
  return { names, parent, joints, w, clips, info: {} };
}
function keyer() { return (dur, frames, fn) => { const times = [], ch = {}; for (let f = 0; f <= frames; f++) { const t = f / frames; times.push(t * dur); for (const [k, v] of Object.entries(fn(t))) (ch[k] = ch[k] || []).push(v); } return { dur, times, ch }; }; }

/**
 * How badly a skinned mesh tears when it moves: for each clip, a few poses are worked out on the CPU and every triangle's sides
 * are compared with their length at rest. Returns the share of the surface (by area) whose triangles stretch past twice their
 * size or squash under a third, worst over the clips, and the clip that was worst. A good figure stays under about 0.03.
 */
/** What a figure rigged by this version says it was made by. A biped made by an older one is rigged again when it is next served. */
export const RIG_VERSION = "promis rig-figure 9";
/** A biped rigged by an older version of this rigger, rigged again by this one: arms that hang and swing, its own clips (no outside library), cloth that follows the hips. Null when there is nothing to do. */
export function rerig(buf) {
  const { json } = readGlb(buf), gen = (json.asset && json.asset.generator) || ""; if (!/rig-figure/.test(gen) || gen === RIG_VERSION || !json.skins || !json.skins.length) return null;
  const names = json.skins[0].joints.map((j) => json.nodes[j].name); if (!names.includes("arm_l") || !names.includes("shin_r")) return null;
  return rig(unrig(buf), "biped").glb;
}

export function strain(pos, idx, W4, J4, joints, parent, names, clips, opt = {}) {
  const nb = names.length, n = pos.length / 3, area = new Float32Array(idx.length / 3); let total = 0;
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; area[t / 3] = ar; total += ar; }
  const qm = (q, v) => { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
  const qq = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  let worst = 0, worstClip = ""; const P = new Float32Array(n * 3), only = opt.clips ? new Set(opt.clips) : null;
  for (const [name, c] of clips) { if (only && !only.has(name)) continue; const F = c.times.length, step = Math.max(1, Math.floor(F / (opt.samples || 6)));
    for (let f = 0; f < F; f += step) { const R = [], T = [];
      for (let b = 0; b < nb; b++) { const p = parent[b], loc = c.ch[names[b] + ".t"] ? c.ch[names[b] + ".t"][f] : p < 0 ? joints[b] : joints[b].map((v, k) => v - joints[p][k]), r = c.ch[names[b] + ".r"] ? c.ch[names[b] + ".r"][f] : [0, 0, 0, 1];
        if (p < 0) { R[b] = r; T[b] = loc.slice(); } else { R[b] = qq(R[p], r); const o = qm(R[p], loc); T[b] = [T[p][0] + o[0], T[p][1] + o[1], T[p][2] + o[2]]; } }
      for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const wv = W4[i * 4 + k]; if (!wv) continue; const b = J4[i * 4 + k], v = qm(R[b], [pos[i * 3] - joints[b][0], pos[i * 3 + 1] - joints[b][1], pos[i * 3 + 2] - joints[b][2]]); x += wv * (v[0] + T[b][0]); y += wv * (v[1] + T[b][1]); z += wv * (v[2] + T[b][2]); } P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; }
      let bad = 0; for (let t = 0; t < idx.length; t += 3) { let hi = 0, lo = 9; for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const r0 = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]); if (r0 < 1e-5) continue; const r1 = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) / r0; hi = Math.max(hi, r1); lo = Math.min(lo, r1); } if (hi > 2 || lo < 0.33) { bad += area[t / 3]; if (opt.where) { const b = J4[idx[t] * 4]; opt.where[names[b]] = (opt.where[names[b]] || 0) + area[t / 3] / (total || 1) / (opt.samples || 6); } } }
      const sh = bad / (total || 1); if (sh > worst) { worst = sh; worstClip = name; } } }
  return { worst: +worst.toFixed(4), clip: worstClip };
}

/** The mesh of a figure rigged here, as it was before: no skeleton, no clips. To rig it again with a newer rigger. */
export function unrig(buf) {
  const { json, bin } = readGlb(Buffer.from(buf)); if (!json.skins || !json.skins.length) return Buffer.from(buf); const joints = new Set(json.skins[0].joints);
  for (const m of json.meshes) for (const pr of m.primitives) { delete pr.attributes.JOINTS_0; delete pr.attributes.WEIGHTS_0; }
  const keep = json.nodes.map((_, i) => !joints.has(i)), map = {}; let k = 0; keep.forEach((v, i) => { if (v) map[i] = k++; });
  json.nodes = json.nodes.filter((_, i) => keep[i]).map((nd) => { const o = { ...nd }; delete o.skin; if (o.children) { o.children = o.children.filter((c) => keep[c]).map((c) => map[c]); if (!o.children.length) delete o.children; } return o; });
  for (const sc of json.scenes) sc.nodes = sc.nodes.filter((i) => keep[i]).map((i) => map[i]); delete json.skins; delete json.animations; json.asset = { ...json.asset, generator: "promis" };
  return writeGlb(json, bin);
}

/** Writes clips into a file being built: node(bone) gives the node of a bone, or -1. */
function clipsInto(clips, node, view, acc, f32) {
  const i16 = (arr) => { const b = Buffer.alloc(arr.length * 2); arr.forEach((v, i) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), i * 2)); return b; };
  return clips.map(([name, c]) => { const tAcc = acc({ bufferView: view(f32(c.times)), componentType: 5126, count: c.times.length, type: "SCALAR", min: [0], max: [c.dur] }), samplers = [], channels = [];
    for (const [k, vals] of Object.entries(c.ch)) { const [bone, what] = k.split("."), nd = node(bone); if (nd < 0) continue; const path = what === "r" ? "rotation" : what === "t" ? "translation" : "scale", flat = vals.flat(); const out = what === "r" ? acc({ bufferView: view(i16(flat)), componentType: 5122, normalized: true, count: vals.length, type: "VEC4" }) : acc({ bufferView: view(f32(flat)), componentType: 5126, count: vals.length, type: "VEC3" }); samplers.push({ input: tAcc, output: out, interpolation: "LINEAR" }); /* turns as normalized 16 bit numbers: half the size, finer than the eye sees */ channels.push({ sampler: samplers.length - 1, target: { node: nd, path } }); }
    return { name, samplers, channels }; });
}

/** A biped rigged here, given this rigger's own clips again (older files carried an outside library's motion). Null for a file not rigged here. */
export function reanimate(buf, opt = {}) {
  const { json } = readGlb(Buffer.from(buf)); if (!/rig-figure/.test((json.asset && json.asset.generator) || "") || !json.skins || !json.skins.length) return null;
  const r = rig(unrig(buf), "biped", opt); return { glb: r.glb, clips: r.info.clips };
}

/** One biped rig reads the figure better than another: legs found apart, arms found, arms that hang clear of the body. */
const rigScore = (i) => (i.stiff ? 0 : 2) + (i.robe ? 0 : 1) + (i.arms ? (+!!i.arms.l + +!!i.arms.r) * 0.5 : 0) + Math.min(...(i.armAt || [0])) * 4;
export const readsBetter = (a, b) => rigScore(a) > rigScore(b) + 0.5;
/** How wide (x) and how deep (z) the still figure is. */
function extentXZ(buf) { try { const { json, bin } = readGlb(Buffer.from(buf)), mi = json.nodes.findIndex((x) => x.mesh !== undefined), pos = floats(json, bin, json.meshes[json.nodes[mi].mesh].primitives[0].attributes.POSITION, 3); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]); } return [x1 - x0, z1 - z0]; } catch { return null; } }
/** How much of a rigged figure follows its arms: next to nothing means the arms were skinned to the body and can never come down. */
export function armShare(glb) { try { const { json, bin } = readGlb(Buffer.from(glb)), prim = json.meshes[json.nodes.findIndex((x) => x.mesh !== undefined) >= 0 ? json.nodes.find((x) => x.mesh !== undefined).mesh : 0].primitives[0], names = json.skins[0].joints.map((j) => json.nodes[j].name);
  const acc = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView]; return { a, o: (v.byteOffset || 0) + (a.byteOffset || 0), st: v.byteStride }; }, J = acc(prim.attributes.JOINTS_0), W = acc(prim.attributes.WEIGHTS_0), n = J.a.count; let arm = 0;
  for (let i = 0; i < n; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = bin.readFloatLE(W.o + i * (W.st || 16) + k * 4), j = J.a.componentType === 5121 ? bin.readUInt8(J.o + i * (J.st || 4) + k) : bin.readUInt16LE(J.o + i * (J.st || 8) + k * 2); if (w > bw) { bw = w; best = j; } } if (/^(arm|forearm|hand)_/.test(names[best] || "")) arm++; }
  return n ? arm / n : 0; } catch { return 1; } }
export function rig(buf, kind, opt = {}) {
  /* a figure whose arms came out unskinned (held straight out over a cape or a wide coat) is rigged again with its arms lowered by force */
  if (kind === "biped" && !opt._arms && !opt._try && !opt._turned) { const r = rig(buf, kind, { ...opt, _arms: true }); if (armShare(r.glb) >= 0.02 || opt.lower === false || opt.noArms) return r;
    let best = r, bs = armShare(r.glb); for (const t of [{ forceLower: true }, { forceLower: true, armAt: 0.3 }, { armAt: 0.3 }]) { let f; try { f = rig(buf, kind, { ...opt, ...t, _arms: true }); } catch { continue; } const fs = armShare(f.glb); if (fs > bs + 0.01) { best = f; bs = fs; best.info.forcedArms = t; } if (bs >= 0.04) break; } return best; }
  /* A biped is rigged, then made to walk, run, strike and roll on the CPU and checked for tearing (strain). When the cloth tears
     it is rigged again with more of the coat following the hips and smoother weights, and the best of the tries is kept. */
  /* A figure is read from the front (+z). One that came side-on (Tripo's models face +x) shows no legs apart and no arms with air
     beside them: it is rigged as a robe with arms glued to its sides, walks sideways and leans with its whole body. A figure deeper
     than it is wide is also rigged turned to face +z, and the turned rig is kept when it reads better (legs apart, arms clear). */
  if (kind === "biped" && !opt._try && !opt._turned) { const r0 = rig(buf, kind, { ...opt, _turned: true }), ex = extentXZ(buf); if (!ex || ex[1] <= ex[0] * 1.3) return r0;
    const t = normalize(buf, { turn: 3 }); if (!t) return r0; const r1 = rig(t, kind, { ...opt, _turned: true }); if (readsBetter(r1.info, r0.info)) { r1.info.turned = 3; return r1; } return r0; }
  if (kind === "biped" && !opt._try) { let best = null; for (const t of [{}, { skirt: 1 }, { skirt: 1, smooth: 6 }]) { const r = rig(buf, kind, { ...opt, ...t, _try: true }); if (!best || r.info.strain.worst < best.info.strain.worst) best = r; if (best.info.strain.worst <= 0.03) break; } return best; }
  buf = Buffer.from(buf);
  const { json, bin } = readGlb(buf); if (json.skins && json.skins.length) throw new Error("already rigged");
  const mi = json.nodes.findIndex((x) => x.mesh !== undefined), prim = json.meshes[json.nodes[mi].mesh].primitives[0], pos = floats(json, bin, prim.attributes.POSITION, 3); let idx = indices(json, bin, prim.indices);
  const lowered = kind === "biped" && opt.lower !== false ? lowerArms(json, bin, prim, pos, opt) : 0; const M = measure(pos, idx, opt);
  const out = { biped, wing, blob, crawler }[kind](pos, idx, M, opt), nb = out.names.length, n = M.n;
  // soften the seams: points that share a place share their weights, and each point leans toward its neighbours
  const key = new Map(), id = new Uint32Array(n); let u = 0; for (let i = 0; i < n; i++) { const k = Math.round(pos[i * 3] * 2e4) + "," + Math.round(pos[i * 3 + 1] * 2e4) + "," + Math.round(pos[i * 3 + 2] * 2e4); if (!key.has(k)) key.set(k, u++); id[i] = key.get(k); }
  let cur = new Float32Array(u * nb); const cnt = new Uint32Array(u); for (let i = 0; i < n; i++) { cnt[id[i]]++; for (let b = 0; b < nb; b++) cur[id[i] * nb + b] += out.w[i * nb + b]; } for (let i = 0; i < u; i++) for (let b = 0; b < nb; b++) cur[i * nb + b] /= cnt[i] || 1;
  // an arm that hangs against the body is often welded to it by a skin of stray triangles: cut those first, or the arm drags the clothes along when it lifts
  let cut = 0; if (kind === "biped") { const grp = new Int8Array(u); for (let i = 0; i < u; i++) { let best = 0, bw = -1; for (let b = 0; b < nb; b++) if (cur[i * nb + b] > bw) { bw = cur[i * nb + b]; best = b; } const nm = out.names[best]; grp[i] = /^forearm_/.test(nm) ? 1 : /^arm_/.test(nm) ? 2 : /^(leg|shin)_|^hips$/.test(nm) ? 3 : nm === "spine" ? 4 : 0; }
    const keep = []; for (let t = 0; t < idx.length; t += 3) { const g = [grp[id[idx[t]]], grp[id[idx[t + 1]]], grp[id[idx[t + 2]]]]; if ((g.includes(1) && (g.includes(3) || g.includes(4))) || (g.includes(2) && g.includes(3))) { cut++; continue; } keep.push(idx[t], idx[t + 1], idx[t + 2]); }
    if (cut) { const ia = json.accessors[prim.indices], iv = json.bufferViews[ia.bufferView], o = (iv.byteOffset || 0) + (ia.byteOffset || 0), w32 = ia.componentType === 5125; keep.forEach((v, k) => (w32 ? bin.writeUInt32LE(v, o + k * 4) : bin.writeUInt16LE(v, o + k * 2))); ia.count = keep.length; idx = Uint32Array.from(keep); } }
  const nbr = Array.from({ length: u }, () => new Set()); for (let t = 0; t < idx.length; t += 3) { const a = id[idx[t]], b = id[idx[t + 1]], c = id[idx[t + 2]]; nbr[a].add(b).add(c); nbr[b].add(a).add(c); nbr[c].add(a).add(b); }
  for (let it = 0; it < (opt.smooth ?? 3); it++) { const nx = new Float32Array(u * nb); for (let i = 0; i < u; i++) { const k = nbr[i].size; for (let b = 0; b < nb; b++) { let s = 0; for (const j of nbr[i]) s += cur[j * nb + b]; nx[i * nb + b] = k ? cur[i * nb + b] * 0.5 + (s / k) * 0.5 : cur[i * nb + b]; } } cur = nx; }
  const J = Buffer.alloc(n * 4), Wt = Buffer.alloc(n * 16); for (let i = 0; i < n; i++) { const row = []; for (let b = 0; b < nb; b++) row.push([cur[id[i] * nb + b], b]); row.sort((p, q) => q[0] - p[0]); let s = 0; for (let k = 0; k < 4; k++) s += row[k] ? row[k][0] : 0; if (s <= 1e-6) { row[0] = [1, 1]; s = 1; } for (let k = 0; k < 4; k++) { const wv = row[k] ? row[k][0] / s : 0; J.writeUInt8(wv > 0 ? row[k][1] : 0, i * 4 + k); Wt.writeFloatLE(wv, i * 16 + k * 4); } }
  let st = null; if (kind === "biped") { const W4 = new Float32Array(n * 4), J4 = new Uint8Array(n * 4); for (let i = 0; i < n * 4; i++) { W4[i] = Wt.readFloatLE(i * 4); J4[i] = J.readUInt8(i); } st = strain(pos, idx, W4, J4, out.joints, out.parent, out.names, out.clips, { clips: ["Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Sword_Regular_A", "Roll", "Jump_Loop", "Idle_Loop", "Walk", "Run", "Attack"] }); }
  // write it into the file
  const chunks = [bin.length % 4 ? Buffer.concat([bin, Buffer.alloc(4 - (bin.length % 4))]) : bin]; let off = chunks[0].length;
  const view = (b, target) => { if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]); const v = { buffer: 0, byteOffset: off, byteLength: b.length }; if (target) v.target = target; json.bufferViews.push(v); chunks.push(b); off += b.length; return json.bufferViews.length - 1; };
  const acc = (o) => { json.accessors.push(o); return json.accessors.length - 1; }, f32 = (arr) => { const b = Buffer.alloc(arr.length * 4); arr.forEach((v, i) => b.writeFloatLE(v, i * 4)); return b; };
  prim.attributes.JOINTS_0 = acc({ bufferView: view(J, 34962), componentType: 5121, count: n, type: "VEC4" }); prim.attributes.WEIGHTS_0 = acc({ bufferView: view(Wt, 34962), componentType: 5126, count: n, type: "VEC4" });
  const first = json.nodes.length, world = out.joints; out.names.forEach((nm, b) => { const p = out.parent[b], t = p < 0 ? world[b] : world[b].map((v, k) => v - world[p][k]); json.nodes.push({ name: nm, translation: t.map((v) => +v.toFixed(6)) }); });
  out.names.forEach((nm, b) => { const p = out.parent[b]; if (p >= 0) (json.nodes[first + p].children = json.nodes[first + p].children || []).push(first + b); });
  const ibm = []; for (let b = 0; b < nb; b++) ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -world[b][0], -world[b][1], -world[b][2], 1);
  json.skins = [{ joints: out.names.map((_, b) => first + b), skeleton: first, inverseBindMatrices: acc({ bufferView: view(f32(ibm)), componentType: 5126, count: nb, type: "MAT4" }) }]; json.nodes[mi].skin = 0;
  const sceneRoot = json.scenes[json.scene || 0].nodes; const holder = json.nodes.findIndex((x) => x.children && x.children.includes(mi)); if (holder >= 0) json.nodes[holder].children.push(first); else sceneRoot.push(first);
  json.animations = clipsInto(out.clips, (bone) => { const b = out.names.indexOf(bone); return b < 0 ? -1 : first + b; }, view, acc, f32);
  const all = Buffer.concat(chunks); json.buffers[0].byteLength = all.length; json.asset = { ...(json.asset || { version: "2.0" }), generator: RIG_VERSION };
  let glb = writeGlb(json, all), clips = out.clips.map((c) => c[0]);
  /* a biped moves by Promis's motion library (clips bought once or made from words, laid on this skeleton); its own hand-made clips stay for
     what the library has no clip for (the pistol hold) and when the library is not wanted (opt.handmade) */
  if (kind === "biped" && !opt.handmade) { const lib = libraryClips(); if (lib.length) { const own = clips.filter((c) => /^Pistol_/.test(c) && !lib.some((l) => l.name === c)); glb = bake(glb, lib, { keep: own }); clips = [...own, ...lib.map((l) => l.name)]; } }
  return { glb, info: { kind, bones: nb, clips, verts: n, cut, strain: st, ...out.info } };
}

if (process.argv[1] && process.argv[1].endsWith("rig-figure.mjs")) { const [, , src, dst, kind, o] = process.argv; const r = rig(fs.readFileSync(src), kind, o ? JSON.parse(o) : {}); fs.writeFileSync(dst, r.glb); console.log(src.split("/").pop(), JSON.stringify(r.info)); }

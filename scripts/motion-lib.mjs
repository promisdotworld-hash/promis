// Promis's own motion library: clips kept once, on no figure in particular, and laid onto any rigged figure (retargeted) for free.
// A clip is kept as the world rotation of 17 body joints per frame plus the hips' path, on the skeleton it came from, with that
// skeleton's rest pose. Laying it on a figure turns each joint by the same amount it turned from its own rest, after lining the
// joint's rest direction up with the figure's (so an A pose and a T pose move alike), and scales the hips' path by leg length.
// Sources: clips bought once (Tripo presets on one figure) and clips made from words (fal Hunyuan Motion, a SMPL skeleton).
import { readGlb, writeGlb } from "./rig-figure.mjs";
import { readAcc, at, qm, qc, qv } from "./tripo-anim.mjs";

/** The joints a clip keeps, and for each the joint its direction points to ("up" for the head, the hand and foot keep their parent's). */
export const JOINTS = ["hips", "spine", "chest", "neck", "head", "upperarm_l", "forearm_l", "hand_l", "upperarm_r", "forearm_r", "hand_r", "thigh_l", "shin_l", "foot_l", "thigh_r", "shin_r", "foot_r"];
const TO = { hips: "chest", spine: "chest", chest: "neck", neck: "head", head: null, upperarm_l: "forearm_l", forearm_l: "hand_l", hand_l: null, upperarm_r: "forearm_r", forearm_r: "hand_r", hand_r: null, thigh_l: "shin_l", shin_l: "foot_l", foot_l: null, thigh_r: "shin_r", shin_r: "foot_r", foot_r: null };
/* a joint with no joint below it on a skeleton (a shin on a figure with no foot bone) points on the way its parent joint points into it */
const FROM = { head: "neck", hand_l: "forearm_l", hand_r: "forearm_r", foot_l: "shin_l", foot_r: "shin_r", shin_l: "thigh_l", shin_r: "thigh_r", forearm_l: "upperarm_l", forearm_r: "upperarm_r", upperarm_l: "chest", upperarm_r: "chest", chest: "spine", neck: "chest", spine: "hips" };
/** Bone names on the skeletons Promis meets, for each joint (first match wins). */
const NAMES = {
  hips: [/^hips$/i, /^pelvis$/i, /^hip$/i, /mixamorig:?hips/i], spine: [/^spine$/i, /^waist$/i, /^spine0?1$/i, /mixamorig:?spine$/i], chest: [/^spine0?2$/i, /^chest$/i, /^spine0?3$/i, /mixamorig:?spine2/i, /^spine$/i],
  neck: [/^neck$/i, /^necktwist0?1$/i, /mixamorig:?neck/i], head: [/^head$/i, /mixamorig:?head$/i],
  upperarm_l: [/^arm_l$/i, /^l_upperarm$/i, /^upperarm_l$/i, /^leftarm$/i, /mixamorig:?leftarm$/i], forearm_l: [/^forearm_l$/i, /^l_forearm$/i, /^lowerarm_l$/i, /mixamorig:?leftforearm/i], hand_l: [/^hand_l$/i, /^l_hand$/i, /mixamorig:?lefthand$/i],
  upperarm_r: [/^arm_r$/i, /^r_upperarm$/i, /^upperarm_r$/i, /^rightarm$/i, /mixamorig:?rightarm$/i], forearm_r: [/^forearm_r$/i, /^r_forearm$/i, /^lowerarm_r$/i, /mixamorig:?rightforearm/i], hand_r: [/^hand_r$/i, /^r_hand$/i, /mixamorig:?righthand$/i],
  thigh_l: [/^leg_l$/i, /^l_thigh$/i, /^thigh_l$/i, /^upperleg_l$/i, /mixamorig:?leftupleg/i], shin_l: [/^shin_l$/i, /^l_calf$/i, /^calf_l$/i, /^lowerleg_l$/i, /mixamorig:?leftleg$/i], foot_l: [/^foot_l$/i, /^l_foot$/i, /mixamorig:?leftfoot/i],
  thigh_r: [/^leg_r$/i, /^r_thigh$/i, /^thigh_r$/i, /^upperleg_r$/i, /mixamorig:?rightupleg/i], shin_r: [/^shin_r$/i, /^r_calf$/i, /^calf_r$/i, /^lowerleg_r$/i, /mixamorig:?rightleg$/i], foot_r: [/^foot_r$/i, /^r_foot$/i, /mixamorig:?rightfoot/i] };

/* ---- small maths: quaternions [x,y,z,w], vectors [x,y,z] ---- */
const norm = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => a.map((x) => x * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** The shortest turn taking direction a onto direction b. */
function arc(a, b) { a = unit(a); b = unit(b); const d = dot(a, b); if (d < -0.9999) { const ax = unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); return [...ax, 0]; } return norm([...cross(a, b), 1 + d]); }
/** A rotation matrix (rows) as a quaternion. */
function mq(m) { const [a, b, c, d, e, f, g, h, i] = m, tr = a + e + i; let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, 0.25 * s]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [0.25 * s, (b + d) / s, (c + g) / s, (h - f) / s]; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, 0.25 * s, (f + h) / s, (c - g) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, 0.25 * s, (d - b) / s]; } return norm(q); }
/** A frame (up, forward) as a quaternion taking the standard frame (+y up, +z forward) onto it. */
const frameQ = (up, fwd) => { const y = unit(up), z = unit(sub(fwd, mul(y, dot(fwd, y)))), x = cross(y, z); return mq([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]); };
const slerpish = (a, b, f) => { const s = dot4(a, b) < 0 ? -1 : 1; return norm(a.map((x, i) => x * (1 - f) + s * b[i] * f)); }, dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

/* ---- a skeleton in a glTF file ---- */
function skeletonOf(json) { const nodes = json.nodes, par = {}; nodes.forEach((n, i) => (n.children || []).forEach((c) => (par[c] = i)));
  const joints = new Set(json.skins?.[0]?.joints ?? nodes.map((_, i) => i)), find = (k) => { for (const re of NAMES[k]) { const i = nodes.findIndex((n, j) => joints.has(j) && re.test(n.name || "")); if (i >= 0) return i; } return -1; };
  const map = {}; for (const k of JOINTS) map[k] = find(k); if (map.chest === map.spine) map.chest = map.spine; return { nodes, par, map }; }
const restT = (n) => n.translation || [0, 0, 0], restR = (n) => n.rotation || [0, 0, 0, 1];
/** World position and rotation of a node; get(i) gives a node's local [t, r] (rest when not given). */
function worldOf(sk, i, get) { const chain = []; for (let k = i; k !== undefined; k = sk.par[k]) chain.unshift(k); let p = [0, 0, 0], q = [0, 0, 0, 1];
  for (const k of chain) { const [t, r] = get ? get(k) : [restT(sk.nodes[k]), restR(sk.nodes[k])]; p = add(p, qv(q, t)); q = qm(q, r); } return { p, q }; }

/** Rest facts of a skeleton: per joint world rotation and position, the up and forward of the body, the hip height above the feet. */
function restOf(posOf, rotOf) { const R = {}, P = {}; for (const k of JOINTS) { const p = posOf(k); if (p) { P[k] = p; R[k] = rotOf(k); } }
  const left = unit(sub(P.thigh_l, P.thigh_r)), up0 = unit(sub(P.neck ?? P.head ?? P.chest, P.hips)), fwd = unit(cross(left, up0)), up = unit(cross(fwd, left));
  const feet = ["foot_l", "foot_r", "shin_l", "shin_r"].filter((k) => P[k]).map((k) => dot(P[k], up)), hipH = dot(P.hips, up) - Math.min(...feet);
  const dirs = {}; for (const k of JOINTS) { if (!P[k]) continue; const to = TO[k] && P[TO[k]] ? TO[k] : null; dirs[k] = to ? unit(sub(P[to], P[k])) : k === "head" ? up : FROM[k] && P[FROM[k]] && Math.hypot(...sub(P[k], P[FROM[k]])) > 1e-6 ? unit(sub(P[k], P[FROM[k]])) : up; }
  return { R, P, dirs, up, fwd, hipH: Math.max(0.01, hipH) }; }

/* ---- sources ---- */
/** Clips of a Tripo-rigged file (or any rigged glTF with named bones) into library clips, sampled at fps. names: clip name -> library name. */
export function fromGlb(buf, names = {}, fps = 30) {
  const { json, bin } = readGlb(Buffer.from(buf)), sk = skeletonOf(json), rest = restOf((k) => (sk.map[k] >= 0 ? worldOf(sk, sk.map[k]).p : null), (k) => worldOf(sk, sk.map[k]).q), out = [];
  for (const an of json.animations || []) { const name = names[an.name] ?? an.name; if (names[an.name] === null) continue; const ch = new Map();
    for (const c of an.channels) { const s = an.samplers[c.sampler], a = json.accessors[s.output]; ch.set(c.target.node + "." + c.target.path, { type: a.type, t: readAcc(json, bin, s.input), v: readAcc(json, bin, s.output) }); }
    const dur = Math.max(...[...ch.values()].map((x) => x.t[x.t.length - 1])), n = Math.max(2, Math.round(dur * fps) + 1), frames = [];
    for (let f = 0; f < n; f++) { const t = Math.min(dur, f / fps), get = (k) => { const tr = ch.get(k + ".translation"), ro = ch.get(k + ".rotation"); return [tr ? at(tr, t) : restT(sk.nodes[k]), ro ? at(ro, t) : restR(sk.nodes[k])]; };
      const q = {}; let hips = null; for (const k of JOINTS) if (rest.R[k]) { const w = worldOf(sk, sk.map[k], get); q[k] = w.q; if (k === "hips") hips = w.p; } frames.push({ q, hips }); }
    out.push(pack(name, rest, frames, fps)); }
  return out; }

/* SMPL (22 joints) as fal Hunyuan Motion gives it: local rotations in 6D, the root's translation, joint positions per frame */
const SMPL_PARENT = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19];
const SMPL_JOINT = { hips: 0, thigh_l: 1, thigh_r: 2, spine: 3, shin_l: 4, shin_r: 5, chest: 9, foot_l: 7, foot_r: 8, neck: 12, head: 15, upperarm_l: 16, upperarm_r: 17, forearm_l: 18, forearm_r: 19, hand_l: 20, hand_r: 21 };
/* the 6D form is the matrix's first two columns, row by row: [m00, m01, m10, m11, m20, m21] (checked against root_rotations_mat). rows=false
   reads it that way; rows=true reads it as two whole columns one after the other, the other layout in use, and the fit decides */
const sixD = (d, rows) => { const a1 = rows ? d.slice(0, 3) : [d[0], d[2], d[4]], a2 = rows ? d.slice(3, 6) : [d[1], d[3], d[5]], b1 = unit(a1), b2 = unit(sub(a2, mul(b1, dot(b1, a2)))), b3 = cross(b1, b2); return mq([b1[0], b2[0], b3[0], b1[1], b2[1], b3[1], b1[2], b2[2], b3[2]]); };
/** A Hunyuan Motion result (output_format "dict") into one library clip. The 6D layout is checked against the joint positions it came with. */
export function fromHunyuan(m, name, fps = 30) {
  const R = m.rot6d[0], K = m.keypoints3d[0], T = m.transl[0], n = R.length;
  const solve = (rows) => { const W = R.map((fr) => { const loc = fr.map((d) => sixD(d, rows)), w = []; for (let j = 0; j < 22; j++) w[j] = SMPL_PARENT[j] < 0 ? loc[j] : qm(w[SMPL_PARENT[j]], loc[j]); return w; });
    /* the rest offsets, read back from the positions; then how well they explain every frame */
    const off = []; for (let j = 1; j < 22; j++) { let s = [0, 0, 0]; for (let f = 0; f < n; f++) s = add(s, qv(qc(W[f][SMPL_PARENT[j]]), sub(K[f][j], K[f][SMPL_PARENT[j]]))); off[j] = mul(s, 1 / n); }
    let err = 0; for (let f = 0; f < n; f += 5) for (let j = 1; j < 22; j++) err += Math.hypot(...sub(add(K[f][SMPL_PARENT[j]], qv(W[f][SMPL_PARENT[j]], off[j])), K[f][j])); return { W, off, err }; };
  const A = solve(true), B = solve(false), S = A.err <= B.err ? A : B;
  const restP = []; restP[0] = [0, 0, 0]; for (let j = 1; j < 22; j++) restP[j] = add(restP[SMPL_PARENT[j]], S.off[j]);
  const rest = restOf((k) => restP[SMPL_JOINT[k]], () => [0, 0, 0, 1]), frames = [];
  for (let f = 0; f < n; f++) { const q = {}; for (const k of JOINTS) q[k] = S.W[f][SMPL_JOINT[k]]; frames.push({ q, hips: K[f][0] ?? T[f] }); }
  const clip = pack(name, rest, frames, fps); clip.fit = +(S.err / ((n / 5) * 21)).toFixed(4); return clip; }

/** A clip in the library's own form: rest facts, then per frame each joint's world rotation (4 decimals) and the hips. */
function pack(name, rest, frames, fps) { const r4 = (x) => Math.round(x * 1e4) / 1e4;
  return { name, fps, n: frames.length, rest: { up: rest.up.map(r4), fwd: rest.fwd.map(r4), hipH: r4(rest.hipH), R: Object.fromEntries(Object.entries(rest.R).map(([k, v]) => [k, v.map(r4)])), dirs: Object.fromEntries(Object.entries(rest.dirs).map(([k, v]) => [k, v.map(r4)])), hips: rest.P.hips.map(r4) },
    q: Object.fromEntries(Object.keys(rest.R).map((k) => [k, frames.flatMap((fr) => fr.q[k].map(r4))])), hips: frames.flatMap((fr) => fr.hips.map(r4)) }; }

/* ---- laying clips on a figure ---- */
const LOOP = /^(idle|walk|run|swim|sitting|dance|driving|crouch|crouch_walk|channel|block_idle)$/i;
/**
 * Lays library clips on a rigged figure (glTF buffer) and returns the file with those clips in place of the ones it had (keep: names to
 * keep from the file as it is). The hips move as the clip's hips moved, scaled by the figure's leg length, held in place along the ground.
 */
export function bake(buf, clips, opt = {}) {
  const { json, bin } = readGlb(Buffer.from(buf)), sk = skeletonOf(json), N = sk.nodes;
  const tPos = (k) => (sk.map[k] >= 0 ? worldOf(sk, sk.map[k]).p : null), tgt = restOf(tPos, (k) => worldOf(sk, sk.map[k]).q);
  /* the bones moved, parents first */
  const order = []; const seen = new Set(); const visit = (i) => { if (i === undefined || seen.has(i)) return; visit(sk.par[i]); seen.add(i); order.push(i); };
  for (const k of JOINTS) if (sk.map[k] >= 0 && tgt.R[k]) visit(sk.map[k]);
  const jointOf = new Map(JOINTS.filter((k) => sk.map[k] >= 0 && tgt.R[k]).map((k) => [sk.map[k], k]));
  const anims = [], parts = [], views = [], accs = []; let off = 0;
  const f32 = (arr) => { const b = Buffer.alloc(arr.length * 4); arr.forEach((x, i) => b.writeFloatLE(x, i * 4)); return b; };
  const addAcc = (arr, type, mm) => { const b = f32(arr); parts.push(b); views.push({ buffer: 0, byteOffset: off, byteLength: b.length }); off += b.length; accs.push({ bufferView: views.length - 1, componentType: 5126, count: arr.length / ({ SCALAR: 1, VEC3: 3, VEC4: 4 })[type], type, ...(mm ? { min: [arr[0]], max: [arr[arr.length - 1]] } : {}) }); return accs.length - 1; };
  for (const c of clips) {
    const src = c.rest, F = qm(frameQ(tgt.up, tgt.fwd), qc(frameQ(src.up, src.fwd))), s = tgt.hipH / src.hipH, n = c.n, times = Array.from({ length: n }, (_, f) => f / c.fps);
    const A = {}; for (const k of jointOf.values()) if (src.R[k]) A[k] = arc(tgt.dirs[k], qv(F, src.dirs[k])); /* lines the figure's rest direction up with the clip's */
    const srcR = (k) => src.R[k] ? qm(F, src.R[k]) : null, Q = (k, f) => c.q[k].slice(f * 4, f * 4 + 4);
    const tracks = new Map(order.map((i) => [i, []])), hipT = [];
    const hips0 = src.hips, hipsAt = (f) => c.hips.slice(f * 3, f * 3 + 3);
    /* the hips' path: off the ground as the clip has it, along the ground held in place (a straight drift taken out, then centred) */
    const first = hipsAt(0), last = hipsAt(n - 1), path = []; for (let f = 0; f < n; f++) { const d = qv(F, sub(hipsAt(f), hips0)), drift = qv(F, sub(last, first)), k = n > 1 ? f / (n - 1) : 0; path.push(sub(d, [drift[0] * k, 0, drift[2] * k])); }
    const mx = path.reduce((a, p) => a + p[0], 0) / n, mz = path.reduce((a, p) => a + p[2], 0) / n;
    for (let f = 0; f < n; f++) { const W = new Map();
      for (const i of order) { const k = jointOf.get(i), pW = sk.par[i] !== undefined ? (W.get(sk.par[i]) ?? worldOf(sk, sk.par[i]).q) : [0, 0, 0, 1];
        let w; if (k && c.q[k] && A[k]) { const sq = qm(F, Q(k, f)), delta = qm(sq, qc(srcR(k))); w = qm(delta, qm(A[k], tgt.R[k])); } else w = qm(pW, restR(N[i]));
        W.set(i, w); tracks.get(i).push(...norm(qm(qc(pW), w))); }
      const p = path[f]; hipT.push([(p[0] - mx) * s, p[1] * s, (p[2] - mz) * s]); }
    /* the feet on the ground: the lowest the shins' ends reach is where they reach at rest (not for a swim) */
    const hipI = sk.map.hips, hipParentQ = worldOf(sk, sk.par[hipI] ?? hipI).q, hp = sk.par[hipI] !== undefined ? hipParentQ : [0, 0, 0, 1];
    let lift = 0; if (!/swim/i.test(c.name)) { const ends = ["shin_l", "shin_r"].filter((k) => sk.map[k] >= 0); if (ends.length) { const restLow = Math.min(...ends.map((k) => dot(add(tgt.P[k], qv(tgt.R[k], legEnd(sk, k))), tgt.up)));
      let low = Infinity; for (let f = 0; f < n; f += Math.max(1, Math.floor(n / 60))) { const get = (i) => { const tr = tracks.get(i); return [i === hipI ? add(restT(N[i]), qv(qc(hp), hipT[f])) : restT(N[i]), tr ? tr.slice(f * 4, f * 4 + 4) : restR(N[i])]; };
        for (const k of ends) { const w = worldOf(sk, sk.map[k], get); low = Math.min(low, dot(add(w.p, qv(w.q, legEnd(sk, k))), tgt.up)); } } lift = restLow - low; if (opt.debug) opt.debug.push({ name: c.name, restLow, low, lift, s }); } }
    const samplers = [], channels = [], inputs = new Map(), put = (node, path, vals, width) => { const k = thin(times, vals, width, path === "rotation" ? 0.002 : 0.001), key = k.t.join(","); let tIn = inputs.get(key); if (tIn === undefined) { tIn = addAcc(k.t, "SCALAR", true); inputs.set(key, tIn); }
      samplers.push({ input: tIn, output: addAcc(k.v, width === 4 ? "VEC4" : "VEC3"), interpolation: "LINEAR" }); channels.push({ sampler: samplers.length - 1, target: { node, path } }); };
    for (const i of order) put(i, "rotation", tracks.get(i), 4);
    if (hipI >= 0) { const tr = []; for (let f = 0; f < n; f++) tr.push(...add(restT(N[hipI]), qv(qc(hp), add(hipT[f], mul(tgt.up, lift))))); put(hipI, "translation", tr, 3); }
    anims.push({ name: c.name, samplers, channels }); }
  /* the new file: mesh data as it was, the kept clips' data, the new clips */
  const keep = new Set(opt.keep || []), kept = (json.animations || []).filter((a) => keep.has(a.name) && !clips.some((c) => c.name === a.name));
  const useA = new Set(); const mark = (i) => i !== undefined && useA.add(i); for (const m of json.meshes || []) for (const pr of m.primitives) { mark(pr.indices); for (const v of Object.values(pr.attributes)) mark(v); for (const t of pr.targets || []) for (const v of Object.values(t)) mark(v); } for (const sk2 of json.skins || []) mark(sk2.inverseBindMatrices); for (const a of kept) for (const s2 of a.samplers) { mark(s2.input); mark(s2.output); }
  const usedV = new Set([...useA].map((i) => json.accessors[i].bufferView)); for (const im of json.images || []) if (im.bufferView !== undefined) usedV.add(im.bufferView);
  const bParts = [], bViews = [], vmap = {}; let bo = 0; json.bufferViews.forEach((v, i) => { if (!usedV.has(i)) return; let b = Buffer.from(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]); vmap[i] = bViews.length; bViews.push({ ...v, byteOffset: bo }); bParts.push(b); bo += b.length; });
  const bAccs = [], amap = {}; json.accessors.forEach((a, i) => { if (useA.has(i)) { amap[i] = bAccs.length; bAccs.push({ ...a, bufferView: vmap[a.bufferView] }); } });
  for (const m of json.meshes || []) for (const pr of m.primitives) { if (pr.indices !== undefined) pr.indices = amap[pr.indices]; for (const k of Object.keys(pr.attributes)) pr.attributes[k] = amap[pr.attributes[k]]; for (const t of pr.targets || []) for (const k of Object.keys(t)) t[k] = amap[t[k]]; }
  for (const sk2 of json.skins || []) if (sk2.inverseBindMatrices !== undefined) sk2.inverseBindMatrices = amap[sk2.inverseBindMatrices]; for (const im of json.images || []) if (im.bufferView !== undefined) im.bufferView = vmap[im.bufferView];
  for (const a of kept) for (const s2 of a.samplers) { s2.input = amap[s2.input]; s2.output = amap[s2.output]; }
  const vBase = bViews.length, aBase = bAccs.length; for (const v of views) bViews.push({ ...v, byteOffset: v.byteOffset + bo }); for (const a of accs) bAccs.push({ ...a, bufferView: a.bufferView + vBase });
  for (const a of anims) for (const s2 of a.samplers) { s2.input += aBase; s2.output += aBase; }
  json.bufferViews = bViews; json.accessors = bAccs; json.animations = [...kept, ...anims]; const all = Buffer.concat([...bParts, ...parts]); json.buffers = [{ byteLength: all.length }];
  return writeGlb(json, all);
}
/** Fewer keys: a key the keys either side of it already give (within eps) is dropped. */
function thin(T, V, n, eps) { if (T.length <= 2) return { t: T, v: V }; const keep = [0];
  for (let j = 1; j < T.length - 1; j++) { const a = keep[keep.length - 1]; let bad = false; for (let q = a + 1; q <= j && !bad; q++) { const g = (T[q] - T[a]) / ((T[j + 1] - T[a]) || 1); for (let c = 0; c < n && !bad; c++) if (Math.abs(V[a * n + c] * (1 - g) + V[(j + 1) * n + c] * g - V[q * n + c]) > eps) bad = true; } if (bad) keep.push(j); }
  keep.push(T.length - 1); return { t: keep.map((j) => T[j]), v: keep.flatMap((j) => V.slice(j * n, j * n + n)) }; }
/** Where a shin ends: as far below it as the thigh is long (a figure rigged here has no foot bone). */
function legEnd(sk, k) { const foot = sk.map[k === "shin_l" ? "foot_l" : "foot_r"]; if (foot >= 0) return restT(sk.nodes[foot]); return restT(sk.nodes[sk.map[k]]); }
export const isLoop = (name) => LOOP.test(name);

/* ---- the library as shipped: quaternions as int16, hips in millimetres, both base64 ---- */
export function packLib(clips) { return clips.map((c) => { const q = {}; for (const [k, v] of Object.entries(c.q)) { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), i * 2)); q[k] = b.toString("base64"); }
  const h = Buffer.alloc(c.hips.length * 2); c.hips.forEach((x, i) => h.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x * 1000))), i * 2)); return { ...c, q, hips: h.toString("base64") }; }); }
export function unpackLib(packed) { return packed.map((c) => { const q = {}; for (const [k, v] of Object.entries(c.q)) { const b = Buffer.from(v, "base64"), a = []; for (let i = 0; i < b.length; i += 2) a.push(b.readInt16LE(i) / 32767); q[k] = a; }
  const h = Buffer.from(c.hips, "base64"), hips = []; for (let i = 0; i < h.length; i += 2) hips.push(h.readInt16LE(i) / 1000); return { ...c, q, hips }; }); }
/** Resamples a clip to a lower frame rate (long loops keep their length and shed frames). */
export function resample(c, fps) { if (fps >= c.fps) return c; const n = Math.max(2, Math.round(((c.n - 1) / c.fps) * fps) + 1), q = {}, hips = [];
  const pick = (f) => Math.min(c.n - 1, (f / fps) * c.fps); for (const k of Object.keys(c.q)) q[k] = [];
  for (let f = 0; f < n; f++) { const x = pick(f), a = Math.floor(x), b = Math.min(c.n - 1, a + 1), w = x - a; for (const k of Object.keys(c.q)) q[k].push(...slerpish(c.q[k].slice(a * 4, a * 4 + 4), c.q[k].slice(b * 4, b * 4 + 4), w)); for (let d = 0; d < 3; d++) hips.push(c.hips[a * 3 + d] * (1 - w) + c.hips[b * 3 + d] * w); }
  return { ...c, fps, n, q, hips }; }

// Tripo's own rig and motion for a figure: Tripo rigs the mesh (animate_rig) and retargets its preset motions onto that rig
// (animate_retarget, at most five a task). Each retarget comes back as a whole file, so the clips of the second and later files are
// moved into the first by bone name, and every clip is given the name the engine looks for.
import { readGlb, writeGlb } from "./rig-figure.mjs";

/** The motions a figure is given, in tasks of five, and the name each clip gets. */
/* What a figure gets: the six v3.0 moves a game always plays plus a hit reaction. Tripo's own "hurt" is a figure lying hurt on the ground
   for fourteen seconds and "turn" a turn on the spot, so they are not bought; "fall" is a fall to the ground and becomes the death.
   The rest only for games that use them (a climb, a gun, magic, water, villagers who sit and greet). Ten credits each. */
export const TRIPO_BASE = ["preset:idle", "preset:walk", "preset:run", "preset:jump", "preset:slash", "preset:fall", "preset:biped:hit_to_body_01"];
export const TRIPO_EXTRA = { climb: "preset:climb", shoot: "preset:shoot", cast: "preset:biped:cast_a_spell", swim: "preset:biped:swim", sit: "preset:biped:sit", greet: "preset:biped:greet_01", dance: "preset:biped:dance_01", punch: "preset:biped:box_01", kick: "preset:biped:front_kick_01" };
export const tripoMotions = (o = {}) => { const all = [...TRIPO_BASE, ...Object.entries(TRIPO_EXTRA).filter(([k]) => o[k]).map(([, v]) => v)], out = []; for (let i = 0; i < all.length; i += 5) out.push(all.slice(i, i + 5)); return out; };
export const TRIPO_MOTIONS = tripoMotions();
export const TRIPO_CLIP_NAMES = { idle: "Idle", walk: "Walk", run: "Run", jump: "Jump", slash: "Attack", fall: "Death", climb: "Climb", shoot: "Shoot", hurt: "Lying_Down", turn: "Turn", dive: "Dive",
  /* the older biped presets also play on a v3.0 rig (tried 24 Nov 2026) */ hit_to_body_01: "Hurt", cast_a_spell: "Cast", sit: "Sitting", swim: "Swim", greet_01: "Greet", wave_goodbye_01: "Wave", dance_01: "Dance", box_01: "Punch", front_kick_01: "Kick" };
/** Credits Tripo charged in a real run (24 Nov 2026): 25 for the rig, 10 for each motion. */
export const TRIPO_CREDITS = { rig: 25, motion: 10 };
export const tripoCredits = (motions = TRIPO_BASE.length) => TRIPO_CREDITS.rig + TRIPO_CREDITS.motion * motions;

/** Moves the clips of `extra` files into `base` (all retargeted onto the same rig) and renames every clip. Returns a GLB buffer. */
export function mergeMotion(base, extra = [], names = TRIPO_CLIP_NAMES) {
  const A = readGlb(Buffer.from(base)), J = A.json, byName = new Map(J.nodes.map((n, i) => [n.name, i])), parts = [A.bin]; let off = A.bin.length;
  const pad = () => { const p = (4 - (off % 4)) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } };
  J.animations = J.animations || []; const have = new Set(J.animations.map((a) => a.name));
  for (const buf of extra) {
    const E = readGlb(Buffer.from(buf)), done = new Map();
    const acc = (i) => { if (done.has(i)) return done.get(i); const a = E.json.accessors[i], v = E.json.bufferViews[a.bufferView], s = v.byteOffset || 0; pad();
      parts.push(E.bin.subarray(s, s + v.byteLength)); J.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: v.byteLength }); off += v.byteLength;
      J.accessors.push({ ...a, bufferView: J.bufferViews.length - 1 }); done.set(i, J.accessors.length - 1); return J.accessors.length - 1; };
    for (const an of E.json.animations || []) { if (have.has(an.name)) continue; const samplers = [], channels = [];
      for (const ch of an.channels) { const nd = byName.get(E.json.nodes[ch.target.node]?.name); if (nd === undefined) continue; const s = an.samplers[ch.sampler];
        samplers.push({ input: acc(s.input), output: acc(s.output), interpolation: s.interpolation || "LINEAR" }); channels.push({ sampler: samplers.length - 1, target: { node: nd, path: ch.target.path } }); }
      if (channels.length) { J.animations.push({ name: an.name, samplers, channels }); have.add(an.name); } }
  }
  pad(); const bin = Buffer.concat(parts); J.buffers = [{ byteLength: bin.length }];
  for (const an of J.animations) { const k = String(an.name).replace(/^preset:(biped:)?/, "").toLowerCase(); if (names[k]) an.name = names[k]; }
  J.asset = { ...J.asset, generator: "promis (Tripo rig and motion)" };
  return writeGlb(J, bin);
}
export const clipNames = (buf) => (readGlb(Buffer.from(buf)).json.animations || []).map((a) => a.name);

/* ---- clean-up of Tripo's clips: feet on the ground, standing where it stands, strikes cut to the strike ---- */
const N = { SCALAR: 1, VEC3: 3, VEC4: 4 };
export function readAcc(json, bin, i) { const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = N[a.type] * a.count, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(n), st = v.byteStride;
  const sz = { 5126: 4, 5122: 2, 5123: 2, 5120: 1, 5121: 1 }[a.componentType], per = N[a.type];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < per; c++) { const p = o + (st ? k * st : k * per * sz) + c * sz;
    out[k * per + c] = a.componentType === 5126 ? bin.readFloatLE(p) : a.componentType === 5122 ? Math.max(-1, bin.readInt16LE(p) / 32767) : a.componentType === 5123 ? bin.readUInt16LE(p) / 65535 : a.componentType === 5120 ? Math.max(-1, bin.readInt8(p) / 127) : bin.readUInt8(p) / 255; }
  return out; }
export const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qc = (q) => [-q[0], -q[1], -q[2], q[3]], qv = (q, v) => qm(qm(q, [v[0], v[1], v[2], 0]), qc(q)).slice(0, 3);
/** The value of a channel at time t (linear; rotations by normalised lerp). */
export function at(ch, t) { const T = ch.t, n = N[ch.type], last = T.length - 1; if (t <= T[0]) return Array.from(ch.v.subarray(0, n)); if (t >= T[last]) return Array.from(ch.v.subarray(last * n, last * n + n));
  let lo = 0, hi = last; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } const f = (t - T[lo]) / (T[hi] - T[lo] || 1), a = ch.v.subarray(lo * n, lo * n + n), b = ch.v.subarray(hi * n, hi * n + n);
  if (n === 4) { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = [0, 1, 2, 3].map((c) => a[c] * (1 - f) + s * b[c] * f), l = Math.hypot(...q) || 1; return q.map((x) => x / l); }
  return [0, 1, 2].map((c) => a[c] * (1 - f) + b[c] * f); }
const LOOPS = /^(idle|walk|run|swim|sitting|dance)$/i;
/** Cut ranges by clip, in seconds of the clip as Tripo makes it: the strike and the shot, not the long stand around them. Found by where the arm moves most. */
function strikeWindow(clip, before = 0.45, after = 0.5) { const arm = clip.ch.filter((c) => c.path === "rotation" && /^(R_Upperarm|R_Forearm|R_Hand|Spine0[12]|L_Upperarm)$/.test(c.node));
  if (!arm.length) return null; const dt = 1 / 30; let best = 0, bt = 0, prev = arm.map((c) => at(c, 0));
  for (let t = dt; t <= clip.dur; t += dt) { const cur = arm.map((c) => at(c, t)); let s = 0; cur.forEach((q, i) => { const d = Math.abs(q[0] * prev[i][0] + q[1] * prev[i][1] + q[2] * prev[i][2] + q[3] * prev[i][3]); s += 2 * Math.acos(Math.min(1, d)); }); if (s > best) { best = s; bt = t; } prev = cur; }
  return [Math.max(0, bt - before), Math.min(clip.dur, bt + after)]; }

/** Grounds, centres and trims every clip of a Tripo-rigged file, drops channels that never leave the rest pose, and rebuilds the file's data. */
export function finishMotion(buf, opt = {}) {
  const { json, bin } = readGlb(Buffer.from(buf)), nodes = json.nodes, par = {}; nodes.forEach((n, i) => (n.children || []).forEach((c) => (par[c] = i)));
  const idx = (name) => nodes.findIndex((n) => n.name === name), hip = idx("Hip"); if (hip < 0 || !json.animations) return Buffer.from(buf);
  const restT = (i) => nodes[i].translation || [0, 0, 0], restR = (i) => nodes[i].rotation || [0, 0, 0, 1];
  const clips = json.animations.map((an) => ({ name: an.name, ch: an.channels.map((c) => { const s = an.samplers[c.sampler], a = json.accessors[s.output]; return { nodeI: c.target.node, node: nodes[c.target.node].name, path: c.target.path, type: a.type, t: readAcc(json, bin, s.input), v: readAcc(json, bin, s.output) }; }) }));
  for (const c of clips) c.dur = Math.max(...c.ch.map((x) => x.t[x.t.length - 1]));
  /* world (armature space) position of a node at time t of a clip, or at rest */
  const world = (clip, i, t) => { const chain = []; for (let k = i; k !== undefined; k = par[k]) chain.unshift(k); let p = [0, 0, 0], q = [0, 0, 0, 1];
    for (const k of chain) { const tr = clip && clip.map.get(k + ".translation"), ro = clip && clip.map.get(k + ".rotation"), lt = tr ? at(tr, t) : restT(k), lr = ro ? at(ro, t) : restR(k); const w = qv(q, lt); p = [p[0] + w[0], p[1] + w[1], p[2] + w[2]]; q = qm(q, lr); } return { p, q }; };
  const feet = ["L_Foot", "R_Foot", "L_ToeBase", "R_ToeBase"].map(idx).filter((i) => i >= 0), low = (clip, t) => Math.min(...feet.map((i) => world(clip, i, t).p[1]));
  const restLow = low(null, 0), restHip = world(null, hip, 0).p;
  /* strikes and shots cut to the action */
  for (const c of clips) { const win = /^(attack|shoot|cast|punch|kick)$/i.test(c.name) && c.dur > 1.6 ? strikeWindow(c) : null; if (!win) continue; const [a, b] = win;
    for (const x of c.ch) { const n = N[x.type], T = [a], V = [...at(x, a)]; for (let j = 0; j < x.t.length; j++) if (x.t[j] > a && x.t[j] < b) { T.push(x.t[j]); V.push(...x.v.subarray(j * n, j * n + n)); } T.push(b); V.push(...at(x, b)); x.t = Float32Array.from(T.map((s) => s - a)); x.v = Float32Array.from(V); }
    c.dur = b - a; c.cut = [+a.toFixed(2), +b.toFixed(2)]; }
  for (const c of clips) { c.map = new Map(c.ch.map((x) => [x.nodeI + "." + x.path, x]));
    const ht = c.map.get(hip + ".translation"); if (ht && feet.length) { const n = ht.t.length, dt = c.dur / Math.max(1, Math.min(240, n * 2)); let mn = Infinity, sx = 0, sy = 0, sz = 0, k = 0;
      for (let t = 0; t <= c.dur + 1e-6; t += dt) { mn = Math.min(mn, low(c, t)); const h = world(c, hip, t).p; sx += h[0]; sy += h[1]; sz += h[2]; k++; }
      const first = world(c, hip, 0).p, loop = LOOPS.test(c.name), cx = loop ? sx / k : first[0], cz = loop ? sz / k : first[2], swim = /^swim$/i.test(c.name), d = [restHip[0] - cx, swim ? restHip[1] - sy / k : restLow - mn, restHip[2] - cz], l = qv(qc(world(c, par[hip], 0).q), d); /* the hip's parent as this clip holds it */
      for (let j = 0; j < n; j++) for (let a = 0; a < 3; a++) ht.v[j * 3 + a] += l[a]; c.fixed = d.map((x) => +x.toFixed(3)); } }
  /* rebuild: keep mesh data, write the clips again without channels that stay at rest */
  const keepAcc = new Set(); const mark = (i) => i !== undefined && keepAcc.add(i); for (const m of json.meshes || []) for (const pr of m.primitives) { mark(pr.indices); for (const v of Object.values(pr.attributes)) mark(v); for (const t of pr.targets || []) for (const v of Object.values(t)) mark(v); } for (const s of json.skins || []) mark(s.inverseBindMatrices);
  const usedV = new Set([...keepAcc].map((i) => json.accessors[i].bufferView)); for (const im of json.images || []) if (im.bufferView !== undefined) usedV.add(im.bufferView);
  const parts = [], views = [], vmap = {}; let off = 0; const push = (b) => { if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]); parts.push(b); const o = off; off += b.length; return o; };
  json.bufferViews.forEach((v, i) => { if (!usedV.has(i)) return; const s = v.byteOffset || 0; vmap[i] = views.length; views.push({ ...v, byteOffset: push(Buffer.from(bin.subarray(s, s + v.byteLength))) }); });
  const accs = [], amap = {}; json.accessors.forEach((a, i) => { if (keepAcc.has(i)) { amap[i] = accs.length; accs.push({ ...a, bufferView: vmap[a.bufferView] }); } });
  for (const m of json.meshes || []) for (const pr of m.primitives) { if (pr.indices !== undefined) pr.indices = amap[pr.indices]; for (const k of Object.keys(pr.attributes)) pr.attributes[k] = amap[pr.attributes[k]]; for (const t of pr.targets || []) for (const k of Object.keys(t)) t[k] = amap[t[k]]; }
  for (const s of json.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = amap[s.inverseBindMatrices]; for (const im of json.images || []) if (im.bufferView !== undefined) im.bufferView = vmap[im.bufferView];
  const f32 = (arr) => { const b = Buffer.alloc(arr.length * 4); arr.forEach((x, i) => b.writeFloatLE(x, i * 4)); return b; };
  const addAcc = (arr, type, minmax) => { views.push({ buffer: 0, byteOffset: push(f32(arr)), byteLength: arr.length * 4 }); accs.push({ bufferView: views.length - 1, componentType: 5126, count: arr.length / N[type], type, ...(minmax ? { min: [arr[0]], max: [arr[arr.length - 1]] } : {}) }); return accs.length - 1; };
  const still = (x) => { const r = x.path === "translation" ? restT(x.nodeI) : x.path === "rotation" ? restR(x.nodeI) : nodes[x.nodeI].scale || [1, 1, 1], n = N[x.type]; for (let j = 0; j < x.v.length; j++) if (Math.abs(x.v[j] - r[j % n]) > 1e-4) return false; return true; };
  /* fewer keys: a key that the keys either side of it already give (within a hair) is dropped; one time list is shared by the channels that have it */
  const thin = (x) => { const n = N[x.type], eps = x.path === "rotation" ? 0.0015 : 0.0008, T = x.t, V = x.v; if (T.length <= 2) return x; const keep = [0];
    for (let j = 1; j < T.length - 1; j++) { const a = keep[keep.length - 1], f = (T[j + 1] - T[a]) ? (T[j] - T[a]) / (T[j + 1] - T[a]) : 0; let bad = false;
      for (let c = 0; c < n && !bad; c++) { const lerp = V[a * n + c] * (1 - f) + V[(j + 1) * n + c] * f; if (Math.abs(lerp - V[j * n + c]) > eps) bad = true; }
      /* every key dropped since the last kept one must still be given by the new segment */
      if (!bad) for (let q = a + 1; q < j && !bad; q++) { const g = (T[q] - T[a]) / ((T[j + 1] - T[a]) || 1); for (let c = 0; c < n && !bad; c++) if (Math.abs(V[a * n + c] * (1 - g) + V[(j + 1) * n + c] * g - V[q * n + c]) > eps) bad = true; }
      if (bad) keep.push(j); }
    keep.push(T.length - 1); return { ...x, t: Float32Array.from(keep.map((j) => T[j])), v: Float32Array.from(keep.flatMap((j) => Array.from(V.subarray(j * n, j * n + n)))) }; };
  json.animations = clips.map((c) => { const samplers = [], channels = [], times = new Map(); for (const x0 of c.ch) { if (x0.path === "scale" && still(x0)) continue; if (still(x0) && x0.t.length <= 2) continue; const x = thin(x0), key = Array.from(x.t).join(",");
    let t = times.get(key); if (t === undefined) { t = addAcc(x.t, "SCALAR", true); times.set(key, t); } samplers.push({ input: t, output: addAcc(x.v, x.type), interpolation: "LINEAR" }); channels.push({ sampler: samplers.length - 1, target: { node: x.nodeI, path: x.path } }); } return { name: c.name, samplers, channels }; });
  json.bufferViews = views; json.accessors = accs; const all = Buffer.concat(parts); json.buffers = [{ byteLength: all.length }];
  if (opt.report) opt.report.push(...clips.map((c) => ({ name: c.name, dur: +c.dur.toFixed(2), fixed: c.fixed, cut: c.cut })));
  return writeGlb(json, all);
}

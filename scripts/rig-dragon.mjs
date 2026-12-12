// Gives the Spirebreak dragon a body that can fly: the same mesh and picture, a new skeleton.
// The first rig weighted her by position alone, so her tail moved with one wing and her wing tips with her head, and she had no joints in her tail, neck or legs.
// This writes public/games/emberwake/dragon.glb with wings that hinge at the shoulder, a tail of six bones, a neck and two legs. kit.wings flies it. Run: node scripts/rig-dragon.mjs
import fs from "node:fs";
const SRC = "public/games/spirebreak/dragon.glb", OUT = "public/games/emberwake/dragon.glb";
const b = fs.readFileSync(SRC), jl = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + jl).toString()), bin = b.slice(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl));
const prim = j.meshes[0].primitives[0], pa = j.accessors[prim.attributes.POSITION], pv = j.bufferViews[pa.bufferView], n = pa.count, st = pv.byteStride || 12, o0 = (pv.byteOffset || 0) + (pa.byteOffset || 0);
const P = (i) => [bin.readFloatLE(o0 + i * st), bin.readFloatLE(o0 + i * st + 4), bin.readFloatLE(o0 + i * st + 8)];
const sm = (a, c, x) => { const t = Math.max(0, Math.min(1, (x - a) / (c - a))); return t * t * (3 - 2 * t); };
/* where each bone turns, in the model's own space (she stands one unit tall, facing +z) */
const TAIL = [[0.043, 0.141, 0.003], [0.127, 0.102, -0.082], [0.215, 0.098, -0.159], [0.31, 0.168, -0.235], [0.416, 0.266, -0.292], [0.52, 0.251, -0.345], [0.608, 0.148, -0.392]];
const BONES = { root: [0, 0, 0, null], body: [0, 0.3997, 0, "root"], wing_l: [0.13, 0.62, 0.15, "body"], tip_l: [0.4, 0.62, 0.13, "wing_l"], wing_r: [-0.13, 0.62, 0.15, "body"], tip_r: [-0.4, 0.62, 0.13, "wing_r"], head: [0, 0.56, 0.22, "body"],
  leg_l: [0.17, 0.33, 0.2, "body"], leg_r: [-0.17, 0.33, 0.2, "body"] };
TAIL.slice(0, 6).forEach((p, i) => (BONES["tail" + i] = [...p, i ? "tail" + (i - 1) : "body"])); BONES.tail_end = [...TAIL[6], "tail5"]; /* carries no skin: it marks where the tail ends */
const names = j.skins[0].joints.map((k) => j.nodes[k].name); for (const k of Object.keys(BONES)) if (!names.includes(k)) names.push(k);
const idx = Object.fromEntries(names.map((k, i) => [k, i]));
const seg = (p) => { let best = null; for (let i = 0; i < 6; i++) { const a = TAIL[i], c = TAIL[i + 1], d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; let t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L2; const tc = Math.max(0, Math.min(1, t)), q = [a[0] + d[0] * tc, a[1] + d[1] * tc, a[2] + d[2] * tc], dist = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (!best || dist < best.dist) best = { i, t: tc, dist }; } return best; };
const J = new Uint16Array(n * 4), W = new Float32Array(n * 4), dbg = [];
for (let v = 0; v < n; v++) { const [x, y, z] = P(v), A = Math.abs(x), side = x > 0 ? "l" : "r", zp = 0.07 + (y - 0.3) * 0.257, w = {}; let left = 1; const give = (k, a) => { a = Math.min(left, a); if (a > 0.001) { w[k] = (w[k] || 0) + a; left -= a; } };
  const s = 0.787 * x - 0.617 * z;
  if (y < 0.36 && z < 0.05 && x > -0.02 && s > -0.02) { const g = seg([x, y, z]); if (g.dist < 0.15) { const tw = sm(-0.02, 0.06, s), k = g.i, t = g.t; if (t < 0.5) { give("tail" + k, tw * (0.5 + t)); give(k ? "tail" + (k - 1) : "body", tw * (0.5 - t)); } else { give("tail" + k, tw * (k < 5 ? 1.5 - t : 1)); if (k < 5) give("tail" + (k + 1), tw * (t - 0.5)); } } }
  const inHead = A < 0.2 && y > 0.5 && z > zp + 0.035 && (A < 0.12 || y > 0.6);
  if (!inHead && z > -0.02 && z < zp + (A >= 0.3 ? 0.075 : 0.05) && ((A >= 0.3 && y >= 0.24) || (A < 0.3 && y >= 0.3))) { const ww = sm(0.09, 0.2, A) * (A < 0.3 ? sm(0.3, 0.38, y) : 1), tip = sm(0.34, 0.46, A); give("tip_" + side, ww * tip); give("wing_" + side, ww * (1 - tip)); }
  if (inHead) give("head", sm(0.5, 0.64, y));
  if (left > 0.5 && y < 0.36 && A > 0.07 && z > 0.03) give("leg_" + side, 1 - sm(0.24, 0.36, y));
  give("body", left);
  const top = Object.entries(w).sort((a, c) => c[1] - a[1]).slice(0, 4), tot = top.reduce((a, c) => a + c[1], 0); top.forEach(([k, a], i) => { J[v * 4 + i] = idx[k]; W[v * 4 + i] = a / tot; }); dbg.push([x, y, z, idx[top[0][0]]]); }
/* the new skeleton */
const world = (k) => BONES[k].slice(0, 3), node = {}; j.nodes.forEach((nd, i) => { if (nd.name) node[nd.name] = i; });
for (const k of names) { const par = BONES[k][3], wp = world(k), pp = par ? world(par) : [0, 0, 0], tr = [wp[0] - pp[0], wp[1] - pp[1], wp[2] - pp[2]]; if (node[k] == null) { node[k] = j.nodes.length; j.nodes.push({ name: k, translation: tr }); const pn = j.nodes[node[par]]; (pn.children = pn.children || []).push(node[k]); } else if (par) j.nodes[node[k]].translation = tr; }
j.skins[0].joints = names.map((k) => node[k]);
const IB = new Float32Array(names.length * 16); names.forEach((k, i) => { const wp = world(k); IB.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -wp[0], -wp[1], -wp[2], 1], i * 16); });
/* append the new joints, weights and bind matrices to the buffer */
const parts = [bin]; let len = bin.length; const add = (arr, target) => { const pad = (4 - (len % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); len += pad; } const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); j.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: buf.length, ...(target ? { target } : {}) }); parts.push(buf); len += buf.length; return j.bufferViews.length - 1; };
j.accessors.push({ bufferView: add(J, 34962), componentType: 5123, count: n, type: "VEC4" }); prim.attributes.JOINTS_0 = j.accessors.length - 1;
j.accessors.push({ bufferView: add(W, 34962), componentType: 5126, count: n, type: "VEC4" }); prim.attributes.WEIGHTS_0 = j.accessors.length - 1;
j.accessors.push({ bufferView: add(IB), componentType: 5126, count: names.length, type: "MAT4" }); j.skins[0].inverseBindMatrices = j.accessors.length - 1;
/* she is flown by hand now: the old clips turned bones that have since moved */
j.animations = (j.animations || []).filter((a) => a.name === "Idle").map((a) => ({ ...a, channels: a.channels.filter((c) => j.nodes[c.target.node].name === "body" && c.target.path === "rotation") }));
const padB = (4 - (len % 4)) % 4; if (padB) parts.push(Buffer.alloc(padB)); const BIN = Buffer.concat(parts); j.buffers[0].byteLength = BIN.length;
let js = Buffer.from(JSON.stringify(j)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + BIN.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.writeUInt32LE(0x4e4f534a, 4); const h2 = Buffer.alloc(8); h2.writeUInt32LE(BIN.length, 0); h2.writeUInt32LE(0x004e4942, 4);
fs.mkdirSync("public/games/emberwake", { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, h1, js, h2, BIN]));
if (process.env.RIG_DEBUG) fs.writeFileSync(process.env.RIG_DEBUG, JSON.stringify({ dbg, names }));
console.log("wrote", OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + " kB", names.length, "bones", names.join(" "));

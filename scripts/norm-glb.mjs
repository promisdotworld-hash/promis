// Makes a model from another provider fit the game, in place and without new dependencies: the node transforms are baked into
// the mesh, it stands on y = 0 centred on its footprint, scaled to a height of 1, and turned to face +z when asked. Only plain
// (uncompressed) float positions and normals are handled; anything else is returned as it came.
import { readGlb, writeGlb } from "./rig-figure.mjs";
const qmat = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
const mul3 = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]); return o; };
/** turn: extra turn about y in quarter turns (2 = half a turn). Returns the new file, or null when it cannot be read. */
export function normalize(buf, opt = {}) {
  const { json, bin } = readGlb(Buffer.from(buf)); if ((json.extensionsRequired || []).some((e) => e !== "EXT_texture_webp")) return null; /* webp textures are read by every browser and by the game */
  const parent = {}; json.nodes.forEach((n, i) => (n.children || []).forEach((c) => (parent[c] = i)));
  const world = (i) => { let R = [1, 0, 0, 0, 1, 0, 0, 0, 1], T = [0, 0, 0]; for (let k = i; k !== undefined; k = parent[k]) { const n = json.nodes[k]; if (n.matrix) return null; const s = n.scale || [1, 1, 1], q = qmat(n.rotation || [0, 0, 0, 1]), L = [q[0] * s[0], q[1] * s[1], q[2] * s[2], q[3] * s[0], q[4] * s[1], q[5] * s[2], q[6] * s[0], q[7] * s[1], q[8] * s[2]], t = n.translation || [0, 0, 0];
    T = [L[0] * T[0] + L[1] * T[1] + L[2] * T[2] + t[0], L[3] * T[0] + L[4] * T[1] + L[5] * T[2] + t[1], L[6] * T[0] + L[7] * T[1] + L[8] * T[2] + t[2]]; R = mul3(L, R); } return { R, T }; };
  const turn = ((opt.turn || 0) % 4 + 4) % 4, Y = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 1, 0, 1, 0, -1, 0, 0], [-1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, -1, 0, 1, 0, 1, 0, 0]][turn];
  const meshes = json.nodes.map((n, i) => [n, i]).filter(([n]) => n.mesh !== undefined), done = new Set(), views = [];
  for (const [n, i] of meshes) { const w = world(i); if (!w) return null; const R = mul3(Y, w.R), T = [Y[0] * w.T[0] + Y[2] * w.T[2], w.T[1], Y[6] * w.T[0] + Y[8] * w.T[2]];
    for (const pr of json.meshes[n.mesh].primitives) for (const [attr, isPos] of [["POSITION", true], ["NORMAL", false]]) { const ai = pr.attributes[attr]; if (ai === undefined || done.has(ai)) continue; done.add(ai); const a = json.accessors[ai], v = json.bufferViews[a.bufferView]; if (a.componentType !== 5126 || a.sparse) return null; const st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0);
      for (let k = 0; k < a.count; k++) { const p = o + k * st, x = bin.readFloatLE(p), y = bin.readFloatLE(p + 4), z = bin.readFloatLE(p + 8); let X = R[0] * x + R[1] * y + R[2] * z, Yy = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z; if (isPos) { X += T[0]; Yy += T[1]; Z += T[2]; } else { const l = Math.hypot(X, Yy, Z) || 1; X /= l; Yy /= l; Z /= l; } bin.writeFloatLE(X, p); bin.writeFloatLE(Yy, p + 4); bin.writeFloatLE(Z, p + 8); }
      if (isPos) views.push(ai); } }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const ai of views) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) for (let c = 0; c < 3; c++) { const val = bin.readFloatLE(o + k * st + c * 4); lo[c] = Math.min(lo[c], val); hi[c] = Math.max(hi[c], val); } }
  /* A vehicle is made from a side view, so it comes lying along x with its bow at either end. lengthwise turns it to run along +z, the
     way a game drives it, with the pointed end (bow, nose) forward: the end with the least body in its last slice. */
  if (opt.lengthwise && hi[0] - lo[0] >= (hi[2] - lo[2]) * 0.9) {
    const len = hi[0] - lo[0], cut = len * 0.12, ends = [[1e9, -1e9, 1e9, -1e9, 0], [1e9, -1e9, 1e9, -1e9, 0]];
    for (const ai of views) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) { const x = bin.readFloatLE(o + k * st), y = bin.readFloatLE(o + k * st + 4), z = bin.readFloatLE(o + k * st + 8), e = x > hi[0] - cut ? ends[1] : x < lo[0] + cut ? ends[0] : null; if (!e) continue; e[0] = Math.min(e[0], y); e[1] = Math.max(e[1], y); e[2] = Math.min(e[2], z); e[3] = Math.max(e[3], z); e[4]++; } }
    const bowPlus = ends[1][4] <= ends[0][4]; // the bow is the end with less body in its last slice (a bowsprit or a nose, against a stern castle or a boot)
    const rot = (x, z) => (bowPlus ? [-z, x] : [z, -x]); // +x (or -x) becomes +z
    const all = new Set(); for (const [n] of meshes) for (const pr of json.meshes[n.mesh].primitives) for (const attr of ["POSITION", "NORMAL"]) if (pr.attributes[attr] !== undefined) all.add(pr.attributes[attr]);
    for (const ai of all) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) { const p = o + k * st, [X, Z] = rot(bin.readFloatLE(p), bin.readFloatLE(p + 8)); bin.writeFloatLE(X, p); bin.writeFloatLE(Z, p + 8); } }
    lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (const ai of views) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) for (let c = 0; c < 3; c++) { const val = bin.readFloatLE(o + k * st + c * 4); lo[c] = Math.min(lo[c], val); hi[c] = Math.max(hi[c], val); } }
  }
  const s = 1 / Math.max(1e-6, hi[1] - lo[1]), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  for (const ai of views) { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) { const p = o + k * st; bin.writeFloatLE((bin.readFloatLE(p) - cx) * s, p); bin.writeFloatLE((bin.readFloatLE(p + 4) - lo[1]) * s, p + 4); bin.writeFloatLE((bin.readFloatLE(p + 8) - cz) * s, p + 8); }
    a.min = [(lo[0] - cx) * s, 0, (lo[2] - cz) * s]; a.max = [(hi[0] - cx) * s, 1, (hi[2] - cz) * s]; }
  for (const n of json.nodes) { delete n.rotation; delete n.scale; delete n.translation; }
  json.asset = { ...json.asset, generator: "promis norm" }; return writeGlb(json, bin);
}

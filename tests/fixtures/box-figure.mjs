import { writeGlb } from "../../scripts/rig-figure.mjs";
/* A simple figure facing +z, 1 m tall: legs, a body, arms held out and down (A-pose), a head. Boxes, finely cut so the rigger has points to weigh. */
export function figure(o = {}) { const P = [], I = [];
  const box = (cx, cy, cz, sx, sy, sz, rz = 0, n = 6) => { const base = P.length / 3, c = Math.cos(rz), s = Math.sin(rz), V = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) { if (i && j && k && i < n && j < n && k < n) continue; }
    const faces = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const [ax, sign] of [[0, -1], [0, 1], [1, -1], [1, 1], [2, -1], [2, 1]]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, start = P.length / 3;
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const q = [0, 0, 0]; q[ax] = sign * 0.5; q[u] = a / n - 0.5; q[v] = b / n - 0.5; let x = q[0] * sx, y = q[1] * sy, z = q[2] * sz; const X = x * c - y * s, Y = x * s + y * c; P.push(cx + X, cy + Y, cz + z); }
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const i0 = start + a * (n + 1) + b, i1 = i0 + 1, i2 = i0 + n + 1, i3 = i2 + 1; if (sign > 0) I.push(i0, i2, i1, i1, i2, i3); else I.push(i0, i1, i2, i1, i3, i2); } } };
  box(-0.07, 0.22, 0, 0.09, 0.44, 0.1); box(0.07, 0.22, 0, 0.09, 0.44, 0.1);       // legs
  box(0, 0.6, 0, 0.3, 0.34, 0.16);                                                  // body
  if (o.tpose) { box(-0.33, 0.74, 0, 0.36, 0.07, 0.07); box(0.33, 0.74, 0, 0.36, 0.07, 0.07); } /* arms straight out to the sides */
  else { box(-0.24, 0.6, 0, 0.07, 0.34, 0.07, -0.45); box(0.24, 0.6, 0, 0.07, 0.34, 0.07, 0.45); } // arms, out and down
  if (o.cape) box(0, 0.48, -0.1, o.cape === true ? 0.74 : o.cape, 0.5, 0.03);                                   // a cape behind, wide, filling the air under the arms
  box(0, 0.88, 0, 0.2, 0.22, 0.2);                                                  // head
  if (o.base) { const n = 20, r = 0.34, h = 0.06, b0 = P.length / 3; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; P.push(Math.cos(a) * r, -h, Math.sin(a) * r, Math.cos(a) * r, 0.001, Math.sin(a) * r); } P.push(0, -h, 0, 0, 0.001, 0); const cb = b0 + n * 2, ct = cb + 1;
    for (let k = 0; k < n; k++) { const a = b0 + k * 2, b = b0 + ((k + 1) % n) * 2; I.push(a, b, a + 1, b, b + 1, a + 1, cb, b, a, ct, a + 1, b + 1); } /* a round base under the feet, like a miniature's */
    /* welded to the feet: one triangle from each leg's sole to the base top */ I.push(0, b0 + 1, b0 + 3); }
  if (o.swirl) { box(0.42, 0.62, -0.3, 0.05, 0.3, 0.05, 0.5); box(-0.42, 0.7, -0.3, 0.05, 0.3, 0.05, -0.5); }   // loose effect pieces in the air behind the arms
  const pos = Buffer.alloc(P.length * 4); P.forEach((v, i) => pos.writeFloatLE(v, i * 4)); const idx = Buffer.alloc(I.length * 4); I.forEach((v, i) => idx.writeUInt32LE(v, i * 4));
  const min = [0, 1, 2].map((k) => Math.min(...P.filter((_, i) => i % 3 === k))), max = [0, 1, 2].map((k) => Math.max(...P.filter((_, i) => i % 3 === k)));
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: pos.length + idx.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 }, { buffer: 0, byteOffset: pos.length, byteLength: idx.length, target: 34963 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: P.length / 3, type: "VEC3", min, max }, { bufferView: 1, componentType: 5125, count: I.length, type: "SCALAR" }] };
  return writeGlb(json, Buffer.concat([pos, idx])); }

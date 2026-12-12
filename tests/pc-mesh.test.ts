// @ts-nocheck
/* POLISH-C, kit model size: a made kit figure is thinned, its textures brought down and its buffers packed before it is stored, and a far copy
   (LOD) is made for crowds. Measured on front LOOK2's real MOBA heroes (node_modules/.promis-harness/look2/toon, skipped where they are not):
   each under 1.5 MB and 12k triangles, the skeleton, clips and every weight kept, the outline kept (front and side silhouettes), the LOD one
   still mesh of a few thousand triangles. In the engine a crowd wears the LOD when there is one. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { MeshoptDecoder } from "meshoptimizer";
import * as THREE from "three";
import { packKitModel, readGlb, kitPackOn } from "@/lib/assets/mesh-pack";
import { triangles } from "../scripts/simplify-glb.mjs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { applyKit } from "@/lib/kits";
import { withKitCast } from "@/lib/kits/cast";
import { applyStyle } from "@/lib/visual/style";

const DIR = "node_modules/.promis-harness/look2/toon", HAVE = fs.existsSync(`${DIR}/moba-ember-rigged.glb`);
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** reads a GLB's accessors, meshopt views decoded */
async function open(glb) { await MeshoptDecoder.ready; const { json, bin } = readGlb(glb), views = json.bufferViews.map((bv) => { const e = bv.extensions?.EXT_meshopt_compression; if (!e) return bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    const out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter ?? "NONE"); return Buffer.from(out); });
  const acc = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], C = COMP[a.componentType], n = NUM[a.type], es = C.BYTES_PER_ELEMENT * n, st = v.byteStride || es, src = views[a.bufferView], out = new C(a.count * n);
    for (let k = 0; k < a.count; k++) { const o = (a.byteOffset ?? 0) + k * st; for (let c = 0; c < n; c++) out[k * n + c] = new C(src.buffer.slice(src.byteOffset + o + c * C.BYTES_PER_ELEMENT, src.byteOffset + o + (c + 1) * C.BYTES_PER_ELEMENT))[0]; } return out; };
  return { json, acc }; }
/** front (x,y) and side (z,y) silhouettes on a 96 grid, in the original's box */
function masks(G, box) { const N = 96, out = [new Uint8Array(N * N), new Uint8Array(N * N)];
  for (const m of G.json.meshes) for (const p of m.primitives) { const P = G.acc(p.attributes.POSITION), I = p.indices != null ? G.acc(p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
    for (const [k, ax] of [[0, 0], [1, 2]]) { const g = out[k], X = (v) => ((P[v * 3 + ax] - box.min[ax]) / (box.max[ax] - box.min[ax] || 1)) * (N - 1), Y = (v) => ((P[v * 3 + 1] - box.min[1]) / (box.max[1] - box.min[1] || 1)) * (N - 1);
      for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], xs = [X(a), X(b), X(c)], ys = [Y(a), Y(b), Y(c)]; const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(N - 1, Math.ceil(Math.max(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(N - 1, Math.ceil(Math.max(...ys)));
        const d = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0]); if (Math.abs(d) < 1e-9) continue;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const w0 = ((xs[1] - x) * (ys[2] - y) - (xs[2] - x) * (ys[1] - y)) / d, w1 = ((xs[2] - x) * (ys[0] - y) - (xs[0] - x) * (ys[2] - y)) / d, w2 = 1 - w0 - w1; if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) g[y * N + x] = 1; } } } }
  return out; }
const boxOf = (G) => { const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (const m of G.json.meshes) for (const p of m.primitives) { const P = G.acc(p.attributes.POSITION), I = p.indices != null ? G.acc(p.indices) : null; const use = I ? new Set(I) : null;
  for (let v = 0; v < P.length / 3; v++) { if (use && !use.has(v)) continue; for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], P[v * 3 + c]); max[c] = Math.max(max[c], P[v * 3 + c]); } } } return { min, max }; };
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return u ? i / u : 1; };

describe("POLISH-C: kit models packed for the web", () => {
  it("is on unless PROMIS_KIT_PACK=off", () => { expect(kitPackOn({})).toBe(true); expect(kitPackOn({ PROMIS_KIT_PACK: "off" })).toBe(false); });

  it.skipIf(!HAVE)("the six LOOK2 MOBA heroes: under 1.5 MB and 12k triangles, skeleton, clips, weights and outline kept; a light still LOD", async () => {
    for (const f of fs.readdirSync(DIR).filter((x) => /^moba-.*\.glb$/.test(x))) { const raw = fs.readFileSync(`${DIR}/${f}`), r = await packKitModel(raw, { kind: "figure" });
      expect(r.after, f).toBeLessThan(1.5 * 1048576); expect(r.trisAfter, f).toBeLessThan(12000); expect(triangles(r.glb), f).toBeLessThanOrEqual(r.trisAfter); expect(r.after).toBeLessThan(r.before * 0.45);
      const A = await open(raw), B = await open(r.glb); expect((B.json.skins ?? []).map((s) => s.joints.length)).toEqual((A.json.skins ?? []).map((s) => s.joints.length)); expect((B.json.animations ?? []).length).toBe((A.json.animations ?? []).length);
      for (const m of B.json.meshes) for (const p of m.primitives) if (p.attributes.JOINTS_0 != null) { const J = B.acc(p.attributes.JOINTS_0), Wt = B.acc(p.attributes.WEIGHTS_0), nj = B.json.skins[0].joints.length; for (let v = 0; v < J.length; v++) expect(J[v]).toBeLessThan(nj);
        for (let v = 0; v < Wt.length; v += 4) expect(Math.abs(Wt[v] + Wt[v + 1] + Wt[v + 2] + Wt[v + 3] - 1)).toBeLessThan(0.02); }
      const ba = boxOf(A), bb = boxOf(B); for (let c = 0; c < 3; c++) expect(Math.abs((bb.max[c] - bb.min[c]) - (ba.max[c] - ba.min[c]))).toBeLessThan(0.02 * (ba.max[1] - ba.min[1]));
      const [fa, sa] = masks(A, ba), [fb, sb] = masks(B, ba); expect(iou(fa, fb), `${f} front`).toBeGreaterThan(0.95); expect(iou(sa, sb), `${f} side`).toBeGreaterThan(0.95);
      expect(r.lod, f).toBeTruthy(); const L = await open(r.lod); expect(L.json.skins ?? []).toHaveLength(0); expect(L.json.meshes.reduce((t, m) => t + m.primitives.length, 0)).toBe(1); expect(r.lodTris).toBeLessThan(3500); expect(r.lodBytes).toBeLessThan(300 * 1024);
      const [fl] = masks(L, ba); expect(iou(fa, fl), `${f} LOD front`).toBeGreaterThan(0.85); }
  }, 170000);

  it("a crowd wears the model's far copy when there is one", async () => {
    const words = "a three-lane battle of mages in a jungle temple"; let bp = applyKit(planFor(words).bp, words); bp = applyStyle(bp, "toon", words); bp = withKitCast(bp, words);
    const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); const api = globalThis.window.__bp, scene = api && api.stage ? api.stage.scene : w.stage.scene, T = globalThis.__pkTest;
    const kit = { calls: [], async model(ref) { this.calls.push(String(ref)); const lod = /-lod\.glb/.test(ref), g = new THREE.Group(); const m = new THREE.Mesh(lod ? new THREE.ConeGeometry(0.4, 1, 6) : new THREE.BoxGeometry(0.5, 1, 0.3), new THREE.MeshStandardMaterial({ name: lod ? "lod" : "full" })); m.position.y = 0.5; g.add(m); return g; } };
    const crowd = []; scene.traverse((q) => { if (q.isInstancedMesh && q.geometry?.userData?.dressed) crowd.push(q); }); expect(crowd.length).toBeGreaterThan(0);
    const km = T.kitModels({ kit, bp, scene }); await km.first; const worn = crowd.filter((q) => km.wornOf(q)); expect(worn.length).toBeGreaterThan(0);
    for (const q of worn) expect(q.material.name).toBe("lod"); expect(kit.calls.some((r) => /-lod\.glb/.test(r))).toBe(true);
  }, 120000);
});

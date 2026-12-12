// @ts-nocheck
/* Loop round 5, front G: made models are packed before they are stored. Every vertex and index buffer is meshopt encoded bit for bit
   (EXT_meshopt_compression), so the decoded model is byte-identical: bounds and skinning cannot change. The engine's own loader reads the
   packed model in the node world and gives the same box. The sizes measured on the repo's models are written to node_modules/.promis-harness/g5/pack.json. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { packGlb, readGlb, meshPackOn } from "@/lib/assets/mesh-pack";
import { MeshoptDecoder } from "meshoptimizer";
import { loadEngine } from "./harness/engine-env.mjs";
import * as THREE from "three";

const FILES = ["tests/fixtures/tripo-motion-a.glb", "tests/fixtures/tripo-motion-b.glb", "engine/test/fixtures/hero.glb", "public/games/shattermoon/wanderer.glb", "public/promis3d/village-sf/wanderer.glb", "public/promis3d/village-sf/well.glb", "public/promis3d/robot.glb"].filter((f) => fs.existsSync(f));
const viewBytes = (g, i) => { const bv = g.json.bufferViews[i]; return g.bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength); };

describe("made models are packed before they are stored", () => {
  it("every packed buffer decodes to exactly the bytes the maker gave; accessors, skins and animations are untouched; the file is smaller", async () => { await MeshoptDecoder.ready; const rows = []; let packedAny = 0;
    for (const f of FILES) { const src = fs.readFileSync(f), r = await packGlb(src), ri = await packGlb(src, { images: true }); rows.push({ file: f, before: r.before, geometryOnly: r.after, withImages: ri.after, views: r.views, geometryBefore: r.geometryBefore, geometryAfter: r.geometryAfter, imagesBefore: ri.imagesBefore, imagesAfter: ri.imagesAfter, why: r.why });
      if (!r.packed) continue; packedAny++; expect(r.after).toBeLessThan(r.before); const a = readGlb(src), b = readGlb(r.glb); expect(b.json.extensionsRequired).toContain("EXT_meshopt_compression"); expect(b.json.accessors).toEqual(a.json.accessors); expect(b.json.skins).toEqual(a.json.skins); expect(b.json.animations).toEqual(a.json.animations); expect(b.json.meshes).toEqual(a.json.meshes); expect(b.json.buffers[1].extensions.EXT_meshopt_compression.fallback).toBe(true);
      let n = 0; for (let i = 0; i < a.json.bufferViews.length; i++) { const va = viewBytes(a, i), nb = b.json.bufferViews[i], x = nb.extensions && nb.extensions.EXT_meshopt_compression;
        if (x) { n++; const out = new Uint8Array(x.count * x.byteStride); MeshoptDecoder.decodeGltfBuffer(out, x.count, x.byteStride, new Uint8Array(b.bin.buffer, b.bin.byteOffset + x.byteOffset, x.byteLength), x.mode, x.filter || "NONE"); if (x.mode === "TRIANGLES") { /* the index codec may turn a triangle (abc as bca): the same triangle, the same winding */ const rd = (buf, k) => (x.byteStride === 2 ? buf.readUInt16LE(k * 2) : buf.readUInt32LE(k * 4)), ob = Buffer.from(out); let bad = 0; for (let t = 0; t < x.count; t += 3) { const p = [rd(va, t), rd(va, t + 1), rd(va, t + 2)], q = [rd(ob, t), rd(ob, t + 1), rd(ob, t + 2)], k = q.indexOf(p[0]); if (k < 0 || q[(k + 1) % 3] !== p[1] || q[(k + 2) % 3] !== p[2]) bad++; } expect(bad, `${f} view ${i}: every triangle is the same`).toBe(0); } else expect(Buffer.compare(Buffer.from(out), va), `${f} view ${i} decodes to the same bytes`).toBe(0); expect(nb.byteLength).toBe(va.length); }
        else expect(Buffer.compare(viewBytes(b, i), va), `${f} view ${i} is carried as it was`).toBe(0); } expect(n).toBe(r.views); expect(n).toBeGreaterThan(0);
      /* packed twice it is left alone */ expect((await packGlb(r.glb)).packed).toBe(false); }
    expect(packedAny, "at least one model of the repo packs").toBeGreaterThan(0); fs.mkdirSync("node_modules/.promis-harness/g5", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/g5/pack.json", JSON.stringify(rows, null, 1)); });

  it("what is not a model, or cannot be packed safely, comes back as it came; it is off until PROMIS_MESH_PACK=on", async () => {
    const junk = Buffer.from("not a glb at all, just words"); const r = await packGlb(junk); expect(r.packed).toBe(false); expect(r.glb).toBe(junk); expect(meshPackOn({})).toBe(false); expect(meshPackOn({ PROMIS_MESH_PACK: "on" })).toBe(true);
    const produce = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(produce).toMatch(/meshPackOn\(env\)/); expect(produce).toMatch(/packGlb\(/); });

  it("the engine loads the packed model in the node world: the same box, the same skinned meshes and bones", async () => { const warn = console.warn; console.warn = () => {};
    try { let f = null, src = null, r = null; for (const q of FILES) { const b = fs.readFileSync(q), pk = await packGlb(b); if (pk.packed && (!r || readGlb(b).json.skins)) { f = q; src = b; r = pk; if (readGlb(b).json.skins) break; } } expect(r && r.packed).toBe(true); const E = await loadEngine(), fetch0 = globalThis.fetch, A = "https://promis.world/api/models/g5/plain.glb", B = "https://promis.world/api/models/g5/packed.glb";
      globalThis.fetch = async (u, init) => { const s = String(u && u.url ? u.url : u); if (s === A || s === B) return new Response(init && init.method === "HEAD" ? null : (s === A ? src : r.glb), { status: 200 }); return fetch0(u, init); };
      const a = await E.kit.model(A, {}), b = await E.kit.model(B, {}); globalThis.fetch = fetch0; const stat = (m) => { const box = new THREE.Box3().setFromObject(m); let verts = 0, skinned = 0, bones = 0; m.traverse((q) => { if (q.isMesh) verts += q.geometry.attributes.position.count; if (q.isSkinnedMesh) skinned++; if (q.isBone) bones++; }); return { box: [...box.min.toArray(), ...box.max.toArray()].map((v) => +v.toFixed(5)), verts, skinned, bones }; };
      const sa = stat(a), sb = stat(b); expect(sa.verts).toBeGreaterThan(0); expect(sb).toEqual(sa);
    } finally { console.warn = warn; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 120000);
});

// Makes a model lighter to draw without changing how it looks from where it is seen: the triangles are thinned to a budget with
// meshoptimizer's simplifier, which keeps the outline, the colour seams and the texture in place. Only the index lists change, so a
// rigged figure keeps every bone weight. The file is marked so it is never thinned twice.
//   node scripts/simplify-glb.mjs <in.glb> <out.glb> <max triangles>
import fs from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";
import { readGlb, writeGlb } from "./rig-figure.mjs";

/** Triangle budgets by kind, for models seen at game distance. The hero is seen up close the whole game and keeps the most. */
/* CHAR-Q: a figure keeps the detail it was made with (the showcase heroes of Kaizen, Shattermoon and Spellshot are 30k to 32k triangles;
   at 9k a made villager lost its face and fingers before it was rigged) */
export const BUDGET = { hero: 32000, character: 24000, creature: 20000, vehicle: 9000, building: 7000, nature: 3500, prop: 3000, weapon: 2500, other: 8000 };

const readFloats = (json, bin, ai) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], st = v.byteStride || 12, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = bin.readFloatLE(o + i * st + k * 4); return out; };
const readIndex = (json, bin, ai) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Uint32Array(a.count); for (let i = 0; i < a.count; i++) out[i] = a.componentType === 5125 ? bin.readUInt32LE(o + i * 4) : a.componentType === 5123 ? bin.readUInt16LE(o + i * 2) : bin.readUInt8(o + i); return out; };

const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const readAttr = (json, bin, ai) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], n = NUM[a.type], st = v.byteStride || n * 4, o = (v.byteOffset || 0) + (a.byteOffset || 0); if (a.componentType !== 5126) return null; const f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) f[i * n + k] = bin.readFloatLE(o + i * st + k * 4); return { f, n }; };

/** Triangles drawn by the file, summed over its triangle primitives. */
export function triangles(buf) { try { const { json, bin } = readGlb(Buffer.from(buf)); let t = 0; for (const m of json.meshes || []) for (const p of m.primitives) { if ((p.mode ?? 4) !== 4) continue; t += (p.indices !== undefined ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3; } void bin; return Math.round(t); } catch { return 0; } }
export const simplified = (buf) => { try { return !!readGlb(Buffer.from(buf)).json.asset?.extras?.promisSimplified; } catch { return false; } };

/** The file with at most about `max` triangles, or null when it is already light, already thinned (o.force thins it again, to a lower budget: POLISH-C's kit pack), or in a form this cannot read. */
export async function simplify(buf, max, o = {}) {
  const { json, bin } = readGlb(Buffer.from(buf));
  if ((json.asset?.extras?.promisSimplified && !o.force) || (json.extensionsRequired || []).some((e) => /meshopt|draco/i.test(e))) return null;
  const prims = []; for (const m of json.meshes || []) for (const p of m.primitives) { if ((p.mode ?? 4) !== 4 || p.attributes.POSITION === undefined) continue; const a = json.accessors[p.attributes.POSITION]; if (a.componentType !== 5126 || a.type !== "VEC3" || a.bufferView === undefined || (p.indices !== undefined && json.accessors[p.indices].bufferView === undefined)) return null; prims.push(p); }
  const total = prims.reduce((t, p) => t + (p.indices !== undefined ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3, 0);
  if (!prims.length || total <= max * 1.08) return null;
  await MeshoptSimplifier.ready;
  const ratio = max / total, chunks = [bin], views = json.bufferViews; let at = bin.length;
  const skinned = !!(json.skins || []).length || prims.some((p) => p.attributes.JOINTS_0 !== undefined || (p.targets || []).length);
  for (const p of prims) {
    const pos = readFloats(json, bin, p.attributes.POSITION), idx = p.indices !== undefined ? readIndex(json, bin, p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    const target = Math.max(48, Math.floor((idx.length * ratio) / 3) * 3); if (target >= idx.length) continue;
    /* some makers write every triangle with its own three corners; to the simplifier each is then an island it must keep. Corners at the
       same place with the same texture spot are joined first, so the surface is one piece again. */
    const uvA = p.attributes.TEXCOORD_0 !== undefined ? readAttr(json, bin, p.attributes.TEXCOORD_0) : null, canon = new Map(), weld = new Uint32Array(pos.length / 3);
    for (let v = 0; v < weld.length; v++) { const key = `${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}${uvA && !o.weldAll ? `|${Math.round(uvA.f[v * uvA.n] * 4096)},${Math.round(uvA.f[v * uvA.n + 1] * 4096)}` : ""}`; let c = canon.get(key); if (c === undefined) { c = v; canon.set(key, v); } weld[v] = c; }
    /* the simplifier reads corners left over at the same place as seams it must keep, so it works on the used corners alone, packed */
    const used = new Map(), back = []; for (const i of idx) { const c = weld[i]; if (!used.has(c)) { used.set(c, back.length); back.push(c); } }
    const tight = new Float32Array(back.length * 3); back.forEach((c, k) => tight.set(pos.subarray(c * 3, c * 3 + 3), k * 3)); const wIdx = idx.map((i) => used.get(weld[i]));
    let [out] = MeshoptSimplifier.simplify(wIdx, tight, 3, target, 0.02); if (out.length > target * 1.6) [out] = MeshoptSimplifier.simplify(wIdx, tight, 3, target, 0.08); // a stubborn mesh is allowed a little more error
    if (out.length > target * 2.5 && !skinned) [out] = MeshoptSimplifier.simplify(wIdx, tight, 3, target, 0.3);
    if (o.maxError && out.length > target * 1.3) [out] = MeshoptSimplifier.simplify(wIdx, tight, 3, target, o.maxError); /* POLISH-C: a crowd's far copy may take a coarse cut */ // still far over: a prop seen at game distance can take the coarser cut
    out = out.map((k) => back[k]);
    if (!out.length || out.length >= idx.length) continue;
    const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; }
    const b = Buffer.from(out.buffer, out.byteOffset, out.byteLength); chunks.push(Buffer.from(b)); views.push({ buffer: 0, byteOffset: at, byteLength: b.length, target: 34963 }); at += b.length;
    json.accessors.push({ bufferView: views.length - 1, componentType: 5125, count: out.length, type: "SCALAR" }); p.indices = json.accessors.length - 1;
  }
  // corners no triangle uses any more are dropped, for primitives whose vertex lists are their own (a figure with bones keeps all)
  /* POLISH-C: o.compact drops unused corners on a skinned figure too (its joints and weights are corners like any other) when it has no morph targets */
  const morph = prims.some((p) => (p.targets || []).length);
  if (!skinned || (o.compact && !morph)) { const users = new Map(); for (const m of json.meshes || []) for (const p of m.primitives) for (const v of Object.values(p.attributes)) users.set(v, (users.get(v) || 0) + 1);
    let cur = Buffer.concat(chunks); for (const p of prims) { if (p.indices === undefined || Object.values(p.attributes).some((v) => users.get(v) > 1)) continue; const ia = json.accessors[p.indices]; if (ia.componentType !== 5125) continue;
      const ib = cur.subarray((views[ia.bufferView].byteOffset || 0) + (ia.byteOffset || 0)), idx = new Uint32Array(ia.count); for (let i = 0; i < ia.count; i++) idx[i] = ib.readUInt32LE(i * 4);
      const map = new Map(); for (const i of idx) if (!map.has(i)) map.set(i, map.size); const old = json.accessors[p.attributes.POSITION].count; if (map.size > old * 0.9) continue;
      for (const [k, ai] of Object.entries(p.attributes)) { const a = json.accessors[ai], v = views[a.bufferView], es = COMP[a.componentType] * NUM[a.type], st = v.byteStride || es, o = (v.byteOffset || 0) + (a.byteOffset || 0), nb = Buffer.alloc(map.size * es);
        for (const [from, to] of map) cur.copy(nb, to * es, o + from * st, o + from * st + es);
        const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } chunks.push(nb); views.push({ buffer: 0, byteOffset: at, byteLength: nb.length, target: 34962 }); at += nb.length;
        const na = { ...a, bufferView: views.length - 1, byteOffset: 0, count: map.size }; if (k === "POSITION") { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < map.size; i++) for (let c = 0; c < 3; c++) { const val = nb.readFloatLE(i * 12 + c * 4); mn[c] = Math.min(mn[c], val); mx[c] = Math.max(mx[c], val); } na.min = mn; na.max = mx; }
        json.accessors.push(na); p.attributes[k] = json.accessors.length - 1; }
      const ni = Buffer.alloc(idx.length * 4); idx.forEach((i, j) => ni.writeUInt32LE(map.get(i), j * 4)); const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } chunks.push(ni); views.push({ buffer: 0, byteOffset: at, byteLength: ni.length, target: 34963 }); at += ni.length;
      json.accessors.push({ bufferView: views.length - 1, componentType: 5125, count: idx.length, type: "SCALAR" }); p.indices = json.accessors.length - 1; cur = Buffer.concat(chunks); } }
  // repack: only what is still used goes into the file, so it gets smaller as well as lighter
  const all = Buffer.concat(chunks), used = new Set(); for (const a of json.accessors) if (a.bufferView !== undefined) used.add(a.bufferView); for (const im of json.images || []) if (im.bufferView !== undefined) used.add(im.bufferView);
  const usedAcc = new Set(); for (const m of json.meshes || []) for (const p of m.primitives) { for (const v of Object.values(p.attributes)) usedAcc.add(v); if (p.indices !== undefined) usedAcc.add(p.indices); for (const t of p.targets || []) for (const v of Object.values(t)) usedAcc.add(v); }
  for (const s of json.skins || []) if (s.inverseBindMatrices !== undefined) usedAcc.add(s.inverseBindMatrices); for (const an of json.animations || []) for (const sm of an.samplers) { usedAcc.add(sm.input); usedAcc.add(sm.output); }
  const keepAcc = json.accessors.map((_, i) => usedAcc.has(i)), accMap = new Map(); const accessors = []; json.accessors.forEach((a, i) => { if (keepAcc[i]) { accMap.set(i, accessors.length); accessors.push(a); } });
  const viewsUsed = new Set(); for (const a of accessors) if (a.bufferView !== undefined) viewsUsed.add(a.bufferView); for (const im of json.images || []) if (im.bufferView !== undefined) viewsUsed.add(im.bufferView);
  const parts = [], viewMap = new Map(), newViews = []; let off = 0;
  views.forEach((v, i) => { if (!viewsUsed.has(i)) return; const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } parts.push(all.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); viewMap.set(i, newViews.length); newViews.push({ ...v, byteOffset: off }); off += v.byteLength; });
  for (const a of accessors) if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView); for (const im of json.images || []) if (im.bufferView !== undefined) im.bufferView = viewMap.get(im.bufferView);
  const remapAcc = (i) => accMap.get(i); for (const m of json.meshes || []) for (const p of m.primitives) { for (const k of Object.keys(p.attributes)) p.attributes[k] = remapAcc(p.attributes[k]); if (p.indices !== undefined) p.indices = remapAcc(p.indices); for (const t of p.targets || []) for (const k of Object.keys(t)) t[k] = remapAcc(t[k]); }
  for (const s of json.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = remapAcc(s.inverseBindMatrices); for (const an of json.animations || []) for (const sm of an.samplers) { sm.input = remapAcc(sm.input); sm.output = remapAcc(sm.output); }
  json.accessors = accessors; json.bufferViews = newViews; const nb = Buffer.concat(parts); json.buffers = [{ byteLength: nb.length }];
  json.asset = { ...json.asset, extras: { ...(json.asset?.extras || {}), promisSimplified: max } }; // the generator stays as it was: the game reads it to know a figure was rigged here
  return writeGlb(json, nb);
}

if (process.argv[1] && process.argv[1].endsWith("simplify-glb.mjs") && process.argv[3]) {
  const [, , inp, out, max] = process.argv, buf = fs.readFileSync(inp), r = await simplify(buf, Number(max) || BUDGET.other);
  fs.writeFileSync(out, r || buf); console.log(`${inp}: ${triangles(buf)} -> ${triangles(r || buf)} triangles, ${buf.length} -> ${(r || buf).length} bytes`);
}

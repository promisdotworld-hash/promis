/* Made models, packed before they are stored: every vertex and index buffer of the GLB is encoded with meshopt (EXT_meshopt_compression, the
   same codec the engine already decodes for Promis's own library), bit for bit, so bounds, skinning and animation are exactly what the maker
   gave. Nothing is quantised and no vertex is moved. Opaque PNG textures are stored as high quality JPEG when that is smaller (packImages).
   Behind PROMIS_MESH_PACK=on until it has been seen live. A model that cannot be packed safely is returned as it came. */
type Json = Record<string, any>;
const COMP: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, TYPE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
export const meshPackOn = (env: Record<string, string | undefined> = process.env) => String(env.PROMIS_MESH_PACK ?? "").toLowerCase() === "on";
export interface Packed { glb: Buffer; before: number; after: number; packed: boolean; views: number; geometryBefore: number; geometryAfter: number; imagesBefore: number; imagesAfter: number; why?: string }

export function readGlb(glb: Buffer): { json: Json; bin: Buffer } | null {
  if (glb.length < 20 || glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2) return null; let off = 12, json: Json | null = null, bin: Buffer = Buffer.alloc(0);
  while (off + 8 <= glb.length) { const len = glb.readUInt32LE(off), type = glb.readUInt32LE(off + 4), data = glb.subarray(off + 8, off + 8 + len); if (type === 0x4e4f534a) { try { json = JSON.parse(data.toString("utf8")); } catch { return null; } } else if (type === 0x004e4942 && !bin.length) bin = data; off += 8 + len + ((4 - (len % 4)) % 4); }
  return json ? { json, bin } : null; }
export function writeGlb(json: Json, bin: Buffer): Buffer {
  let j = Buffer.from(JSON.stringify(json), "utf8"); if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]); const b = bin.length % 4 ? Buffer.concat([bin, Buffer.alloc(4 - (bin.length % 4))]) : bin;
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + (b.length ? 8 + b.length : 0), 8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(b.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat(b.length ? [head, jh, j, bh, b] : [head, jh, j]); }

/** Packs a GLB. o.images: also store opaque PNG textures as JPEG (quality 92, full colour resolution) when smaller. */
export async function packGlb(glb: Buffer, o: { images?: boolean } = {}): Promise<Packed> {
  const same = (why: string): Packed => ({ glb, before: glb.length, after: glb.length, packed: false, views: 0, geometryBefore: 0, geometryAfter: 0, imagesBefore: 0, imagesAfter: 0, why });
  const g = readGlb(glb); if (!g) return same("not a binary glTF"); const { json, bin } = g, used: string[] = json.extensionsUsed ?? [];
  if (used.includes("EXT_meshopt_compression") || used.includes("KHR_draco_mesh_compression")) return same("already compressed");
  if (!Array.isArray(json.buffers) || json.buffers.length !== 1 || json.buffers[0].uri || !Array.isArray(json.bufferViews) || !Array.isArray(json.accessors)) return same("not one embedded buffer");
  const { MeshoptEncoder } = (await import("meshoptimizer")) as unknown as { MeshoptEncoder: { ready: Promise<void>; supported: boolean; encodeGltfBuffer(src: Uint8Array, count: number, size: number, mode: string): Uint8Array } }; await MeshoptEncoder.ready; if (!MeshoptEncoder.supported) return same("the encoder does not run here");
  /* how each view is used: by vertex attributes (and morph targets), by triangle indices, or by something else (then it is left alone) */
  const use = new Map<number, { mode: "ATTRIBUTES" | "TRIANGLES"; stride: number } | null>(), mark = (ai: number | undefined, mode: "ATTRIBUTES" | "TRIANGLES") => { if (ai == null) return; const a = json.accessors[ai]; if (!a || a.bufferView == null) return; const bv = json.bufferViews[a.bufferView], el = (COMP[a.componentType] ?? 0) * (TYPE[a.type] ?? 0); if (!bv || !el || a.sparse) { use.set(a.bufferView, null); return; }
    const stride = mode === "ATTRIBUTES" ? bv.byteStride || el : el, was = use.get(a.bufferView); if (was === null) return; if (was && (was.mode !== mode || was.stride !== stride)) { use.set(a.bufferView, null); return; } use.set(a.bufferView, { mode, stride }); };
  for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) { for (const k in p.attributes ?? {}) mark(p.attributes[k], "ATTRIBUTES"); for (const t of p.targets ?? []) for (const k in t) mark(t[k], "ATTRIBUTES"); if (p.indices != null) { if ((p.mode ?? 4) === 4) mark(p.indices, "TRIANGLES"); else { const a = json.accessors[p.indices]; if (a && a.bufferView != null) use.set(a.bufferView, null); } } }
  /* a view used by anything else as well (a skin's matrices, an animation, an image) is not touched */
  const other = (ai: number | undefined) => { if (ai == null) return; const a = json.accessors[ai]; if (a && a.bufferView != null && use.has(a.bufferView)) use.set(a.bufferView, null); };
  for (const s of json.skins ?? []) other(s.inverseBindMatrices); for (const an of json.animations ?? []) for (const s of an.samplers ?? []) { other(s.input); other(s.output); } for (const im of json.images ?? []) if (im.bufferView != null && use.has(im.bufferView)) use.set(im.bufferView, null);
  /* textures first: an opaque PNG stored as JPEG where that is smaller */
  const imgOf = new Map<number, Buffer>(); let imagesBefore = 0, imagesAfter = 0;
  for (const im of json.images ?? []) { if (im.bufferView == null) continue; const bv = json.bufferViews[im.bufferView]; if (!bv) continue; const src = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength); imagesBefore += src.length; let out: Buffer = src;
    if (o.images && im.mimeType === "image/png" && src.length > 60_000) { try { const sharp = (await import("sharp")).default, meta = await sharp(src).metadata(), opaque = !meta.hasAlpha || (await sharp(src).stats()).isOpaque; if (opaque) { const jpg = await sharp(src).jpeg({ quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer(); if (jpg.length < src.length * 0.8) { out = jpg; im.mimeType = "image/jpeg"; } } } catch { out = src; } }
    imgOf.set(im.bufferView, out); imagesAfter += out.length; }
  const parts: Buffer[] = [], fall: Buffer[] = []; let at = 0, fat = 0, views = 0, geometryBefore = 0, geometryAfter = 0; const pad = (list: Buffer[], n: number) => { const k = (4 - (n % 4)) % 4; if (k) list.push(Buffer.alloc(k)); return n + k; };
  const views2 = json.bufferViews.map((bv: Json, i: number) => { const src = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength), u = use.get(i), nv: Json = { ...bv };
    if (u && (u.mode === "TRIANGLES" ? (u.stride === 2 || u.stride === 4) && (src.length / u.stride) % 3 === 0 : u.stride % 4 === 0 && u.stride <= 256) && src.length % u.stride === 0 && src.length >= 256) { const count = src.length / u.stride; let enc: Uint8Array | null = null; try { enc = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(src.buffer, src.byteOffset, src.length), count, u.stride, u.mode); } catch { enc = null; }
      if (enc && enc.length < src.length * 0.95) { geometryBefore += src.length; geometryAfter += enc.length; views++; parts.push(Buffer.from(enc.buffer, enc.byteOffset, enc.length)); nv.buffer = 1; nv.byteOffset = fat; fall.push(Buffer.from(src)); fat = pad(fall, fat + src.length); if (u.mode === "ATTRIBUTES" && !bv.byteStride) delete nv.byteStride;
        nv.extensions = { ...(bv.extensions ?? {}), EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: enc.length, byteStride: u.stride, count, mode: u.mode } }; at = pad(parts, at + enc.length); return nv; } }
    const data = imgOf.get(i) ?? src; if (u) { geometryBefore += src.length; geometryAfter += src.length; } parts.push(Buffer.from(data)); nv.buffer = 0; nv.byteOffset = at; nv.byteLength = data.length; at = pad(parts, at + data.length); return nv; });
  if (!views && imagesAfter >= imagesBefore) return same("nothing to gain");
  const out: Json = { ...json, bufferViews: views2, buffers: views ? [{ byteLength: at }, { byteLength: fat, extensions: { EXT_meshopt_compression: { fallback: true } } }] : [{ byteLength: at }] };
  if (views) { out.extensionsUsed = [...new Set([...used, "EXT_meshopt_compression"])]; out.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), "EXT_meshopt_compression"])]; }
  const packed = writeGlb(out, Buffer.concat(parts)); if (packed.length >= glb.length) return same("no smaller");
  return { glb: packed, before: glb.length, after: packed.length, packed: true, views, geometryBefore, geometryAfter, imagesBefore, imagesAfter }; }

/* POLISH-C: a made kit model packed for the web before it is stored. A figure (or a creature, or a thing) is thinned to a triangle budget with
   meshoptimizer's simplifier (only the index lists change on a skinned figure, so every bone weight, the skeleton and the clips stay), its
   textures are brought down to `tex` pixels on the long side (opaque ones as JPEG; a normal map keeps more quality), and its buffers are
   meshopt-encoded (packGlb). A second, lighter copy is made for crowds (the LOD): fewer triangles and smaller textures. */
export interface KitPacked { glb: Buffer; lod: Buffer | null; before: number; after: number; trisBefore: number; trisAfter: number; lodTris: number; lodBytes: number; skinned: boolean; why?: string }
export const KIT_PACK = { figure: { tris: 9000, tex: 1024, lodTris: 2400, lodTex: 512 }, thing: { tris: 3000, tex: 1024, lodTris: 900, lodTex: 512 } };
export const kitPackOn = (env: Record<string, string | undefined> = process.env) => String(env.PROMIS_KIT_PACK ?? "on").toLowerCase() !== "off";

/** Every image of the GLB resized to fit `max` pixels; opaque ones stored as JPEG (normal maps at a higher quality). The file is laid out anew. */
export async function shrinkImages(glb: Buffer, max: number): Promise<Buffer> {
  const g = readGlb(glb); if (!g) return glb; const { json, bin } = g; if (!Array.isArray(json.images) || !json.images.length || !Array.isArray(json.bufferViews)) return glb;
  if (!Array.isArray(json.buffers) || json.buffers.length !== 1 || json.buffers[0].uri || (json.extensionsUsed ?? []).includes("EXT_meshopt_compression")) return glb;
  const sharp = (await import("sharp")).default, normals = new Set<number>(); for (const m of json.materials ?? []) if (m.normalTexture && json.textures?.[m.normalTexture.index]) normals.add(json.textures[m.normalTexture.index].source);
  const repl = new Map<number, Buffer>();
  for (let i = 0; i < json.images.length; i++) { const im = json.images[i]; if (im.bufferView == null) continue; const bv = json.bufferViews[im.bufferView], src = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    try { const meta = await sharp(src).metadata(), big = Math.max(meta.width ?? 0, meta.height ?? 0), opaque = !meta.hasAlpha || (await sharp(src).stats()).isOpaque; let p = sharp(src); if (big > max) p = p.resize({ width: max, height: max, fit: "inside" });
      const out = opaque ? await p.jpeg({ quality: normals.has(i) ? 92 : 84, mozjpeg: true }).toBuffer() : await p.png({ compressionLevel: 9, palette: false }).toBuffer();
      if (out.length < src.length) { repl.set(im.bufferView, out); im.mimeType = opaque ? "image/jpeg" : "image/png"; } } catch { /* this image as it was */ } }
  if (!repl.size) return glb; const parts: Buffer[] = []; let at = 0;
  const views = json.bufferViews.map((bv: Json, i: number) => { const data = repl.get(i) ?? bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength); const nv = { ...bv, byteOffset: at, byteLength: data.length }; parts.push(Buffer.from(data)); at += data.length; const k = (4 - (at % 4)) % 4; if (k) { parts.push(Buffer.alloc(k)); at += k; } return nv; });
  return writeGlb({ ...json, bufferViews: views, buffers: [{ byteLength: at }] }, Buffer.concat(parts)); }

/** The same model with no skeleton: no skins, clips, joints or weights (a crowd's far copy is one still mesh, as the crowd draws it). */
export function unskin(glb: Buffer): Buffer { const g = readGlb(glb); if (!g) return glb; const json: Json = JSON.parse(JSON.stringify(g.json)); if (!(json.skins ?? []).length && !(json.animations ?? []).length) return glb;
  delete json.skins; delete json.animations; for (const n of json.nodes ?? []) delete n.skin; for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) for (const k of Object.keys(p.attributes ?? {})) if (/^(JOINTS|WEIGHTS)_/.test(k)) delete p.attributes[k];
  return writeGlb(json, g.bin); }

/** Packs a made kit model: o.kind "figure" (characters and creatures) or "thing". Returns the stored file and its crowd LOD. */
export async function packKitModel(glb: Buffer, o: { kind?: "figure" | "thing"; tris?: number; tex?: number; lodTris?: number; lodTex?: number } = {}): Promise<KitPacked> {
  const B = KIT_PACK[o.kind ?? "figure"], tris = o.tris ?? B.tris, tex = o.tex ?? B.tex, lodTris = o.lodTris ?? B.lodTris, lodTex = o.lodTex ?? B.lodTex;
  const S = (await import("../../../scripts/simplify-glb.mjs")) as unknown as { simplify(b: Buffer, max: number, o?: { force?: boolean; compact?: boolean; weldAll?: boolean; maxError?: number }): Promise<Buffer | null>; triangles(b: Buffer): number };
  const g = readGlb(glb), trisBefore = S.triangles(glb), skinned = !!(g && (g.json.skins ?? []).length);
  const same = (why: string): KitPacked => ({ glb, lod: null, before: glb.length, after: glb.length, trisBefore, trisAfter: trisBefore, lodTris: 0, lodBytes: 0, skinned, why });
  if (!g) return same("not a binary glTF"); if ((g.json.extensionsUsed ?? []).some((e: string) => /meshopt|draco/i.test(e))) return same("already compressed");
  let thin = glb; try { const t = trisBefore > tris * 1.05 ? await S.simplify(glb, tris, { force: true, compact: true }) : null; if (t) thin = Buffer.from(t); } catch { /* the full mesh */ }
  const small = await shrinkImages(thin, tex).catch(() => thin), pk = await packGlb(small).catch(() => null), out = pk && pk.packed ? pk.glb : small;
  let lod: Buffer | null = null, lodTrisN = 0; try { const still = unskin(thin), t2 = await S.simplify(still, lodTris, { force: true, compact: true, weldAll: true, maxError: 0.6 }); if (t2) { lodTrisN = S.triangles(Buffer.from(t2)); const s2 = await shrinkImages(Buffer.from(t2), lodTex); const p2 = await packGlb(s2); lod = p2.packed ? p2.glb : s2; } } catch { lod = null; }
  if (out.length >= glb.length && !lod) return same("no smaller");
  return { glb: out.length < glb.length ? out : glb, lod, before: glb.length, after: Math.min(out.length, glb.length), trisBefore, trisAfter: S.triangles(thin), lodTris: lodTrisN, lodBytes: lod ? lod.length : 0, skinned }; }

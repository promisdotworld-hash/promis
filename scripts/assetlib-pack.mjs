/* ASSET-LIB packer (docs/loop/ASSETLIB.md). Reads the raw CC0 downloads in node_modules/_to_delete/asset-src/<source>/, packs only the
   picked items (scripts/assetlib-picks.mjs) into web formats and writes:
     public/assetlib/m/<id>.glb        models: meshopt compressed, WebP textures, thinned to a budget
     public/assetlib/t/<id>_c.webp ... surface textures: colour 1024, normal and roughness 512
     public/assetlib/s/<id>.webp       skies: HDRIs tone-mapped to a 2048x1024 picture
     src/lib/assets/library-catalog.json  the tagged catalogue the matcher and the engine read
   Run on the Mac: node scripts/assetlib-pack.mjs [models|textures|skies|all] [id ...]
   The gltf-transform tools are not a dependency of the app: they live in node_modules/_to_delete/tools (ASSETLIB_TOOLS). */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { MODELS, TEXTURES, SKIES, PACKS } from "./assetlib-picks.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "node_modules/_to_delete/asset-src");
const TOOLS = process.env.ASSETLIB_TOOLS || path.join(ROOT, "node_modules/_to_delete/tools/node_modules");
const OUT = path.join(ROOT, "public/assetlib");
const CAT = path.join(ROOT, "src/lib/assets/library-catalog.json");
const req = createRequire(path.join(TOOLS, "x.js")), appReq = createRequire(path.join(ROOT, "package.json"));
const { NodeIO, getBounds } = req("@gltf-transform/core");
const { ALL_EXTENSIONS } = req("@gltf-transform/extensions");
const F = req("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptSimplifier } = req("meshoptimizer");
const sharp = appReq("sharp");
/* a figure is seen close, a tree in dozens: the same budgets as made models (src/lib/game-models.ts BUDGETS) */
const BUDGET = { character: [16000, 1024], creature: [14000, 1024], building: [16000, 1024], vehicle: [12000, 1024], weapon: [5000, 512], prop: [6000, 512], nature: [5000, 512] };

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend && this.onloadend(); this.onload && this.onload({ target: this }); }); } readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = "data:application/octet-stream;base64," + Buffer.from(r).toString("base64"); this.onloadend && this.onloadend(); this.onload && this.onload({ target: this }); }); } };

const walk = (d, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; };
const files = new Map();
function find(pack, base) {
  if (!files.has(pack)) files.set(pack, walk(path.join(RAW, pack)));
  const all = files.get(pack).filter((p) => !/\/Blends?\//i.test(p) && path.basename(p).replace(/\.[^.]+$/, "") === base);
  for (const ext of [".glb", ".gltf", ".fbx", ".obj"]) { const hit = all.filter((p) => p.toLowerCase().endsWith(ext)).sort((a, b) => a.length - b.length)[0]; if (hit) return hit; }
  return null;
}

async function threeToGlb(file) {
  const THREE = await import("three");
  let obj;
  if (/\.fbx$/i.test(file)) { const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js"); const b = fs.readFileSync(file); obj = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ""); }
  else { const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js"); const { MTLLoader } = await import("three/examples/jsm/loaders/MTLLoader.js"); const l = new OBJLoader(); const mtl = file.replace(/\.obj$/i, ".mtl");
    if (fs.existsSync(mtl)) { const m = new MTLLoader().parse(fs.readFileSync(mtl, "utf8"), ""); for (const k of Object.keys(m.materialsInfo)) { delete m.materialsInfo[k].map_kd; delete m.materialsInfo[k].map_bump; } m.preload(); l.setMaterials(m); }
    obj = l.parse(fs.readFileSync(file, "utf8")); }
  let hadMap = false;
  obj.traverse((o) => { if (!o.isMesh) return; const conv = (m) => { if (!m) return m; if (m.map) hadMap = true; const s = new THREE.MeshStandardMaterial({ name: m.name, color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1), roughness: 0.8, metalness: 0, vertexColors: !!m.vertexColors, transparent: !!m.transparent && m.opacity < 1, opacity: m.opacity ?? 1, side: m.side }); return s; };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); });
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
  const out = await new GLTFExporter().parseAsync(obj, { binary: true, animations: obj.animations || [] });
  return { glb: new Uint8Array(out), hadMap };
}

function tris(doc) { let n = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(), a = p.getAttribute("POSITION"); n += (i ? i.getCount() : a ? a.getCount() : 0) / 3; } return Math.round(n); }

async function packModel(io, row) {
  const [id, pack, base, kind, styles, subject] = row; const src = find(pack, base);
  if (!src) return { id, error: "not found: " + pack + "/" + base };
  let doc, hadMap = false;
  if (/\.glb$/i.test(src)) doc = await io.read(src);
  else if (/\.gltf$/i.test(src)) { /* read by hand: folder names like "MegaKit[Standard]" upset the reader's own path handling */
    const json = JSON.parse(fs.readFileSync(src, "utf8")), resources = {}, dir = path.dirname(src);
    for (const x of [...(json.buffers || []), ...(json.images || [])]) if (x.uri && !/^data:/.test(x.uri)) { const near = path.join(dir, decodeURIComponent(x.uri)), any = fs.existsSync(near) ? near : files.get(pack).find((q) => path.basename(q) === path.basename(decodeURIComponent(x.uri))); if (any) resources[x.uri] = new Uint8Array(fs.readFileSync(any)); else delete x.uri; }
    doc = await io.readJSON({ json, resources }); }
  else { const r = await threeToGlb(src); doc = await io.readBinary(r.glb); hadMap = r.hadMap; }
  if (hadMap) { /* a textured FBX (the cute monsters): its own picture, put back as the colour map */
    const png = files.get(pack).find((p) => new RegExp("/" + base + "_Texture\\.png$", "i").test(p));
    if (png) { const t = doc.createTexture(base).setImage(fs.readFileSync(png)).setMimeType("image/png"); for (const m of doc.getRoot().listMaterials()) { m.setBaseColorTexture(t); m.setBaseColorFactor([1, 1, 1, 1]); } } }
  const [triBudget, tex] = BUDGET[kind] || BUDGET.prop; const before = tris(doc);
  const steps = [F.dedup(), F.prune(), F.weld()];
  if (before > triBudget) steps.push(F.simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(0.05, triBudget / before), error: 0.02 }));
  steps.push(F.prune(), F.textureCompress({ encoder: sharp, targetFormat: "webp", resize: [tex, tex], quality: 82 }), F.meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await doc.transform(...steps);
  doc.getRoot().setExtras({ promisLib: id, license: "CC0-1.0", source: PACKS[pack.split("/")[0]].source }); /* the engine draws a library model in the world's look */
  const root = doc.getRoot(), scene = root.listScenes()[0] || root.getDefaultScene(), b = getBounds(scene);
  const size = [0, 1, 2].map((k) => +(b.max[k] - b.min[k]).toFixed(3));
  const glb = await io.writeBinary(doc); fs.writeFileSync(path.join(OUT, "m", id + ".glb"), glb);
  const anims = root.listAnimations().map((a) => a.getName().replace(/^.*\|/, "")).filter(Boolean);
  const P = PACKS[pack.split("/")[0]];
  return { id, kind: "model", type: kind, source: P.source, pack: pack.split("/")[1], file: path.basename(src), license: P.license, licenseUrl: P.licenseUrl, origin: P.url, styles, subject, url: "/assetlib/m/" + id + ".glb", bytes: glb.length, tris: tris(doc), trisRaw: before, bbox: size, rig: root.listSkins().length > 0, animations: anims.slice(0, 40) };
}

async function packTexture(row) {
  const [id, src, folder, use, styles, subject] = row, dir = path.join(RAW, src === "polyhaven" ? "polyhaven/tex" : "ambientcg", folder), ls = fs.readdirSync(dir);
  const pick = (re) => { const f = ls.find((n) => re.test(n)); return f ? path.join(dir, f) : null; };
  const maps = { c: pick(/(^diff\.jpg$|_Color\.jpg$)/i), n: pick(/(^nor\.jpg$|_NormalGL\.jpg$)/i), r: pick(/(^rough\.jpg$|_Roughness\.jpg$)/i) };
  if (!maps.c) return { id, error: "no colour map in " + folder };
  let bytes = 0; const urls = {};
  for (const [k, f] of Object.entries(maps)) { if (!f) continue; const px = k === "c" ? 1024 : 512, out = path.join(OUT, "t", `${id}_${k}.webp`);
    let s = sharp(f).resize(px, px, { fit: "cover" }); if (k === "r") s = s.greyscale(); await s.webp({ quality: k === "n" ? 88 : 80 }).toFile(out); bytes += fs.statSync(out).size; urls[k] = `/assetlib/t/${id}_${k}.webp`; }
  const P = PACKS[src];
  return { id, kind: "texture", type: use, source: P.source, file: folder, license: P.license, licenseUrl: P.licenseUrl, origin: P.url, styles, subject, maps: urls, bytes };
}

/* Radiance HDR (RLE scanlines) to a tone-mapped sRGB picture */
function readHdr(buf) {
  let p = 0; const line = () => { let s = ""; while (buf[p] !== 10) s += String.fromCharCode(buf[p++]); p++; return s; };
  let l; do { l = line(); } while (l !== ""); const dims = line().split(" "), H = +dims[1], W = +dims[3], data = new Float32Array(W * H * 3), sc = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (buf[p] === 2 && buf[p + 1] === 2 && (buf[p + 2] << 8 | buf[p + 3]) === W) { p += 4; for (let c = 0; c < 4; c++) { let x = 0; while (x < W) { let n = buf[p++]; if (n > 128) { n -= 128; const v = buf[p++]; while (n--) sc[(x++) * 4 + c] = v; } else while (n--) sc[(x++) * 4 + c] = buf[p++]; } } }
    else for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) sc[x * 4 + c] = buf[p++];
    for (let x = 0; x < W; x++) { const e = sc[x * 4 + 3], f = e ? Math.pow(2, e - 136) : 0, o = (y * W + x) * 3; data[o] = sc[x * 4] * f; data[o + 1] = sc[x * 4 + 1] * f; data[o + 2] = sc[x * 4 + 2] * f; }
  }
  return { W, H, data };
}
async function packSky(row) {
  const [id, file, styles, subject] = row, f = path.join(RAW, "polyhaven/hdri", file + ".hdr");
  if (!fs.existsSync(f)) return { id, error: "no hdr " + file };
  const { W, H, data } = readHdr(fs.readFileSync(f)); let sum = 0; for (let i = 0; i < data.length; i++) sum += Math.log(1e-4 + data[i]); const night = /night|dark/.test(subject), key = Math.min(night ? 1.2 : 2.5, Math.max(0.2, (night ? 0.1 : 0.3) / Math.exp(sum / data.length))); /* a night sky stays dark: the scene average alone would lift it to day */
  const px = Buffer.alloc(W * H * 3), aces = (x) => { x *= key; return Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))); };
  for (let i = 0; i < data.length; i++) px[i] = Math.round(255 * Math.pow(aces(data[i]), 1 / 2.2));
  const out = path.join(OUT, "s", id + ".webp"); await sharp(px, { raw: { width: W, height: H, channels: 3 } }).resize(2048, 1024).webp({ quality: 82 }).toFile(out);
  return { id, kind: "sky", type: "sky", source: "Poly Haven", file, license: "CC0-1.0", licenseUrl: PACKS.polyhaven.licenseUrl, origin: PACKS.polyhaven.url, styles, subject, url: "/assetlib/s/" + id + ".webp", bytes: fs.statSync(out).size };
}

const mode = process.argv[2] || "all", only = new Set(process.argv.slice(3));
for (const d of ["m", "t", "s"]) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const cat = fs.existsSync(CAT) ? JSON.parse(fs.readFileSync(CAT, "utf8")) : { version: 1, items: [] };
const byId = new Map(cat.items.map((x) => [x.kind + ":" + x.id, x])), errors = [];
const put = (r) => { if (r.error) { errors.push(r); console.log("MISS", r.id, r.error); } else { byId.set(r.kind + ":" + r.id, r); console.log("ok", r.kind, r.id, r.bytes, r.tris ?? "", r.trisRaw ?? ""); } };
const t0 = Date.now(), until = +process.env.ASSETLIB_SECONDS || 160;
const wanted = (id) => !only.size || only.has(id), late = () => (Date.now() - t0) / 1000 > until;
if (mode === "models" || mode === "all") { await MeshoptEncoder.ready; await MeshoptSimplifier.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  for (const r of MODELS) { if (!wanted(r[0]) || late()) continue; if (process.env.ASSETLIB_SKIP_DONE && byId.has("model:" + r[0]) && fs.existsSync(path.join(OUT, "m", r[0] + ".glb"))) continue; try { put(await packModel(io, r)); } catch (e) { put({ id: r[0], error: String(e && e.message || e).slice(0, 200) }); } } }
if (mode === "textures" || mode === "all") for (const r of TEXTURES) { if (!wanted(r[0]) || late()) continue; try { put(await packTexture(r)); } catch (e) { put({ id: r[0], error: String(e.message).slice(0, 200) }); } }
if (mode === "skies" || mode === "all") for (const r of SKIES) { if (!wanted(r[0]) || late()) continue; try { put(await packSky(r)); } catch (e) { put({ id: r[0], error: String(e.message).slice(0, 200) }); } }
const keep = new Set([...MODELS.map((r) => "model:" + r[0]), ...TEXTURES.map((r) => "texture:" + r[0]), ...SKIES.map((r) => "sky:" + r[0])]);
const items = [...byId.values()].filter((x) => keep.has(x.kind + ":" + x.id)).sort((a, b) => (a.kind + a.id).localeCompare(b.kind + b.id));
const out = { version: 1, note: "CC0 library (docs/loop/ASSETLIB.md). Every item is CC0-1.0 from its official source; packed by scripts/assetlib-pack.mjs.", items };
fs.writeFileSync(CAT, JSON.stringify(out, null, 0).replace(/\},\{/g, "},\n{") + "\n");
console.log("catalogue", items.length, "items,", items.reduce((t, x) => t + x.bytes, 0), "bytes;", errors.length, "missed;", Math.round((Date.now() - t0) / 1000), "s");

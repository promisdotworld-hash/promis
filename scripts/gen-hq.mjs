// Makes showcase models with the finer generator: a picture (given, or drawn by an image model in the style of a reference) is turned
// into a 3D model by Hunyuan3D v3 through fal, then stood up, its textures brought down to game size, thinned to a triangle budget and,
// for a figure, given a skeleton and clips.
//   node scripts/gen-hq.mjs <list.json> [--dry] [--only id,id]
// list.json: [{ id, out: "public/games/x/y.glb", kind: "character" | "vehicle" | "building" | "prop" | "weapon" | "creature",
//               image?: "path/to/ref.png", prompt?: "what to draw", styleRef?: "path/to/style.png", budget?: triangles, rig?: "biped" | "none", tex?: 1024 }]
// engine: "cheap" makes scenery with TRELLIS (about 0.02 USD) instead of Hunyuan3D v3 (about 0.375 USD); picture: true only draws a picture (a texture).
// engine: "tripo" makes the model with Tripo (TRIPO_API_KEY): tripo: { model: "P2-20260801" (1.10 USD, clean topology) | "v3.1-20260211" (0.30 USD), ...any of its
//   parameters (face_limit, texture_quality, geometry_quality, quad, delight) }, turn: 3 (its models face +x), lift: 0.75 (a gamma that brightens its dark
//   colours for the game's light), flat: true (no metal: figures and creatures). Its own preview render is kept beside the raw model. --balance prints the credits left.
// --pictures stops after the pictures, so they can be looked at before a model is paid for.
// Needs FAL_KEY in the environment (never in a file in this repo). Each picture costs about 0.04 USD.
import fs from "node:fs"; import path from "node:path";
import sharp from "sharp";
import { readGlb, writeGlb, rig } from "./rig-figure.mjs";
import { normalize } from "./norm-glb.mjs";
import { simplify, BUDGET } from "./simplify-glb.mjs";

const [, , listFile, ...rest] = process.argv, dry = rest.includes("--dry"), only = (rest[rest.indexOf("--only") + 1] || "").split(",").filter((x) => rest.includes("--only") && x);
const KEY = process.env.FAL_KEY; if (!dry && !KEY) { console.error("missing FAL_KEY"); process.exit(1); }
const TKEY = process.env.TRIPO_API_KEY, TRIPO = "https://openapi.tripo3d.ai/v3", TH = { authorization: `Bearer ${TKEY}` }, picturesOnly = rest.includes("--pictures");
const balance = async () => { const j = await (await fetch(`${TRIPO}/account/balance`, { headers: TH })).json().catch(() => null); return j?.data ? `${j.data.balance} credits (${j.data.frozen} held)` : `no answer (${JSON.stringify(j).slice(0, 120)})`; };
if (rest.includes("--balance")) { if (!TKEY) { console.error("missing TRIPO_API_KEY"); process.exit(1); } console.log("Tripo:", await balance()); process.exit(0); }
/** Tripo: the picture is uploaded, a task is started, and its id is kept until the model is done. Returns the raw model, or null while it is being made. */
async function tripo(a, png, label) {
  if (!TKEY) throw new Error("missing TRIPO_API_KEY"); let j = state[label];
  if (!j) { const fd = new FormData(); fd.append("file", new Blob([fs.readFileSync(png)], { type: "image/png" }), "reference.png"); const up = await (await fetch(`${TRIPO}/files`, { method: "POST", headers: TH, body: fd })).json().catch(() => null), token = up?.data?.file_token; if (!token) throw new Error(`${label}: Tripo did not take the picture ${JSON.stringify(up).slice(0, 200)}`);
    const body = { input: token, model: "P2-20260801", texture: true, pbr: true, ...(a.tripo || {}) }, r = await (await fetch(`${TRIPO}/generation/image-to-model`, { method: "POST", headers: { ...TH, "content-type": "application/json" }, body: JSON.stringify(body) })).json().catch(() => null);
    if (r?.code !== 0 || !r.data?.task_id) throw new Error(`${label}: Tripo did not start ${JSON.stringify(r).slice(0, 300)}`); state[label] = { task: r.data.task_id, model: body.model, at: Date.now() }; keep(); console.log("sent", label, body.model); return null; }
  const t = await (await fetch(`${TRIPO}/tasks/${j.task}`, { headers: TH })).json().catch(() => null), st = t?.data?.status;
  if (st === "success") { const url = t.data.output?.model_url || t.data.output?.pbr_model; if (!url) throw new Error(`${label}: Tripo finished without a model`); const glb = Buffer.from(await (await fetch(url)).arrayBuffer()); /* its links last five minutes */
    if (t.data.output?.rendered_image_url) try { fs.writeFileSync(path.join("node_modules/_to_delete/hq/raw", a.id + ".preview.webp"), Buffer.from(await (await fetch(t.data.output.rendered_image_url)).arrayBuffer())); } catch { /* the preview is a nicety */ }
    spent += (t.data.credits_consumed ?? (String(j.model).startsWith("P") ? 110 : 30)) / 100; fs.writeFileSync(path.join("node_modules/_to_delete/hq/raw", a.id + ".task"), j.task); /* the task's id is kept: Tripo's rigger takes it */ delete state[label]; keep(); return glb; }
  if (["failed", "cancelled", "banned", "expired"].includes(st)) { delete state[label]; keep(); throw new Error(`${label}: Tripo ${st} ${JSON.stringify(t.data).slice(0, 300)}`); }
  console.log("  ", label, st, (t?.data?.progress ?? 0) + "%"); return null;
}
const H = { authorization: `Key ${KEY}`, "content-type": "application/json" }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = JSON.parse(fs.readFileSync(listFile, "utf8")).filter((a) => !only.length || only.includes(a.id));
let spent = 0;

/* Jobs outlive one run: each request id is kept in a state file, so a run only sends what is new and collects what is finished.
   Run the script again until every model is written. */
const STATE = "node_modules/_to_delete/hq/state.json", state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
const keep = () => { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(state, null, 1)); };
/** Returns the finished result, or null while the job is still running. */
async function queue(app, input, label) {
  let j = state[label];
  if (!j) { const r = await fetch(`https://queue.fal.run/${app}`, { method: "POST", headers: H, body: JSON.stringify(input) }); j = await r.json().catch(() => null);
    if (!j?.request_id) throw new Error(`${label}: fal did not take the job (${r.status}) ${JSON.stringify(j).slice(0, 300)}`); state[label] = { status_url: j.status_url, response_url: j.response_url, at: Date.now() }; keep(); j = state[label]; console.log("sent", label); return null; }
  const s = await (await fetch(j.status_url, { headers: H })).json().catch(() => ({}));
  if (s.status === "COMPLETED") { const res = await (await fetch(j.response_url, { headers: H })).json(); delete state[label]; keep(); return res; }
  if (s.status && !["IN_QUEUE", "IN_PROGRESS"].includes(s.status)) { delete state[label]; keep(); throw new Error(`${label}: ${s.status} ${JSON.stringify(s).slice(0, 300)}`); }
  return null;
}
const dataUri = async (file) => `data:image/png;base64,${(await sharp(file).png().toBuffer()).toString("base64")}`;

/** Brings every texture down to at most max pixels a side (jpeg where there is no transparency), rebuilding the binary chunk. */
async function shrinkTextures(buf, max) {
  const { json, bin } = readGlb(buf); if (!json.images?.length) return buf;
  const views = json.bufferViews.map((v) => bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  for (const im of json.images) { if (im.bufferView == null) continue; const src = views[im.bufferView], meta = await sharp(src).metadata();
    const alpha = meta.hasAlpha && (await sharp(src).extractChannel("alpha").stats()).channels[0].min < 250, w = Math.min(max, meta.width || max);
    const out = alpha ? await sharp(src).resize(w, w, { fit: "inside" }).png({ compressionLevel: 9 }).toBuffer() : await sharp(src).resize(w, w, { fit: "inside" }).jpeg({ quality: 88 }).toBuffer();
    views[im.bufferView] = out; im.mimeType = alpha ? "image/png" : "image/jpeg"; }
  const parts = []; let off = 0;
  json.bufferViews.forEach((v, i) => { const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } v.byteOffset = off; v.byteLength = views[i].length; parts.push(views[i]); off += views[i].length; });
  const nb = Buffer.concat(parts); json.buffers = [{ byteLength: nb.length }]; return writeGlb(json, nb);
}

/** Drops the vertices the thinned index lists no longer use and packs what is left: the simplifier keeps every vertex, so without
    this a thinned model is as heavy on disk as the raw one. */
function compact(buf) {
  const { json, bin } = readGlb(buf), N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array, 5122: Int16Array, 5120: Int8Array };
  const read = (ai) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], n = N[a.type], C = T[a.componentType], es = C.BYTES_PER_ELEMENT * n, st = v.byteStride || es, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new C(a.count * n);
    const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength), get = { 5126: (p) => dv.getFloat32(p, true), 5125: (p) => dv.getUint32(p, true), 5123: (p) => dv.getUint16(p, true), 5121: (p) => dv.getUint8(p), 5122: (p) => dv.getInt16(p, true), 5120: (p) => dv.getInt8(p) }[a.componentType];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = get(o + i * st + k * C.BYTES_PER_ELEMENT); return { a, n, arr: out }; };
  const chunks = [], views = [], accs = []; let off = 0;
  const addView = (data, target) => { const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); off += b.length; return views.length - 1; };
  for (const im of json.images || []) if (im.bufferView != null) { const v = json.bufferViews[im.bufferView]; im.bufferView = addView(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); }
  for (const m of json.meshes) for (const p of m.primitives) { if (p.indices == null) continue; const ix = read(p.indices).arr, map = new Map(), order = [];
    for (const i of ix) if (!map.has(i)) { map.set(i, order.length); order.push(i); }
    const ni = order.length < 65536 ? new Uint16Array(ix.length) : new Uint32Array(ix.length); for (let k = 0; k < ix.length; k++) ni[k] = map.get(ix[k]);
    for (const [name, ai] of Object.entries(p.attributes)) { const { a, n, arr } = read(ai), out = new arr.constructor(order.length * n); order.forEach((o, j) => { for (let k = 0; k < n; k++) out[j * n + k] = arr[o * n + k]; });
      const acc = { bufferView: addView(out, 34962), componentType: a.componentType, count: order.length, type: a.type, ...(a.normalized ? { normalized: true } : {}) };
      if (name === "POSITION") { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let j = 0; j < order.length; j++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], out[j * 3 + k]); mx[k] = Math.max(mx[k], out[j * 3 + k]); } acc.min = mn; acc.max = mx; }
      accs.push(acc); p.attributes[name] = accs.length - 1; }
    accs.push({ bufferView: addView(ni, 34963), componentType: ni instanceof Uint16Array ? 5123 : 5125, count: ni.length, type: "SCALAR" }); p.indices = accs.length - 1; }
  json.accessors = accs; json.bufferViews = views; const nb = Buffer.concat(chunks); json.buffers = [{ byteLength: nb.length }]; return writeGlb(json, nb);
}

/** TRELLIS bakes its texture far too dark: move the texture's colours (mean and spread per channel) onto those of the object in the picture it was made from. */
async function matchColours(buf, refPng) {
  const { json, bin } = readGlb(buf); const views = json.bufferViews.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const r = await sharp(refPng).removeAlpha().resize(256, 256).raw().toBuffer(), bg = [r[0], r[1], r[2]], want = [[], [], []];
  for (let i = 0; i < r.length; i += 3) if (Math.abs(r[i] - bg[0]) + Math.abs(r[i + 1] - bg[1]) + Math.abs(r[i + 2] - bg[2]) > 36) for (let k = 0; k < 3; k++) want[k].push(r[i + k]);
  if (want[0].length < 500) return buf; const stat = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return [m, Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / a.length) || 1]; }; const W = want.map(stat);
  const out = [];
  for (const im of json.images || []) { if (im.bufferView == null) continue; const src = views[im.bufferView], { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true }), have = [[], [], []];
    for (let i = 0; i < data.length; i += 3) if (data[i] + data[i + 1] + data[i + 2] > 24) for (let k = 0; k < 3; k++) have[k].push(data[i + k]);
    if (have[0].length < 500) continue; const H = have.map(stat);
    for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) { const g = Math.min(3.5, Math.max(0.6, W[k][1] / H[k][1])); data[i + k] = Math.max(0, Math.min(255, Math.round((data[i + k] - H[k][0]) * g + W[k][0]))); }
    out.push([im, await sharp(data, { raw: info }).jpeg({ quality: 88 }).toBuffer()]); }
  if (!out.length) return buf; const parts = []; let off = 0; const nv = [];
  json.bufferViews.forEach((v, i) => { const hit = out.find(([im]) => im.bufferView === i), b = hit ? hit[1] : views[i], pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } nv.push({ ...v, byteOffset: off, byteLength: b.length }); parts.push(b); off += b.length; if (hit) hit[0].mimeType = "image/jpeg"; });
  json.bufferViews = nv; const all = Buffer.concat(parts); json.buffers = [{ byteLength: all.length }]; return writeGlb(json, all);
}

/** Tripo paints its colours for a bright studio: under the game's sun they read a stop too dark. The colour picture is lifted with a gamma
    (under 1 brightens the middle and leaves black and white where they are). */
async function liftAlbedo(buf, gamma) {
  const { json, bin } = readGlb(buf), ids = new Set(); for (const m of json.materials || []) { const t = m.pbrMetallicRoughness?.baseColorTexture?.index; if (t != null) ids.add(json.textures[t].source); } if (!ids.size) return buf;
  const views = json.bufferViews.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)), lut = Buffer.from(Array.from({ length: 256 }, (_, i) => Math.round(255 * Math.pow(i / 255, gamma))));
  for (const i of ids) { const im = json.images[i]; if (im.bufferView == null) continue; const { data, info } = await sharp(views[im.bufferView]).raw().toBuffer({ resolveWithObject: true }), ch = info.channels; for (let k = 0; k < data.length; k += ch) { data[k] = lut[data[k]]; data[k + 1] = lut[data[k + 1]]; data[k + 2] = lut[data[k + 2]]; }
    views[im.bufferView] = ch === 4 ? await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toBuffer() : await sharp(data, { raw: info }).jpeg({ quality: 90 }).toBuffer(); im.mimeType = ch === 4 ? "image/png" : "image/jpeg"; }
  const parts = []; let off = 0; json.bufferViews.forEach((v, i) => { const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } v.byteOffset = off; v.byteLength = views[i].length; parts.push(views[i]); off += views[i].length; });
  const nb = Buffer.concat(parts); json.buffers = [{ byteLength: nb.length }]; return writeGlb(json, nb);
}

/** Every material painted, never bare metal, and smooth normals where a provider left them out: without them a model draws black. */
function paintedWithNormals(buf) {
  const { json, bin } = readGlb(buf); for (const m of json.materials || []) { m.pbrMetallicRoughness = { ...(m.pbrMetallicRoughness || {}), metallicFactor: 0, roughnessFactor: Math.max(0.6, m.pbrMetallicRoughness?.roughnessFactor ?? 1) }; }
  const extra = []; let off = bin.length; const pad = () => { const p = (4 - (off % 4)) % 4; if (p) { extra.push(Buffer.alloc(p)); off += p; } };
  for (const mesh of json.meshes) for (const p of mesh.primitives) { if (p.attributes.NORMAL != null || p.attributes.POSITION == null) continue;
    const pa = json.accessors[p.attributes.POSITION], pv = json.bufferViews[pa.bufferView], po = (pv.byteOffset || 0) + (pa.byteOffset || 0), ps = pv.byteStride || 12, n = pa.count, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = bin.readFloatLE(po + i * ps + k * 4);
    let idx; if (p.indices != null) { const ia = json.accessors[p.indices], iv = json.bufferViews[ia.bufferView], io = (iv.byteOffset || 0) + (ia.byteOffset || 0), sz = ia.componentType === 5125 ? 4 : ia.componentType === 5123 ? 2 : 1; idx = new Uint32Array(ia.count); for (let i = 0; i < ia.count; i++) idx[i] = sz === 4 ? bin.readUInt32LE(io + i * 4) : sz === 2 ? bin.readUInt16LE(io + i * 2) : bin[io + i]; } else { idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; }
    const nor = new Float32Array(n * 3); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { nor[q] += nx; nor[q + 1] += ny; nor[q + 2] += nz; } }
    for (let i = 0; i < n; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; nor[i * 3] /= l; nor[i * 3 + 1] /= l; nor[i * 3 + 2] /= l; }
    pad(); const nb = Buffer.from(nor.buffer); json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: nb.length, target: 34962 }); extra.push(nb); off += nb.length; json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5126, count: n, type: "VEC3" }); p.attributes.NORMAL = json.accessors.length - 1; }
  const all = Buffer.concat([bin, ...extra]); json.buffers = [{ byteLength: all.length }]; return writeGlb(json, all);
}

for (const a of list) {
  if (fs.existsSync(a.out)) { console.log("have", a.id); continue; }
  const refDir = path.join("node_modules/_to_delete/hq", "refs"), rawDir = path.join("node_modules/_to_delete/hq", "raw"); fs.mkdirSync(refDir, { recursive: true }); fs.mkdirSync(rawDir, { recursive: true });
  const refPng = path.join(refDir, a.id + ".png"), raw = path.join(rawDir, a.id + ".glb");
  if (dry) { console.log(`- ${a.id} (${a.kind}) from ${a.image || "a new picture: " + (a.prompt || "").slice(0, 120)}`); continue; }
  try {
    let img = a.image;
    if (!img && !fs.existsSync(refPng)) { const prompt = a.icon ? `${a.prompt}. A square fantasy game ability icon: one bold readable symbol filling the square, painterly rendering, glowing magic, dark vignette at the edges, no text, no letters, no border.` : a.picture ? `${a.prompt}. Square, no text, no objects, no frame.` : `${a.prompt}. One single object, the whole of it in view, centred, front three-quarter view, plain light grey background, no text, no shadow on the ground, game asset concept render.`;
      const res = a.styleRef ? await queue("fal-ai/nano-banana/edit", { prompt: `${a.styleNote || "In exactly the art style, rendering, proportions and level of detail of the reference image, draw a NEW, different design:"} ${prompt}`, image_urls: [await dataUri(a.styleRef)], num_images: 1, output_format: "png" }, a.id + " picture") : await queue("fal-ai/nano-banana", { prompt, num_images: 1, output_format: "png" }, a.id + " picture");
      if (!res) { console.log("waiting", a.id, "picture"); continue; }
      const url = res?.images?.[0]?.url; if (!url) throw new Error(a.id + ": no picture " + JSON.stringify(res).slice(0, 200)); fs.writeFileSync(refPng, Buffer.from(await (await fetch(url)).arrayBuffer())); spent += 0.04; console.log("drew", a.id); }
    if (!img) img = refPng;
    if (a.picture) { fs.mkdirSync(path.dirname(a.out), { recursive: true }); await (a.out.endsWith(".webp") ? sharp(img).resize(a.size || 1024, a.size || 1024).webp({ quality: 84 }) : sharp(img).resize(a.size || 1024, a.size || 1024).png()).toFile(a.out); console.log("wrote picture", a.out); continue; }
    if ((picturesOnly || (a.look && !a.ok)) && !fs.existsSync(raw)) { console.log("look at", refPng, picturesOnly ? "" : "then set ok: true"); continue; }
    let glb;
    if (fs.existsSync(raw)) glb = fs.readFileSync(raw); else if (a.engine === "tripo") { glb = await tripo(a, img, a.id + " tripo"); if (!glb) { console.log("waiting", a.id, "model"); continue; } fs.writeFileSync(raw, glb); console.log("made", a.id, (glb.length / 1e6).toFixed(1), "MB raw (Tripo)"); } else {
      const cheap = a.engine === "cheap", res = cheap ? await queue("fal-ai/trellis", { image_url: await dataUri(img), texture_size: 1024, mesh_simplify: 0.95 }, a.id + " model") : await queue("fal-ai/hunyuan3d-v3/image-to-3d", { input_image_url: await dataUri(img), enable_pbr: false }, a.id + " model"); if (!res) { console.log("waiting", a.id, "model"); continue; } spent += cheap ? 0.02 : 0.375;
      const url = res?.model_glb?.url || res?.model_urls?.glb?.url || res?.model_mesh?.url; if (!url) throw new Error(a.id + ": no model " + JSON.stringify(res).slice(0, 200));
      glb = Buffer.from(await (await fetch(url)).arrayBuffer()); fs.writeFileSync(raw, glb); console.log("made", a.id, (glb.length / 1e6).toFixed(1), "MB raw"); }
    if (a.rigged) { const rg = raw.replace(/\.glb$/, ".rigged.glb"); if (!fs.existsSync(rg)) { console.log("rig it first: node scripts/tripo-rig.mjs", a.id); continue; } glb = fs.readFileSync(rg); } /* rigged by Tripo: its skeleton is kept as it came, and the game turns the creature to face forward (kit.gait) */
    let g = a.rigged ? glb : normalize(glb, { turn: a.turn || 0 }) || glb; g = await shrinkTextures(g, a.tex || (a.kind === "character" ? 1024 : 1024));
    const budget = a.budget || BUDGET[a.kind] || BUDGET.other; g = (await simplify(g, budget).catch((e) => { console.warn("simplify", e.message); return null; })) || g;
    try { g = compact(g); } catch (e) { console.warn("  could not pack", a.id, e.message); }
    if (a.engine === "cheap" && fs.existsSync(refPng)) { try { g = await matchColours(g, refPng); } catch (e) { console.warn("  could not match colours", a.id, e.message); } }
    if (a.lift) try { g = await liftAlbedo(g, a.lift); } catch (e) { console.warn("  could not lift colours", a.id, e.message); }
    if (a.engine !== "tripo" || a.flat) try { g = paintedWithNormals(g); } catch (e) { console.warn("  could not add normals", a.id, e.message); } /* a Tripo model keeps its own PBR surface: metal stays metal */
    if ((a.kind === "character" || a.kind === "creature") && a.rig !== "none") { try { const r = rig(g, a.rig || "biped", a.rigOpt || {}); g = Buffer.from(r.glb); console.log("  rigged", a.id, a.rigOpt ? JSON.stringify(a.rigOpt) : ""); } catch (e) { console.warn("  could not rig", a.id, e.message); } }
    fs.mkdirSync(path.dirname(a.out), { recursive: true }); fs.writeFileSync(a.out, g); console.log("wrote", a.out, (g.length / 1e6).toFixed(2), "MB");
  } catch (e) { console.error("FAILED", a.id, e.message); }
}
console.log(`done, about ${spent.toFixed(2)} USD spent this run`);

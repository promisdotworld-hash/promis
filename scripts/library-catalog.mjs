// The library catalog: every model of Promis's own (the games' and the world kit's) described so a world can be built from them:
// what kind of thing it is, its look, its size, its weight in triangles and its main colours (so it can be recoloured to a world's palette).
//   node scripts/library-catalog.mjs   (writes src/lib/visual/library-catalog.json)
import fs from "node:fs"; import path from "node:path"; import sharp from "sharp";
import { readGlb } from "./rig-figure.mjs";
const ROOT = process.cwd(), OUT = path.join(ROOT, "src/lib/visual/library-catalog.json");
const SKIP = /\/(chars|heroes|weapons|vehicles|maps)\//; // figures, weapons and vehicles are not scenery
const KIND = [["tree", /^(tree|pine|palm|bloomtree|snowpine)/], ["bush", /^(bush|bramble|thorn|flowers|mushroom|cactus)/], ["rock", /^(rock|boulder|icerock|crystals|moonshard$)/],
  ["cliff", /^(cliff|mesa|island|spire$)/], ["bridge", /^(bridge|dock)/], ["landmark", /^(altar|obelisk|runestone|totem|fountain|well|pillar|stone-arch|ruinarch|clock-gate|moon-shrine|moth-shrine|bell|shrine|grave|launchpad)/],
  ["building", /^(house|cottage|tavern|townhouse|chapel|cabin|shop|general-store|potion-shop|dojo|tower|keep|gatehouse|lighthouse|windmill|treehouse|watchtower|lookout|forge|blacksmith|goblin-hut|casino|bunker|frostkeep|snowfort|vault|tent|digger-camp|stall|market-stall|gate|wall|spire-)/],
  ["prop", /^(barrels|crate|cart|wagon|chest|lantern|fence|sign|signpost|noticeboard|banner|flag|coffin|cauldron|brazier|barrow|rope|cog|dummy|ember|hearth)/],
  ["interior", /^(bed|bookshelf|table|bartable|counter|lockers|shelf|stove|rack|bunks|workbench)/], ["casino", /^(chips|coins|bigdice|dicetable|roulette|slots|cardtable|cardtower|prizewheel)/],
  ["vehicle", /^(kart|hypercar|boat|balloonbarge|broomracer|snailcoach|kettlekart|wagon-hq)/], ["creature", /^(boar|dragon|golem|raptor|tusker|robot|minion|figure|frostine|grimble|kael|kaito|lyra|nyx|oska|raiko|ravik|ren|rime|seraphine|tide|vesper|vor|warden|wanderer)/]];
const LOOK = { kaizen: "anime", "promis3d/world": "storybook", "promis3d/village": "storybook", "promis3d/village-sf": "scifi", shattermoon: "fantasy", spirebreak: "fantasy", casino: "neon", spellshot: "arena", nextlevel: "anime", duel: "arena", emberwake: "cinematic" };
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith(".glb")) files.push(p); } };
walk(path.join(ROOT, "public/games")); walk(path.join(ROOT, "public/promis3d"));
const hsl = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (d < 1e-6) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; return [h, s, l]; };
const group = ([h, s, l]) => (l < 0.12 ? "dark" : l > 0.9 && s < 0.25 ? "light" : s < 0.18 ? "grey" : ["red", "orange", "yellow", "lime", "green", "teal", "cyan", "blue", "indigo", "violet", "magenta", "pink"][Math.floor(((h + 15) % 360) / 30)]);
const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
const out = [];
for (const f of files.sort()) { const rel = path.relative(path.join(ROOT, "public"), f).split(path.sep).join("/"); if (SKIP.test("/" + rel)) continue;
  const name = path.basename(f, ".glb").replace(/-(hq|lite|rigged|split)$/, ""), kind = (KIND.find(([, r]) => r.test(name)) || ["other"])[0]; if (kind === "creature" || kind === "vehicle") continue;
  const dir = path.dirname(rel).replace(/^games\//, ""), look = LOOK[dir] ?? LOOK[dir.split("/")[0]] ?? "stylized";
  let json, bin; try { ({ json, bin } = readGlb(fs.readFileSync(f))); } catch { continue; }
  const view = (i) => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };
  let tris = 0, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const matUse = new Map();
  for (const m of json.meshes || []) for (const p of m.primitives) { const a = json.accessors[p.attributes.POSITION]; const n = p.indices !== undefined ? json.accessors[p.indices].count / 3 : a.count / 3; tris += n; if (a.min && a.max) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a.min[k]); hi[k] = Math.max(hi[k], a.max[k]); } matUse.set(p.material ?? -1, (matUse.get(p.material ?? -1) || 0) + n); }
  /* its colours: read where the surface really is, at each corner's place on its texture (atlases have empty black between the parts),
     times the material's base colour and the corner's own colour, weighed by the share of corners that wear it */
  const acc = (ai) => { const a = json.accessors[ai], v = json.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], cs = { 5126: 4, 5121: 1, 5123: 2 }[a.componentType], st = v.byteStride || n * cs, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) { const q = o + i * st + k * cs; out[i * n + k] = a.componentType === 5126 ? bin.readFloatLE(q) : a.componentType === 5121 ? bin.readUInt8(q) / 255 : bin.readUInt16LE(q) / 65535; } return { out, n }; };
  const texCache = new Map(), tex = async (src) => { if (texCache.has(src)) return texCache.get(src); let t = null; try { const { data, info } = await sharp(view(json.images[src].bufferView)).resize(128, 128, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); t = { data, w: info.width, h: info.height }; } catch {} texCache.set(src, t); return t; };
  const bins = new Map(); const add = (rgb, w) => { const g = group(hsl(rgb)), b = bins.get(g) || { w: 0, s: [0, 0, 0] }; b.w += w; b.s = b.s.map((v, k) => v + rgb[k] * w); bins.set(g, b); };
  for (const m of json.meshes || []) for (const p of m.primitives) { const mat = p.material !== undefined ? json.materials[p.material] : null, pbr = (mat && mat.pbrMetallicRoughness) || {}, fac = pbr.baseColorFactor || [1, 1, 1, 1], ti = pbr.baseColorTexture ? json.textures[pbr.baseColorTexture.index] : null;
    const src = ti ? (ti.source ?? (ti.extensions && ti.extensions.EXT_texture_webp && ti.extensions.EXT_texture_webp.source)) : undefined, t = src !== undefined && json.images[src] && json.images[src].bufferView !== undefined ? await tex(src) : null;
    let uv = null, col = null; try { if (t && p.attributes.TEXCOORD_0 !== undefined) uv = acc(p.attributes.TEXCOORD_0).out; if (p.attributes.COLOR_0 !== undefined) col = acc(p.attributes.COLOR_0); } catch {}
    const count = json.accessors[p.attributes.POSITION].count, step = Math.max(1, Math.floor(count / 4000));
    for (let i = 0; i < count; i += step) { let rgb = [fac[0], fac[1], fac[2]];
      if (t && uv) { const u = uv[i * 2] - Math.floor(uv[i * 2]), v = uv[i * 2 + 1] - Math.floor(uv[i * 2 + 1]), x = Math.min(t.w - 1, Math.floor(u * t.w)), y = Math.min(t.h - 1, Math.floor(v * t.h)), q = (y * t.w + x) * 3; rgb = [rgb[0] * t.data[q] / 255, rgb[1] * t.data[q + 1] / 255, rgb[2] * t.data[q + 2] / 255]; }
      if (col) rgb = [rgb[0] * col.out[i * col.n], rgb[1] * col.out[i * col.n + 1], rgb[2] * col.out[i * col.n + 2]];
      add(rgb, step); } }
  const tot = [...bins.values()].reduce((s, b) => s + b.w, 0) || 1, colors = [...bins.entries()].map(([g, b]) => ({ group: g, share: +(b.w / tot).toFixed(2), hex: hex(b.s.map((v) => v / b.w)) })).filter((c) => c.share >= 0.04).sort((a, b) => b.share - a.share).slice(0, 5);
  out.push({ id: rel.replace(/\.glb$/, ""), url: "/" + rel, name, kind, look, lite: /-lite$/.test(path.basename(f, ".glb")), size: lo.map((v, k) => +(hi[k] - v).toFixed(2)), tris: Math.round(tris), colors }); }
fs.writeFileSync(OUT, JSON.stringify({ version: 1, models: out }, null, 1) + "\n");
const by = {}; for (const m of out) by[m.kind] = (by[m.kind] || 0) + 1; console.log(out.length, "models", JSON.stringify(by));


/* ---------- LOOK-B: crafted surfaces and shapes ----------
   The owner, live on 1 Dec 2026: "dehar kanns valdigt billigt". The stage blocks (the clock tower, the kart track, the fight arenas, the
   shooter levels, the rooms of a house) were flat single colours on plain boxes and cylinders: no grain, no seams, no rivets, no wear, no
   bevels. This file gives every engine-built surface a crafted material and every engine box a bevel:
   - pkCraftMat: a material kind (brass, metal, planks, wood, stone, brick, concrete, asphalt, grass, soil, sand, rock, ice, panel, candy,
     cloth, plaster) drawn in the world's own space by the shader itself (albedo, height for a bump, roughness), so it needs no unwrapping,
     never repeats in a visible grid, runs on across merged meshes and instanced copies, costs no texture memory and no download. A kind is
     one shader program for the whole world (one per kind), so draws and programs stay low. Cel and anime styles (MeshToonMaterial) keep
     their stepped shading and are left alone.
   - pkCraftWorld: after a world is built, the engine's own meshes get the kind their place says (a tag on the mesh or a group above it,
     userData.craft), or one read off a known stage group and the material's own colour. Made models, characters, water, glass, light and
     anything with its own shader are never touched.
   - pkBevelBox: a chamfered box (a cut on every edge and corner, 44 triangles) for the merged box builders, so edges catch the light.
   - pkGearGeo, pkRockGeo, pkFluteGeo: a real gear (teeth with depth and a bevel, one mesh), a lumpy rock (not a dodecahedron), a fluted
     column. Original content only. */
const PKC_KIND = { planks: 0, brass: 1, metal: 2, stone: 3, brick: 4, concrete: 5, asphalt: 6, grass: 7, soil: 8, sand: 9, rock: 10, ice: 11, panel: 12, candy: 13, cloth: 14, plaster: 15, wood: 16 };
/* how strong each kind's bump is (metres of height a full pattern step reads as) and its scale (pattern units per metre) */
const PKC_LOOK = { planks: [0.012, 1], brass: [0.01, 1], metal: [0.01, 1], stone: [0.03, 1], brick: [0.02, 1], concrete: [0.008, 1], asphalt: [0.012, 1], grass: [0.01, 1], soil: [0.015, 1], sand: [0.008, 1], rock: [0.05, 1], ice: [0.006, 1], panel: [0.012, 1], candy: [0.004, 1], cloth: [0.004, 1], plaster: [0.004, 1], wood: [0.006, 1] };
const PKC_GLSL = `
varying vec3 vCrW; varying vec3 vCrN;
uniform float crScale; uniform float crStr; uniform float crBumpS; uniform vec3 crShade;
float crHgt = 0.5; float crRough = 1.0; float crAA = 0.0;
float crH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float crN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f); return mix(mix(crH(i), crH(i + vec2(1., 0.)), u.x), mix(crH(i + vec2(0., 1.)), crH(i + vec2(1., 1.)), u.x), u.y); }
float crF(vec2 p){ return crN(p) * .5 + crN(p * 2.03 + 3.1) * .25 + crN(p * 4.01 + 7.7) * .125 + crN(p * 8.05 + 1.3) * .0625; }
vec2 crCell(vec2 p, out vec2 id){ vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.; id = i;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(crH(i + g), crH(i + g + 17.1)) * .85 + .075; vec2 r = g + o - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d; }
  return vec2(sqrt(d1), sqrt(d2) - sqrt(d1)); }
float crEdge(float x, float w){ return 1. - smoothstep(0., max(w, crAA * 1.2), x) * 1.0; } /* lines never get thinner than a pixel: far seams fade instead of flickering */
/* one kind's look at a point of a surface: the colour multiplier it gives, its height (0 groove, 1 top) and its roughness multiplier */
vec3 crPattern(vec2 uv, vec3 wp, vec3 n){
  vec3 a = vec3(1.); float h = .5, r = 1.;
#if CR_KIND == 0
  float w = .2; float row = floor(uv.y / w), v = fract(uv.y / w); float len = 1.4 + crH(vec2(row, 3.)) * 1.8; float u = (uv.x + crH(vec2(row, 7.)) * len) / len; float ui = floor(u);
  float sv = crEdge(min(v, 1. - v) * w, .006), su = crEdge(min(fract(u), 1. - fract(u)) * len, .008); float seam = max(sv, su);
  float board = crH(vec2(row, ui)), grain = crN(vec2(uv.x * 1.3 + board * 9., uv.y * 38.)), knot = smoothstep(.93, .99, crN(uv * 3.1 + board * 5.));
  a = vec3(.78 + .32 * board) * (.86 + .26 * grain) * (1. - .55 * seam) * (1. - .35 * knot); h = (1. - seam) * (.85 + .15 * grain); r = .85 + .25 * grain;
#elif CR_KIND == 16
  float grain = crN(vec2(uv.x * 1.1, uv.y * 30.)) * .7 + crN(uv * 6.) * .3; a = vec3(.84 + .28 * grain); h = grain; r = .9 + .2 * grain;
#elif CR_KIND == 1 || CR_KIND == 2
  vec2 ps = vec2(1.6, .9); vec2 c = vec2(uv.x / ps.x + mod(floor(uv.y / ps.y), 2.) * .5, uv.y / ps.y), f = fract(c), id = floor(c); vec2 e = min(f, 1. - f) * ps; float seam = crEdge(min(e.x, e.y), .008); /* staggered plates, like a riveted hull */
  float rv = 0.; { vec2 q = e - vec2(.07); float along = (e.x < e.y ? uv.y : uv.x); float k = fract(along / .24); float dd = length(vec2(min(abs(q.x), abs(q.y)), (k - .5) * .24)); rv = (min(e.x, e.y) < .12) ? (1. - smoothstep(.022, .034, dd)) * (1. - smoothstep(.004, .012, crAA)) : 0.; } /* rivets fade out where they would be smaller than a few pixels */
  float plate = crH(id), brush = crN(vec2(uv.x * 2., uv.y * 90.) + id * 3.), wear = crF(uv * 1.7 + id);
  a = vec3(.84 + .2 * plate) * (.9 + .14 * brush) * (1. - .32 * seam);
#if CR_KIND == 1
  a *= mix(vec3(1.), vec3(.62, .78, .64), smoothstep(.55, .8, wear) * .55 + seam * .35); /* patina in the seams and the low spots */
#endif
  a *= 1. + rv * .18; h = (1. - seam) * .8 + rv * .5 + brush * .05; r = .75 + .45 * wear - .2 * rv;
#elif CR_KIND == 3
  vec2 id; vec2 cc = crCell(uv * 1.9, id); float groove = crEdge(cc.y, .09), st = crH(id), wear = crF(uv * 4. + id);
  a = vec3(.8 + .3 * st) * (.86 + .22 * wear) * (1. - .5 * groove); h = (1. - groove) * (.7 + .3 * smoothstep(0., .6, cc.y)) + wear * .1; r = .95 + .1 * wear;
#elif CR_KIND == 4
  float bh = .19, bw = .42; float row = floor(uv.y / bh); float u = uv.x / bw + mod(row, 2.) * .5; vec2 e = vec2(min(fract(u), 1. - fract(u)) * bw, min(fract(uv.y / bh), 1. - fract(uv.y / bh)) * bh);
  float mortar = crEdge(min(e.x, e.y), .018), b = crH(vec2(row, floor(u))), grit = crN(uv * 22.);
  a = mix(vec3(.82 + .3 * b) * (.9 + .18 * grit), vec3(1.25), mortar * .6); h = (1. - mortar) * .9 + grit * .1; r = 1.;
#elif CR_KIND == 5
  float lines = crEdge(min(min(fract(uv.x / 3.), 1. - fract(uv.x / 3.)), min(fract(uv.y / 3.), 1. - fract(uv.y / 3.))) * 3., .012);
  float pores = step(.86, crN(uv * 45.)), stain = crF(uv * .35);
  a = vec3(.92 + .14 * crF(uv * 2.)) * (1. - .22 * smoothstep(.45, .8, stain)) * (1. - .35 * lines) * (1. - .25 * pores); h = (1. - lines) - pores * .3; r = 1. + .1 * stain;
#elif CR_KIND == 6
  vec2 id; vec2 cc = crCell(uv * .45, id); float crack = crEdge(cc.y, .015) * step(.55, crH(id + 3.)); float agg = crN(uv * 60.), crPatch = crF(uv * .25);
  a = vec3(.9 + .2 * agg) * (.85 + .3 * crPatch) * (1. - .55 * crack); h = (1. - crack) * .8 + agg * .2; r = .95 + .1 * agg - .15 * crPatch;
#elif CR_KIND == 7
  float f1 = crF(uv * 1.3), blades = crN(uv * 35.); a = mix(vec3(.82, .92, .78), vec3(1.12, 1.06, .9), f1) * (.85 + .25 * blades); h = blades * .6 + f1 * .4; r = 1.;
#elif CR_KIND == 8
  float f1 = crF(uv * 1.6), pebble = smoothstep(.75, .85, crN(uv * 14.)); a = vec3(.82 + .3 * f1) * (1. + .25 * pebble); h = f1 * .5 + pebble * .5; r = 1.;
#elif CR_KIND == 9
  float rip = sin((uv.x + crF(uv * .4) * 3.) * 9.) * .5 + .5, grit = crN(uv * 50.); a = vec3(.9 + .12 * rip) * (.94 + .1 * grit); h = rip * .7 + grit * .3; r = 1.;
#elif CR_KIND == 10
  float strata = sin((wp.y + crF(uv * .6) * 2.5) * 3.1) * .5 + .5, f1 = crF(uv * 1.4), cr = crEdge(abs(crN(uv * 2.2) - .5), .03);
  a = vec3(.78 + .28 * f1) * (.9 + .18 * strata) * (1. - .35 * cr); h = f1 * .6 + strata * .3 - cr * .3; r = 1.;
#elif CR_KIND == 11
  float f1 = crF(uv * .9); vec2 id; vec2 cc = crCell(uv * .8, id); float crack = crEdge(cc.y, .01); a = vec3(.95 + .1 * f1) * (1. + .25 * crack); h = 1. - crack * .6; r = .35 + .4 * f1;
#elif CR_KIND == 12
  vec2 ps = vec2(1.6, 1.2); vec2 c = uv / ps, f = fract(c), id = floor(c); vec2 e = min(f, 1. - f) * ps; float seam = crEdge(min(e.x, e.y), .014), inset = crEdge(min(e.x, e.y) - .12, .01) * .6;
  float sub = step(.6, crH(id + 5.)), detail = sub * crEdge(abs(f.x - .5) * ps.x - .25, .01) * step(abs(f.y - .5) * ps.y, .12);
  a = vec3(.86 + .2 * crH(id)) * (1. - .5 * seam) * (1. - .2 * inset) * (1. - .25 * detail); h = (1. - seam) - inset * .3 - detail * .25; r = .7 + .3 * crN(uv * 3.);
#elif CR_KIND == 13
  float swirl = crF(uv * .8 + vec2(sin(uv.y * .7), cos(uv.x * .7))), sparkle = step(.985, crH(floor(uv * 80.))); a = vec3(.95 + .12 * swirl) + sparkle * .25; h = swirl; r = .35 + .2 * swirl;
#elif CR_KIND == 14
  float wv = sin(uv.x * 120.) * sin(uv.y * 120.); a = vec3(.92 + .08 * wv) * (.92 + .14 * crF(uv)); h = wv * .5 + .5; r = 1.1;
#else
  float f1 = crF(uv * 1.2); a = vec3(.94 + .1 * f1); h = f1; r = 1.;
#endif
  crHgt = clamp(h, 0., 1.); crRough = r; return mix(vec3(1.), a, crStr); }
vec3 crBumpN(vec3 n, float h, float s){ vec3 p = -vViewPosition; vec3 dpx = dFdx(p), dpy = dFdy(p); s /= 1. + crAA * 40.; float hx = dFdx(h) * s, hy = dFdy(h) * s; vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); float gl = length(g), lim = abs(det) * .7; if (gl > lim) g *= lim / gl; return normalize(abs(det) * n - g); } /* the tilt is capped: a seam never turns a face black */
`;
const pkcCache = new Map(); let pkcMade = 0;
/** A crafted copy of a standard material: the kind drawn by the shader in world space. Cached per source material and kind. */
function pkCraftMat(src, kind, o = {}) {
  if (!src || !(src.isMeshStandardMaterial || src.isMeshPhysicalMaterial || src.isMeshToonMaterial) || src.userData.pkCraft || src.transparent || src.userData.pkSurface || Object.prototype.hasOwnProperty.call(src, "onBeforeCompile")) return src; /* a material with its own shader (the land, water, the patina pass) keeps it */
  const K = PKC_KIND[kind]; if (K == null) return src;
  const key = src.uuid + ":" + kind; if (pkcCache.has(key)) return pkcCache.get(key);
  const toon = !!src.isMeshToonMaterial; /* a cel world: the pattern's lines in flat steps, no grain and no bump */
  const m = src.clone(), L = PKC_LOOK[kind] || [0.01, 1]; m.userData = Object.assign({}, src.userData, { pkCraft: kind });
  const D = pkcDetail(o.bp), U = { crScale: { value: (o.scale || 1) * L[1] }, crStr: { value: (o.strength ?? 1) * D * (toon ? 0.6 : 1) }, crBumpS: { value: (o.bump ?? 1) * L[0] * 60 * D }, crShade: { value: new THREE.Color(pkcShade(o.bp)) } };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.defines = Object.assign(sh.defines || {}, { CR_KIND: K });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCrW; varying vec3 vCrN;").replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 crw = vec4(transformed, 1.0); vec3 crn = objectNormal;\n#ifdef USE_INSTANCING\ncrw = instanceMatrix * crw; crn = mat3(instanceMatrix) * crn;\n#endif\nvCrW = (modelMatrix * crw).xyz; vCrN = normalize(mat3(modelMatrix) * crn); }");
    sh.fragmentShader = sh.fragmentShader.replace("#include <clipping_planes_pars_fragment>", "#include <clipping_planes_pars_fragment>\n" + PKC_GLSL) /* after every declaration the shader makes (a cel shader declares its view position late) */
      .replace("#include <color_fragment>", "#include <color_fragment>\n{ vec3 cn = normalize(vCrN), an = abs(cn); vec3 wp = vCrW * crScale; vec2 cuv = an.y > max(an.x, an.z) ? wp.xz : (an.x > an.z ? wp.zy : wp.xy); crAA = length(fwidth(cuv)); " + (toon ? "diffuseColor.rgb *= floor(crPattern(cuv, wp, cn) * 4.0 + 0.5) / 4.0;" : "diffuseColor.rgb *= crPattern(cuv, wp, cn);") + " diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * crShade * 1.7, (1.0 - crHgt) * 0.32 * crStr); }")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * mix(1.0, crRough, crStr), 0.04, 1.0);")
      .replace("#include <normal_fragment_maps>", toon ? "#include <normal_fragment_maps>" : "#include <normal_fragment_maps>\nnormal = crBumpN(normal, crHgt, crBumpS * crStr);"); };
  m.customProgramCacheKey = () => "pkCraft:" + K + (toon ? ":toon" : ""); m.needsUpdate = true; pkcCache.set(key, m); /* the cache key holds the material, not the world: a new world makes new materials */ pkcMade++; return m; }

/* LOOK-B with LOOK-C: the world's art bible (bp.art) names its surfaces from a fixed list of 35 materials and its palette by role, and the
   critic may raise bp.quality.detail. The bible's words map to the shader kinds here; the palette's shadow tints the grooves; detail scales
   how strongly a pattern and its bump read, and how densely the blocks dress their places (pkcDensity). */
const PKC_ART = { grass: "grass", moss: "grass", sand: "sand", dune: "sand", snow: "plaster", ice: "ice", rock: "rock", cobble: "stone", flagstone: "stone", planks: "planks", brass: "brass", copper: "brass", iron: "metal", steel: "metal", panel: "panel", glass: "panel", neon: "panel", marble: "stone", plaster: "plaster", brick: "brick", thatch: "planks", tile: "brick", candy: "candy", frosting: "candy", crystal: "ice", lava: "rock", basalt: "rock", mud: "soil", clay: "soil", bone: "plaster", obsidian: "rock", asphalt: "asphalt", concrete: "concrete", carpet: "cloth", cloth: "cloth" };
const pkcArtBp = (bp) => bp || globalThis.__pkArtBp || null;
function pkcArtKind(bp, role) { const a = pkcArtBp(bp), m = a && a.art && a.art.materials; return m && m[role] ? PKC_ART[m[role]] || null : null; }
function pkcDetail(bp) { const q = pkcArtBp(bp), d = q && q.quality && q.quality.detail; return d === "high" ? 1.3 : d === "low" ? 0.7 : 1; }
function pkcDensity(bp) { const q = pkcArtBp(bp), d = q && q.quality && q.quality.detail, a = q && q.art && q.art.density; return (d === "high" ? 1.5 : d === "low" ? 0.6 : 1) * (a === "dense" ? 1.3 : a === "sparse" ? 0.7 : 1); }
function pkcShade(bp) { const a = pkcArtBp(bp), p = a && a.art && a.art.palette; const s = Array.isArray(p) && p.find((c) => c && c.role === "shadow"); return (s && s.hex) || "#3a3430"; }
/* what a mesh is made of when nothing tagged it: read off the stage group it stands in and its colour */
const PKC_GROUP = { "hollow-tower": "auto", "tower-wall": "auto", "tower-roof": "metal", "tower-deck": "planks", "track-stage": "auto", "pk-arena-set": "auto", "placed-rooms": "auto", "rooms": "auto", "fps-cover": "room", "fps-ammo": "metal", sights: "auto", harbour: "auto", boardwalks: "planks", decks: "auto", terraces: "stone", "cave-roof": "rock", "planet-spires": "rock", "planet-ground": "auto", "sea-rocks": "rock", lift: "metal", "lift-shaft": "metal", "stair-step": "auto", furn: "auto", arena: "auto" };
const PKC_TRACK = { lollipop: "candy", gumdrop: "candy", cane: "candy", candy: "candy", donut: "candy", palm: "wood", tree: "wood", rock: "rock", mesa: "rock", lavarock: "rock", boulder: "rock", tower: "panel", crystal: "ice", dune: "sand", pine: "wood", cactus: "grass", snowman: "plaster", hill: "grass" };
const PKC_SKIP = /^(sky|planet-sky|crown|leaves|canopy|plants|kelp|life|holo|ki-aura|light-shaft|glow|pk-arena-clouds|fps-mark|fps-foe|track-neon|water|sea-dome|core|tower-lamps)/;
function pkcByColour(mat, q, bp) { const c = mat.color; if (!c) return null; if (mat.map) return mat.map.isCanvasTexture && /wall|room/i.test(q && q.parent && q.parent.name || "") ? pkcRoomKind(bp) : "plaster"; /* a painted canvas keeps its picture and gets a fine grain over it */ const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl); const h = hsl.h * 360, s = hsl.s, l = hsl.l, metal = mat.metalness || 0;
  if (metal >= 0.45) return h > 25 && h < 65 && s > 0.3 ? "brass" : "metal";
  if (s > 0.25 && h >= 15 && h <= 45 && l < 0.55) return "wood";
  if (s > 0.5 && l > 0.45) return "candy";
  if (s < 0.18) return l < 0.22 ? "asphalt" : l < 0.7 ? "stone" : "plaster";
  if (h >= 70 && h <= 160 && s > 0.2) return "grass";
  if (h >= 20 && h <= 55 && s <= 0.45 && l >= 0.45) return "sand";
  return "stone"; }
function pkcKindOf(q, bp) { for (let p = q; p; p = p.parent) { const u = p.userData || {}; if (u.craft) return u.craft === "none" ? null : u.craft; if (u.made || u.ref || u.actor || u.hero || u.foe || u.figure || u.kart || u.npc) return null; if (p.name && PKC_SKIP.test(p.name)) return null;
    if (p.name && /^track-/.test(p.name) && p.name !== "track-stage") { const t = p.name.slice(6); return PKC_TRACK[t] || "auto"; } /* the circuit's scenery by what it is */
    if (p.name) { const nm = String(p.name), k = PKC_GROUP[nm] || PKC_GROUP[nm.split("-")[0]] || PKC_GROUP[nm.replace(/-[^-]*$/, "")]; if (k) return k === "room" ? pkcRoomKind(bp) : k; } }
  return undefined; }
function pkcArtRole(k, bp) { if (k === "brass" || k === "metal") return pkcArtKind(bp, "metal"); if (k === "stone" || k === "plaster" || k === "concrete" || k === "brick" || k === "panel") return pkcArtKind(bp, "wall"); if (k === "grass" || k === "sand" || k === "soil") return pkcArtKind(bp, "ground"); if (k === "asphalt") return pkcArtKind(bp, "path"); return null; }
function pkcRoomKind(bp) { const k = String((bp && bp.interior && bp.interior.kind) || (bp && bp.stage && bp.stage.placed && bp.stage.placed.kind) || ""); return /station|lab|datahall|ship|space/.test(k) ? "panel" : /castle|dungeon|temple/.test(k) ? "stone" : /house|home|hotel|shop|school|museum|office|hospital/.test(k) ? "plaster" : "concrete"; }
/** Every engine-built surface of a world gets its crafted kind. Returns what it did. Never throws. */
function pkCraftWorld(scene, bp, o = {}) { const out = { meshes: 0, kinds: {}, skipped: 0 }; if (!scene || typeof THREE === "undefined") return out;
  if (globalThis.__pkQ === "low" && !o.force) return out; /* the low setting keeps the plain shaders */
  try { scene.traverse((q) => { if (!q.isMesh || q.isSkinnedMesh) return; const mats = Array.isArray(q.material) ? q.material : [q.material]; let kind = pkcKindOf(q, bp);
      if (kind === null) { out.skipped++; return; }
      const next = mats.map((m) => { if (!m || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshToonMaterial) || m.transparent || m.userData.pkCraft) return m; const ck = m.userData && m.userData.craftKind; if (ck === "none") return m; if (!ck && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) > 0.15) return m; /* a glowing thing (a reactor, a screen, a lamp) keeps its glow */ let k = ck || (kind === "auto" ? pkcByColour(m, q, bp) : kind === undefined ? (o.all ? pkcByColour(m, q, bp) : null) : kind); if (k && !ck && (kind === "auto" || kind === undefined)) k = pkcArtRole(k, bp) || k; /* the art bible decides what a wall, a floor or a metal part is made of */ if (!k) return m; const c = pkCraftMat(m, k, Object.assign({ bp }, o)); if (c !== m) { out.kinds[k] = (out.kinds[k] || 0) + 1; } return c; });
      if (next.some((m, i) => m !== mats[i])) { q.material = Array.isArray(q.material) ? next : next[0]; out.meshes++; } }); } catch (e) { out.error = String(e && e.message); }
  out.programs = new Set(Object.keys(out.kinds)).size; return out; }

/** The corners of a chamfered box, as triangles in its own frame (half sizes hx, hy, hz, cut b): 6 faces, 12 edge strips, 8 corners. Cached. */
const pkcBevelCache = new Map();
function pkBevelTris(hx, hy, hz, b) { const key = [hx, hy, hz, b].map((v) => v.toFixed(3)).join(); if (pkcBevelCache.has(key)) return pkcBevelCache.get(key);
  const T = [], X = hx - b, Y = hy - b, Z = hz - b, quad = (a, c, d, e) => { T.push(a, c, d, a, d, e); };
  for (const s of [-1, 1]) { quad([s * hx, -Y, -Z], [s * hx, Y, -Z], [s * hx, Y, Z], [s * hx, -Y, Z]); quad([-X, s * hy, -Z], [X, s * hy, -Z], [X, s * hy, Z], [-X, s * hy, Z]); quad([-X, -Y, s * hz], [X, -Y, s * hz], [X, Y, s * hz], [-X, Y, s * hz]); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) { quad([s * hx, t * Y, -Z], [s * X, t * hy, -Z], [s * X, t * hy, Z], [s * hx, t * Y, Z]); quad([s * hx, -Y, t * Z], [s * X, -Y, t * hz], [s * X, Y, t * hz], [s * hx, Y, t * Z]); quad([-X, s * hy, t * Z], [-X, s * Y, t * hz], [X, s * Y, t * hz], [X, s * hy, t * Z]); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) T.push([sx * hx, sy * Y, sz * Z], [sx * X, sy * hy, sz * Z], [sx * X, sy * Y, sz * hz]);
  /* every triangle faces out (the box is convex and centred: its normal and its middle point the same way) */
  for (let i = 0; i < T.length; i += 3) { const a = T[i], c = T[i + 1], d = T[i + 2], u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = [a[0] + c[0] + d[0], a[1] + c[1] + d[1], a[2] + c[2] + d[2]]; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { T[i + 1] = d; T[i + 2] = c; } }
  pkcBevelCache.set(key, T); return T; }
/** How much an engine box of these sizes is cut on its edges (none for thin rails and slats, where a cut is never seen). */
function pkBevelOf(sx, sy, sz) { const m = Math.min(sx, sy, sz); return m < 0.14 ? 0 : Math.min(0.07, m * 0.14); }
/** A chamfered box geometry (indexed by nothing, flat normals), for single meshes. */
function pkBevelBox(sx, sy, sz, b) { const bb = b == null ? pkBevelOf(sx, sy, sz) : b; if (!(bb > 0)) return new THREE.BoxGeometry(sx, sy, sz); const T = pkBevelTris(sx / 2, sy / 2, sz / 2, bb), pos = [], uv = [];
  /* uvs as a plain box has them (0 to 1 across each face, by the face a triangle mostly looks along), so a painted wall keeps its picture */
  for (let i = 0; i < T.length; i += 3) { const a = T[i], c = T[i + 1], d = T[i + 2], n = [(c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1]), (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]), (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0])], an = n.map(Math.abs);
    for (const p of [a, c, d]) { pos.push(p[0], p[1], p[2]); if (an[1] >= an[0] && an[1] >= an[2]) uv.push(p[0] / sx + 0.5, p[2] / sz + 0.5); else if (an[0] >= an[2]) uv.push(p[2] / sz + 0.5, p[1] / sy + 0.5); else uv.push(p[0] / sx + 0.5, p[1] / sy + 0.5); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; }

/** A gear: a disc with teeth that have depth and a cut edge, a hub and spokes cut through, all one geometry (it was a disc and thirty separate tooth boxes). */
function pkGearGeo(r, thick, o = {}) { const n = o.teeth || Math.max(10, Math.round(r * 4)), td = o.tooth || Math.max(0.28, r * 0.13), s = new THREE.Shape(), steps = n * 4;
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI * 2, ph = i % 4, rr = ph === 1 || ph === 2 ? r + td : r; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i === 0) s.moveTo(x, y); else s.lineTo(x, y); }
  if (r > 1.2 && o.spokes !== false) { const k = o.windows || 5, ri = r * 0.3, ro = r * 0.72; for (let i = 0; i < k; i++) { const a0 = (i / k) * Math.PI * 2 + 0.18, a1 = ((i + 1) / k) * Math.PI * 2 - 0.18, hole = new THREE.Path(); hole.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri); for (let j = 0; j <= 8; j++) { const a = a0 + ((a1 - a0) * j) / 8; hole.lineTo(Math.cos(a) * ro, Math.sin(a) * ro); } for (let j = 8; j >= 0; j--) { const a = a0 + ((a1 - a0) * j) / 8; hole.lineTo(Math.cos(a) * ri, Math.sin(a) * ri); } s.holes.push(hole); } }
  const bev = Math.min(0.08, thick * 0.18), g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.05, thick - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, -thick / 2 + bev, 0); g.computeVertexNormals(); return g; }
/** A rock: an icosahedron pushed out by noise, so it reads as stone and not as a dodecahedron. */
function pkRockGeo(r, seed) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; let s = ((seed || 1) * 9301 + 49297) % 233280; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; const k = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.22 * Math.sin(x * 2.1 / r + k[0]) * Math.cos(z * 1.7 / r + k[1]) + 0.12 * Math.sin(y * 3.3 / r + k[2]); p.setXYZ(i, x * n, y * n * 0.82, z * n); }
  const g2 = g.index ? g.toNonIndexed() : g; if (g2 !== g) g.dispose(); g2.computeVertexNormals(); return g2; } /* LOOK-F: an icosahedron is already non-indexed (three warned on every rock) */
/** A fluted column shaft (flutes cut along it) with more sides than a plain cylinder. */
function pkFluteGeo(r, h, flutes) { const n = flutes || 16, g = new THREE.CylinderGeometry(r, r * 1.06, h, n * 2, 1, false), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z); if (rr < 1e-4) continue; const k = 1 - 0.06 * Math.max(0, Math.cos(a * n)); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g; }
try { globalThis.__pkThree = THREE; } catch (e) {}
try { Object.assign(globalThis, { pkcDensity, pkcDetail, pkcArtKind, pkCraftMat, pkCraftWorld, pkBevelBox, pkBevelTris, pkBevelOf, pkGearGeo, pkRockGeo, pkFluteGeo }); Object.assign((globalThis.__pkTest ||= {}), { craftCount: () => pkcMade }); } catch (e) {}
/** LOOK-B: the still meshes of a group that share one material become one mesh (positions, normals and uvs carried over), so a level of
    fifty rooms is a few draws and not fifteen hundred. Meshes in keep (the solid walls the physics reads), meshes with children, instanced,
    skinned or animated meshes, and anything tagged userData.noMerge stay as they were. Returns how many meshes it folded. */
function pkMergeStatic(group, keep, accept) { if (!group || typeof THREE === "undefined") return 0; const K = keep instanceof Set ? keep : new Set(keep || []), by = new Map();
  group.updateMatrix(); for (const q of group.children) { if (!q.isMesh || q.isInstancedMesh || q.isSkinnedMesh || K.has(q) || q.children.length || (q.userData && (q.userData.noMerge || q.userData.spin)) || Array.isArray(q.material) || !q.visible || q.material.transparent) continue; const g = q.geometry; if (!g || !g.attributes.position || (accept && !accept(q))) continue; const M = q.material, key = [M.type, M.color ? M.color.getHexString() : "", M.emissive ? M.emissive.getHexString() + M.emissiveIntensity : "", M.roughness, M.metalness, M.map ? M.map.uuid : "", M.vertexColors ? 1 : 0, M.side, M.flatShading ? 1 : 0, (M.userData && M.userData.craftKind) || "", g.attributes.uv ? 1 : 0, q.castShadow ? 1 : 0].join(":"); /* materials made one per room that look the same fold together */ (by.get(key) || by.set(key, []).get(key)).push(q); }
  let folded = 0; for (const [, list] of by) { if (list.length < 2) continue; const pos = [], nor = [], uv = [], hasUv = !!list[0].geometry.attributes.uv, V = new THREE.Vector3(), N = new THREE.Vector3(), NM = new THREE.Matrix3();
    for (const q of list) { q.updateMatrix(); const g0 = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry; if (!g0.attributes.normal) g0.computeVertexNormals(); const P = g0.attributes.position, Nn = g0.attributes.normal, U = g0.attributes.uv; NM.getNormalMatrix(q.matrix);
      for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).applyMatrix4(q.matrix); pos.push(V.x, V.y, V.z); N.fromBufferAttribute(Nn, i).applyMatrix3(NM).normalize(); nor.push(N.x, N.y, N.z); if (hasUv) uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
      if (g0 !== q.geometry) g0.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); if (hasUv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list.some((q) => q.receiveShadow); m.userData.noSolid = true; m.userData.merged = list.length; m.name = "merged"; group.add(m);
    for (const q of list) { group.remove(q); folded++; } }
  return folded; }
try { globalThis.pkMergeStatic = pkMergeStatic; } catch (e) {}

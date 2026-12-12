/* ---------- ASSET-LIB: the CC0 library in the running world (docs/loop/ASSETLIB.md) ----------
   A library model ("cc0:<id>", served from /assetlib/m/<id>.glb, or a game's own model that the server took from the library: its file
   carries extras.promisLib) is drawn in the world's look, so one cat can be a cel-shaded anime cat, a flat bold meme cat, a gritty real
   one or a neon one. The look comes from the blueprint (bp.assetLib.look, written by src/lib/assets/library.ts worldChoice):
     toon   anime, manga, cartoon: a three-step toon ramp and an inked outline (an inverted hull)
     flat   low-poly, voxel, retro: flat facets, no shine
     meme   meme games: flat, bold, saturated colour and a thick outline
     gritty realistic, gothic: rougher, a little darker and less saturated
     neon   cyberpunk: dark metal bodies, the bright colours glow
     keep   the model as it was made
   Made models are left as they were made unless the blueprint asks (bp.assetLib.made). A realistic world may also wear a library sky
   (a tone-mapped HDRI on the sky dome) and a ground texture on the land (bp.assetLib.sky, bp.assetLib.ground). */
const PK_ASSETLIB_HOST = "https://promis.world";
const pkLibUrl = (p) => (/^https?:\/\//.test(p) ? p : ((typeof globalThis.__PROMIS_ASSETLIB === "string" ? globalThis.__PROMIS_ASSETLIB : PK_ASSETLIB_HOST) + p));
/** "cc0:<id>" to the library file; anything else is returned as it was */
function pkLibRef(x) { const m = /^cc0:([a-z0-9][a-z0-9-]{0,47})$/.exec(String(x || "").trim()); return m ? pkLibUrl("/assetlib/m/" + m[1] + ".glb") : x; }
const PK_LOOKS = ["toon", "flat", "meme", "gritty", "neon", "keep"];
/** The look in force (set from the blueprint when a world is built) */
function pkLibLookNow() { const L = globalThis.__pkLibLook; return L && PK_LOOKS.includes(L.look) ? L : { look: "keep", made: false }; }
let pkToonRamp = null;
const pkRamp = () => { if (pkToonRamp) return pkToonRamp; const d = new Uint8Array([70, 70, 70, 255, 160, 160, 160, 255, 255, 255, 255, 255]); pkToonRamp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); pkToonRamp.minFilter = pkToonRamp.magFilter = THREE.NearestFilter; pkToonRamp.needsUpdate = true; return pkToonRamp; };
const pkLookCache = new Map();
/** One material in a look. Cached by source material and look, so a crowd of the same model shares its materials. */
function pkLookMaterial(m, look) {
  if (!m || look === "keep") return m; const key = m.uuid + ":" + look; if (pkLookCache.has(key)) return pkLookCache.get(key);
  const col = m.color ? m.color.clone() : new THREE.Color(1, 1, 1), vc = !!m.vertexColors, base = { map: m.map || null, color: col, vertexColors: vc, transparent: !!m.transparent, opacity: m.opacity ?? 1, side: m.side, alphaTest: m.alphaTest || 0 };
  let out;
  if (look === "toon" || look === "meme") { if (look === "meme") { const h = {}; col.getHSL(h); col.setHSL(h.h, Math.min(1, h.s * 1.35 + 0.08), Math.min(0.72, Math.max(0.3, h.l))); } out = new THREE.MeshToonMaterial({ ...base, gradientMap: pkRamp() }); }
  else if (look === "flat") out = new THREE.MeshLambertMaterial({ ...base, flatShading: true });
  else if (look === "gritty") { const h = {}; col.getHSL(h); col.setHSL(h.h, h.s * 0.78, h.l * 0.9); out = new THREE.MeshStandardMaterial({ ...base, roughness: Math.max(0.75, m.roughness ?? 0.8), metalness: Math.min(0.2, m.metalness ?? 0), normalMap: m.normalMap || null, roughnessMap: m.roughnessMap || null }); }
  else if (look === "neon") { const h = {}; col.getHSL(h); const bright = h.s > 0.35 && h.l > 0.35; out = new THREE.MeshStandardMaterial({ ...base, color: bright ? col : col.clone().multiplyScalar(0.45), roughness: bright ? 0.4 : 0.32, metalness: bright ? 0.1 : 0.75, emissive: bright ? col.clone() : new THREE.Color(0, 0, 0), emissiveMap: bright ? m.map || null : null, emissiveIntensity: bright ? 1.6 : 0 }); }
  else out = m;
  out.name = (m.name || "") + "~" + look; pkLookCache.set(key, out); return out;
}
/** An inked outline: the mesh again, a little larger, its back faces in ink. Skinned meshes get none (they would not follow the bones). */
const pkInk = new Map();
function pkOutline(mesh, width, ink) {
  if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.userData.pkInk || mesh.userData.pkInked || !mesh.geometry || !mesh.geometry.attributes.normal) return;
  const k = ink + ":" + width; let mat = pkInk.get(k);
  if (!mat) { mat = new THREE.MeshBasicMaterial({ color: ink, side: THREE.BackSide }); mat.onBeforeCompile = (s) => { s.uniforms.pkW = { value: width }; s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normalize(normal) * pkW;").replace("void main() {", "uniform float pkW;\nvoid main() {"); }; mat.customProgramCacheKey = () => "pkink" + width; pkInk.set(k, mat); }
  const o = new THREE.Mesh(mesh.geometry, mat); o.userData.pkInk = true; o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; mesh.add(o); mesh.userData.pkInked = true;
}
/** Puts a model (a group from kit.model) in a look. Returns the model. */
function pkLibLook(root, look) {
  if (!root || !look || look === "keep" || root.userData.pkLook === look) return root; root.userData.pkLook = look; root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), h = Math.max(0.05, size.y, size.x, size.z), meshes = [];
  root.traverse((q) => { if (q.isMesh && !q.userData.pkInk) meshes.push(q); });
  for (const q of meshes) { q.material = Array.isArray(q.material) ? q.material.map((m) => pkLookMaterial(m, look)) : pkLookMaterial(q.material, look);
    if (look === "toon" || look === "meme") { const s = new THREE.Vector3(); q.getWorldScale(s); const sc = Math.max(1e-4, (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3); pkOutline(q, (h * (look === "meme" ? 0.022 : 0.012)) / sc, look === "meme" ? "#000000" : "#1b1522"); } }
  return root;
}
/** Whether a loaded file came from the library (the packer writes extras.promisLib) */
const pkIsLib = (gltf, url) => !!((gltf && gltf.userData && gltf.userData.promisLib) || /\/assetlib\/m\//.test(String(url || "")));
/** The look a loaded model should wear now: library models always, made models only when the blueprint asks */
function pkLibLookFor(gltf, url) { const L = pkLibLookNow(); if (L.look === "keep") return null; return pkIsLib(gltf, url) || L.made ? L.look : null; }

/** A world's library choices from its blueprint: the look, and for a realistic world a sky picture and a ground texture */
function pkLibWorld(w, bp) {
  const A = bp && bp.assetLib; try { globalThis.__pkLibLook = A && PK_LOOKS.includes(A.look) ? { look: A.look, made: A.made === true } : { look: "keep", made: false }; } catch (e) {}
  if (!A || !w || !w.scene || typeof THREE === "undefined") return null; const scene = w.scene, loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous"); const done = {};
  if (typeof A.sky === "string" && /^\/assetlib\/s\/[a-z0-9-]+\.webp$/.test(A.sky)) loader.load(pkLibUrl(A.sky), (t) => { t.colorSpace = THREE.SRGBColorSpace; let dome = null;
    scene.traverse((q) => { if (!dome && q.isMesh && q.renderOrder === -20 && q.material && q.material.side === THREE.BackSide && q.geometry && q.geometry.parameters && q.geometry.parameters.radius >= 200) dome = q; });
    if (dome) { dome.material = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }); done.sky = true; } }, undefined, () => {});
  if (A.ground && typeof A.ground.c === "string" && /^\/assetlib\/t\/[a-z0-9-]+_c\.webp$/.test(A.ground.c)) { const tile = (u, srgb) => { const t = loader.load(pkLibUrl(u)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const c = tile(A.ground.c, true), n = A.ground.n ? tile(A.ground.n) : null, seen = new Set();
    scene.traverse((q) => { if (!q.isMesh || !q.userData.terrain || !q.material || Array.isArray(q.material) || seen.has(q.material)) return; const m = q.material; seen.add(m);
      if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) || m.map) return; /* the land's colours stay; the texture adds the grain of the surface (world-space tiling, about 6 m) */
      m.map = c; if (n && "normalMap" in m && !m.normalMap) { m.normalMap = n; m.normalScale = new THREE.Vector2(0.6, 0.6); }
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { if (typeof prev === "function") prev.call(m, s, r); s.vertexShader = s.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (modelMatrix * vec4(position, 1.0)).xz / 6.0;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv = (modelMatrix * vec4(position, 1.0)).xz / 6.0;\n#endif"); }; m.customProgramCacheKey = () => "pklibground" + (typeof prevKey === "function" ? prevKey.call(m) : ""); m.needsUpdate = true; done.ground = true; }); }
  return done;
}

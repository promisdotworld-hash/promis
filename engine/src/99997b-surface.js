
/* ---------- SURFACE: real surfaces on every built space (docs/loop/SURFACE.md) ----------
   The owner, 2 Dec 2026: the ground, the walls and everything must be good quality. Live, a neon city's streets were flat purple and a
   factory's walls flat panels. The server picks a PBR surface from the CC0 library for each part of the built space from the design's own
   words (src/lib/assets/surfaces.ts writes bp.surfaces: ground, street, floor, wall, facade, roof, wet). This file draws them:
   - pkSurfaceWorld: the colour, normal and roughness maps laid in world space (the ground from above, a wall or a facade along its own
     face), so nothing needs unwrapping and the grain runs on across merged meshes; the place's own colours stay (the map adds the grain,
     its gain keeps the brightness); rain makes puddles (glassy, darker spots) and a wet sheen. A picture already on a surface (a facade's
     window grid) stays: the surface only adds its grain under it.
   - pkSurfaceDecals: puddles in the rain, grime at the foot of walls and towers, cracks, scattered on the open ground (one draw each).
   - pkRoomTrim: the rooms of an inside world get skirting boards, ceiling beams, pipes along a wall in a works or a lab, and light panels.
   Cel, flat and meme looks keep their painted shading. Never throws: a failure leaves the world as it was. */
const PKSF_TEX = new Map();
function pksfTex(url, srgb) { const key = url + (srgb ? "#s" : ""); if (PKSF_TEX.has(key)) return PKSF_TEX.get(key);
  const L = new THREE.TextureLoader(); L.setCrossOrigin("anonymous"); const t = L.load(typeof pkLibUrl === "function" ? pkLibUrl(url) : url, undefined, undefined, () => {});
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; PKSF_TEX.set(key, t); return t; }
const pksfOk = (s) => !!(s && typeof s.c === "string" && /^\/assetlib\/t\/[a-z0-9-]+_c\.webp$/.test(s.c));
/** The look in force says whether photo surfaces fit at all. */
function pksfLookFits(bp) { const L = (bp && bp.assetLib && bp.assetLib.look) || (globalThis.__pkLibLook && globalThis.__pkLibLook.look) || "keep"; const st = String((bp && bp.render && bp.render.style) || ""); return !/^(toon|flat|meme)$/.test(L) && !/^(anime|toon|comic|candy|clay|lowpoly|voxel|pixel|retro)$/.test(st); }
const PKSF_GLSL = `
varying vec3 vSfW; varying vec2 vSfUv; uniform sampler2D sfMap; uniform float sfStr; uniform float sfGain; uniform float sfWet;
float sfH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sfN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f); return mix(mix(sfH(i), sfH(i + vec2(1., 0.)), u.x), mix(sfH(i + vec2(0., 1.)), sfH(i + vec2(1., 1.)), u.x), u.y); }
float sfPuddle(){ if (sfWet < 0.5) return 0.0; float n = sfN(vSfW.xz * 0.16) * 0.65 + sfN(vSfW.xz * 0.55 + 7.3) * 0.35; return smoothstep(0.58, 0.66, n); }
`;
/** Lays one surface on a material (a clone, so a shared material elsewhere is not changed). mode: "ground" (from above) or "box" (each face along itself). */
function pksfMaterial(m0, S, mode, wet) {
  if (!m0 || !(m0.isMeshStandardMaterial || m0.isMeshPhysicalMaterial) || m0.transparent || (m0.userData && m0.userData.pkSurface)) return null;
  const m = m0.clone(); m.userData = { ...(m0.userData || {}), pkSurface: S.id, craftKind: "none" };
  const cm = pksfTex(S.c, true), nm = S.n ? pksfTex(S.n, false) : null, rm = S.r ? pksfTex(S.r, false) : null, scale = Math.max(0.5, +S.scale || 4), str = Math.max(0, Math.min(1, +S.strength || 0.8));
  if (nm && !m.normalMap) { m.normalMap = nm; m.normalScale = new THREE.Vector2(0.85, 0.85); }
  if (rm && !m.roughnessMap) { m.roughnessMap = rm; m.roughness = Math.max(0.55, m.roughness ?? 1); }
  if (m.metalness > 0.6 && !/metal|steel|plate|rust|corrugat/.test(S.id)) m.metalness = 0.25; /* a stone floor is not chrome */
  const prev = m0.onBeforeCompile, prevKey = m0.customProgramCacheKey, wetF = wet && mode === "ground" ? 1 : 0;
  m.onBeforeCompile = (s, r) => { if (typeof prev === "function") try { prev.call(m, s, r); } catch (e) {}
    s.uniforms.sfMap = { value: cm }; s.uniforms.sfStr = { value: str }; s.uniforms.sfGain = { value: 2.1 }; s.uniforms.sfWet = { value: wetF };
    const proj = mode === "ground" ? "vSfUv = vSfW.xz / " + scale.toFixed(2) + ";" : "vec3 sfN0 = normalize(mat3(modelMatrix) * normal); vSfUv = (abs(sfN0.y) > 0.6 ? vSfW.xz : (abs(sfN0.x) > abs(sfN0.z) ? vSfW.zy : vSfW.xy)) / " + scale.toFixed(2) + ";";
    s.vertexShader = "varying vec3 vSfW; varying vec2 vSfUv;\n" + s.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\nvSfW = (modelMatrix * vec4(position, 1.0)).xyz;\n" + proj + "\n#ifdef USE_NORMALMAP\nvNormalMapUv = vSfUv;\n#endif\n#ifdef USE_ROUGHNESSMAP\nvRoughnessMapUv = vSfUv;\n#endif");
    s.fragmentShader = PKSF_GLSL + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n{ vec3 sfT = texture2D(sfMap, vSfUv).rgb; diffuseColor.rgb *= mix(vec3(1.0), sfT * sfGain, sfStr); float sfP = sfPuddle(); diffuseColor.rgb *= 1.0 - sfP * 0.45; }")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (sfWet > 0.5) { roughnessFactor = mix(roughnessFactor * 0.55, 0.035, sfPuddle()); }")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (sfWet > 0.5) { normal = normalize(mix(normal, normalize(vNormal), sfPuddle())); }"); };
  m.customProgramCacheKey = () => "pksf-" + mode + wetF + (typeof prevKey === "function" ? prevKey.call(m0) : "");
  if (wetF) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.4);
  m.needsUpdate = true; return m; }
const PKSF_DONE = new Map(); /* one surfaced clone per source material and surface: a land cut in LOD chunks stays one material */
function pksfApply(mesh, S, mode, wet, out, role) { if (!mesh || !mesh.isMesh || mesh.isSkinnedMesh || !pksfOk(S)) return;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]; let changed = false;
  const next = mats.map((m) => { if (!m) return m; const key = m.uuid + ":" + S.id + ":" + mode + (wet ? 1 : 0); let n = PKSF_DONE.get(key); if (!n) { n = pksfMaterial(m, S, mode, wet); if (n) PKSF_DONE.set(key, n); } if (n) { changed = true; return n; } return m; });
  if (changed) { mesh.material = Array.isArray(mesh.material) ? next : next[0]; out.meshes++; out.roles[role] = (out.roles[role] || 0) + 1; } }
/** Every surface of the built space. land: the world's land or rooms group. Returns what it did. */
function pkSurfaceWorld(scene, bp, land) { const out = { meshes: 0, roles: {}, skipped: "" };
  try { const S = bp && bp.surfaces; if (!S || typeof THREE === "undefined" || !scene) { out.skipped = "no surfaces"; return out; }
    if (!pksfLookFits(bp)) { out.skipped = "painted look"; return out; } if (globalThis.__pkQ === "low") { out.skipped = "low quality"; return out; }
    const wet = !!S.wet, indoor = bp.mode === "interior" && bp.interior;
    if (indoor && land) { const h = +(bp.interior.height || 4), gap = h + 0.4, B = new THREE.Box3();
      land.updateMatrixWorld(true); land.traverse((q) => { if (!q.isMesh || q.isSkinnedMesh || (q.userData && (q.userData.made || q.userData.ref))) return; const mat = Array.isArray(q.material) ? q.material[0] : q.material; if (!mat || mat.transparent) return; if (mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) * (mat.emissiveIntensity ?? 1) > 0.2) return;
        B.setFromObject(q); const sy = B.max.y - B.min.y, ly = (((B.min.y % gap) + gap) % gap); if (sy < 0.6 && (B.max.x - B.min.x) * (B.max.z - B.min.z) > 4) { if (ly > h * 0.6 && S.roof) pksfApply(q, S.roof, "box", false, out, "roof"); else if (S.floor) pksfApply(q, S.floor, "ground", false, out, "floor"); } else if (S.wall && sy >= 0.6) pksfApply(q, S.wall, "box", false, out, "wall"); }); }
    else { const G = S.street || S.ground, isLand = (q) => { for (let p = q; p; p = p.parent) { if (p === land || p.name === "land-lod" || (p.userData && p.userData.terrain)) return true; } return !!(q.userData && q.userData.lod && q.userData.lod.fullI); };
      scene.traverse((q) => { if (!q.isMesh || !q.userData) return;
        if (G && isLand(q)) pksfApply(q, G, "ground", wet, out, S.street ? "street" : "ground");
        else if ((q.name === "skyline-near" || q.name === "skyline-far") && S.facade) pksfApply(q, { ...S.facade, strength: Math.min(0.55, S.facade.strength || 0.5) }, "box", false, out, "facade");
        else if (q.name === "skyline-roofs" && S.roof) pksfApply(q, S.roof, "box", false, out, "roof"); }); }
  } catch (e) { out.error = String(e && e.message); }
  return out; }

/* ---- decals: one canvas of soft shapes (a puddle, grime, a crack), drawn as instanced quads flat on the ground ---- */
let pksfDecalTex = null;
function pksfDecals() { if (pksfDecalTex) return pksfDecalTex; if (typeof document === "undefined") return null;
  try { const W = 256, c = document.createElement("canvas"); c.width = W * 3; c.height = W; const x = c.getContext("2d"); if (!x) return null; let s = 91; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    /* 0: a puddle (an irregular blob, soft edge) */ for (let i = 0; i < 7; i++) { const gx = W * (0.3 + rnd() * 0.4), gy = W * (0.3 + rnd() * 0.4), r = W * (0.16 + rnd() * 0.16), gr = x.createRadialGradient(gx, gy, r * 0.4, gx, gy, r); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.beginPath(); x.arc(gx, gy, r, 0, Math.PI * 2); x.fill(); }
    /* 1: grime (a dark stain fading out, speckled) */ { const gr = x.createRadialGradient(W * 1.5, W * 0.5, 4, W * 1.5, W * 0.5, W * 0.48); gr.addColorStop(0, "rgba(255,255,255,0.85)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(W, 0, W, W); for (let i = 0; i < 260; i++) { x.fillStyle = "rgba(255,255,255," + (0.15 + rnd() * 0.4) + ")"; const a = rnd() * 6.283, d = rnd() * W * 0.42; x.fillRect(W * 1.5 + Math.cos(a) * d, W * 0.5 + Math.sin(a) * d, 2 + rnd() * 4, 2 + rnd() * 4); } }
    /* 2: a crack (branching thin lines) */ x.strokeStyle = "rgba(255,255,255,0.95)"; x.lineCap = "round"; const br = (px, py, a, len, w, d) => { if (d > 4 || len < 6) return; const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke(); br(ex, ey, a + (rnd() - 0.5) * 0.9, len * 0.7, w * 0.7, d + 1); if (rnd() < 0.5) br(ex, ey, a + (rnd() < 0.5 ? 0.8 : -0.8), len * 0.5, w * 0.6, d + 1); };
    br(W * 2.08, W * 0.5, 0, W * 0.24, 3.2, 0); br(W * 2.08, W * 0.5, Math.PI + 0.2, W * 0.18, 2.6, 1);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; pksfDecalTex = t; } catch (e) { pksfDecalTex = null; } return pksfDecalTex; }
/** Puddles (rain), grime and cracks on the open ground. o: { scene, bp, H(x, z), avoid: [[x, z, r]] }. Returns counts. */
function pkSurfaceDecals(o) { const out = { puddles: 0, grime: 0, cracks: 0 };
  try { const { scene, bp, H } = o, S = bp && bp.surfaces; if (!S || !scene || typeof THREE === "undefined" || !pksfLookFits(bp) || bp.mode === "interior" || globalThis.__pkQ === "low") return out;
    const tex = pksfDecals(); if (!tex) return out; const half = Math.min(150, (+bp.size || 200) / 2 - 6), avoid = o.avoid || []; let s = (((bp.seed || 7) >>> 0) ^ 0x5f3) >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const city = !!(bp.city || (bp.frame && bp.frame.kind === "city")), free = (x, z) => !avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar);
    const layer = (cell, n, size, mat, near, key) => { const pts = []; for (let i = 0; i < n * 6 && pts.length < n; i++) { let x, z; if (near && avoid.length && rnd() < 0.75) { const a = avoid[Math.floor(rnd() * avoid.length)], ang = rnd() * 6.283, d = a[2] + 0.3 + rnd() * 1.6; x = a[0] + Math.cos(ang) * d; z = a[1] + Math.sin(ang) * d; } else { x = (rnd() * 2 - 1) * half; z = (rnd() * 2 - 1) * half; }
        if (Math.abs(x) > half || Math.abs(z) > half || !free(x, z)) continue; const y = H(x, z); if (!isFinite(y)) continue; pts.push([x, y, z]); }
      if (!pts.length) return 0; const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (cell + uv.getX(i)) / 3); uv.needsUpdate = true;
      const im = new THREE.InstancedMesh(g, mat, pts.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
      pts.forEach(([x, y, z], i) => { const k = size * (0.6 + rnd() * 0.9); Q.setFromAxisAngle(Y, rnd() * 6.283); M.compose(V.set(x, y + 0.035 + i * 0.0004, z), Q, Sc.set(k, 1, k * (0.6 + rnd() * 0.6))); im.setMatrixAt(i, M); });
      im.count = pts.length; im.name = "surface-" + key; im.userData.noSolid = true; im.userData.craft = "none"; im.userData.dress = true; im.receiveShadow = true; im.renderOrder = 1; im.frustumCulled = false; scene.add(im); return pts.length; };
    const dm = (o2) => { const m = new THREE.MeshStandardMaterial({ alphaMap: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...o2 }); m.userData.craftKind = "none"; m.userData.pkSurface = "decal"; m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_ALPHAMAP\nvAlphaMapUv = uv;\n#endif"); }; return m; };
    if (S.wet) out.puddles = layer(0, city ? 140 : 90, 3.2, dm({ color: "#05070c", roughness: 0.02, metalness: 0.7, envMapIntensity: 2.2, opacity: 0.9 }), false, "puddles");
    out.grime = layer(1, city ? 110 : 50, 3.4, dm({ color: "#0a0908", roughness: 0.95, metalness: 0, opacity: 0.55 }), true, "grime");
    out.cracks = layer(2, city ? 70 : 35, 2.6, dm({ color: "#0b0b0d", roughness: 0.9, metalness: 0, opacity: 0.7 }), false, "cracks");
  } catch (e) { out.error = String(e && e.message); } return out; }

/** Skirting boards, ceiling beams, pipes and light panels in every room of an inside world, by the room's kind (the space builder's role
    and the building's kind). One merged mesh per part. Returns counts. */
function pkRoomTrim(scene, bp) { const out = { boards: 0, beams: 0, pipes: 0, panels: 0 };
  try { const I = bp && bp.interior; if (!I || !Array.isArray(I.rooms) || !scene || typeof THREE === "undefined" || globalThis.__pkQ === "low") return out;
    const h = +(I.height || 4), gap = h + 0.4, kind = String(I.kind || ""), works = /industrial|factory|warehouse|lab|station|datahall|bunker|ship|works|plant|hangar/.test(kind), P = bp.palette || {}, acc = String((P.accent && /^#[0-9a-f]{6}$/i.test(P.accent)) ? P.accent : "#bfe3ff");
    const boards = [], beams = [], pipes = [], panels = [], T = 0.3;
    for (const r of I.rooms) { if (!(r.w > 1.5 && r.d > 1.5)) continue; const y0 = (r.deck || 0) * gap, x0 = r.x - r.w / 2 + T / 2 + 0.03, x1 = r.x + r.w / 2 - T / 2 - 0.03, z0 = r.z - r.d / 2 + T / 2 + 0.03, z1 = r.z + r.d / 2 - T / 2 - 0.03, role = String(r.role || r.name || "");
      for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) { const len = Math.hypot(bx - ax, bz - az); if (len < 0.5) continue; const g = new THREE.BoxGeometry(ax === bx ? 0.05 : len, 0.14, ax === bx ? len : 0.05); g.translate((ax + bx) / 2, y0 + 0.07, (az + bz) / 2); boards.push(g); }
      if (works || /hall|hangar|works|workshop|factory|loading|bay|line/.test(role)) { const n = Math.max(1, Math.floor(r.w / 3.2)); for (let i = 1; i <= n; i++) { const x = r.x - r.w / 2 + (i * r.w) / (n + 1), g = new THREE.BoxGeometry(0.28, 0.45, r.d - T); g.translate(x, y0 + h - 0.24, r.z); beams.push(g); } }
      if (works && r.d > 3) { for (let k = 0; k < 2; k++) { const g = new THREE.CylinderGeometry(0.07 + k * 0.03, 0.07 + k * 0.03, r.w - T - 0.4, 8).rotateZ(Math.PI / 2); g.translate(r.x, y0 + h - 0.75 - k * 0.22, z1 - 0.18 - k * 0.12); pipes.push(g); } }
      const np = Math.max(1, Math.round((r.w * r.d) / 28)); for (let i = 0; i < np; i++) { const g = new THREE.BoxGeometry(Math.min(2.4, r.w * 0.3), 0.05, 0.5); g.translate(r.x + (np > 1 ? (i / (np - 1) - 0.5) * r.w * 0.6 : 0), y0 + h - 0.04, r.z); panels.push(g); } }
    const join = (list) => { if (!list.length) return null; if (typeof pktJoin === "function") try { return pktJoin(list, list.map(() => "#ffffff")); } catch (e) {} const g = list[0]; return g; };
    const add = (list, mat, name) => { const g = join(list); if (!g) return 0; const m = new THREE.Mesh(g, mat); m.name = name; m.userData.noSolid = true; m.userData.craft = name === "trim-pipes" ? "metal" : "none"; m.castShadow = false; m.receiveShadow = true; scene.add(m); return list.length; };
    out.boards = add(boards, new THREE.MeshStandardMaterial({ color: "#1d1f24", roughness: 0.7, metalness: 0.2 }), "trim-boards");
    out.beams = add(beams, new THREE.MeshStandardMaterial({ color: "#2b2f36", roughness: 0.55, metalness: 0.6 }), "trim-beams");
    out.pipes = add(pipes, new THREE.MeshStandardMaterial({ color: "#5a616d", roughness: 0.4, metalness: 0.8 }), "trim-pipes");
    const pm = new THREE.MeshBasicMaterial({ color: new THREE.Color(acc).lerp(new THREE.Color("#ffffff"), 0.6), toneMapped: false }); pm.userData.craftKind = "none"; out.panels = add(panels, pm, "glow-trim-panels");
  } catch (e) { out.error = String(e && e.message); } return out; }
try { Object.assign(globalThis, { pkSurfaceWorld, pkSurfaceDecals, pkRoomTrim, pksfLookFits }); } catch (e) {}

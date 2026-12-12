
/* ---------- LOOK-F: the open world looks lived in ----------
   In renders the open world read cheap: grass a flat carpet, trees the same cones in rows, paths flat dark strips, the lake a flat turquoise
   disc, a desert dressed like a meadow (pink blossom, green round trees). This dresses an open world after it is built, by its biome
   (temperate, desert or snow, read from the world's own surface and palette):
   - every tree a little different (size and leaf colour per tree) and grounded by undergrowth round its foot, so rows read as woods;
   - flowers in the grass (temperate), dry scrub (desert), nothing that would not grow (snow);
   - rock clusters on open ground, snow-capped in the snow;
   - stones along both edges of every path, so a path has a made edge;
   - foam round a lake or pond's shore, and a frozen lake in the snow;
   - in a desert the foliage turns dusty olive and blossom turns to dry gold.
   Each part is one instanced draw; nothing on paths, in water or in buildings. Skipped on the light setting except tree variety. Never throws. */
function pknRnd(seed) { let s = (seed >>> 0) || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
/** The biome of an open world: "snow", "desert" or "temperate". */
function pkNatureBiome(bp) {
  if (!bp) return "temperate"; const sf = (bp.terrain && bp.terrain.surface) || {}, w = [sf.ground, sf.grade, sf.plants, bp.frame && bp.frame.kind, bp.art && bp.art.theme, bp.brief && bp.brief.place].map((x) => String(x || "").toLowerCase()).join(" ");
  if (/snow|ice|frozen|glacier|winter|tundra|arctic|frost/.test(w)) return "snow";
  if (/sand|dune|desert|dusty|cactus|palms|oasis|arid|canyon|mesa|dirt/.test(w) && !(bp.effects && bp.effects.grass)) return "desert";
  try { const g = new THREE.Color((bp.palette && bp.palette.ground) || "#74a24a"), h = {}; g.getHSL(h); if (h.l > 0.78) return "snow"; } catch (e) {}
  return "temperate";
}
function pknNear(pts, x, z, d) { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L)), dx = ax + vx * t - x, dz = az + vz * t - z; if (dx * dx + dz * dz < d * d) return true; } return false; }

/** Dresses a built open world. o: { scene, bp, H, objects }. Returns counts and parts. */
function pkNatureLook(o = {}) {
  const out = { biome: null, trees: 0, under: 0, flowers: 0, rocks: 0, edges: 0, foam: false, frozen: false, tinted: 0, draws: 0, parts: {} };
  try {
    const { scene, bp, H, objects } = o; if (typeof THREE === "undefined" || !scene || !bp) return out;
    const st = bp.stage && bp.stage.kind; if (bp.mode === "interior" || (st && st !== "open")) return out; /* stages dress themselves */
    { const sf = (bp.terrain && bp.terrain.surface) || {}; if ((bp.city && bp.city.future) || /pavement|asphalt|concrete|metal|plaza/i.test(String(sf.ground || ""))) return out; } /* LIVE-FIX 12: a city\'s streets get no boulders, bushes or flower beds */
    const light = globalThis.__pkQ === "light" || globalThis.__pkQ === "low", biome = (out.biome = pkNatureBiome(bp)), seed = (bp.seed || 7) >>> 0, R = pknRnd(seed ^ 0x5eed), P = bp.palette || {};
    const g = (x, z) => { try { const v = typeof H === "function" ? H(x, z) : 0; return isFinite(v) ? v : 0; } catch (e) { return 0; } };
    const paths = (bp.paths || []).filter((p) => p && p.points && p.points.length > 1), water = bp.water && bp.water.r ? bp.water : null, things = [...(bp.structures || []), ...(bp.props || [])];
    const sp = bp.spawn || { x: 0, z: 0 }, half = (bp.size || 320) / 2;
    const free = (x, z, pad) => { if (Math.abs(x) > half - 4 || Math.abs(z) > half - 4) return false; if (water && Math.hypot(x - water.x, z - water.z) < water.r + 2 + (pad || 0)) return false; for (const p of paths) if (pknNear(p.points, x, z, (p.width || 3) / 2 + 1 + (pad || 0))) return false; for (const t of things) if (Math.hypot(x - t.x, z - t.z) < (t.size || 4) * 0.6 + 1.5) return false; for (const q of ((bp.terrain && bp.terrain.surface && bp.terrain.surface.plazas) || [])) if (Math.hypot(x - q.x, z - q.z) < q.r * 2.4 + 3) return false; return true; }; /* a plaza's paving reaches well past its listed radius */
    const flat = (x, z) => Math.abs(g(x + 1, z) - g(x - 1, z)) + Math.abs(g(x, z + 1) - g(x, z - 1)) < 1.6;
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), CC = new THREE.Color();
    /* 1) every tree a little different; a desert's foliage dusty, its blossom dry gold */
    const vegKeys = objects && typeof objects.keys === "function" ? [...objects.keys()].filter((k) => /^veg:/.test(k)) : [];
    for (const k of vegKeys) { const grp = objects.get(k); if (!grp || !grp.traverse) continue;
      grp.traverse((m) => { if (!m.isInstancedMesh || !m.count) return; const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
        for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M4); M4.decompose(pos, q, sc); const f = 0.82 + R() * 0.42; sc.multiplyScalar(f); M4.compose(pos, q, sc); m.setMatrixAt(i, M4); CC.set(biome === "desert" ? (/blossom/.test(k) ? "#f2d27a" : "#d8c48a") : biome === "snow" ? "#dfe8ee" : "#ffffff"); /* a desert's leaves dusty, its blossom dry gold; the snow's cold */ CC.offsetHSL((R() - 0.5) * 0.04, (R() - 0.5) * 0.12, (R() - 0.5) * 0.14); m.setColorAt(i, CC); out.trees++; }
        m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere && m.computeBoundingSphere();
        if (biome !== "temperate") out.tinted++; }); }
    /* tree spots: the foot of every planned tree, for undergrowth */
    const spots = []; for (const v of bp.vegetation || []) if (/round|tall|pine|conifer|palm|tree/.test(String(v.kind || v.family || ""))) for (const s0 of v.spots || []) spots.push(s0);
    if (!light) {
      /* 2) undergrowth round the trees' feet */
      if (spots.length) { const n = Math.min(900, spots.length * 2), geo = typeof pkRockGeo === "function" ? pkRockGeo(1, seed % 89 + 5) : new THREE.IcosahedronGeometry(1, 1), mat = new THREE.MeshStandardMaterial({ roughness: 0.95, color: "#ffffff", flatShading: true }); mat.userData.craftKind = "none";
        const im = new THREE.InstancedMesh(geo, mat, n), base = biome === "desert" ? "#7d7a45" : biome === "snow" ? "#3c5a44" : (P.foliageDark || "#336541"); let c = 0;
        for (const s0 of spots) { if (c >= n) break; const k0 = 1 + (R() < 0.5 ? 1 : 0); for (let j = 0; j < k0 && c < n; j++) { const a = R() * Math.PI * 2, d = 1.4 + R() * 2.4, x = s0[0] + Math.cos(a) * d, z = s0[1] + Math.sin(a) * d; if (!free(x, z, 0)) continue; const r0 = 0.5 + R() * 0.9; E.set(0, R() * 6, 0); Q.setFromEuler(E); M4.compose(V.set(x, g(x, z) + r0 * 0.25, z), Q, S.set(r0 * (1 + R() * 0.4), r0 * (0.6 + R() * 0.3), r0 * (1 + R() * 0.4))); im.setMatrixAt(c, M4); CC.set(base); CC.offsetHSL((R() - 0.5) * 0.05, 0, (R() - 0.5) * 0.12); if (biome === "snow" && R() < 0.5) CC.lerp(new THREE.Color("#eef4f8"), 0.45); im.setColorAt(c, CC); c++; } }
        im.count = c; im.name = "pk-nature-under"; im.castShadow = im.receiveShadow = true; im.userData.noSolid = true; scene.add(im); try { if (typeof pkSolidInstances === "function") pkSolidInstances(im, { minH: 0.7, f: 0.6 }); } catch (e) {} /* a bush you cannot walk through; the low ones you can step over */ out.under = c; out.parts.under = im; out.draws++; }
      /* 3) flowers (temperate) or dry scrub (desert) in the open ground near the start and along the ways */
      if (biome !== "snow") { const n = biome === "desert" ? 260 : 700, desert = biome === "desert";
        const geo = desert ? (typeof pkRockGeo === "function" ? pkRockGeo(1, 17) : new THREE.IcosahedronGeometry(1, 0)) : (() => { const head = new THREE.IcosahedronGeometry(0.11, 0).translate(0, 0.34, 0), stem = new THREE.CylinderGeometry(0.012, 0.016, 0.34, 4).translate(0, 0.17, 0), parts = [head.index ? head.toNonIndexed() : head, stem.index ? stem.toNonIndexed() : stem], pos = [], nor = []; for (const q of parts) { pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); } const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return gg; })();
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, color: "#ffffff", flatShading: true }); mat.userData.craftKind = "none"; const im = new THREE.InstancedMesh(geo, mat, n), cols = desert ? ["#8c7a46", "#a08c52", "#6f6a3c", "#b59a5e"] : ["#ffffff", "#ffd84a", "#ff8fb8", "#b98cff", "#ff6a5a", "#fff3a8"]; let c = 0;
        for (let t = 0; t < n * 4 && c < n; t++) { const near = R() < 0.6, a = R() * Math.PI * 2, d = near ? Math.sqrt(R()) * 70 : R() * half * 0.9, cx = near ? sp.x : 0, cz = near ? sp.z : 0, x0 = cx + Math.cos(a) * d, z0 = cz + Math.sin(a) * d, cl = desert ? 1 : 3 + Math.floor(R() * 5), col = cols[Math.floor(R() * cols.length)];
          for (let j = 0; j < cl && c < n; j++) { const x = x0 + (R() - 0.5) * 2.4, z = z0 + (R() - 0.5) * 2.4; if (!free(x, z, 0.2) || !flat(x, z)) continue; const s0 = desert ? 0.25 + R() * 0.45 : 0.8 + R() * 0.6; E.set(0, R() * 6, 0); Q.setFromEuler(E); M4.compose(V.set(x, g(x, z) - (desert ? 0.05 : 0.02), z), Q, desert ? S.set(s0 * 1.4, s0 * 0.8, s0 * 1.4) : S.set(s0, s0, s0)); im.setMatrixAt(c, M4); CC.set(col); CC.offsetHSL(0, 0, (R() - 0.5) * 0.1); im.setColorAt(c, CC); c++; } }
        im.count = c; im.name = desert ? "pk-nature-scrub" : "pk-nature-flowers"; im.receiveShadow = true; im.userData.noSolid = true; scene.add(im); out.flowers = c; out.parts.flowers = im; out.draws++; }
      /* 4) stones along both edges of every path */
      if (paths.length) { const n = 1400, geo = typeof pkRockGeo === "function" ? pkRockGeo(1, 29) : new THREE.DodecahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ roughness: 0.95, color: "#ffffff", flatShading: true }); mat.userData.craftKind = "none";
        const im = new THREE.InstancedMesh(geo, mat, n), stone = biome === "desert" ? "#9a8460" : biome === "snow" ? "#8e959c" : (P.rock || "#7a7a64"); let c = 0;
        for (const p of paths) { const w = (p.width || 3) / 2 + 0.25; for (let i = 0; i < p.points.length - 1 && c < n; i++) { const [ax, az] = p.points[i], [bx, bz] = p.points[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L;
          for (let t = 0; t < L && c < n; t += 1.15 + R() * 0.5) for (const sd of [-1, 1]) { if (R() < 0.3 || c >= n) continue; const x = ax + ux * t - uz * sd * (w + (R() - 0.5) * 0.3), z = az + uz * t + ux * sd * (w + (R() - 0.5) * 0.3); if (water && Math.hypot(x - water.x, z - water.z) < water.r + 0.5) continue; if (((bp.terrain && bp.terrain.surface && bp.terrain.surface.plazas) || []).some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 2.4 + 3)) continue; const s0 = 0.16 + R() * 0.22; E.set(R(), R() * 6, R()); Q.setFromEuler(E); M4.compose(V.set(x, g(x, z) + s0 * 0.1, z), Q, S.set(s0 * 1.4, s0 * 0.5, s0)); im.setMatrixAt(c, M4); CC.set(stone); CC.offsetHSL(0, -0.03, (R() - 0.5) * 0.16); im.setColorAt(c, CC); c++; } } }
        im.count = c; im.name = "pk-nature-edges"; im.receiveShadow = true; im.userData.noSolid = true; scene.add(im); out.edges = c; out.parts.edges = im; out.draws++; }
    }
    /* 5) rock clusters on open ground (snow-capped in the snow) */
    { const nc = light ? 8 : 22, n = nc * 5, geo = typeof pkRockGeo === "function" ? pkRockGeo(1, seed % 71 + 11) : new THREE.DodecahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ roughness: 1, color: "#ffffff", flatShading: true }); mat.userData.craftKind = "rock";
      const im = new THREE.InstancedMesh(geo, mat, n), rock = biome === "desert" ? "#a0764e" : (P.rock || "#7a7a64"); let c = 0;
      for (let t = 0; t < nc * 8 && c < n; t++) { const a = R() * Math.PI * 2, d = 25 + R() * half * 0.85, x0 = sp.x * 0.3 + Math.cos(a) * d, z0 = sp.z * 0.3 + Math.sin(a) * d; if (!free(x0, z0, 2)) continue; const cl = 2 + Math.floor(R() * 4);
        for (let j = 0; j < cl && c < n; j++) { const x = x0 + (R() - 0.5) * 5, z = z0 + (R() - 0.5) * 5; if (!free(x, z, 0.5)) continue; const s0 = j === 0 ? 1.0 + R() * 1.6 : 0.35 + R() * 0.8; E.set(R() * 0.5, R() * 6, R() * 0.5); Q.setFromEuler(E); M4.compose(V.set(x, g(x, z) + s0 * 0.12, z), Q, S.set(s0 * (1 + R() * 0.5), s0 * (0.6 + R() * 0.4), s0 * (1 + R() * 0.4))); im.setMatrixAt(c, M4); CC.set(rock); CC.offsetHSL(0, 0, (R() - 0.5) * 0.12); if (biome === "snow") CC.lerp(new THREE.Color("#f2f6fa"), 0.35 + R() * 0.25); im.setColorAt(c, CC); c++; } }
      im.count = c; im.name = "pk-nature-rocks"; im.castShadow = im.receiveShadow = true; im.userData.noSolid = true; scene.add(im); try { if (typeof pkSolidInstances === "function") pkSolidInstances(im, { minH: 0.5, f: 0.8, share: 0.6 }); } catch (e) {} /* a boulder is in the way, a pebble is not */ out.rocks = c; out.parts.rocks = im; out.draws++; }
    /* 6) a lake's shore: foam round it, or ice in the snow */
    if (water && (water.kind === "lake" || water.kind === "pond") && water.r > 4) { const wm = objects && objects.get ? objects.get("water") : null, lvl = water.level != null ? +water.level : 0;
      if (biome === "snow") { const ice = new THREE.Mesh(new THREE.CircleGeometry(water.r + 0.3, 96), new THREE.MeshStandardMaterial({ color: "#d9ecf5", roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.94 })); ice.material.userData.craftKind = "none"; ice.rotation.x = -Math.PI / 2; ice.position.set(water.x, lvl + 0.03, water.z); ice.name = "pk-nature-ice"; ice.receiveShadow = true; ice.userData.noSolid = true; scene.add(ice); out.parts.ice = ice; out.draws++; } /* a frozen lake: ice over the water, whatever shader the water has */
      if (biome === "snow" && wm) { wm.traverse((q) => { if (q.isMesh && q.material && !Array.isArray(q.material)) { if (q.material.color) q.material.color.set("#d6ebf5"); if (q.material.uniforms) for (const u of ["uDeep", "deep", "uShallow", "shallow", "uColor", "color"]) if (q.material.uniforms[u] && q.material.uniforms[u].value && q.material.uniforms[u].value.isColor) q.material.uniforms[u].value.set(u.toLowerCase().includes("deep") ? "#9cc6dc" : "#e2f2fa"); if ("roughness" in q.material) q.material.roughness = 0.15; q.material.needsUpdate = true; } }); out.frozen = true; }
      if (!light) { let tex = null; try { if (typeof document !== "undefined" && document.createElement) { const cv = document.createElement("canvas"); cv.width = cv.height = 256; const x = cv.getContext && cv.getContext("2d"); if (x && x.fillRect) { x.fillStyle = "rgba(0,0,0,0)"; x.clearRect(0, 0, 256, 256); const RR = pknRnd(seed ^ 0xf0a); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${0.25 + RR() * 0.6})`; const s = 1 + RR() * 4; x.beginPath(); x.arc(RR() * 256, RR() * 256, s, 0, Math.PI * 2); x.fill(); } tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 10); } } } catch (e) { tex = null; }
        const fm = new THREE.MeshBasicMaterial({ color: biome === "snow" ? "#ffffff" : "#f4fbff", map: tex, transparent: true, opacity: tex ? 0.75 : 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(1, water.r - 1.6), water.r + 0.25, 128, 1), fm); ring.rotation.x = -Math.PI / 2; ring.position.set(water.x, lvl + 0.04, water.z); ring.name = "pk-nature-foam"; ring.renderOrder = 2; ring.userData.noSolid = true; let t0 = 0; ring.onBeforeRender = () => { if (!tex) return; const t = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000; if (!t0) t0 = t; tex.offset.set(Math.sin((t - t0) * 0.2) * 0.05, (t - t0) * 0.01); fm.opacity = 0.6 + Math.sin((t - t0) * 0.8) * 0.15; }; scene.add(ring); out.foam = true; out.parts.foam = ring; out.draws++; } }
  } catch (e) { out.error = String((e && e.message) || e); }
  return out;
}
try { Object.assign(globalThis, { pkNatureLook, pkNatureBiome }); } catch (e) {}

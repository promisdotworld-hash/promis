/* ---------- FIX-PLAY (2026-12-02): the hero always reads ----------
   Live, the frog in a dark hoodie stood in a dark purple factory, seen from behind: almost invisible, only a green rim on the head.
   pkHeroRead({ scene, camera, ctl, getHero, bp }) runs a light gameplay readability pass in every art style:
   - a soft key light from the camera's side and a little above, and a rim light behind the hero in the world's accent colour, both
     following the hero; stronger in dark worlds (night, inside, low exposure), gentle in bright ones;
   - a fresnel rim on the hero's own materials (its edges catch light against any background), on by default, bp.heroRead.rim = 0 turns it off;
   - the third person camera distance follows the hero's size (a tall hero is framed from further back, a small one closer).
   It touches the hero only: the world's own look is untouched. */
function pkHeroDark(bp) {
  const st = (bp && bp.style) || {}, t = String(st.time || "");
  let k = 0.35; if (/night|dusk|evening/.test(t)) k += 0.35; if (bp && (bp.mode === "interior" || bp.interior)) k += 0.25;
  if (typeof st.exposure === "number" && st.exposure < 0.95) k += 0.15; if (bp && bp.art && /night|dark|noir|neon|gloom/i.test(String(bp.art.mood || ""))) k += 0.1;
  return Math.min(1, k);
}
function pkHeroAccent(bp) {
  const p = (bp && bp.palette) || {}, a = (bp && bp.art && Array.isArray(bp.art.palette)) ? (bp.art.palette.find((q) => q && (q.role === "accent" || q.role === "highlight")) || {}).hex : null;
  return a || p.accent || "#bfe8ff";
}
function pkHeroRim(obj, color, k) {
  if (!obj || !obj.traverse) return 0; let n = 0; const col = new THREE.Color(color);
  obj.traverse((m) => { if (!m.isMesh || !m.material) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of mats) { if (!mt || mt.userData.pkRim || !(mt.isMeshStandardMaterial || mt.isMeshPhongMaterial || mt.isMeshLambertMaterial || mt.isMeshToonMaterial)) continue;
      mt.userData.pkRim = { color: col, k }; const prev = mt.onBeforeCompile;
      mt.onBeforeCompile = (sh, r) => { if (prev) try { prev(sh, r); } catch (e) { /* the other pass keeps going */ }
        sh.uniforms.pkRimColor = { value: mt.userData.pkRim.color }; sh.uniforms.pkRimK = { value: mt.userData.pkRim.k };
        if (!/pkRimColor/.test(sh.fragmentShader) && /#include <emissivemap_fragment>/.test(sh.fragmentShader) && /vViewPosition/.test(sh.fragmentShader)) {
          sh.fragmentShader = "uniform vec3 pkRimColor;\nuniform float pkRimK;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float pkF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += pkRimColor * pow(pkF, 2.6) * pkRimK; }"); } };
      mt.customProgramCacheKey = ((f) => () => (f ? f.call(mt) : "") + "|pkRim")(mt.customProgramCacheKey); mt.needsUpdate = true; n++; } });
  return n;
}
function pkHeroHeight(obj) { try { let sk = false; obj.traverse((m) => { if (m.isSkinnedMesh) sk = true; }); obj.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(obj, sk); /* FIX-STANDIN: a skinned body is measured as posed (precise), not by its bind-pose bounds: the CC0 stand-in measured 1.1 m for 1.7 and the camera came too close */ const h = b.max.y - b.min.y; return isFinite(h) && h > 0.05 ? h : 0; } catch (e) { return 0; } }
function pkHeroRead(o) {
  const { scene, camera, ctl, getHero, bp } = o || {}; if (!scene || !camera || typeof getHero !== "function" || typeof THREE === "undefined") return null;
  const cfg = (bp && bp.heroRead) || {}, dark = pkHeroDark(bp), accent = pkHeroAccent(bp);
  const key = new THREE.PointLight("#fff4e6", (0.9 + 2.6 * dark) * (cfg.key ?? 1), 7, 2), rim = new THREE.PointLight(accent, (0.8 + 2.4 * dark) * (cfg.rim ?? 1), 6, 2);
  key.castShadow = false; rim.castShadow = false; key.name = "pk-hero-key"; rim.name = "pk-hero-rim"; scene.add(key); scene.add(rim);
  let seen = null, h = 1.8, last = 0; const fres = cfg.fresnel ?? (0.2 + 0.35 * dark), rimCol = "#" + new THREE.Color(accent).lerp(new THREE.Color("#ffffff"), 0.4).getHexString(); /* the accent, softened toward white so the edge reads without recolouring the hero */
  const tick = () => { if (!api.alive) return; requestAnimationFrame(tick); const hero = getHero(); const g = hero && (hero.group || hero); if (!g || !g.position) return;
    if (g !== seen) { seen = g; if (fres > 0) pkHeroRim(g, rimCol, fres); const hh = pkHeroHeight(g); if (hh) h = hh; if (ctl) ctl.camScale = Math.max(0.75, Math.min(2.4, h / 1.8)); }
    const now = performance.now(); if (now - last < 16) return; last = now;
    const p = g.position, cx = camera.position.x - p.x, cz = camera.position.z - p.z, cl = Math.hypot(cx, cz) || 1, ux = cx / cl, uz = cz / cl;
    key.position.set(p.x + ux * 1.6 * (h / 1.8) - uz * 0.8, p.y + h * 1.15, p.z + uz * 1.6 * (h / 1.8) + ux * 0.8);
    rim.position.set(p.x - ux * 1.3 * (h / 1.8), p.y + h * 0.95, p.z - uz * 1.3 * (h / 1.8)); key.distance = 4 + h * 2; rim.distance = 3 + h * 1.8; };
  const api = { alive: true, key, rim, dark, stop() { api.alive = false; scene.remove(key); scene.remove(rim); } };
  requestAnimationFrame(tick); return api;
}
globalThis.pkHeroRead = pkHeroRead; globalThis.pkHeroRim = pkHeroRim; globalThis.pkHeroDark = pkHeroDark;

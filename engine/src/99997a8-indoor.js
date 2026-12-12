/* ---------- FIXIN (2026-12-02): an inside world seen from inside, and from above ----------
   Live, a neon factory built from its design (CORE-2) stood in a pale lavender void under the art bible's daylight, its rooms swam in a
   pale fog, and the Lab's Explorer and God views showed only a dark box: its roof and outer walls. Here:
   pkIndoorAir(bp): before the stage is made, the sky and fog of an inside world are the dark of the place itself (its wall and light
     colours over near black), the fog thin, the sun low; the art bible keeps its palette and mood.
   pkIndoorShell(scene, stage, bp, getCtl): a dark floor under and around the building (it stands on something, not in a void) and a
     cutaway: whenever the camera is out of the hero's own eyes (the Lab's Explorer and God views, or any camera outside the walls), all
     above the hero's floor is cut away, so the rooms are seen from above like a doll's house. In play nothing is cut. */
function pkIndoorMix(a, b, k) { const A = new THREE.Color(a), B = new THREE.Color(b); return "#" + A.lerp(B, k).getHexString(); }
function pkIndoorAir(bp) {
  const I = bp.interior; if (!I) return null;
  const base = "#05060a", wall = I.wall || "#30343a", light = I.light || "#f4f8ff";
  const sky = [pkIndoorMix(base, wall, 0.45), pkIndoorMix(base, light, 0.1)], fog = pkIndoorMix(base, wall, 0.35);
  bp.style = { ...(bp.style || {}), sky, fog, fogDensity: 0.004, sun: { ...((bp.style && bp.style.sun) || {}), strength: Math.min(0.35, ((bp.style && bp.style.sun && bp.style.sun.strength) || 1) * 0.2) } };
  if (bp.art && bp.art.light) bp.art = { ...bp.art, light: { ...bp.art.light, sky, fog, fogDensity: 0.004 } };
  bp.effects = { ...(bp.effects || {}), clouds: false, grass: false };
  return { sky, fog };
}
function pkIndoorShell(scene, stage, bp, getCtl) {
  const I = bp.interior; if (!I || !Array.isArray(I.rooms) || !I.rooms.length) return null;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0; for (const r of I.rooms) { x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2); z0 = Math.min(z0, r.z - r.d / 2); z1 = Math.max(z1, r.z + r.d / 2); top = Math.max(top, r.deck || 0); }
  const h = +I.height || 3.2, gap = h + 0.4, out = { floor: false, cut: 0 };
  /* the dark floor the building stands on: wide, a little darker than the walls' foot, under the fog */
  if (!stage.houseShell) { const col = new THREE.Color(pkIndoorMix("#05060a", I.wall || "#30343a", 0.3)), m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, metalness: 0 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, -0.08, (z0 + z1) / 2); m.receiveShadow = true; m.name = "indoor-ground"; m.userData.noSolid = true; m.userData.craft = "none"; scene.add(m); out.floor = true; }
  /* the cutaway */
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6), R = stage.renderer; let on = false;
  const outside = (c) => c.x < x0 - 0.2 || c.x > x1 + 0.2 || c.z < z0 - 0.2 || c.z > z1 + 0.2 || c.y > (top + 1) * gap + 0.2;
  stage.loop(() => {
    try {
      const cam = stage.camera, view = typeof PKCAM !== "undefined" ? PKCAM.view : "ground", ctl = getCtl && getCtl(), b = ctl && ctl.body;
      const want = !!cam && (view === "explorer" || view === "god" || outside(cam.position));
      if (want) { const deck = b ? Math.max(0, Math.min(top, Math.round(b.y / gap))) : 0; plane.constant = deck * gap + h - 0.25; if (R && !on) { R.clippingPlanes = [plane]; on = true; out.cut++; } }
      else if (R && on) { R.clippingPlanes = []; on = false; }
    } catch (e) { /* the view stays as it is */ }
  });
  out.bounds = { x0, x1, z0, z1, top };
  return out;
}

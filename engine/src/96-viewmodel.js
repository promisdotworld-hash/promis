/* ---------- the weapon in the player's hands, seen through his own eyes ----------
   viewRig takes any gun model and holds it in front of the camera with two arms. It is drawn over the world with its own camera, so it never pokes
   through a wall. It finds the muzzle, the grip and the fore-end from the shape of the model, then moves like a held thing: it lags the look, bobs with
   the stride, drops in a sprint, kicks when fired, comes up to the eye to aim, and dips out of sight to reload. */
function viewRig(o = {}) {
  const stage = o.stage, camera = stage.camera, src = o.gun, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(o.fov || 54, camera.aspect, 0.01, 10), hemi = new THREE.HemisphereLight("#ffffff", "#6a5a48", 1), sun = new THREE.DirectionalLight("#ffffff", 2), fill = new THREE.DirectionalLight("#bcd0ff", 0.35), flashL = new THREE.PointLight("#ffc46a", 0, 3, 1.6);
  fill.position.set(-1, 0.4, 1.2); scene.add(hemi, sun, sun.target, fill, flashL);
  /* ---- the gun, turned so its barrel points away from the eye, with the hand on its grip ---- */
  src.updateMatrixWorld(true); const pts = []; src.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 2500)), v = V(); for (let i = 0; i < p.count; i += step) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; });
  const bb = new THREE.Box3().setFromPoints(pts), sz = bb.getSize(V()), alongX = sz.x >= sz.z, len = alongX ? sz.x : sz.z, A = (v) => (alongX ? v.x : v.z), lowY = bb.min.y + sz.y * 0.34; let ls = 0, ln = 0; for (const v of pts) if (v.y < lowY) { ls += A(v); ln++; }
  const mid = alongX ? (bb.min.x + bb.max.x) / 2 : (bb.min.z + bb.max.z) / 2, gripA = ln ? ls / ln : mid, muzzleSign = (o.flip ? -1 : 1) * (gripA > mid ? -1 : 1); /* the grip and the stock hang at the back: the muzzle is the other end */
  const kind = o.kind || (len / Math.max(0.01, sz.y) > 3.4 ? "rifle" : "pistol"), L0 = o.length || { rifle: 0.74, smg: 0.5, sniper: 1.0, pistol: 0.25, shotgun: 0.8 }[kind] || 0.7, k = Math.min(L0 / len, (o.tall || 0.26) / Math.max(0.01, sz.y)), L = len * k, long = L > 0.42; /* a fat toy of a gun is held to a sane height, not only a sane length */
  const turn = new THREE.Group(), fit = new THREE.Group(); fit.add(src); turn.add(fit); fit.scale.setScalar(k); turn.rotation.y = alongX ? (muzzleSign > 0 ? Math.PI / 2 : -Math.PI / 2) : muzzleSign > 0 ? Math.PI : 0;
  /* in the turned frame the barrel runs to -z: measure again and put the grip at the origin */
  turn.updateMatrixWorld(true); const tp0 = []; src.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 2500)), v = V(); for (let i = 0; i < p.count; i += step) tp0.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); });
  const b2 = new THREE.Box3().setFromPoints(tp0), h2 = b2.max.y - b2.min.y, yRef = b2.min.y + h2 * 0.36; let gz = 0, gn = 0; for (const v of tp0) if (v.y < b2.min.y + h2 * 0.34) { gz += v.z; gn++; } const org = V((b2.min.x + b2.max.x) / 2, yRef, gn ? gz / gn : (b2.min.z + b2.max.z) / 2); turn.position.copy(org).multiplyScalar(-1);
  const tp = tp0.map((v) => v.sub(org)), zMin = Math.min(...tp.map((v) => v.z)), yTop = Math.max(...tp.map((v) => v.y)); let my = 0, mn = 0, fy = 9; for (const v of tp) { if (v.z < zMin + L * 0.12) { my += v.y; mn++; } }
  const zFore = Math.max(zMin + L * 0.16, -L * 0.42); for (const v of tp) if (Math.abs(v.z - zFore) < L * 0.05 && v.y < fy) fy = v.y; if (fy > 1) fy = 0;
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, mn ? my / mn : 0.04, zMin - 0.01);
  const rig0 = {};
  /* ---- two arms: real hands, with fingers that close round the grip and the fore-end, a thumb, a plated back, and a forearm in a bracer ---- */
  const sleeve = new THREE.MeshStandardMaterial({ color: o.sleeve || "#2c3340", roughness: 0.88, metalness: 0 }), glove = new THREE.MeshStandardMaterial({ color: o.glove || "#17181c", roughness: 0.6, metalness: 0.05 }), cuff = new THREE.MeshStandardMaterial({ color: o.cuff || o.accent || "#c9a25a", roughness: 0.42, metalness: 0.65 }), plate = new THREE.MeshStandardMaterial({ color: o.plate || "#d8d4cb", roughness: 0.42, metalness: 0.3, flatShading: true }), skin = o.bare ? new THREE.MeshStandardMaterial({ color: o.skin || "#c98f6b", roughness: 0.7 }) : glove;
  const part = (geo, mat, par, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.frustumCulled = false; par.add(m); return m; };
  /* a hand in its own frame: fingers along +y, the palm facing +z, the thumb on +x for a right hand (m = 1) and on -x for a left */
  const hand = (m, curls, thumbCurl = 0.5) => { const g = new THREE.Group(); part(new THREE.BoxGeometry(0.084, 0.094, 0.03), skin, g).geometry.translate(0, 0, 0); part(new THREE.SphereGeometry(0.03, 10, 8), skin, g, 0, -0.05, 0).scale.set(1.2, 1, 0.8);
    if (!o.bare) { part(new THREE.BoxGeometry(0.054, 0.044, 0.01), plate, g, 0, 0.012, -0.0195); part(new THREE.BoxGeometry(0.07, 0.012, 0.014), cuff, g, 0, -0.034, -0.019); }
    const LEN = [0.041, 0.027, 0.021], RAD = [0.0108, 0.0098, 0.009], SC = [0.95, 1, 0.95, 0.8];
    for (let f = 0; f < 4; f++) { let par = g, y = 0.047; const x = (0.0315 - f * 0.021) * m, c = curls[f] || curls[curls.length - 1]; for (let k = 0; k < 3; k++) { const jn = new THREE.Group(); jn.position.set(k ? 0 : x, y, 0); jn.rotation.x = c[k]; par.add(jn); const L = LEN[k] * SC[f]; const sg = part(new THREE.CapsuleGeometry(RAD[k], Math.max(0.004, L - RAD[k] * 1.2), 3, 8), skin, jn, 0, L / 2, 0); if (!o.bare && k === 0) part(new THREE.BoxGeometry(0.017, L * 0.7, 0.008), plate, jn, 0, L / 2, -RAD[k] * 0.9); par = jn; y = L; } }
    { const t0 = new THREE.Group(); t0.position.set(0.04 * m, -0.016, 0.01); t0.rotation.set(0.45, 0, -0.95 * m); g.add(t0); part(new THREE.CapsuleGeometry(0.0128, 0.026, 3, 8), skin, t0, 0, 0.019, 0); const t1 = new THREE.Group(); t1.position.y = 0.038; t1.rotation.x = thumbCurl; t0.add(t1); part(new THREE.CapsuleGeometry(0.0112, 0.02, 3, 8), skin, t1, 0, 0.015, 0); }
    return g; };
  /* a forearm from the wrist to an elbow below the edge of the screen: a sleeve, a bracer of plates over it, a ring at the wrist */
  const up = V(0, 1, 0), forearm = (wrist, elbow) => { const g = new THREE.Group(), d = elbow.clone().sub(wrist), n = d.length(), u = d.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(up, u); g.position.copy(wrist); g.quaternion.copy(q);
    part(new THREE.CylinderGeometry(0.053, 0.036, n, 14, 1), sleeve, g, 0, n / 2, 0); part(new THREE.CylinderGeometry(0.04, 0.038, 0.02, 14, 1), cuff, g, 0, 0.022, 0);
    if (!o.bare && o.bracer !== false) { part(new THREE.CylinderGeometry(0.058, 0.046, n * 0.36, 8, 1), plate, g, 0, n * 0.27, 0); part(new THREE.CylinderGeometry(0.0615, 0.057, n * 0.2, 8, 1), plate, g, 0, n * 0.53, 0); part(new THREE.CylinderGeometry(0.0595, 0.0595, 0.012, 8, 1), cuff, g, 0, n * 0.44, 0); part(new THREE.BoxGeometry(0.03, n * 0.3, 0.02), cuff, g, 0, n * 0.3, -0.05); }
    return g; };
  const place = (h, pos, xAxis, yAxis, zAxis) => { h.position.copy(pos); h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis)); return h; };
  const held = new THREE.Group(), GRIP = [[0.55, 0.5, 0.3], [1.2, 1.25, 0.7], [1.25, 1.3, 0.75], [1.3, 1.35, 0.8]], WRAP = [[1.15, 1.1, 0.6]]; held.add(turn, muzzle);
  /* the right hand: palm on the right of the grip, fingers round the front of it, the first finger laid along the guard, the thumb over the top */
  { const h = place(hand(1, GRIP, 0.55), V(0.03, -0.022, 0.012), V(0, 1, 0), V(0, 0, -1), V(-1, 0, 0)); h.rotateZ(-0.12); h.rotateX(0.16); held.add(h); const w = V(0, -0.052, 0).applyQuaternion(h.quaternion).add(h.position); held.add(forearm(w, V(0.2, -0.3, 0.46))); }
  /* the left: under the fore-end of a long gun, fingers up its far side; or closed over the right hand on a pistol */
  if (long) { const q7 = Math.SQRT1_2, h = place(hand(-1, WRAP, 0.3), V(-0.034, fy - 0.012, zFore), V(0, 0, 1), V(q7, -q7, 0), V(q7, q7, 0)); held.add(h); /* from the left and below: the back of the hand and the thumb show, the fingers go under */ const w = V(0, -0.052, 0).applyQuaternion(h.quaternion).add(h.position); held.add(forearm(w, V(-0.36, -0.32, zFore + 0.5))); }
  else { const h = place(hand(-1, [[1.1, 1.2, 0.7]], 0.6), V(-0.032, -0.036, 0.006), V(0, -1, 0), V(0, 0, -1), V(1, 0, 0)); h.rotateZ(0.14); h.rotateX(0.16); held.add(h); const w = V(0, -0.052, 0).applyQuaternion(h.quaternion).add(h.position); held.add(forearm(w, V(-0.34, -0.3, 0.44))); }
  /* ---- the rounds left, shown on the weapon itself: a small lit glass on its left flank that counts down with every shot ---- */
  let showCount = () => {}; if (o.display !== false) { let hwid = 0.02; for (const v of tp) if (Math.abs(v.z) < L * 0.14 && v.y > yTop - 0.09) hwid = Math.max(hwid, -v.x); const cv = document.createElement("canvas"); cv.width = 160; cv.height = 128; const cx = cv.getContext("2d"), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const box = new THREE.Group(), ds = long ? 0.78 : 0.5; box.scale.setScalar(ds); box.position.set(-(hwid + 0.004 + 0.026 * ds), yTop - 0.03 * ds - 0.004, long ? 0.03 : 0.012); box.rotation.set(-0.3, -0.55, 0.05); part(new THREE.BoxGeometry(0.058, 0.048, 0.012), new THREE.MeshStandardMaterial({ color: "#15161a", roughness: 0.4, metalness: 0.6 }), box, 0, 0, -0.007); part(new THREE.BoxGeometry(0.012, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: "#15161a", roughness: 0.5, metalness: 0.5 }), box, 0.022, -0.02, -0.014);
    const scr = part(new THREE.PlaneGeometry(0.052, 0.042), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }), box); held.add(box); let last = "";
    showCount = (n, max, label) => { const key = n + "/" + max + "/" + label; if (key === last) return; last = key; const low = max ? n <= max * 0.25 : n <= 3, col = low ? "#ff5a48" : o.displayColor || "#ffcf5a"; cx.clearRect(0, 0, 160, 128); cx.fillStyle = "rgba(6,8,10,.92)"; cx.fillRect(0, 0, 160, 128); cx.strokeStyle = col; cx.globalAlpha = 0.85; cx.lineWidth = 3; cx.strokeRect(5, 5, 150, 118); cx.globalAlpha = 1;
      cx.fillStyle = col; cx.shadowColor = col; cx.shadowBlur = 12; cx.textAlign = "center"; cx.font = "700 66px 'Trebuchet MS', sans-serif"; cx.fillText(String(n), 80, 76); cx.shadowBlur = 0; cx.font = "600 13px sans-serif"; cx.globalAlpha = 0.8; cx.fillText(label || "RDS", 80, 22); cx.globalAlpha = 1;
      if (max) { const k = Math.max(0, Math.min(1, n / max)), segs = 12; for (let i = 0; i < segs; i++) { cx.globalAlpha = i < Math.ceil(k * segs) ? 1 : 0.2; cx.fillRect(16 + i * 10.8, 96, 8, 12); } cx.globalAlpha = 1; } tex.needsUpdate = true; }; showCount(0, 0, ""); rig0.screen = scr; }
  /* ---- the flash at the muzzle ---- */
  const ftex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,236,170,.95)"); g.addColorStop(0.5, "rgba(255,150,40,.35)"); g.addColorStop(1, "rgba(255,90,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = "destination-in"; x.translate(64, 64); x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, r = i % 2 ? 26 : 64; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fillStyle = "#fff"; x.shadowColor = "#fff"; x.shadowBlur = 14; x.fill(); return new THREE.CanvasTexture(c); })();
  const fmat = new THREE.MeshBasicMaterial({ map: ftex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, opacity: 0, color: o.flash || "#ffd9a0" }), flash = new THREE.Group();
  { const pg = new THREE.PlaneGeometry(1, 1), a = new THREE.Mesh(pg, fmat), b = new THREE.Mesh(pg, fmat), c = new THREE.Mesh(pg, fmat); b.rotation.y = Math.PI / 2; b.position.z = -0.35; b.scale.set(1.5, 0.55, 1); c.rotation.set(Math.PI / 2, 0, Math.PI / 2); c.position.z = -0.35; c.scale.set(1.5, 0.55, 1); flash.add(a, b, c); flash.traverse((m) => { m.frustumCulled = false; }); } muzzle.add(flash); flash.scale.setScalar(0.001);
  const sway = new THREE.Group(), kick = new THREE.Group(); kick.add(held); sway.add(kick); scene.add(sway);
  const HIP = o.hip ? V(...o.hip) : long ? V(0.2, -0.2, -0.56) : V(0.14, -0.15, -0.42), ADS = o.ads ? V(...o.ads) : V(0, -(yTop + (o.sight ?? -0.012)), long ? -0.4 : -0.42), /* o.sight: how far above the top of the weapon the eye looks (negative looks through a sight frame) */ baseFov = camera.fov, zoom = o.zoom || (kind === "sniper" ? 0.4 : 0.74);
  const S = { t: 0, ph: 0, sx: 0, sy: 0, ads: 0, run: 0, kz: 0, kp: 0, ky: 0, kr: 0, vz: 0, vp: 0, vy: 0, vr: 0, flash: 0, reload: 0, reloadLen: 1, draw: 0.45, air: 0, land: 0, wasAir: false, fovNow: baseFov };
  const ov = stage.overlay(scene, cam), tmpQ = new THREE.Quaternion(), tmpV = V(), ndc = V();
  const rig = { scene, camera: cam, group: held, muzzle, state: S, kind,
    get aiming() { return S.ads > 0.6; }, get busy() { return S.reload > 0 || S.draw > 0; },
    /** Shown or hidden (hide it in third person, on a ladder, in a cutscene). */
    show(v = true) { ov.on = !!v; if (!v && Math.abs(camera.fov - baseFov) > 0.01) { camera.fov = baseFov; camera.updateProjectionMatrix(); } },
    /** The rounds left, shown on the weapon's own glass: count(27, 30). It turns red when the magazine is nearly empty. */
    count(n, max, label) { showCount(n, max, label); },
    /** One shot: the kick, the flash, the light on the weapon. power scales the kick (a pistol 0.7, a sniper 2). */
    fire(power = 1) { const a = 1 - S.ads * 0.55; S.vz += 1.5 * power * a; S.vp += 1.9 * power * a; S.vy += (Math.random() - 0.5) * 1.1 * power * a; S.vr += (Math.random() - 0.5) * 1.6 * power; S.flash = 0.055; flash.rotation.z = Math.random() * 6.283; flash.scale.setScalar((0.16 + Math.random() * 0.08) * (long ? 1 : 0.75) * Math.sqrt(power)); },
    /** The weapon dips out of sight and comes back, taking sec seconds. Returns false if it is already busy. */
    reload(sec = 1.6) { if (rig.busy) return false; S.reload = S.reloadLen = sec; return true; },
    /** Raise the weapon from below (after a swap or a spawn). */
    draw(sec = 0.45) { S.draw = sec; },
    /** Where the muzzle is in the world, for a tracer or a spark to start from. */
    muzzleWorld(out = V()) { muzzle.getWorldPosition(tmpV).project(cam); const d = 0.9, th = Math.tan((camera.fov * Math.PI) / 360); return out.set(tmpV.x * th * camera.aspect * d, tmpV.y * th * d, -d).applyMatrix4(camera.matrixWorld); },
    /** Every frame. s: { pace (metres a second), sprint, grounded, lookX, lookY (the mouse this frame), aim (held to aim), calm (0..1 stills the weapon) }. */
    update(dt, s = {}) { S.t += dt; cam.aspect = camera.aspect; const pace = s.pace || 0, mv = cl(pace / 5), wantAds = s.aim && !rig.busy && !s.sprint ? 1 : 0; S.ads += (wantAds - S.ads) * Math.min(1, dt * 11); S.run += ((s.sprint && mv > 0.3 && !wantAds ? 1 : 0) - S.run) * Math.min(1, dt * 7);
      const ads = S.ads * S.ads * (3 - 2 * S.ads), calm = 1 - 0.82 * ads; S.ph += dt * (2.2 + pace * 1.55) * (mv > 0.05 ? 1 : 0.35);
      /* the weapon trails the look and settles */
      S.sx += (cl(-(s.lookX || 0) * 0.0011, -0.07, 0.07) - S.sx) * Math.min(1, dt * 9); S.sy += (cl((s.lookY || 0) * 0.0011, -0.06, 0.06) - S.sy) * Math.min(1, dt * 9);
      /* the kick is a spring: thrown back and up, pulled home */
      for (const [p, v, st, dm] of [["kz", "vz", 150, 17], ["kp", "vp", 130, 15], ["ky", "vy", 120, 14], ["kr", "vr", 120, 13]]) { S[v] += (-st * S[p] - dm * S[v]) * dt; S[p] += S[v] * dt; }
      if (!s.grounded) { S.air = Math.min(1, S.air + dt * 4); S.wasAir = true; } else { if (S.wasAir) { S.land = 1; S.wasAir = false; } S.air = Math.max(0, S.air - dt * 6); } S.land = Math.max(0, S.land - dt * 4.5);
      const breath = Math.sin(S.t * 1.3), bobX = Math.sin(S.ph) * 0.011 * mv * calm * (1 + S.run), bobY = -Math.abs(Math.cos(S.ph)) * 0.013 * mv * calm * (1 + S.run * 0.8) + breath * 0.0022 * calm;
      let dip = 0, roll = 0; if (S.reload > 0) { S.reload = Math.max(0, S.reload - dt); const k2 = 1 - S.reload / S.reloadLen, e = Math.sin(Math.PI * cl(k2 / 0.28)) * (k2 < 0.14 ? 1 : 0) + (k2 >= 0.14 && k2 < 0.8 ? 1 : 0) + (k2 >= 0.8 ? 1 - cl((k2 - 0.8) / 0.2) : 0); dip = cl(e) * 0.2; roll = cl(e) * 0.75 + Math.sin(k2 * 19) * 0.03 * cl(e); }
      if (S.draw > 0) { S.draw = Math.max(0, S.draw - dt); dip += (S.draw / 0.45) * (S.draw / 0.45) * 0.34; }
      sway.position.set(mix(HIP.x, ADS.x, ads) + bobX + S.sx * 0.35 - S.run * 0.05, mix(HIP.y, ADS.y, ads) + bobY - dip - S.sy * 0.25 - S.run * 0.045 - S.air * 0.012 - Math.sin(S.land * Math.PI) * 0.022, mix(HIP.z, ADS.z, ads) + S.run * 0.03);
      sway.rotation.set(S.sy * 0.9 - dip * 2.2 - S.run * 0.16 + S.air * 0.05, S.sx * 1.1 + S.run * 0.55 + bobX * 1.2, -S.sx * 0.8 - roll + bobX * 2.2 * calm);
      kick.position.set(0, S.kp * 0.012, S.kz * 0.05); kick.rotation.set(S.kp * 0.07, S.ky * 0.05, S.kr * 0.04);
      if (S.flash > 0) { S.flash -= dt; fmat.opacity = S.flash > 0 ? 1 : 0; flashL.intensity = S.flash > 0 ? 6 : 0; muzzle.getWorldPosition(flashL.position); } else if (fmat.opacity) { fmat.opacity = 0; flashL.intensity = 0; flash.scale.setScalar(0.001); }
      /* the light of the world falls on the weapon as the player turns */
      tmpQ.copy(camera.quaternion).invert(); if (stage.sun) { sun.position.copy(stage.sun.position).sub(stage.sun.target.position).normalize().applyQuaternion(tmpQ); sun.color.copy(stage.sun.color); sun.intensity = stage.sun.intensity; } if (stage.hemi) { hemi.color.copy(stage.hemi.color); hemi.groundColor.copy(stage.hemi.groundColor); hemi.intensity = stage.hemi.intensity; }
      if (scene.environment !== stage.scene.environment) scene.environment = stage.scene.environment; scene.environmentIntensity = stage.scene.environmentIntensity ?? 1;
      const fv = baseFov * mix(1, zoom, ads); if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); } cam.fov = mix(o.fov || 54, (o.fov || 54) * 0.8, ads); cam.updateProjectionMatrix(); rig.zoom = mix(1, zoom, ads); return rig; },
    dispose() { ov.remove(); camera.fov = baseFov; camera.updateProjectionMatrix(); } };
  return rig;
}

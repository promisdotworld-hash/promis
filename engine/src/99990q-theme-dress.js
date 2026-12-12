/* ---------- a world's theme dressed in (12 Dec 2026, the owner: "de ska vara en riktigt degen värld") ----------
   bp.theme names a look the land and the plants alone cannot carry. "crypto": glowing candle-chart pillars in rising and falling rows,
   gold coins spinning in the air, neon rings. All drawn here (original shapes, no logos or real coins), kept clear of the start. */
function pkThemeDress(o = {}) {
  const { bp, scene, stage, H } = o; if (!bp || !scene || typeof H !== "function") return null; if (bp.theme === "japan") return pkThemeJapan(o); if (bp.theme === "volcano") return pkThemeVolcano(o); if (bp.theme !== "crypto") return null;
  const rnd = pkNkRng((bp.seed || 7) * 31 + 5), sp = bp.spawn || { x: 0, z: 0 }, half = (+bp.size || 240) / 2 - 12, root = new THREE.Group(); root.name = "theme-crypto"; scene.add(root);
  const lvl = bp.water && Number.isFinite(+bp.water.level) ? +bp.water.level : -1e9, h0 = H(sp.x, sp.z), ok = (x, z) => { if (Math.abs(x) > half || Math.abs(z) > half || Math.hypot(x - sp.x, z - sp.z) < 16) return false; const h = H(x, z); return h > lvl + 0.3 && Math.abs(h - h0) < 28 && Math.abs(H(x + 3, z) - h) < 3 && Math.abs(H(x, z + 3) - h) < 3; }; /* on the land: never over the void round a floating world, never on a cliff */
  const green = pkNkMat("#19d96a", { e: "#0fbf55", ei: 0.55, r: 0.35 }), red = pkNkMat("#e8243f", { e: "#c00a2a", ei: 0.5, r: 0.35 }), wick = pkNkMat("#e8e8f0", { e: "#ffffff", ei: 0.4 }), spin = [];
  /* candle charts: rows of candles that climb (mostly green) with a red one now and then, as a chart drawn in the land */
  for (let c = 0; c < 7; c++) { let x0 = 0, z0 = 0, t = 0; do { const a = rnd() * Math.PI * 2, d = 20 + rnd() * rnd() * (half - 26); x0 = sp.x + Math.cos(a) * d; z0 = sp.z + Math.sin(a) * d; t++; } while (!ok(x0, z0) && t < 80); if (!ok(x0, z0)) continue;
    const yaw = rnd() * Math.PI, n = 6 + Math.floor(rnd() * 6); let level = 1 + rnd() * 2;
    for (let i = 0; i < n; i++) { const up = rnd() < 0.72, h = 1 + rnd() * 2.6, x = x0 + Math.cos(yaw) * i * 1.7, z = z0 + Math.sin(yaw) * i * 1.7; if (!ok(x, z)) continue; const y = H(x, z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 1.1), up ? green : red); body.position.set(x, y + level + h / 2, z); body.castShadow = true; root.add(body);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h + 1.8, 6), wick); w.position.set(x, y + level + h / 2, z); root.add(w);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, level, 6), wick); base.position.set(x, y + level / 2, z); root.add(base);
      level = Math.max(0.6, level + (up ? h * 0.7 : -h * 0.6)); } }
  /* coins: thick gold discs with a raised rim, floating, spinning and bobbing */
  const gold = pkNkMat("#ffcf3a", { m: 0.85, r: 0.25, e: "#ffae00", ei: 0.35 }), rimG = new THREE.TorusGeometry(0.6, 0.07, 8, 28), discG = new THREE.CylinderGeometry(0.6, 0.6, 0.12, 28);
  for (let i = 0; i < 46; i++) { let x = 0, z = 0, t = 0; do { const a = rnd() * Math.PI * 2, d = 8 + rnd() * rnd() * (half - 10); x = sp.x + Math.cos(a) * d; z = sp.z + Math.sin(a) * d; t++; } while (!ok(x, z) && t < 60); if (!ok(x, z)) continue;
    const g = new THREE.Group(), disc = new THREE.Mesh(discG, gold), rim = new THREE.Mesh(rimG, gold); disc.rotation.x = Math.PI / 2; g.add(disc, rim); const y = H(x, z) + 1.6 + rnd() * 5; g.position.set(x, y, z); root.add(g); spin.push({ g, y, k: rnd() * 6, s: 1 + rnd() * 2 }); }
  /* neon rings standing in the land, magenta and cyan */
  for (let i = 0; i < 5; i++) { let x = 0, z = 0, t = 0; do { const a = rnd() * Math.PI * 2, d = 26 + rnd() * rnd() * (half - 30); x = sp.x + Math.cos(a) * d; z = sp.z + Math.sin(a) * d; t++; } while (!ok(x, z) && t < 20); if (!ok(x, z)) continue;
    const col = i % 2 ? "#3af0ff" : "#ff3af0", r = new THREE.Mesh(new THREE.TorusGeometry(5 + rnd() * 3, 0.32, 10, 48), pkNkMat(col, { e: col, ei: 2.2 })); r.position.set(x, H(x, z) + 5.5, z); r.rotation.y = rnd() * Math.PI; root.add(r); spin.push({ g: r, y: r.position.y, k: rnd() * 6, s: 0.15, ring: true }); }
  let t = 0; if (stage && stage.loop) stage.loop((dt) => { t += Math.min(0.1, dt || 0.016); for (const c of spin) { if (c.ring) { c.g.rotation.y += dt * c.s; continue; } c.g.rotation.y += dt * c.s; c.g.position.y = c.y + Math.sin(t * 1.4 + c.k) * 0.35; } });
  return { root, coins: spin.filter((c) => !c.ring).length };
}
/* japan: bamboo groves (instanced, tall, close, leaning a little, leaf tufts at the top), red gates on the way out from the start,
   stone lanterns in pairs and a small shrine on a stone base. Generic forms, drawn here. */
function pkThemeJapan(o) {
  const { bp, scene, H } = o, rnd = pkNkRng((bp.seed || 7) * 17 + 3), sp = bp.spawn || { x: 0, z: 0 }, half = (+bp.size || 240) / 2 - 12, root = new THREE.Group(); root.name = "theme-japan"; scene.add(root);
  const lvl = bp.water && Number.isFinite(+bp.water.level) ? +bp.water.level : -1e9, h0 = H(sp.x, sp.z), ok = (x, z, near = 10) => { if (Math.abs(x) > half || Math.abs(z) > half || Math.hypot(x - sp.x, z - sp.z) < near) return false; const h = H(x, z); return h > lvl + 0.3 && Math.abs(h - h0) < 30 && Math.abs(H(x + 2, z) - h) < 1.6 && Math.abs(H(x, z + 2) - h) < 1.6; };
  const pick = (dMin, dMax, near) => { for (let t = 0; t < 60; t++) { const a = rnd() * Math.PI * 2, d = dMin + rnd() * (dMax - dMin), x = sp.x + Math.cos(a) * d, z = sp.z + Math.sin(a) * d; if (ok(x, z, near)) return [x, z, a]; } return null; };
  /* bamboo */
  const stalks = [], tufts = [];
  for (let gI = 0; gI < 14; gI++) { const c = pick(14, half * 0.9, 12); if (!c) continue; const n = 10 + Math.floor(rnd() * 16), R = 3 + rnd() * 4;
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d; if (!ok(x, z, 8)) continue; const h = 7 + rnd() * 6, lean = (rnd() - 0.5) * 0.12, yaw = rnd() * 6.283; stalks.push({ x, z, y: H(x, z) - 0.2, h, lean, yaw, k: rnd() }); } }
  if (stalks.length) { const geo = new THREE.CylinderGeometry(0.07, 0.1, 1, 7, 6); geo.translate(0, 0.5, 0); const pa = geo.attributes.position; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i), ring = Math.abs(((y * 6) % 1) - 0.5) < 0.07 ? 1.18 : 1; pa.setX(i, pa.getX(i) * ring); pa.setZ(i, pa.getZ(i) * ring); } geo.computeVertexNormals();
    const mat = pkNkMat("#9fbf4a", { r: 0.5 }), im = new THREE.InstancedMesh(geo, mat, stalks.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
    const tg = new THREE.ConeGeometry(0.9, 2.2, 6, 1); const tm = pkNkMat("#5f8f2e", { r: 0.8 }), ti = new THREE.InstancedMesh(tg, tm, stalks.length * 2); let tn = 0;
    stalks.forEach((q, i) => { E.set(q.lean, q.yaw, q.lean * 0.6); Q.setFromEuler(E); V.set(q.x, q.y, q.z); S.set(1, q.h, 1); M.compose(V, Q, S); im.setMatrixAt(i, M); col.setHSL(0.2 + q.k * 0.05, 0.45, 0.42 + q.k * 0.12); im.setColorAt(i, col);
      for (let j = 0; j < 2; j++) { const up = new THREE.Vector3(0, q.h * (0.78 + j * 0.16), 0).applyQuaternion(Q); E.set(0.5 + rnd() * 0.5, rnd() * 6.283, 0); const Q2 = new THREE.Quaternion().setFromEuler(E); V.set(q.x + up.x, q.y + up.y, q.z + up.z); const s2 = 0.8 + rnd() * 0.6; S.set(s2, s2, s2 * 0.5); M.compose(V, Q2, S); ti.setMatrixAt(tn++, M); } });
    ti.count = tn; im.castShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; root.add(im, ti); }
  const red = pkNkMat("#c8321e", { r: 0.55 }), black = pkNkMat("#1e1a18", { r: 0.6 }), stone = pkNkMat("#8f8a80", { r: 0.95 }), wood = pkNkMat("#6b4a2e", { r: 0.8 }), glow = pkNkMat("#ffd38a", { e: "#ffb04a", ei: 1.6 });
  const gate = (x, z, yaw, s = 1) => { const g = new THREE.Group(), y = H(x, z); for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.32 * s, 5.4 * s, 12), red); p.position.set(sx * 2.2 * s, 2.7 * s, 0); p.castShadow = true; const f = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * s, 0.4 * s, 0.4 * s, 12), black); f.position.set(sx * 2.2 * s, 0.2 * s, 0); g.add(p, f); }
      const nuki = new THREE.Mesh(new THREE.BoxGeometry(5.6 * s, 0.32 * s, 0.3 * s), red); nuki.position.y = 4.3 * s; const kasa = new THREE.Mesh(new THREE.BoxGeometry(7 * s, 0.4 * s, 0.6 * s), black); kasa.position.y = 5.5 * s; const sh = new THREE.Mesh(new THREE.BoxGeometry(6.4 * s, 0.32 * s, 0.45 * s), red); sh.position.y = 5.2 * s; g.add(nuki, kasa, sh);
      for (const sx of [-1, 1]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 0.4 * s, 0.6 * s), black); tip.position.set(sx * 3.7 * s, 5.68 * s, 0); tip.rotation.z = sx * 0.28; g.add(tip); }
      g.position.set(x, y - 0.1, z); g.rotation.y = yaw; root.add(g); return g; };
  const lantern = (x, z) => { const g = new THREE.Group(), y = H(x, z), parts = [[0.45, 0.25, 0.12, stone], [0.16, 1.1, 0.8, stone], [0.4, 0.2, 1.45, stone], [0.32, 0.5, 1.8, glow], [0.6, 0.25, 2.15, stone], [0.12, 0.3, 2.42, stone]]; for (const [r, h, yy, m] of parts) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r * (m === stone && yy > 2 ? 0.4 : 1), r, h, 6), m); c.position.y = yy; c.castShadow = true; g.add(c); } g.position.set(x, y - 0.05, z); root.add(g); };
  /* gates in a row leading out from the start, then a shrine where they end */
  const way = pick(26, Math.min(70, half * 0.7), 20); if (way) { const a = Math.atan2(way[1] - sp.z, way[0] - sp.x), yaw = Math.PI / 2 - a; let last = null;
    for (let i = 0; i < 5; i++) { const d = 12 + i * 6.5, x = sp.x + Math.cos(a) * d, z = sp.z + Math.sin(a) * d; if (!ok(x, z, 8)) break; gate(x, z, yaw, 0.9); last = [x, z]; for (const sx of [-1, 1]) if (i % 2 === 0) { const lx = x + Math.cos(a + Math.PI / 2) * 4.2 * sx, lz = z + Math.sin(a + Math.PI / 2) * 4.2 * sx; if (ok(lx, lz, 6)) lantern(lx, lz); } }
    if (last) { const d = Math.hypot(last[0] - sp.x, last[1] - sp.z) + 11, x = sp.x + Math.cos(a) * d, z = sp.z + Math.sin(a) * d; if (ok(x, z, 10)) { const g = new THREE.Group(), y = H(x, z); const base = new THREE.Mesh(new THREE.BoxGeometry(9, 1.2, 7), stone); base.position.y = 0.4; g.add(base);
        for (const [px, pz] of [[-3.6, -2.6], [3.6, -2.6], [-3.6, 2.6], [3.6, 2.6]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.6, 10), red); p.position.set(px, 2.8, pz); g.add(p); }
        const hall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3, 4.6), wood); hall.position.y = 2.5; g.add(hall); const roof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.6, 4, 1), black); roof.position.y = 5.6; roof.rotation.y = Math.PI / 4; roof.scale.set(1.35, 1, 1); g.add(roof); const top = new THREE.Mesh(new THREE.BoxGeometry(7, 0.35, 0.5), black); top.position.y = 6.8; g.add(top);
        g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); g.position.set(x, y - 0.2, z); g.rotation.y = yaw; root.add(g); } } }
  /* a few more gates and lanterns standing alone in the land */
  for (let i = 0; i < 3; i++) { const c = pick(40, half * 0.9, 20); if (c) gate(c[0], c[1], rnd() * Math.PI, 0.8 + rnd() * 0.5); }
  for (let i = 0; i < 10; i++) { const c = pick(12, half * 0.8, 10); if (c) lantern(c[0], c[1]); }
  return { root, bamboo: stalks.length };
}
/* volcano: a great smoking cone beyond the land in the direction the hero looks (backdrop, no collision), lava streaks down its sides,
   a glowing crater, a plume of dark smoke, glowing cracks in the ground near the start (never under it) and embers rising round the hero. */
function pkDotTex() { if (pkDotTex.t) return pkDotTex.t; let t = null; try { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,0.7)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); t = new THREE.CanvasTexture(c); } catch (e) {} return (pkDotTex.t = t); } /* a soft round dot, so embers are sparks and not squares */
function pkThemeVolcano(o) {
  const { bp, scene, stage, camera, H } = o, rnd = pkNkRng((bp.seed || 7) * 13 + 11), sp = bp.spawn || { x: 0, z: 0 }, half = (+bp.size || 240) / 2, root = new THREE.Group(); root.name = "theme-volcano"; scene.add(root);
  const yaw = +sp.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw), D = half + 70, cx = sp.x + fx * D, cz = sp.z + fz * D, base = H(sp.x, sp.z) - 6, R = 90, HT = 85;
  const lava = new THREE.MeshStandardMaterial({ color: "#3a0d02", emissive: new THREE.Color("#ff4a12"), emissiveIntensity: 1.8, roughness: 0.5, toneMapped: false });
  const cg = new THREE.CylinderGeometry(14, R, HT, 48, 12, true), pa = cg.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), a = Math.atan2(z, x), k = 1 + 0.12 * Math.sin(a * 5 + y * 0.05) + 0.06 * Math.sin(a * 13); pa.setX(i, x * k); pa.setZ(i, z * k); } cg.computeVertexNormals();
  const cone = new THREE.Mesh(cg, pkNkMat("#2a2220", { r: 0.95 })); cone.position.set(cx, base + HT / 2, cz); root.add(cone);
  const crater = new THREE.Mesh(new THREE.CircleGeometry(14.5, 32), lava); crater.rotation.x = -Math.PI / 2; crater.position.set(cx, base + HT - 3, cz); root.add(crater);
  const cl = new THREE.PointLight("#ff5a1a", 6, 260, 1.2); cl.position.set(cx, base + HT + 12, cz); root.add(cl);
  /* lava streaks: thin glowing ribbons running down the cone's face toward the land */
  for (let i = 0; i < 7; i++) { const a = Math.atan2(sp.z - cz, sp.x - cx) + (rnd() - 0.5) * 1.6, pos = [], idx = [], wdt = 2 + rnd() * 3; let w = 0;
    for (let j = 0; j <= 14; j++) { const t = j / 14, r = 14 + (R - 14) * t, y = HT - HT * t, wob = Math.sin(t * 9 + i) * 0.05, aa = a + wob, px = cx + Math.cos(aa) * (r + 1.2), pz = cz + Math.sin(aa) * (r + 1.2), nx = -Math.sin(aa), nz = Math.cos(aa), ww = wdt * (0.5 + t); pos.push(px + nx * ww, base + y, pz + nz * ww, px - nx * ww, base + y, pz - nz * ww); if (j) { const n = (j - 1) * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); } w++; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, lava); m.material.side = THREE.DoubleSide; root.add(m); }
  /* smoke plume: dark soft balls rising and growing, recycled */
  const smokeM = new THREE.MeshStandardMaterial({ color: "#2b2522", roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }), puffs = [], pg = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(pg, smokeM); root.add(m); puffs.push({ m, t: i / 26, a: rnd() * 6.283, s: 0.6 + rnd() * 0.6 }); }
  /* glowing cracks in the ground near the start: draped ribbons, 9 to 40 m out */
  const crackM = new THREE.MeshStandardMaterial({ color: "#2a0802", emissive: new THREE.Color("#ff3a0a"), emissiveIntensity: 1.5, toneMapped: false });
  for (let i = 0; i < 14; i++) { let x = sp.x + (rnd() - 0.5) * 80, z = sp.z + (rnd() - 0.5) * 80; if (Math.hypot(x - sp.x, z - sp.z) < 9) continue; let a = rnd() * 6.283; const pos = [], idx = [];
    for (let j = 0; j < 9; j++) { const w = 0.22 * (1 - j / 10) + 0.05, nx = -Math.sin(a), nz = Math.cos(a), y = H(x, z) + 0.06; pos.push(x + nx * w, y, z + nz * w, x - nx * w, y, z - nz * w); if (j) { const n = (j - 1) * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); } x += Math.cos(a) * 1.4; z += Math.sin(a) * 1.4; a += (rnd() - 0.5) * 0.9; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, crackM); m.material.side = THREE.DoubleSide; root.add(m); }
  /* embers: glowing points drifting up round the camera */
  const N = 260, eg = new THREE.BufferGeometry(), ep = new Float32Array(N * 3), seed = new Float32Array(N); for (let i = 0; i < N; i++) { ep[i * 3] = (rnd() - 0.5) * 70; ep[i * 3 + 1] = rnd() * 30; ep[i * 3 + 2] = (rnd() - 0.5) * 70; seed[i] = rnd(); } eg.setAttribute("position", new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eg, new THREE.PointsMaterial({ map: pkDotTex(), alphaTest: 0.02, color: "#ff8a3a", size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); embers.frustumCulled = false; root.add(embers);
  let t = 0; if (stage && stage.loop) stage.loop((dt) => { dt = Math.min(0.1, dt || 0.016); t += dt; lava.emissiveIntensity = 1.6 + Math.sin(t * 1.1) * 0.35; crackM.emissiveIntensity = 1.3 + Math.sin(t * 2.3) * 0.4;
    for (const p of puffs) { p.t = (p.t + dt * 0.035) % 1; const k = p.t, r = 6 + k * 40; p.m.position.set(cx + Math.cos(p.a + k * 2) * k * 26 + k * k * 60, base + HT + 4 + k * 130, cz + Math.sin(p.a + k * 2) * k * 26); p.m.scale.setScalar(r * p.s); }
    const c = camera ? camera.position : { x: sp.x, y: H(sp.x, sp.z), z: sp.z }; embers.position.set(c.x, c.y - 8, c.z); for (let i = 0; i < N; i++) { let y = ep[i * 3 + 1] + dt * (1.2 + seed[i] * 2.4); if (y > 30) y = 0; ep[i * 3 + 1] = y; ep[i * 3] += Math.sin(t * 0.7 + seed[i] * 40) * dt * 0.6; } eg.attributes.position.needsUpdate = true; });
  return { root, cone: [cx, cz] };
}
/* a night you can see in: moonlight from above and a cool fill from the sky, so the ground and the hero read (haunted and city nights were black) */
function pkNightFill(o = {}) { const { bp, scene } = o; if (!bp || !scene || !bp.style || bp.style.time !== "night") return null; const sky = (bp.style.sky && bp.style.sky[1]) || "#3a4688";
  const hemi = new THREE.HemisphereLight(new THREE.Color(sky).lerp(new THREE.Color("#9fb0ff"), 0.5), "#2a2638", 1.1), moon = new THREE.DirectionalLight("#b8c6ff", 0.7); moon.position.set(-60, 120, 40); hemi.name = "night-fill"; scene.add(hemi, moon); return { hemi, moon }; }
try { (globalThis.__pkTest ||= {}).themeDress = pkThemeDress; globalThis.__pkTest.nightFill = pkNightFill; } catch (e) {}

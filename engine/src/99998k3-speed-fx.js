/* ---------- speed you can see (12 Dec 2026, the owner, after a racing clip from another studio: "kolla skillnaden på kvaliten") ----------
   A drive or a race now looks fast, not only is fast:
   - the camera's field of view widens with speed and a little more on a boost;
   - speed lines stream past the camera from the edges of the view (never across the middle), only at speed;
   - two light trails ribbon out behind the car's rear lights;
   - flames at the exhausts, longer when pushing and long and white-hot on a boost;
   - sparks spray from the rear wheels while drifting and on a hard landing.
   All drawn here, additive and unlit, a few hundred vertices in all, cheap enough for a phone. pkSpeedFx({ scene, camera, stage, veh })
   reads the vehicle each frame (x, y, z, yaw, v, drifting, air and its drive's top speed and boost) and returns { dispose }. */
function pkSpeedFx(o = {}) {
  const { scene, camera, stage, veh } = o; if (!scene || !camera || !stage || !stage.loop || !veh || typeof THREE === "undefined") return null;
  const T = THREE, root = new T.Group(); root.name = "speed-fx"; root.frustumCulled = false; scene.add(root);
  const add = (c, o2 = 1) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o2, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide });
  const fov0 = camera.fov || 60, phone = typeof PK_SMALL !== "undefined" && PK_SMALL;
  /* speed lines: segments in a tube round the view axis, in camera space, moving toward and past the camera */
  const NL = phone ? 46 : 80, lp = new Float32Array(NL * 6), lc = new Float32Array(NL * 6), lines = [];
  for (let i = 0; i < NL; i++) lines.push({ a: Math.random() * 6.283, r: 2.2 + Math.random() * 2.8, z: -Math.random() * 60, len: 2 + Math.random() * 5, s: 0.7 + Math.random() * 0.6 });
  const lg = new T.BufferGeometry(); lg.setAttribute("position", new T.BufferAttribute(lp, 3)); lg.setAttribute("color", new T.BufferAttribute(lc, 3));
  const lineM = new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, toneMapped: false });
  const lineObj = new T.LineSegments(lg, lineM); lineObj.frustumCulled = false; lineObj.renderOrder = 999; camera.add(lineObj); if (!camera.parent) scene.add(camera);
  /* light trails: a ribbon per rear light, the last N places, fading to nothing at the tail */
  const N = phone ? 18 : 28, trails = ["#ff3a5a", "#3ae0ff"].map((col) => { const pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2), idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new T.ShaderMaterial({ uniforms: { c: { value: new T.Color(col) }, k: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false,
      vertexShader: "attribute float al; varying float vA; void main(){ vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 c; uniform float k; varying float vA; void main(){ gl_FragColor = vec4(c * 1.6, vA * k); }" });
    g.setAttribute("al", new T.BufferAttribute(al, 1)); const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; root.add(mesh); return { pos, al, g, m, pts: [] }; });
  /* exhaust flames: an outer cone and a hot core per pipe */
  const flames = [-1, 1].map(() => { const g = new T.Group(), outer = new T.Mesh(new T.ConeGeometry(0.16, 1, 10, 1, true), add("#ff7a1a", 0.85)), core = new T.Mesh(new T.ConeGeometry(0.08, 0.7, 8, 1, true), add("#fff2c0", 0.95));
    for (const m of [outer, core]) { m.geometry.translate(0, -0.5, 0); m.rotation.x = -Math.PI / 2; } g.add(outer, core); root.add(g); return { g, outer, core }; });
  /* sparks: points thrown from the rear wheels, falling and fading */
  const NS = phone ? 60 : 120, sp = new Float32Array(NS * 3), sv = [], sg = new T.BufferGeometry(); for (let i = 0; i < NS; i++) { sv.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, t: 0 }); sp[i * 3 + 1] = -999; }
  sg.setAttribute("position", new T.BufferAttribute(sp, 3)); const sparkM = new T.PointsMaterial({ color: "#ffb84a", size: 0.14, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  try { if (typeof pkDotTex === "function" && pkDotTex()) { sparkM.map = pkDotTex(); sparkM.alphaTest = 0.02; sparkM.size = 0.24; } } catch (e) {}
  const sparks = new T.Points(sg, sparkM); sparks.frustumCulled = false; root.add(sparks); let si = 0;
  const spark = (x, y, z, fx, fz, hot) => { const q = sv[si]; si = (si + 1) % NS; const side = (Math.random() - 0.5) * 2; q.x = x; q.y = y; q.z = z; q.vx = -fx * (3 + Math.random() * 4) + fz * side * 2.5; q.vz = -fz * (3 + Math.random() * 4) - fx * side * 2.5; q.vy = 1.5 + Math.random() * 3; q.t = hot ? 0.5 : 0.35; };
  let wasAir = false, t = 0, kFx = 0, fovNow = fov0;
  const off = stage.loop((dt) => { dt = Math.min(0.05, dt || 0.016); t += dt;
    const D = veh.drive || {}, top = Math.max(8, +D.top || +(D.phys && D.phys.top) || 27), speed = Math.abs(+veh.v || 0), r = Math.min(1, speed / top), boost = (+D.boostT || +(D.phys && D.phys.boostT) || 0) > 0;
    kFx += ((r > 0.35 ? (r - 0.35) / 0.65 : 0) + (boost ? 0.35 : 0) - kFx) * Math.min(1, dt * 5); const k = Math.min(1.2, kFx);
    /* field of view */
    const want = fov0 + r * 14 + (boost ? 7 : 0); fovNow += (want - fovNow) * Math.min(1, dt * 3); if (Math.abs(camera.fov - fovNow) > 0.05) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
    /* speed lines */
    lineM.opacity = Math.min(0.75, k * 0.7); if (lineM.opacity > 0.01) { const v = 25 + speed * 2.2 + (boost ? 30 : 0);
      for (let i = 0; i < NL; i++) { const L = lines[i]; L.z += v * L.s * dt; if (L.z > 2) { L.z = -50 - Math.random() * 15; L.a = Math.random() * 6.283; L.r = 2.2 + Math.random() * 2.8; }
        const cx = Math.cos(L.a) * L.r, cy = Math.sin(L.a) * L.r * 0.62, ln = L.len * (0.6 + k), j = i * 6; lp[j] = cx; lp[j + 1] = cy; lp[j + 2] = L.z; lp[j + 3] = cx; lp[j + 4] = cy; lp[j + 5] = L.z - ln;
        const b = boost ? 1 : 0.75; lc[j] = 0.75 * b; lc[j + 1] = 0.9 * b; lc[j + 2] = 1 * b; lc[j + 3] = 0; lc[j + 4] = 0; lc[j + 5] = 0; }
      lg.attributes.position.needsUpdate = true; lg.attributes.color.needsUpdate = true; }
    /* the car's frame */
    const yaw = +veh.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), x = +veh.x || 0, y = (+veh.y || 0), z = +veh.z || 0, back = 1.05;
    /* light trails */
    trails.forEach((tr, n) => { const s = n ? 1 : -1, px = x - fx * back + rx * 0.42 * s, pz = z - fz * back + rz * 0.42 * s, py = y + 0.42; tr.pts.unshift([px, py, pz]); if (tr.pts.length > N) tr.pts.length = N;
      for (let i = 0; i < N; i++) { const p = tr.pts[Math.min(i, tr.pts.length - 1)], w = 0.1 * (1 - i / N), j = i * 6; tr.pos[j] = p[0]; tr.pos[j + 1] = p[1] + w; tr.pos[j + 2] = p[2]; tr.pos[j + 3] = p[0]; tr.pos[j + 4] = p[1] - w; tr.pos[j + 5] = p[2]; tr.al[i * 2] = tr.al[i * 2 + 1] = (1 - i / N) * (i < tr.pts.length ? 1 : 0); }
      tr.g.attributes.position.needsUpdate = true; tr.g.attributes.al.needsUpdate = true; tr.m.uniforms.k.value = Math.min(1, 0.15 + k * 0.9); });
    /* exhaust flames */
    flames.forEach((f, n) => { const s = n ? 1 : -1; f.g.position.set(x - fx * (back + 0.1) + rx * 0.28 * s, y + 0.32, z - fz * (back + 0.1) + rz * 0.28 * s); f.g.rotation.set(0, yaw + Math.PI, 0);
      const len = 0.15 + r * 0.5 + (boost ? 1.1 : 0) + Math.sin(t * 40 + n) * 0.08 * (0.3 + r); f.outer.scale.set(1 + (boost ? 0.4 : 0), len, 1 + (boost ? 0.4 : 0)); f.core.scale.set(1, len * 0.8, 1);
      f.outer.material.color.set(boost ? "#5ac8ff" : "#ff7a1a"); f.g.visible = speed > 0.5; });
    /* sparks: drifting, and a hard landing */
    const land = wasAir && !veh.air; wasAir = !!veh.air;
    if ((veh.drifting && speed > 4) || land) { const n = land ? 18 : phone ? 2 : 4; for (let i = 0; i < n; i++) { const s = Math.random() < 0.5 ? -1 : 1; spark(x - fx * back + rx * 0.6 * s, y + 0.15, z - fz * back + rz * 0.6 * s, fx, fz, land); } }
    for (let i = 0; i < NS; i++) { const q = sv[i]; if (q.t <= 0) { sp[i * 3 + 1] = -999; continue; } q.t -= dt; q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; sp[i * 3] = q.x; sp[i * 3 + 1] = q.t > 0 ? q.y : -999; sp[i * 3 + 2] = q.z; }
    sg.attributes.position.needsUpdate = true; });
  return { root, get k() { return kFx; }, get fov() { return fovNow; }, lines: lineObj, trails, flames, sparks,
    dispose() { try { if (typeof off === "function") off(); } catch (e) {} try { camera.remove(lineObj); scene.remove(root); camera.fov = fov0; camera.updateProjectionMatrix(); } catch (e) {}
      root.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); lg.dispose(); lineM.dispose(); } };
}
try { (globalThis.__pkTest ||= {}).speedFx = pkSpeedFx; } catch (e) {}

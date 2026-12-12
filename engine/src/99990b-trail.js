/* ---------- a blade's trail ----------
   A blow leaves a thin ribbon of light where the blade went: the last ~0.15 s of the edge, bright at the blade and fading to nothing behind it,
   tinted by the weapon, drawn additively so it glows without hiding anything. With a weapon's tip (the hero's own sword) it follows the real
   edge; without one it sweeps a short, narrow arc in front of the hero, right to left at chest height. pkSpark makes a small hit spark. */
function pkTrail(scene, o = {}) {
  const N = 18, life = o.life || 0.16, pos = new Float32Array(N * 2 * 3), alpha = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("a", new THREE.BufferAttribute(alpha, 1)); g.setIndex(idx);
  const col = new THREE.Color(o.color || "#cfe8ff"), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: col } },
    vertexShader: "attribute float a; varying float va; void main(){ va = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 c; varying float va; void main(){ gl_FragColor = vec4(c * va * 1.4, va); }" });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  const hist = []; let t = -1, arc = null; const A = new THREE.Vector3(), B = new THREE.Vector3();
  const api = {
    mesh,
    /** a blow begins: from now the edge is followed (getEdge(a, b) fills the blade's base and tip and returns true), or an arc is swept around `at` facing `yaw` */
    start(at, yaw, getEdge) { t = 0; hist.length = 0; arc = { x: at.x, y: at.y, z: at.z, yaw, edge: getEdge || null }; mesh.visible = true; },
    tint(c) { col.set(c); },
    update(dt) { if (t < 0) return; t += dt; const k = t / 0.2;
      let ok = false; if (arc.edge && k < 1) ok = arc.edge(A, B);
      if (!ok && k < 1) { const sw = 1.1 - k * 2.2, ang = arc.yaw + sw, r0 = 0.5, r1 = 1.35, y = arc.y + 1.05 + Math.sin(k * Math.PI) * 0.15 - k * 0.25; A.set(arc.x + Math.sin(ang) * r0, y, arc.z + Math.cos(ang) * r0); B.set(arc.x + Math.sin(ang) * r1, y + 0.1, arc.z + Math.cos(ang) * r1); }
      if (k < 1) { hist.unshift({ a: A.clone(), b: B.clone(), t }); if (hist.length > N) hist.length = N; }
      let n = 0; for (let i = 0; i < N; i++) { const h = hist[Math.min(i, hist.length - 1)]; if (!h) break; const age = t - h.t, f = Math.max(0, 1 - age / life) * (1 - i / N); const j = i * 6; pos[j] = h.b.x; pos[j + 1] = h.b.y; pos[j + 2] = h.b.z; pos[j + 3] = h.a.x + (h.b.x - h.a.x) * 0.55; pos[j + 4] = h.a.y + (h.b.y - h.a.y) * 0.55; pos[j + 5] = h.a.z + (h.b.z - h.a.z) * 0.55; alpha[i * 2] = f * 0.9; alpha[i * 2 + 1] = 0; n++; }
      g.attributes.position.needsUpdate = true; g.attributes.a.needsUpdate = true;
      if (t > 0.2 + life) { t = -1; mesh.visible = false; } },
    dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); } };
  return api;
}
/** a small spark where a blow lands: a few short bright streaks thrown out and gone in a quarter second */
function pkSpark(scene, at, color = "#fff4d8") { const n = 10, pos = new Float32Array(n * 6), vel = [], g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 4); vel.push(v); pos.set([at.x, at.y, at.z, at.x, at.y, at.z], i * 6); }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.frustumCulled = false; scene.add(m);
  let t = 0; return { update(dt) { t += dt; for (let i = 0; i < n; i++) { const v = vel[i], j = i * 6; pos[j] += v.x * dt; pos[j + 1] += v.y * dt; pos[j + 2] += v.z * dt; pos[j + 3] = pos[j] - v.x * 0.035; pos[j + 4] = pos[j + 1] - v.y * 0.035; pos[j + 5] = pos[j + 2] - v.z * 0.035; v.y -= 9 * dt; } g.attributes.position.needsUpdate = true; m.material.opacity = Math.max(0, 1 - t / 0.25); if (t > 0.25) { m.removeFromParent(); g.dispose(); m.material.dispose(); return false; } return true; } }; }

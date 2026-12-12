/* ---------- winged creatures and fire ----------
   wingRig flies a creature bone by bone. It needs a skeleton with wing_l, tip_l, wing_r, tip_r (the +x wing is "l"), and uses head, leg_l, leg_r and
   tail0, tail1, ... (and tail_end) when they are there; every bone at rest unturned, the creature standing upright facing +z (scripts/rig-dragon.mjs
   makes such a skeleton; scripts/rig-wyrm.py makes one for a four-legged dragon whose wings are laid flat: give that one tilt 0.3 and neck 0.3). One number, air, carries her from standing on the ground (0) to full flight (1): the body tips forward, the wings open,
   the neck levels, the legs draw back and the tail streams out behind.
   flameStream is fire that pours: a jet of flame that licks, thins and turns to smoke, with sparks, for a dragon, a torch, a burner or a wreck. */
function wingRig(ch, o = {}) {
  const g = ch.group, B = (n) => g.getObjectByName(n), W = { l: B("wing_l"), r: B("wing_r"), tl: B("tip_l"), tr: B("tip_r"), head: B("head"), legs: [B("leg_l"), B("leg_r"), B("hind_l"), B("hind_r")].filter(Boolean), tail: [] };
  for (let i = 0; i < 16; i++) { const b = B("tail" + i); if (!b) break; W.tail.push(b); }
  if (!W.l || !W.r) { /* a creature without wing bones still flies: the rig keeps its shape, the body banks and bobs, and its own clips play */ console.warn("[promis-kit] kit.wings: this model has no wing_l / wing_r bones, so its wings will not beat"); let ph = 0; const rig = { bones: W, state: {}, riding: false, seat() {}, mouth(pos, dir) { ch.group.updateWorldMatrix(true, false); pos.set(0, 1, 2).applyMatrix4(ch.group.matrixWorld); if (dir) dir.set(0, -0.2, 1).transformDirection(ch.group.matrixWorld); return true; }, update(dt, s = {}) { ph += dt * 2; if (ch.animate) ch.animate(dt, (s.speed || 0) > 1 ? 1 : 0, 0, 0, { air: !!s.air }); } }; return rig; }
  const tilt = o.tilt ?? 1.1, off = o.offset || [0, -1.6, -4.6], V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  const ax = V(), up = V(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), q1 = Q(), q2 = Q(), q3 = Q(), prev = Q(), m4 = new THREE.Matrix4(), fv = V(), rr = V(), uu = V();
  const basis = (f, u, out) => { rr.crossVectors(u, f).normalize(); uu.crossVectors(f, rr); return out.makeBasis(rr, uu, f); };
  /* where the tail's joints rest, read from the skin itself */
  let sk = null; g.traverse((m) => { if (m.isSkinnedMesh && !sk) sk = m.skeleton; });
  const at = (b) => { const i = sk ? sk.bones.indexOf(b) : -1; return i < 0 ? null : V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); };
  const tp = W.tail.map(at), end = B("tail_end") ? at(B("tail_end")) : null, rest = [];
  for (let i = 0; i < W.tail.length; i++) { const a = tp[i], b = tp[i + 1] || end, d = a && b ? b.clone().sub(a) : i ? tp[i].clone().sub(tp[i - 1]) : V().set(0, 0, -1); rest.push(basis(d.normalize(), Y, new THREE.Matrix4()).clone().transpose()); }
  const S = { ph: 0, amp: 0.3, t: 0, cyc: 0, look: 0, lag: 0, air: o.air ?? 1, gliding: false, bob: 0, fold: (o.air ?? 1) < 0.02 ? 1 : 0 }, seat = o.rider ? { obj: o.rider, f: o.seatFlight || [0, 4.75, 2.13], g: o.seatGround || [0, 5.1, 0.85] } : null;
  if (seat) g.add(seat.obj); g.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
  const rig = { bones: W, state: S, riding: !!seat,
    /** Put the rider back in the seat (after he has walked away: add his group to the scene yourself to take him off, and set rig.riding = false). */
    seat() { if (seat) { g.add(seat.obj); rig.riding = true; } },
    /** s: { air 0..1, pitch, roll, speed, cruise, brake 0..1, effort 0..1 }. Call after the character's own animate(). */
    update(dt, s = {}) { const air = S.air = cl(s.air ?? 1), T = tilt * air, pitch = s.pitch || 0, roll = s.roll || 0, speed = s.speed ?? 24, cruise = s.cruise || 24, brake = cl(s.brake || 0), effort = cl(s.effort || 0); S.t += dt; S.cyc += dt;
      ax.set(0, Math.sin(T), Math.cos(T)); up.set(0, Math.cos(T), -Math.sin(T));
      /* how hard she works: hard in a climb and when she brakes, hardly at all in a stoop, and on the level a few beats and then a long glide */
      const dive = cl((-pitch - 0.12) / 0.6), level = Math.abs(pitch) < 0.16 && brake < 0.2 && effort < 0.3; S.gliding = level && S.cyc % 7.5 > 3.9;
      let power = S.gliding ? 0.06 : cl(0.6 + pitch * 1.4 + brake * 0.8 + effort * 0.5 - dive * 0.95, 0.04, 1.45); if (air < 0.02 && effort < 0.1) power = 0.03; S.amp += (power - S.amp) * Math.min(1, dt * 2.6); S.ph += dt * (4.1 + S.amp * 2.7 + brake * 1.4);
      /* her wings stay wide until her feet are down, then fold; they open again the moment she means to fly */
      S.fold += ((air < 0.02 && effort < 0.1 ? 1 : 0) - S.fold) * Math.min(1, dt * (air < 0.02 && effort < 0.1 ? 1.6 : 7)); const fd = S.fold * S.fold * (3 - 2 * S.fold);
      const beat = Math.sin(S.ph) + 0.22 * Math.sin(S.ph * 2), gl = S.gliding ? 1 : 0;
      const a = mix(0.12 + dive * 0.24 + gl * 0.07 - brake * 0.05, -0.1, fd) + beat * 0.5 * S.amp, tip = mix(0.08 - dive * 0.15, -0.12, fd) + Math.sin(S.ph - 1.05) * 0.52 * S.amp;
      const sw = mix(0.05 + dive * 0.74 + cl((speed - cruise) / cruise) * 0.14 - brake * 0.14, 1.02, fd), tsw = mix(dive * 0.5, 0.9, fd);
      W.l.quaternion.setFromAxisAngle(up, sw).multiply(q1.setFromAxisAngle(ax, a)); W.r.quaternion.setFromAxisAngle(up, -sw).multiply(q1.setFromAxisAngle(ax, -a));
      if (W.tl && W.tr) { W.tl.quaternion.setFromAxisAngle(up, tsw).multiply(q1.setFromAxisAngle(ax, tip)); W.tr.quaternion.setFromAxisAngle(up, -tsw).multiply(q1.setFromAxisAngle(ax, -tip)); }
      /* she looks into her turns in the air, and about her on the ground */
      S.look += (cl(roll * 0.6, -0.5, 0.5) * air + Math.sin(S.t * 0.45) * 0.28 * (1 - air) - S.look) * Math.min(1, dt * 3);
      if (W.head) W.head.quaternion.setFromAxisAngle(X, (o.neck ?? -0.9) * air - pitch * 0.25 * air + Math.sin(S.ph - 0.8) * 0.04 * S.amp + (s.nod || 0)).premultiply(q1.setFromAxisAngle(up, -S.look));
      const leg = 0.62 * air - Math.sin(Math.PI * air) * 0.6 + Math.sin(S.ph - 1.4) * 0.05 * air; for (const l of W.legs) l.quaternion.setFromAxisAngle(X, leg);
      /* the tail streams behind, lags the turn and carries each wingbeat down its length; on the ground it rests where it lay and sways */
      S.lag += (roll - S.lag) * Math.min(1, dt * 1.6); prev.identity(); const n = W.tail.length;
      for (let i = 0; i < n; i++) { const k = (i + 1) / n, yaw = Math.sin(S.t * 1.5 - i * 0.75) * 0.2 * k + S.lag * 0.55 * k, dip = -0.16 + 0.05 * i + Math.sin(S.ph - 0.9 - i * 0.55) * 0.13 * S.amp * k - pitch * 0.3 * k;
        fv.set(Math.sin(yaw) * Math.cos(dip), Math.sin(dip), -Math.cos(yaw) * Math.cos(dip)); fv.set(fv.x, fv.y * Math.cos(T) + fv.z * Math.sin(T), -fv.y * Math.sin(T) + fv.z * Math.cos(T));
        q1.setFromRotationMatrix(basis(fv, up, m4).multiply(rest[i])); q2.copy(prev).invert().multiply(q1); prev.copy(q1); q3.setFromAxisAngle(Y, Math.sin(S.t * 0.8 - i * 0.6) * 0.06); W.tail[i].quaternion.copy(q3).slerp(q2, air); }
      S.bob = -Math.cos(S.ph) * 0.34 * S.amp * air; g.rotation.x = T + Math.sin(S.ph - 0.6) * 0.035 * S.amp * air; g.position.set(off[0] * air, off[1] * air + S.bob, off[2] * air);
      if (seat && rig.riding && seat.obj.parent === g) { seat.obj.position.set(mix(seat.g[0], seat.f[0], air), mix(seat.g[1], seat.f[1], air), mix(seat.g[2], seat.f[2], air)); seat.obj.rotation.set(-T + 0.22 * air, 0, 0); }
      return rig; },
    /** Where her mouth is and which way it points, in the world. */
    mouth(pos, dir) { if (!W.head) return false; W.head.updateWorldMatrix(true, false); pos.set(0, o.mouthY ?? 0.1, o.mouthZ ?? 0.2).applyMatrix4(W.head.matrixWorld); if (dir) dir.set(0, -0.32, 1).transformDirection(W.head.matrixWorld); return true; } };
  return rig;
}

function flameStream(o = {}) {
  const scene = o.scene, N = o.count || 560, scale = o.size || 1, life = o.life || 0.8, P = new Float32Array(N * 3).fill(-9999), D = new Float32Array(N * 4), vel = new Float32Array(N * 3), age = new Float32Array(N).fill(9), span = new Float32Array(N).fill(1); let head = 0, carry = 0, clock = 0;
  /* the shape of flame: soft turbulent blots, the same picture turned and slid for every lick */
  const tex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 128, 128); let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) { const px = r() * 128, py = r() * 128, rad = 6 + r() * 20; for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) { const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad); gr.addColorStop(0, "rgba(255,255,255," + (0.16 + r() * 0.22) + ")"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("aD", new THREE.BufferAttribute(D, 4));
  const U = { uTex: { value: tex }, uPx: { value: 800 }, uGain: { value: o.gain ?? 1.5 }, uSmoke: { value: 0 }, uSmokeCol: { value: o.smokeColor ? new THREE.Color(o.smokeColor) : new THREE.Color().setRGB(0.085, 0.07, 0.065) }, uS0: { value: o.fire === false ? 0 : 1 }, uSA: { value: o.smokeAlpha ?? 0.3 } };
  const vs = "attribute vec4 aD; uniform float uPx; uniform float uSmoke; varying float vAge; varying float vSeed; varying float vKind; void main(){ vAge = aD.x; vSeed = aD.y; vKind = aD.w; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float s = aD.z * (vKind > 0.5 ? 1.0 : mix(1.0, 1.7, uSmoke)); gl_PointSize = aD.x >= 1.0 || (uSmoke > 0.5 && vKind > 0.5) ? 0.0 : min(1400.0, s * uPx / max(0.5, -mv.z)); }";
  const fs = "uniform sampler2D uTex; uniform float uGain; uniform float uSmoke; uniform vec3 uSmokeCol; uniform float uS0; uniform float uSA; varying float vAge; varying float vSeed; varying float vKind; void main(){ vec2 uv = gl_PointCoord - 0.5; float r = length(uv) * 2.0; if (r > 1.0) discard; " +
    "if (vKind > 0.5) { float e = (1.0 - r) * (1.0 - r) * (1.0 - vAge); gl_FragColor = vec4(vec3(1.0, 0.62 + 0.3 * vSeed, 0.2) * uGain * 1.6, e); return; } " +
    "float ang = vSeed * 6.283 + vAge * (vSeed - 0.5) * 4.0, cs = cos(ang), sn = sin(ang); vec2 ruv = vec2(cs * uv.x - sn * uv.y, sn * uv.x + cs * uv.y); float n = texture2D(uTex, ruv * 0.85 + vec2(vSeed * 3.7, vSeed * 1.9 - vAge * 0.5)).r, n2 = texture2D(uTex, ruv * 1.9 + vec2(vSeed, vAge * 0.9)).r; float body = (1.0 - r * r) * (0.35 + n * 1.25 + n2 * 0.45); " +
    "if (uSmoke > 0.5) { float a = smoothstep(0.45, 1.05, body) * mix(smoothstep(0.0, 0.12, vAge), smoothstep(0.38, 0.62, vAge), uS0) * (1.0 - smoothstep(mix(0.35, 0.82, uS0), 1.0, vAge)) * uSA; gl_FragColor = vec4(uSmokeCol, a); return; } " +
    "float a = smoothstep(vAge * 1.05 - 0.08, vAge * 1.05 + 0.6, body) * (1.0 - smoothstep(0.7, 0.98, vAge)) * mix(0.75, 0.6, smoothstep(0.0, 0.3, vAge)); float k = clamp(vAge * 1.9 + (1.0 - body) * 0.5 - 0.08, 0.0, 1.0); vec3 hot = vec3(1.0, 0.84, 0.42), mid = vec3(1.0, 0.34, 0.03), cold = vec3(0.5, 0.045, 0.0); vec3 c = k < 0.38 ? mix(hot, mid, k / 0.38) : mix(mid, cold, (k - 0.38) / 0.62); gl_FragColor = vec4(c * uGain * (1.0 - vAge * 0.4), a); }";
  const mk = (smoke) => { const m = new THREE.ShaderMaterial({ uniforms: { ...U, uSmoke: { value: smoke ? 1 : 0 } }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false, fog: false }); m.uniforms.uTex = U.uTex; m.uniforms.uPx = U.uPx; m.uniforms.uGain = U.uGain; m.uniforms.uSmokeCol = U.uSmokeCol; m.uniforms.uS0 = U.uS0; m.uniforms.uSA = U.uSA; const p = new THREE.Points(geo, m); p.frustumCulled = false; p.renderOrder = smoke ? 3 : 4; if (scene) scene.add(p); return p; };
  const smoke = o.smoke === false ? null : mk(true), fire = o.fire === false ? null : mk(false), light = o.light === false ? null : new THREE.PointLight(o.color || "#ff8a3a", 0, o.reach || 60, 1.5); if (light && scene) scene.add(light);
  const tip = new THREE.Vector3(), tmp = new THREE.Vector3(), sx = new THREE.Vector3(), sy = new THREE.Vector3(), nz = (x, y, z, t) => Math.sin(x * 0.31 + t * 2.1 + y * 0.17) + Math.sin(z * 0.27 - t * 1.7 + x * 0.13) * 0.8 + Math.sin(y * 0.41 + t * 2.9 + z * 0.21) * 0.6;
  let lit = 0;
  const flame = { points: fire, smoke, light, tip, active: 0,
    /** Pour fire for this frame: from pos, along dir (unit), on top of the mouth's own velocity. power 0..1. */
    emit(pos, dir, base, dt, power = 1) { const rate = (o.rate || 300) * power; carry += rate * dt; const speed = (o.speed || 46) * (0.75 + 0.25 * power), spread = o.spread ?? 0.1; sx.set(dir.z, 0, -dir.x); if (sx.lengthSq() < 1e-4) sx.set(1, 0, 0); sx.normalize(); sy.crossVectors(dir, sx);
      while (carry >= 1) { carry -= 1; const i = head = (head + 1) % N, spark = Math.random() < 0.07, a = Math.random() * 6.283, rad = Math.sqrt(Math.random()) * spread * (spark ? 2.2 : 1), sp = speed * (0.82 + Math.random() * 0.36) * (spark ? 0.8 : 1), fr = Math.random() * dt;
        const vx = (dir.x + (sx.x * Math.cos(a) + sy.x * Math.sin(a)) * rad) * sp + (base ? base.x : 0), vy = (dir.y + (sx.y * Math.cos(a) + sy.y * Math.sin(a)) * rad) * sp + (base ? base.y : 0), vz = (dir.z + (sx.z * Math.cos(a) + sy.z * Math.sin(a)) * rad) * sp + (base ? base.z : 0);
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; P[i * 3] = pos.x + vx * fr; P[i * 3 + 1] = pos.y + vy * fr; P[i * 3 + 2] = pos.z + vz * fr; age[i] = 0; span[i] = life * (spark ? 1.6 : 0.8 + Math.random() * 0.4); D[i * 4 + 1] = Math.random(); D[i * 4 + 3] = spark ? 1 : 0; }
      lit = 1; tip.copy(pos).addScaledVector(dir, speed * 0.2).add(base ? tmp.copy(base).multiplyScalar(0.2) : tmp.set(0, 0, 0)); },
    /** Takes it out of the scene and frees what it drew with. */
    dispose() { for (const q of [fire, smoke]) if (q) { q.removeFromParent(); q.material.dispose(); } if (light) light.removeFromParent(); geo.dispose(); },
    /** Every frame, burning or not. */
    update(dt, camera, renderer) { clock += dt; if (camera) U.uPx.value = (renderer ? renderer.domElement.height : innerHeight * Math.min(2, devicePixelRatio || 1)) / (2 * Math.tan((camera.fov * Math.PI) / 360)); let live = 0; const drag = Math.pow(o.drag ?? 0.2, dt);
      for (let i = 0; i < N; i++) { if (age[i] >= span[i]) { if (D[i * 4] < 1) { D[i * 4] = 1; P[i * 3 + 1] = -9999; } continue; } age[i] += dt; const k = Math.min(1, age[i] / span[i]), spark = D[i * 4 + 3] > 0.5, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (spark) { vel[i * 3 + 1] -= 9 * dt; vel[i * 3] *= Math.pow(0.5, dt); vel[i * 3 + 2] *= Math.pow(0.5, dt); } else { vel[i * 3] = vel[i * 3] * drag + nz(x, y, z, clock) * 5 * dt * scale; vel[i * 3 + 1] = vel[i * 3 + 1] * drag + (7 + 9 * k) * dt + nz(y, z, x, clock + 9) * 4 * dt * scale; vel[i * 3 + 2] = vel[i * 3 + 2] * drag + nz(z, x, y, clock + 4) * 5 * dt * scale; }
        P[i * 3] = x + vel[i * 3] * dt; P[i * 3 + 1] = y + vel[i * 3 + 1] * dt; P[i * 3 + 2] = z + vel[i * 3 + 2] * dt; D[i * 4] = k; D[i * 4 + 2] = spark ? 0.22 * scale : (0.95 + 2.9 * Math.pow(k, 0.62)) * scale; live++; }
      geo.attributes.position.needsUpdate = geo.attributes.aD.needsUpdate = true; flame.active = live;
      if (light) { lit = Math.max(0, lit - dt * 3.5); light.position.copy(tip); light.intensity = lit * (o.lightPower || 900) * (0.8 + 0.2 * Math.sin(clock * 37) + 0.12 * Math.sin(clock * 61)); } return flame; } };
  return flame;
}

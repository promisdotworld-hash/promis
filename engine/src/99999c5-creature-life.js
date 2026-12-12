/* ---------- living animals (fixer 5) ----------
   The owner, 28 Nov 2026: "animals must be living objects even if you ride them, they should not stand still like cars". pkCreatureLife gives any
   animal model a life of its own, rigged or not: most made animals are one still mesh, so the body is read from the mesh itself (its length, which end
   carries the head, where the legs are) and moved in the vertex shader, with no new colours: the legs step in diagonal pairs at the cadence that keeps
   a planted foot still on the ground, the head turns and grazes, the tail swishes, the barrel breathes. Standing, it shifts, grazes, lifts its head to
   look round and at the one who comes near, and (when it may) wanders a little round where it was put and steps away from a bump. Ridden, the stride
   follows the speed: a walk, a trot, a gallop. */
const PK_BEAST_WORDS = /\b(camels?|dromedar(y|ies)|horses?|pon(y|ies)|donkeys?|mules?|llamas?|alpacas?|goats?|sheep|rams?|lambs?|cows?|cattle|ox|oxen|bulls?|yaks?|bisons?|buffalo(es)?|deer|stags?|elks?|moose|reindeer|pigs?|boars?|dogs?|hounds?|wolf|wolves|fox(es)?|cats?|lions?|tigers?|bears?|elephants?|rhinos?|hippos?|giraffes?|zebras?|antelopes?|gazelles?|rabbits?|hares?|chickens?|hens?|roosters?|ducks?|geese|goose|turkeys?|ostrich(es)?|lizards?|crocodiles?|tortoises?|beasts?|steeds?|mounts?|creatures?|critters?|skitters?|crawlers?|beetles?|scuttlers?|grazers?|kamel(er)?|hästar?|åsnor?|åsna|getter?|får|kor|ko|grisar?|hundar?)\b/i;
function pkBeastWord(t) { return PK_BEAST_WORDS.test(String(t || "")); }
/** How an animal model lies: its height, length, long axis (x or z), which way the head points along it, and its lowest point, in the model's own frame. */
function pkBeastShape(model) {
  model.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(model.matrixWorld).invert(), v = new THREE.Vector3(), pts = [];
  model.traverse((o) => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const p = o.geometry.attributes.position, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), step = Math.max(1, Math.floor(p.count / 4000)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(M); pts.push(v.x, v.y, v.z); } });
  if (pts.length < 9) return null; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < pts.length; i += 3) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
  const ax = x1 - x0 > (z1 - z0) * 1.15 ? "x" : "z", L = Math.max(1e-3, ax === "x" ? x1 - x0 : z1 - z0), H = Math.max(1e-3, y1 - y0), c = ax === "x" ? (x0 + x1) / 2 : (z0 + z1) / 2, cs = ax === "x" ? (z0 + z1) / 2 : (x0 + x1) / 2;
  /* the head end is the one that stands higher in its outer third (a neck rises; a rump and a tail do not) */
  let hiP = -1e9, hiN = -1e9; for (let i = 0; i < pts.length; i += 3) { const a = (ax === "x" ? pts[i] : pts[i + 2]) - c; if (a > L * 0.18) hiP = Math.max(hiP, pts[i + 1]); else if (a < -L * 0.18) hiN = Math.max(hiN, pts[i + 1]); }
  return { ax, L, H, c, cs, y0, s: hiN > hiP + H * 0.03 ? -1 : 1 };
}
function pkCreatureLife(model, o = {}) {
  if (!model) return null; let sh = null; try { sh = pkBeastShape(model); } catch (e) { sh = null; } if (!sh) return null;
  const U = { pkPh: { value: 0 }, pkT: { value: 0 }, pkGait: { value: 0 }, pkHeadY: { value: 0 }, pkHeadP: { value: 0 }, pkTail: { value: 1 }, pkBreath: { value: 1 } }, legs = o.legs !== false, { H, L } = sh, f = (n) => n.toFixed(4);
  model.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  model.traverse((m) => { if (!m.isMesh || !m.geometry) return; const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), Mi = M.clone().invert(), UM = { pkM: { value: M }, pkMi: { value: Mi } };
    const mats = Array.isArray(m.material) ? m.material : [m.material], nm = mats.map((m0) => { if (!m0) return m0; const mt = m0.clone(); mt.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, UM);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float pkPh; uniform float pkT; uniform float pkGait; uniform float pkHeadY; uniform float pkHeadP; uniform float pkTail; uniform float pkBreath; uniform mat4 pkM; uniform mat4 pkMi;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec3 pm = (pkM * vec4(transformed, 1.0)).xyz; float u = (pm.${sh.ax} - ${f(sh.c)}) * ${f(sh.s)}; float w = pm.${sh.ax === "x" ? "z" : "x"} - ${f(sh.cs)}; float h = pm.y - ${f(sh.y0)};
        float low = 1.0 - smoothstep(${f(H * 0.1)}, ${f(H * 0.4)}, h); float body = 1.0 - low;
        float headW = smoothstep(${f(L * 0.16)}, ${f(L * 0.4)}, u) * smoothstep(${f(H * 0.38)}, ${f(H * 0.66)}, h); float tailW = smoothstep(${f(L * 0.3)}, ${f(L * 0.5)}, -u) * smoothstep(${f(H * 0.25)}, ${f(H * 0.55)}, h);
        float nu = u; float nh = h; float nw = w;
        ${legs ? `float sg = w > 0.0 ? 1.0 : -1.0; float fr = u > 0.0 ? 1.0 : -1.0; float st = pkPh + sg * fr * 1.5708; nu += sin(st) * low * pkGait * ${f(H * 0.16)}; nh += max(0.0, cos(st)) * low * pkGait * ${f(H * 0.06)};` : ""}
        { float ru = nu - ${f(L * 0.16)}; float rh = nh - ${f(H * 0.6)}; float p = pkHeadP * headW; float a = pkHeadY * headW; float pu = ru * cos(p) + rh * sin(p); float ph2 = rh * cos(p) - ru * sin(p); float yu = pu * cos(a) - nw * sin(a); float yw = nw * cos(a) + pu * sin(a); nu = yu + ${f(L * 0.16)}; nh = ph2 + ${f(H * 0.6)}; nw = yw; }
        nw += sin(pkT * 3.1) * tailW * pkTail * ${f(H * 0.08)}; nw += w * 0.018 * sin(pkT * 1.7) * body * pkBreath; nh += (h - ${f(H * 0.55)}) * 0.012 * sin(pkT * 1.7) * body * pkBreath;
        vec3 d = vec3(0.0); d.${sh.ax} = (nu - u) * ${f(sh.s)}; d.${sh.ax === "x" ? "z" : "x"} = nw - w; d.y = nh - h; transformed += (pkMi * vec4(d, 0.0)).xyz; }`); };
      mt.customProgramCacheKey = () => `pkbeast${sh.ax}${sh.s}${f(H)}${f(L)}${legs ? 1 : 0}${m.uuid}`; return mt; });
    m.material = Array.isArray(m.material) ? nm : nm[0]; });
  const S = { t: Math.random() * 10, mode: "stand", timer: 1 + Math.random() * 3, headY: 0, headP: 0, target: null, foot: 0, v: 0, amp: 0, w: 0, moved: 0 }, R = o.rand || Math.random;
  const ease = (a, b, k) => a + (b - a) * Math.min(1, k);
  /** dt; s: { speed, ridden, group (what may be moved when it wanders), home [x, z], hero {x, z}, ground (x, z) => y, wander } */
  const tick = (dt, s = {}) => { dt = Math.min(0.1, Math.max(0, dt || 0)); S.t += dt; U.pkT.value = S.t; let v = Math.abs(s.speed || 0), wantY = 0, wantP = 0; const g = s.group;
    if (!s.ridden && g) { const roam = s.wander !== false; /* standing: graze, look round, now and then a few steps near home, away from a bump */ S.timer -= dt; const hx = s.hero ? s.hero.x - g.position.x : 1e9, hz = s.hero ? s.hero.z - g.position.z : 1e9, hd = Math.hypot(hx, hz);
      if (roam && hd < 1.4 && S.mode !== "walk") { const a = Math.atan2(-hx, -hz); S.target = [g.position.x + Math.sin(a) * 2.2, g.position.z + Math.cos(a) * 2.2]; S.mode = "walk"; S.timer = 3; }
      else if (S.timer <= 0) { const h0 = s.home || [g.position.x, g.position.z], r = R(); if (roam && r < 0.3) { const a = R() * Math.PI * 2, d = 1 + R() * 2.5; S.target = [h0[0] + Math.sin(a) * d, h0[1] + Math.cos(a) * d]; S.mode = "walk"; S.timer = 6; } else if (r < 0.65) { S.mode = "graze"; S.timer = 3 + R() * 4; } else { S.mode = "look"; S.timer = 2 + R() * 3; } }
      if (S.mode === "walk" && S.target) { const dx = S.target[0] - g.position.x, dz = S.target[1] - g.position.z, d = Math.hypot(dx, dz); if (d < 0.15 || S.timer <= 0) { S.mode = "stand"; S.timer = 1.5 + R() * 2; S.target = null; } else { const yaw = Math.atan2(dx, dz); let e = yaw - g.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); g.rotation.y += Math.max(-dt * 1.6, Math.min(dt * 1.6, e)); const sp = Math.abs(e) > 1 ? 0.3 : 0.9, fw = (o.forward || 0) + g.rotation.y; g.position.x += Math.sin(fw) * sp * dt; g.position.z += Math.cos(fw) * sp * dt; if (s.ground) g.position.y = s.ground(g.position.x, g.position.z); S.moved += sp * dt; v = sp; } }
      if (S.mode === "graze") wantP = 0.75; if (S.mode === "look") wantY = Math.sin(S.t * 0.9) * 0.6;
      if (hd < 7 && S.mode !== "walk") { let e = Math.atan2(hx, hz) - g.rotation.y - (o.forward || 0); e = Math.atan2(Math.sin(e), Math.cos(e)); wantY = Math.max(-0.9, Math.min(0.9, e)); wantP = 0; } }
    else if (s.ridden) wantP = -0.1 * Math.min(1, v / 10); /* ridden: the head up and forward */
    S.headY = ease(S.headY, wantY, dt * 2.5); S.headP = ease(S.headP, wantP, dt * 1.8); U.pkHeadY.value = S.headY; U.pkHeadP.value = S.headP; U.pkTail.value = v > 4 ? 0.4 : 1;
    /* the stride: amplitude grows with speed, the cadence is what keeps a planted foot still (peak foot speed = amplitude x cadence = ground speed) */
    const A0 = H * 0.16; let amp = v > 0.05 ? Math.min(1.8, 0.45 + v / 9) : 0, w = amp > 0 ? v / (A0 * amp) : 0; if (w > 24) { w = 24; amp = Math.min(2.6, v / (A0 * w)); }
    S.amp = ease(S.amp, amp, dt * 8); S.w = w; S.v = v; S.foot = A0 * S.amp * w; U.pkGait.value = legs ? S.amp : 0; U.pkPh.value += w * dt;
    if (o.body && !s.ridden) { o.body.position.y = (legs && v > 0.05 ? Math.abs(Math.sin(U.pkPh.value)) * Math.min(0.12, H * 0.03 * S.amp) : Math.sin(S.t * 1.7) * H * 0.004); o.body.rotation.z = Math.sin(S.t * 0.6) * 0.012; } else if (o.body && legs && v > 0.05) o.body.position.y = Math.abs(Math.sin(U.pkPh.value)) * Math.min(0.12, H * 0.03 * S.amp); };
  return { tick, state: S, uniforms: U, shape: sh };
}

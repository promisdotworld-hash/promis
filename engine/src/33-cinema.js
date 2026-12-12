/* front PERF: the meadow by quality: [radius m, spacing m, blades per tuft]; lush is the full meadow as before */
const PK_GRASS_Q = { lush: [Infinity, 0, 5], balanced: [24, 0, 5], light: [15, 0.27, 4] };
/* ---------- cinematic: the look of a shipped game, for the art style "cinematic" in both the engine and the kit ----------
   A sky drawn from the sun (blue zenith, warm haze toward the sun, a bright disk and drifting clouds) that also lights every PBR surface
   through an environment map; AgX tone mapping; light shafts from the sun; a dense meadow of wind-blown grass around the player;
   water that reflects the sky and glints in the sun; birds wheeling overhead. All of it is built in code: no downloads. */
const CINE_SKY_FS = `uniform vec3 sunDir; uniform vec3 zenith; uniform vec3 horizon; uniform vec3 below; uniform vec3 sunCol; uniform float time; uniform float cloud; uniform float night; varying vec3 vP;
  float cH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1.0, 0.0)), f.x), mix(cH(i + vec2(0.0, 1.0)), cH(i + vec2(1.0, 1.0)), f.x), f.y); }
  float cF(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * cN(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
  float cD(vec2 uv, vec2 w) { return cF(uv * 0.5 + w) * 0.72 + cF(uv * 1.9 + w * 2.0) * 0.28; }
  void main() { vec3 d = normalize(vP); float y = d.y, mu = max(dot(d, sunDir), 0.0);
    vec3 col = mix(horizon, zenith, pow(clamp(y, 0.0, 1.0), 0.4));
    col = mix(col, below, smoothstep(0.0, -0.25, y));
    col += sunCol * (pow(mu, 8.0) * 0.16 + pow(mu, 64.0) * 0.45) * (1.0 - night * 0.8);
    col += sunCol * 0.1 * pow(1.0 - abs(y), 10.0) * (0.3 + mu);
    col += sunCol * smoothstep(0.9996, 0.99985, mu) * 10.0 * (1.0 - night);
    if (night > 0.02) { vec2 sp = floor(d.xz / max(y, 0.05) * 160.0); float st = step(0.9965, cH(sp)) * smoothstep(0.05, 0.4, y); col += vec3(st) * 1.6 * smoothstep(0.3, 1.0, night); }
    if (y > 0.0) { /* cumulus: clear edges, bright where they face the sun, cool and darker underneath */
      vec2 uv = d.xz / (y + 0.1), w = vec2(time * 0.004, time * 0.0015); float lo = 0.6 - cloud * 0.16, n0 = cD(uv, w), dens = smoothstep(lo, lo + 0.05, n0);
      vec2 sd = normalize(sunDir.xz + vec2(1e-4)) * 0.22; float lit = clamp(0.55 + (n0 - cD(uv + sd, w)) * 5.0, 0.0, 1.0), core = smoothstep(lo + 0.05, lo + 0.3, n0);
      vec3 top = mix(vec3(1.0), sunCol, 0.2) * 1.12, bot = mix(horizon, vec3(0.62, 0.69, 0.82), 0.7); vec3 cc = mix(bot, top, clamp(lit - core * 0.25, 0.0, 1.0)) * (1.0 - night * 0.8) + sunCol * pow(mu, 14.0) * 0.4;
      col = mix(col, cc, dens * smoothstep(0.015, 0.14, y) * 0.96); }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
/** Light shafts: the bright parts of the frame (the sun, its glow, glinting water) smeared toward the sun, added to the picture. */
const CINE_RAYS_GLSL = (tex) => `vec3 cineRays(vec2 uv) { if (rays <= 0.0) return vec3(0.0); vec2 dlt = (sunUv - uv) / 28.0; vec2 p = uv; float w = 1.0; vec3 acc = vec3(0.0);
  for (int i = 0; i < 28; i++) { p += dlt; acc += texture2D(${tex}, clamp(p, 0.001, 0.999)).rgb * w; w *= 0.93; } return acc / 10.0 * rays * smoothstep(1.4, 0.2, length(sunUv - uv)); }\n`;

function cinema(o) {
  const { scene, renderer } = o, low = !!o.low, sunDir = o.sunDir, time = o.time || "day", night = time === "night" ? 1 : 0;
  const zenith = (o.zenith || new THREE.Color(time === "dusk" ? "#2a4f9a" : time === "night" ? "#0a1230" : "#1259e0")).clone(), horizon = (o.horizon || new THREE.Color(time === "dusk" ? "#ffb889" : time === "night" ? "#2a3560" : "#a4cdf7")).clone();
  const sunCol = new THREE.Color(time === "dusk" ? "#ffb070" : time === "night" ? "#8aa0ff" : "#fff1d8"), below = horizon.clone().multiplyScalar(0.55);
  const U = { sunDir: { value: sunDir }, zenith: { value: zenith }, horizon: { value: horizon }, below: { value: below }, sunCol: { value: sunCol }, time: { value: 0 }, cloud: { value: o.cloud ?? 0.72 }, night: { value: night } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: "varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: CINE_SKY_FS });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(o.radius || 650, 48, 24), mat); dome.renderOrder = -20; dome.frustumCulled = false; scene.add(dome);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = (o.exposure || 1) * (night ? 1.05 : 1.12);
  /* the sky lights the world: an environment map made from the same sky, so metal, glass and painted models catch its colour */
  let envRT = null; const env = () => { try { const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat.clone()); m.material.uniforms = U; s.add(m); const rt = pm.fromScene(s, 0.02); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; scene.environmentIntensity = night ? 0.3 : 0.32; pm.dispose(); } catch (e) { /* lit by the lights alone */ } };
  env();
  scene.background = null; if (!o.keepFog) scene.fog = new THREE.FogExp2(horizon.clone().lerp(sunCol, 0.12), o.fogDensity || (night ? 0.006 : 0.0026));
  if (o.hemi) { o.hemi.color.copy(zenith).lerp(new THREE.Color("#ffffff"), 0.9); o.hemi.groundColor.set(night ? "#1a1c24" : "#8a8468"); /* cool light from the sky, warm light bounced off the land */ o.hemi.intensity = night ? 0.35 : 0.95; }
  if (o.sun) { o.sun.color.copy(sunCol); o.sun.intensity = night ? 0.5 : time === "dusk" ? 2.6 : 3.2; o.sun.shadow.radius = 3; }

  /* ---- grass: a full meadow. Tufts of blades on a jittered grid tied to the world, dense near the player and thinning with distance,
     dark at the root and sunlit at the tip, with waves of wind crossing the field; rebuilt around the player as they walk ---- */
  let grass = null, grassG = null; const grassProxy = { get mesh() { return grass && grass.mesh; }, update(dt, f) { if (grass) grass.update(dt, f); }, refresh() { if (grass) grass.refresh(); }, get count() { return grass ? grass.count : 0; } };
  const makeGrass = (g) => { const QG = PK_GRASS_Q[globalThis.__pkQ] || PK_GRASS_Q.balanced /* front PERF: the meadow by the quality setting; the grass is the largest single cost in a world (about a million blades' triangles at full) */, R = Math.min(g.radius || (low ? 14 : 26), QG[0]), spacing = Math.max(g.spacing || (low ? 0.34 : 0.2), QG[1]), max = Math.ceil((2 * R / spacing) ** 2 * 0.62);
    const geo = new THREE.BufferGeometry(), P = [], Nn = [], I = [], BL = low ? 3 : QG[2]; let vi = 0, sd = 7; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < BL; k++) { const a = (k / BL) * 6.283 + rr(), ox = Math.cos(a) * 0.07 * (k ? 1 : 0), oz = Math.sin(a) * 0.07 * (k ? 1 : 0), ya = rr() * 3.14, cx = Math.cos(ya), sx = Math.sin(ya), lean = 0.08 + rr() * 0.2, hh = 0.7 + rr() * 0.3, w0 = 0.024 + rr() * 0.012;
      for (let i = 0; i <= 2; i++) { const t = i / 2, w = w0 * (1 - t * 0.92), lx = Math.cos(a) * lean * t * t, lz = Math.sin(a) * lean * t * t; P.push(ox + lx - cx * w, t * hh, oz + lz - sx * w, ox + lx + cx * w, t * hh, oz + lz + sx * w); Nn.push(0, 1, 0, 0, 1, 0); }
      for (let i = 0; i < 2; i++) { const q = vi + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } vi += 6; }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3)); geo.setIndex(I);
    const GU = { gTime: { value: 0 }, gFocus: { value: new THREE.Vector3() }, gR: { value: R }, gWind: { value: g.wind ?? 1 } };
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, GU);
      sh.vertexShader = "uniform float gTime; uniform vec3 gFocus; uniform float gR; uniform float gWind; varying float vGt; varying float vGw;\n" + sh.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = vec3(position);
        vec3 wp = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float fd = length(wp.xz - gFocus.xz); float fade = smoothstep(gR, gR * 0.72, fd); transformed *= fade;
        float t = position.y; vGt = t; float gust = sin(gTime * 0.9 + wp.x * 0.11 + wp.z * 0.07) * 0.5 + 0.5; vGw = gust * gust;
        float sway = (sin(gTime * 1.6 + wp.x * 0.35 + wp.z * 0.22) * 0.5 + sin(gTime * 3.1 + wp.x * 1.3) * 0.2 + 0.25 + vGw * 0.7) * gWind;
        vec2 away = wp.xz - gFocus.xz; float near = smoothstep(1.3, 0.2, length(away));
        vec3 wo = vec3(sway * 0.3, 0.0, sway * 0.12) * t * t; wo.xz += normalize(away + 1e-4) * near * t * 0.5; wo.y -= near * t * 0.25; wo *= fade; /* wind and the player's step, in the world, then turned into the tuft's own frame */
        mat3 im3 = mat3(instanceMatrix); transformed += (transpose(im3) * wo) / vec3(dot(im3[0], im3[0]), dot(im3[1], im3[1]), dot(im3[2], im3[2]));`);
      sh.fragmentShader = "varying float vGt; varying float vGw;\n" + sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal); /* a blade is lit as the ground it grows from, on both faces */")
        .replace("#include <color_fragment>", `#include <color_fragment>
        float gt = clamp(vGt, 0.0, 1.0); diffuseColor.rgb *= mix(vec3(0.42, 0.5, 0.36), vec3(1.12, 1.22, 0.8), gt * gt * 0.35 + gt * 0.65) * (0.94 + vGw * gt * 0.2);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
        { float back = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 2.0); totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * back * gt * 0.16; } /* blades glow when the sun is behind them */
        #endif`); };
    /* two meshes: the one drawn, and the one the next patch is laid into a few rows a frame; they swap when it is done, so walking never waits for the grass */
    const mk = () => { const q = new THREE.InstancedMesh(geo, m, max); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.receiveShadow = true; q.count = 0; scene.add(q); return q; }, pair = [mk(), mk()]; let front = 0, job = null;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Euler(), col = new THREE.Color(), flower = new THREE.Color();
    const hash = (x, z, k) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
    let cx = 1e9, cz = 1e9;
    /* where a tuft may grow, and its height there, kept per spot of the grid in a ring the size of the patch: walking on asks the land and
       g.allow only for the strip that came into reach, not for all ~90 000 spots again (that took some 80 ms, a hitch every few metres) */
    const CN = Math.ceil((2 * R) / spacing) + 3, CY = new Float32Array(CN * CN), CX = new Int32Array(CN * CN).fill(-2147483648), CZ = new Int32Array(CN * CN);
    const landAt = (gx, gz, x, z) => { const i = (((gx % CN) + CN) % CN) + (((gz % CN) + CN) % CN) * CN; if (CX[i] === gx && CZ[i] === gz) return CY[i]; const y = g.heightAt(x, z), ok = y > -1e6 && !(g.allow && !g.allow(x, z, y)); CX[i] = gx; CZ[i] = gz; CY[i] = ok ? y : NaN; return CY[i]; };
    const rows = (fx, fz) => [Math.floor((fz - R) / spacing), Math.ceil((fz + R) / spacing)];
    const lay = (mesh, fx, fz, gzA, gzB, n) => { const x0 = Math.floor((fx - R) / spacing), x1 = Math.ceil((fx + R) / spacing);
      for (let gz = gzA; gz <= gzB && n < max; gz++) for (let gx = x0; gx <= x1 && n < max; gx++) { const x = (gx + hash(gx, gz, 1)) * spacing, z = (gz + hash(gx, gz, 2)) * spacing, d2 = (x - fx) ** 2 + (z - fz) ** 2; if (d2 > R * R) continue;
        const far = Math.sqrt(d2) / R, keep = 1 - Math.max(0, far - 0.3) * 0.9; if (hash(gx, gz, 8) > keep) continue; /* thinner with distance, each tuft wider to make up for it */
        const y = landAt(gx, gz, x, z); if (y !== y) continue; const patch = 0.75 + 0.5 * hash(Math.floor(x / 5), Math.floor(z / 5), 9), h = (0.26 + hash(gx, gz, 3) * 0.3) * (g.height || 1) * patch;
        E.set(0, hash(gx, gz, 4) * 6.283, 0); Q.setFromEuler(E); const wd = (1 + hash(gx, gz, 5) * 0.5) * (1 + far * 1.6); S.set(wd, h, wd); T.set(x, y - 0.03, z); M.compose(T, Q, S); mesh.setMatrixAt(n, M);
        if (g.color) col.copy(g.color(x, z)); else col.set("#4f9a2c"); col.offsetHSL((hash(gx, gz, 6) - 0.5) * 0.05, 0.04, (hash(gx, gz, 7) - 0.5) * 0.1);
        if (g.flowers !== false && hash(gx, gz, 10) > 0.992) col.lerp(flower.set("#f4f0a0"), 0.6); /* a scatter of pale flower heads */
        mesh.setColorAt(n, col); n++; }
      return n; };
    const show = (mesh, n) => { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
    /* at once (the first patch, or after the land changed): there is nothing right to show meanwhile */
    const rebuild = (fx, fz) => { cx = fx; cz = fz; job = null; const [z0, z1] = rows(fx, fz), q = pair[front]; show(q, lay(q, fx, fz, z0, z1, 0)); pair[1 - front].count = 0; };
    /* a step of the patch being laid behind the one drawn: rows until about 3 ms are spent, then the rest next frame */
    const work = () => { const q = pair[1 - front], t0 = performance.now(); while (job.gz <= job.z1 && job.n < max) { const gB = Math.min(job.z1, job.gz + 7); job.n = lay(q, job.fx, job.fz, job.gz, gB, job.n); job.gz = gB + 1; if (performance.now() - t0 > 3) return; }
      show(q, job.n); pair[front].count = 0; front = 1 - front; job = null; };
    return { get mesh() { return pair[front]; }, update(dt, f) { GU.gTime.value += dt; GU.gFocus.value.set(f.x, f.y, f.z); if (job) { work(); return; } const d2 = (f.x - cx) ** 2 + (f.z - cz) ** 2; if (d2 > R * R * 0.36 || cx > 1e8) rebuild(f.x, f.z); /* a jump far (a teleport, a respawn): at once */ else if (d2 > (R * 0.22) ** 2) { cx = f.x; cz = f.z; const [z0, z1] = rows(f.x, f.z); job = { fx: f.x, fz: f.z, gz: z0, z1, n: 0 }; work(); } }, /** The land changed (or what stands on it): the blades are laid again on the next frame, every spot asked anew. */ refresh() { cx = 1e9; cz = 1e9; job = null; CX.fill(-2147483648); }, get count() { return pair[front].count; }, dispose() { for (const q of pair) { scene.remove(q); q.dispose && q.dispose(); } geo.dispose(); m.dispose(); } }; };

  /* ---- far mountains: three ridges in the haze, paler with distance, always on the horizon ---- */
  let ranges = null, tintRanges = () => {}; if (o.mountains !== false) { ranges = new THREE.Group(); const R0 = o.radius || 650, n1 = (x, k) => { const i = Math.floor(x), f = x - i, h = (q) => { const v = Math.sin(q * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }, u = f * f * (3 - 2 * f); return h(i) + (h(i + 1) - h(i)) * u; };
    const tmp = new THREE.Color(), white = new THREE.Color("#ffffff"), layers = [];
    [[0.6, 0.085, 0.5, 3], [0.74, 0.12, 0.68, 5], [0.9, 0.16, 0.84, 9]].forEach(([rf, hf, haze, k], li) => { const r = R0 * rf, SEG = 220, pos = [], idx = [];
      for (let i = 0; i <= SEG; i++) { const a = (i / SEG) * Math.PI * 2, u = (i % SEG) / SEG * 40, ridge = 1 - Math.abs(n1(u * 0.5, k) * 2 - 1), hgt = r * hf * (0.3 + 0.5 * ridge * ridge + 0.25 * n1(u * 1.7, k + 1) + 0.12 * n1(u * 5.3, k + 2));
        pos.push(Math.cos(a) * r, -r * 0.06, Math.sin(a) * r, Math.cos(a) * r, hgt, Math.sin(a) * r); if (i < SEG) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const gm = new THREE.BufferGeometry(); gm.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gm.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); gm.setIndex(idx);
      const mm = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); mm.renderOrder = -19 - li * 0.1; mm.frustumCulled = false; ranges.add(mm); layers.push({ gm, haze, snow: li === 2 ? 0.25 : 0.05 }); });
    tintRanges = (rock, hz, nightK) => { for (const L of layers) { const c = L.gm.attributes.color; for (let i = 0; i < c.count; i++) { if (i % 2 === 0) tmp.copy(rock).lerp(hz, Math.min(0.97, L.haze + 0.12)); else tmp.copy(rock).lerp(white, L.snow * (1 - nightK)).lerp(hz, L.haze); c.setXYZ(i, tmp.r, tmp.g, tmp.b); } c.needsUpdate = true; } };
    tintRanges(new THREE.Color(night ? "#1a2238" : time === "dusk" ? "#5a4a6a" : "#3f6fa8"), horizon.clone().lerp(sunCol, 0.08), night); scene.add(ranges); }

  /* ---- birds: a loose flock wheeling high over the player ---- */
  let birds = null; if (!night && o.birds !== false) { const n = low ? 14 : 28, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.25, -0.9, 0.12, -0.15, 0, 0, -0.1, 0, 0, 0.25, 0.9, 0.12, -0.15, 0, 0, -0.1], 3));
    const mb = new THREE.MeshBasicMaterial({ color: "#1d1a22", side: THREE.DoubleSide, fog: true }), im = new THREE.InstancedMesh(g, mb, n); im.frustumCulled = false; scene.add(im);
    const B = Array.from({ length: n }, (_, i) => ({ a: (i / n) * 6.283, r: 18 + Math.random() * 26, h: 34 + Math.random() * 16, s: 0.12 + Math.random() * 0.08, f: Math.random() * 6 })), M2 = new THREE.Matrix4(), q = new THREE.Quaternion(), e2 = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), p2 = new THREE.Vector3();
    let center = null; birds = { update(dt, f) { if (!center) center = new THREE.Vector3(f.x, f.y, f.z); center.lerp(f, Math.min(1, dt * 0.08)); for (let i = 0; i < n; i++) { const b = B[i]; b.a += b.s * dt; b.f += dt * 9; const flap = Math.sin(b.f) * 0.6;
      p2.set(center.x + Math.cos(b.a) * b.r, center.y + b.h + Math.sin(b.a * 2.3) * 2, center.z + Math.sin(b.a) * b.r); e2.set(0, -b.a, flap * 0.5); q.setFromEuler(e2); sc.set(1.6, 1 + flap, 1.6); M2.compose(p2, q, sc); im.setMatrixAt(i, M2); } im.instanceMatrix.needsUpdate = true; } }; }

  /* ---- water: a mirror for the sky with moving ripples and the sun's glint ---- */
  const waterNormals = (() => { const S = 128, d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const f = (a, b) => Math.sin((x * a + y * b) * Math.PI * 2 / S); const dx = f(3, 1) * 0.5 + f(7, -2) * 0.3 + f(-5, 9) * 0.2, dz = f(1, 4) * 0.5 + f(-6, 5) * 0.3 + f(11, 3) * 0.2; const i = (y * S + x) * 4; d[i] = 128 + dx * 60; d[i + 1] = 128 + dz * 60; d[i + 2] = 255; d[i + 3] = 255; }
    const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; })();
  const waters = [];
  const water = (mesh, color, tile = 30, w = {}) => { const nm = waterNormals.clone(); nm.needsUpdate = true; nm.repeat.set(tile, tile); const c2 = new THREE.Color(color).multiplyScalar(0.6);
    const mat = mesh.material = new THREE.MeshStandardMaterial({ color: c2, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.86, normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4 }); waters.push(nm);
    /* w.depth(x, z): how deep the water is there. With it the shallows turn clear and pale, the deeps dark, and foam works along every shore. */
    const has = typeof w.depth === "function", S = has ? w.res || 640 : 1, size = w.size || 400, cx = mesh.position.x, cz = mesh.position.z, far = w.deep || 9, d = new Uint8Array(S * S).fill(255);
    if (has) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[y * S + x] = Math.max(0, Math.min(255, (w.depth(cx + ((x + 0.5) / S - 0.5) * size, cz + ((y + 0.5) / S - 0.5) * size) / far) * 255 + 0.5));
    const dt = new THREE.DataTexture(d, S, S, THREE.RedFormat); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true; const shal = new THREE.Color(w.shallow || "#59c9c0").multiplyScalar(0.75);
    const TN = waterTones(color); if (w.shallow) TN.shallow.set(w.shallow); mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { wDepth: { value: dt }, wBox: { value: new THREE.Vector4(cx, cz, size, far) }, wShal: { value: shal }, wTime: U.time, wNight: U.night, wSun: U.sunDir, wSunC: U.sunCol, wTop: U.zenith, wLow: U.horizon, wDeep: { value: TN.deep }, wShal2: { value: TN.shallow } });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWw;").replace("#include <project_vertex>", "#include <project_vertex>\nvWw = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + WATER_GLSL + "\nuniform vec3 wSun; uniform vec3 wSunC; uniform vec3 wTop; uniform vec3 wLow; uniform vec3 wDeep; uniform vec3 wShal2;\nvarying vec3 vWw; uniform sampler2D wDepth; uniform vec4 wBox; uniform vec3 wShal; uniform float wTime; uniform float wNight; float wH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float wN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wH(i), wH(i + vec2(1.0, 0.0)), f.x), mix(wH(i + vec2(0.0, 1.0)), wH(i + vec2(1.0, 1.0)), f.x), f.y); } float wS(vec2 p){ return wN(p * 0.07 + vec2(wTime * 0.05, wTime * 0.03)) * 0.6 + wN(p * 0.21 - vec2(wTime * 0.07, 0.0)) * 0.4; }")
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat wD = texture2D(wDepth, (vWw.xz - wBox.xy) / wBox.z + 0.5).r * wBox.w; { float k = smoothstep(0.0, 5.5, wD); diffuseColor.rgb = mix(wShal, diffuseColor.rgb, k); diffuseColor.rgb *= 0.86 + 0.28 * wS(vWw.xz * 0.6); float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 3.0); diffuseColor.a = mix(mix(0.3, 0.9, smoothstep(0.0, 3.2, wD)), 0.97, fr);\n float n1 = wN(vWw.xz * 0.55 + vec2(wTime * 0.25, 0.0)), n2 = wN(vWw.xz * 1.9 - vec2(0.0, wTime * 0.4)); float edge = wD + (n1 - 0.5) * 0.5 + sin(wTime * 0.9 + n1 * 5.0) * 0.12; float foam = smoothstep(0.62, 0.12, edge) * smoothstep(0.25, 0.6, n2 * 0.6 + n1 * 0.4) + smoothstep(0.2, 0.02, edge) * 0.8; foam = clamp(foam, 0.0, 1.0) * step(0.004, wD); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0) * (1.0 - 0.72 * wNight), foam * 0.85); diffuseColor.a = max(diffuseColor.a, foam * 0.9); }")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, smoothstep(0.62, 0.1, wD));")
        .replace("#include <opaque_fragment>", "{ vec4 sw = pwShade(vWw, pwNormal(vWw.xz, wTime, 0.55), cameraPosition, wD, wSun, wSunC, wTop, wLow, wDeep, wShal2, wNight); float fo = pwFoam(vWw.xz, wD, wTime); sw.rgb = mix(sw.rgb, vec3(0.95, 0.97, 1.0) * (1.0 - 0.72 * wNight), fo); outgoingLight = sw.rgb; diffuseColor.a = max(sw.a, fo * smoothstep(0.0, 0.08, wD)); }\n#include <opaque_fragment>")
        /* far off, the small ripples would only shimmer in rows: they give way to a long slow swell */
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ float wd = length(vViewPosition); normal = normalize(mix(normal, nonPerturbedNormal, smoothstep(45.0, 260.0, wd))); float e = 1.5, s0 = wS(vWw.xz), sx = wS(vWw.xz + vec2(e, 0.0)), sz = wS(vWw.xz + vec2(0.0, e)); normal = normalize(normal - (viewMatrix * vec4((sx - s0) / e, 0.0, (sz - s0) / e, 0.0)).xyz * 1.6); }"); };
    return mesh; };

  /* ---- banks of cloud in the world itself: soft heaps that pass beside a flyer and hang over the hills, lit by the hour ---- */
  let puffs = null; const tintPuffs = () => { if (puffs && puffs.mat.color) puffs.mat.color.set("#ffffff").lerp(sunCol, 0.42).multiplyScalar(0.2 + 0.8 * (1 - U.night.value)); };
  /* cumulus: each cloud a heap of lit, lumpy domes with a flat grey base, a bright crown toward the sun and a silver edge against it, the way
     painted skies and the best stylised games draw them. Solid, so it never sorts wrong or flickers, and fading into the horizon far off.
     The default for stage.clouds; { style: "soft" } keeps the older flat sprites. */
  const makeCumulus = (p = {}) => { const grp = cumulusClouds(scene, U, p); puffs = { grp, mat: grp.userData.mat, turn: p.drift ?? 0.003 }; return grp; };
  const makePuffs = (p = {}) => { if (puffs) return puffs.grp; if (p.style !== "soft") return makeCumulus(p); const cv = document.createElement("canvas"); cv.width = cv.height = 256; const g = cv.getContext("2d"); let sd = 11; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 16; i++) { const x = 60 + rr() * 136, y = 96 + rr() * 60, r = 34 + rr() * 44, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(0.5, "rgba(255,255,255,.28)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
    { const sh = g.createLinearGradient(0, 120, 0, 215); sh.addColorStop(0, "rgba(120,130,160,0)"); sh.addColorStop(1, "rgba(120,130,160,.42)"); g.globalCompositeOperation = "source-atop"; g.fillStyle = sh; g.fillRect(0, 0, 256, 256); } /* a cool shade under each heap */
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: p.opacity ?? 0.9 }), grp = new THREE.Group(), n = p.count || 26, spread = p.spread || 900, k = p.size || 1;
    for (let i = 0; i < n; i++) { const a = rr() * 6.283, r = Math.sqrt(rr()) * spread, cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = (p.height || 320) + rr() * (p.band || 150), m = 3 + Math.floor(rr() * 4);
      for (let j = 0; j < m; j++) { const s = new THREE.Sprite(mat), w = (130 + rr() * 150) * k; s.position.set(cx + (rr() - 0.5) * 170 * k, cy + (rr() - 0.5) * 26 * k, cz + (rr() - 0.5) * 170 * k); s.scale.set(w, w * 0.62, 1); grp.add(s); } }
    grp.renderOrder = 2; scene.add(grp); puffs = { grp, mat, turn: p.drift ?? 0.004 }; tintPuffs(); return grp; };

  /* ---- the hour: 1 is full day, 0.5 the golden hour, 0 deep night. Sky, sun (then moon), haze, mountains and the light on everything follow. ---- */
  const HOURS = { z: [new THREE.Color("#070b22"), new THREE.Color("#2b3f95"), time === "day" ? zenith.clone() : new THREE.Color("#1259e0")], h: [new THREE.Color("#1c2754"), new THREE.Color("#ff9a62"), time === "day" ? horizon.clone() : new THREE.Color("#a4cdf7")], s: [new THREE.Color("#9db4ff"), new THREE.Color("#ffa35c"), new THREE.Color("#fff1d8")], r: [new THREE.Color("#141a30"), new THREE.Color("#5b4668"), new THREE.Color("#3f6fa8")] };
  const sun0 = sunDir.clone(), az0 = Math.atan2(sun0.x, sun0.z), el0 = Math.asin(Math.max(-1, Math.min(1, sun0.y))), three = (a, k, out) => (k >= 0.5 ? out.copy(a[1]).lerp(a[2], (k - 0.5) * 2) : out.copy(a[0]).lerp(a[1], k * 2)), rockC = new THREE.Color(), hzC = new THREE.Color(); let envK = -9, exp0 = o.exposure || 1;
  const setDay = (k) => { k = Math.max(0, Math.min(1, k)); three(HOURS.z, k, zenith); three(HOURS.h, k, horizon); three(HOURS.s, k, sunCol); below.copy(horizon).multiplyScalar(0.55); const nk = 1 - Math.min(1, Math.max(0, (k - 0.08) / 0.3)); U.night.value = nk * nk * (3 - 2 * nk);
    /* the sun sinks to the horizon by the golden hour; after it is gone the moon stands opposite, high and cool */
    const moon = k < 0.3, el = moon ? 0.75 : k >= 0.5 ? 0.15 + (el0 - 0.15) * ((k - 0.5) * 2) : 0.03 + 0.12 * ((k - 0.3) / 0.2), az = moon ? az0 + Math.PI * 0.8 : az0; sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    if (o.sun) { o.sun.color.copy(sunCol); o.sun.intensity = moon ? 1.05 * (1 - k / 0.3) + 0.3 /* a bright moon: a night in a game is blue and readable, never black */ : k >= 0.5 ? 2.6 + 0.6 * ((k - 0.5) * 2) : 0.1 + 2.5 * ((k - 0.3) / 0.2); }
    if (o.hemi) { o.hemi.color.copy(zenith).lerp(new THREE.Color(k < 0.3 ? "#c9d6ff" : "#ffffff"), 0.5 + 0.4 * k); o.hemi.groundColor.set("#8a8468").multiplyScalar(0.4 + 0.6 * k); o.hemi.intensity = 0.5 + 0.45 * k; }
    if (scene.fog) scene.fog.color.copy(horizon).lerp(sunCol, 0.12); renderer.toneMappingExposure = exp0 * (1.05 + 0.07 * k + 0.25 * U.night.value);
    three(HOURS.r, k, rockC); tintRanges(rockC, hzC.copy(horizon).lerp(sunCol, 0.08), U.night.value);
    tintPuffs();
    if (Math.abs(k - envK) > 0.08) { envK = k; env(); scene.environmentIntensity = 0.22 + 0.1 * k; } };
  return { dome, uniforms: U, sunCol, env, water, setDay, puffs: makePuffs,
    grass(g) { if (grass && grass.dispose) grass.dispose(); grassG = g; grass = makeGrass(g); return grassProxy; },
    /** front PERF: the quality changed: the meadow is laid again at the new density (same land, same allow) */
    regrass() { if (!grassG || !grass) return; grass.dispose(); grass = makeGrass(grassG); },
    update(dt, camera, focus) { U.time.value += dt; dome.position.copy(camera.position); if (puffs) puffs.grp.rotation.y += dt * puffs.turn; if (ranges) ranges.position.set(camera.position.x, o.horizonY || 0, camera.position.z); const f = focus || camera.position; if (grass) grass.update(dt, f); if (birds) birds.update(dt, f); for (const t of waters) { t.offset.x += dt * 0.012; t.offset.y += dt * 0.007; } },
    /** the sun's place on screen for the light shafts: { x, y, on } */
    sunScreen(camera, out) { const p = new THREE.Vector3().copy(camera.position).addScaledVector(sunDir, 400).project(camera); const front = camera.getWorldDirection(new THREE.Vector3()).dot(sunDir); out.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); return front > 0.05 ? Math.min(1, front * 1.6) * (night ? 0.25 : time === "dusk" ? 1.15 : 0.8) : 0; },
  };
}

/* ---------- water and sky, shared by every kind of world ----------
   Water that reads as water from any angle: a body coloured by its depth (clear and bright over sand, deep and dark further out, whatever
   colour a game asked for), the sky mirrored by Fresnel (little when looking down into it, a lot toward the horizon), the sun's glitter
   on moving ripples, light through the crests, and foam where it meets the land. waterTones turns any colour, even a pale or grey one,
   into a deep and a shallow tone that still look like water. */
function waterTones(c, glow) { const col0 = new THREE.Color(c || "#2a86c8"); if (glow) return { deep: col0.clone().multiplyScalar(0.7), shallow: col0.clone() }; const hsl = {}; col0.getHSL(hsl, THREE.SRGBColorSpace); const h = hsl.s < 0.12 ? 0.55 : hsl.h, s = Math.max(0.55, hsl.s);
  return { deep: new THREE.Color().setHSL(h, Math.max(0.62, s), Math.min(0.26, Math.max(0.14, hsl.l * 0.4)), THREE.SRGBColorSpace), shallow: new THREE.Color().setHSL((h - 0.04 + 1) % 1, Math.max(0.6, s), Math.min(0.5, Math.max(0.4, hsl.l * 0.7)), THREE.SRGBColorSpace) }; }
const WATER_GLSL = `
float pwH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pwN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pwH(i), pwH(i + vec2(1.0, 0.0)), f.x), mix(pwH(i + vec2(0.0, 1.0)), pwH(i + vec2(1.0, 1.0)), f.x), f.y); }
float pwR(vec2 p, float t){ return pwN(p * 0.33 + vec2(t * 0.08, t * 0.05)) * 0.5 + pwN(p * 0.95 - vec2(t * 0.14, -t * 0.08)) * 0.3 + pwN(p * 2.6 + vec2(-t * 0.23, t * 0.19)) * 0.2; }
vec3 pwNormal(vec2 p, float t, float k){ float e = 0.1, a = pwR(p, t), b = pwR(p + vec2(e, 0.0), t), c = pwR(p + vec2(0.0, e), t); return normalize(vec3(-(b - a) / e * k, 1.0, -(c - a) / e * k)); }
vec4 pwShade(vec3 wp, vec3 n, vec3 camPos, float depth, vec3 sunDir, vec3 sunCol, vec3 skyTop, vec3 skyLow, vec3 deep, vec3 shallow, float night){
  vec3 V = normalize(camPos - wp); float dist = length(camPos - wp);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(30.0, 220.0, dist) * 0.8));
  float cosT = clamp(dot(n, V), 0.0, 1.0), F = min(0.62, 0.02 + 0.98 * pow(1.0 - cosT, 5.0));
  vec3 R = reflect(-V, n); R.y = abs(R.y); vec3 sky = mix(mix(skyLow, skyTop, smoothstep(0.0, 0.5, R.y)), deep * 1.8 + shallow * 0.25, 0.34) * mix(1.0, 0.28, night); /* the sky in water is always seen through the water's own colour */
  vec3 L = normalize(sunDir); float sd = max(dot(R, L), 0.0), up = clamp(L.y * 2.5, 0.0, 1.0);
  vec3 spec = sunCol * (pow(sd, 700.0) * 5.0 + pow(sd, 48.0) * 0.28) * up * (1.0 - night * 0.85);
  vec3 body = mix(shallow, deep, smoothstep(0.0, 5.5, depth)) * (0.6 + 0.4 * up) * mix(1.0, 0.3, night);
  body += shallow * 0.22 * pow(max(dot(V, -L) * 0.5 + 0.5, 0.0), 5.0) * (1.0 - night);
  vec3 col = mix(body, sky, F) + spec;
  return vec4(col, mix(mix(0.62, 0.95, smoothstep(0.0, 2.4, depth)), 1.0, F) * mix(0.25, 1.0, smoothstep(0.0, 0.35, depth))); } /* the last hand's breadth of water before the shore fades out, so a bank has no hard line */
float pwFoam(vec2 p, float depth, float t){ float n1 = pwN(p * 0.6 + vec2(t * 0.25, 0.0)), n2 = pwN(p * 2.1 - vec2(0.0, t * 0.4)); float edge = depth + (n1 - 0.5) * 0.45 + sin(t * 0.9 + n1 * 5.0) * 0.1; return clamp(smoothstep(0.4, 0.08, edge) * smoothstep(0.34, 0.66, n2 * 0.6 + n1 * 0.4) * 0.85 + smoothstep(0.12, 0.0, edge) * 0.8, 0.0, 1.0) * step(0.003, depth); }
`;
/* stylised cumulus: see 33-cinema. U holds the sky's uniforms: sunDir, sunCol, zenith, horizon, night, time (each { value }). */
function cumulusClouds(scene, U, p = {}) { let sd = p.seed || 23; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), n = p.count || 26, spread = p.spread || 900, k = p.size || 1, H0 = p.height || 320, band = p.band || 150, parts = [];
    for (let i = 0; i < n; i++) { const a = rr() * 6.283, r = 120 + Math.sqrt(rr()) * spread, cx = Math.cos(a) * r, cz = Math.sin(a) * r, base = H0 + rr() * band, w = (70 + rr() * 90) * k * (p.scale || 1), tall = 0.5 + rr() * 0.9, m = 6 + Math.floor(rr() * 7), ang = rr() * 6.283;
      for (let j = 0; j < m; j++) { const t = j / m, u = (rr() - 0.5) * 2, v = (rr() - 0.5) * 1.1, x = Math.cos(ang) * u * w - Math.sin(ang) * v * w * 0.6, z = Math.sin(ang) * u * w + Math.cos(ang) * v * w * 0.6, rad = w * (0.32 + rr() * 0.22) * (1 - Math.abs(u) * 0.35); parts.push([cx + x, base + rad * 0.25, cz + z, rad, rad * (0.7 + rr() * 0.2), base]); }
      for (let j = 0, c = 1 + Math.floor(tall * 3); j < c; j++) { const rad = w * (0.34 + rr() * 0.16) * (1 - j * 0.18); parts.push([cx + (rr() - 0.5) * w * 0.5, base + w * 0.28 + j * rad * 0.62 * tall, cz + (rr() - 0.5) * w * 0.4, rad, rad * 0.9, base]); } }
    const geo = new THREE.IcosahedronGeometry(1, 3), N = parts.length, im = new THREE.InstancedMesh(geo, null, N), bases = new Float32Array(N), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3();
    parts.forEach((q, i) => { P.set(q[0], q[1], q[2]); SC.set(q[3], q[4], q[3]); M4.compose(P, Q, SC); im.setMatrixAt(i, M4); bases[i] = q[5]; });
    geo.setAttribute("aBase", new THREE.InstancedBufferAttribute(bases, 1));
    const mat = new THREE.ShaderMaterial({ fog: false, uniforms: { sunDir: U.sunDir, sunCol: U.sunCol, zenith: U.zenith, horizon: U.horizon, night: U.night, time: U.time, fadeA: { value: spread * 0.55 }, fadeB: { value: spread * 1.45 }, gp: { value: new THREE.Matrix4() }, toon: { value: p.toon ? 1 : 0 } },
      vertexShader: `attribute float aBase; uniform float time; uniform float toon; varying vec3 vN; varying vec3 vW; varying float vLow;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){ vec3 p = position; vec4 c0 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float seed = c0.x * 0.013 + c0.z * 0.017;
          p *= 1.0 + ((n3(p * 2.2 + seed + time * 0.02) - 0.5) * 0.34 + (n3(p * 5.0 + seed * 3.0) - 0.5) * 0.12) * (1.0 - toon * 0.7);
          vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vec4 b = modelMatrix * vec4(0.0, aBase, 0.0, 1.0); w.y = max(w.y, b.y); vLow = clamp((w.y - b.y) / 40.0, 0.0, 1.0);
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 zenith; uniform vec3 horizon; uniform float night; uniform float fadeA; uniform float fadeB; uniform float toon; varying vec3 vN; varying vec3 vW; varying float vLow;
        void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(sunDir); float up = clamp(L.y * 2.0 + 0.2, 0.0, 1.0);
          float d = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0); d = d * d * (3.0 - 2.0 * d);
          vec3 lit = mix(vec3(1.0), sunCol, 0.3) * (1.22 + 0.15 * up), shade = mix(mix(horizon, zenith, 0.45), vec3(0.62, 0.66, 0.78), 0.55);
          vec3 col = mix(shade, lit, d); col *= mix(0.72, 1.0, vLow); col += sunCol * pow(1.0 - max(dot(N, V), 0.0), 3.0) * pow(max(dot(-V, L), 0.0), 2.0) * 0.9;
          col = mix(col, horizon, pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.35);
          /* the anime cloud: flat bands of white and a cool lilac blue shadow, a darker blue belly, a crisp bright rim and a fine line round the edge */
          if (toon > 0.5) { float fr = 1.0 - max(dot(N, V), 0.0), band = d < 0.36 ? 0.0 : d < 0.6 ? 0.55 : 1.0; vec3 sh = mix(vec3(0.62, 0.69, 0.9), zenith, 0.25), mid = mix(sh, vec3(1.0), 0.6); col = band < 0.3 ? sh : band < 0.8 ? mid : vec3(1.0) * mix(1.0, 1.04, up);
            col = mix(col * vec3(0.84, 0.88, 1.0), col, step(0.22, vLow)); col = mix(col, vec3(1.0), step(0.8, fr) * step(0.45, d) * 0.85); col = mix(col, sh * 0.78, smoothstep(0.93, 0.98, fr) * 0.7); }
          col *= mix(1.0, 0.16, night);
          float dist = length(vW.xz - cameraPosition.xz); col = mix(col, horizon * mix(1.0, 0.2, night), smoothstep(fadeA, fadeB, dist) * 0.85 + smoothstep(0.1, -0.05, normalize(vW - cameraPosition).y) * 0.6);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }` });
    im.material = mat; im.frustumCulled = false; const grp = new THREE.Group(); grp.add(im); grp.renderOrder = 2; grp.userData.mat = mat; scene.add(grp); return grp; }

/* water for a world without the cinematic sky (toon, anime, any other look): the same shading, lit by the stage's own sun and sky.
   w.depth(x, z) gives the depth under each point, as for the cinematic water. */
const PK_PLAIN_WATER = [];
function plainWater(mesh, color, w = {}, L = {}) { const TN = waterTones(color); if (w.shallow) TN.shallow.set(w.shallow); mesh.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(mesh), size = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) || 100, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2, far = w.deep || 9, S = typeof w.depth === "function" ? Math.min(512, w.res || 256) : 1, d = new Uint8Array(S * S).fill(255);
  if (S > 1) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[y * S + x] = Math.max(0, Math.min(255, (w.depth(cx + ((x + 0.5) / S - 0.5) * size, cz + ((y + 0.5) / S - 0.5) * size) / far) * 255 + 0.5));
  const dt = new THREE.DataTexture(d, S, S, THREE.RedFormat); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true;
  const U = { uT: { value: 0 }, sunDir: { value: L.sunDir || new THREE.Vector3(0.5, 0.9, 0.35).normalize() }, sunCol: { value: L.sunCol || new THREE.Color("#fff4e0") }, skyTop: { value: new THREE.Color(L.skyTop || "#3a8cff") }, skyLow: { value: new THREE.Color(L.skyLow || "#cfe8ff") }, deep: { value: TN.deep }, shallow: { value: TN.shallow }, night: { value: L.night || 0 }, wDepth: { value: dt }, wBox: { value: new THREE.Vector4(cx, cz, size, far) } };
  const m = new THREE.ShaderMaterial({ transparent: true, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: "varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "uniform float uT; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyTop; uniform vec3 skyLow; uniform vec3 deep; uniform vec3 shallow; uniform float night; uniform sampler2D wDepth; uniform vec4 wBox; varying vec3 vW;\n" + WATER_GLSL + "\n#include <fog_pars_fragment>\nvoid main(){ float dep = texture2D(wDepth, (vW.xz - wBox.xy) / wBox.z + 0.5).r * wBox.w; vec4 c = pwShade(vW, pwNormal(vW.xz, uT, 0.55), cameraPosition, dep, sunDir, sunCol, skyTop, skyLow, deep, shallow, night); float f = pwFoam(vW.xz, dep, uT); c.rgb = mix(c.rgb, vec3(0.96, 0.98, 1.0), f); c.a = max(c.a, f); gl_FragColor = c;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" });
  Object.assign(m.uniforms, U); m.userData.t = U.uT; if (mesh.material && mesh.material.dispose) mesh.material.dispose(); mesh.material = m; mesh.userData.plainWater = m; return mesh; }

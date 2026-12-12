/* ---------- A painted world: the world painted all around the player, from one picture, made into a place ----------
   The painting is a panorama (360 degrees across; eye level at its horizon; one pixel across is the same angle as one pixel up or down)
   and its depth. Far: the painting on a great sphere. Near: the painting pushed out to its depth, cut where the depth jumps, so things
   stand apart from what is behind them. Under the player: the painted ground, solid, with the painting laid on it as seen from the eye.
   Painted colours are shown as painted: no fog, no tone mapping, no light on them. The near painting can unfold from the far one
   (unfold(t), t from 0 to 1), which is how a painted world builds itself in front of the creator. */
const bpwPaintImage = (u) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("no painting at " + u)); i.src = u; });
/* where a world's painting is: next to its own models (the project's address for them), or given whole */
function bpwPaintUrl(f) { const s = String(f || ""); if (/^(https?:)?\//.test(s)) return s; const base = typeof globalThis.__PROMIS_3D_BASE === "string" ? globalThis.__PROMIS_3D_BASE.replace("/api/models/", "/api/paint/") : "assets/paint/"; return base + s.replace(/^(?:\.\/)?assets\/paint\//, ""); }
async function pkPaintWorld(o) {
  const [pi, di, meta] = await Promise.all([bpwPaintImage(bpwPaintUrl(o.pano)), bpwPaintImage(bpwPaintUrl(o.depth)), fetch(bpwPaintUrl(o.meta || "assets/paint/meta.json")).then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  if (meta && typeof meta.front === "number") o = { ...o, front: meta.front + (o.turn ?? 0) }; /* where the first view went in the painting: the hero faces it */
  const GW = o.grid || 768, GH = Math.round(GW * pi.height / pi.width), cv = document.createElement("canvas"); cv.width = GW + 1; cv.height = GH + 1;
  const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(di, 0, 0, GW + 1, GH + 1); const D = cx.getImageData(0, 0, GW + 1, GH + 1).data;
  const disp = (x, y) => D[(y * (GW + 1) + x) * 4] / 255, med = (y, q) => { const ds = []; for (let x = 0; x <= GW; x += 3) ds.push(disp(x, y)); ds.sort((a, b) => a - b); return ds[Math.floor(ds.length * q)]; };
  /* eye level: the ground's depth grows straight with the rows below the horizon, so a line through the lower rows meets "far" there */
  const findHorizon = () => { const pts = []; for (let y = Math.round(GH * 0.7); y <= GH - 2; y += 2) pts.push([y / GH, med(y, 0.5)]); const n = pts.length, mx = pts.reduce((t, q) => t + q[0], 0) / n, my = pts.reduce((t, q) => t + q[1], 0) / n; let sxy = 0, sxx = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; } const k = sxy / (sxx || 1), far = med(Math.round(GH * 0.2), 0.5); return Math.min(0.66, Math.max(0.42, mx - (my - far) / (k || 1))); };
  const horizon = o.horizon ?? findHorizon(), h = o.eye ?? 1.6, FAR = o.far ?? 320, F = GW / (Math.PI * 2), front = o.front ?? 0.5;
  const pitchAt = (v) => Math.atan(((horizon - v) * GH) / F), yawAt = (u) => (u - front) * Math.PI * 2;
  /* the depth is only relative: each ground row below the horizon is at a distance known from the eye height, and its usual depth says which
     depth means that distance; kept monotone, and carried on past the last ground row toward the far painting */
  const rows = []; for (let y = Math.round(GH * horizon) + 2; y <= GH; y++) { const p = -pitchAt(y / GH); if (p < 0.035) continue; rows.push([med(y, 0.35), h / Math.sin(p)]); }
  rows.sort((a, b) => a[0] - b[0]); const T = []; for (const [d, t] of rows) { if (T.length && d <= T[T.length - 1][0] + 1e-4) { T[T.length - 1][1] = Math.min(T[T.length - 1][1], t); continue; } T.push([d, T.length ? Math.min(t, T[T.length - 1][1]) : t]); }
  const d0 = T.length ? T[0][0] : 0.05, t0 = T.length ? T[0][1] : 20, sky = o.sky ?? 0.012;
  const distAt = (d) => { if (d <= sky) return Infinity; if (d < d0) return Math.min(FAR * 0.8, t0 * Math.pow(d0 / d, 1.6)); for (let i = 1; i < T.length; i++) if (d <= T[i][0]) { const [da, ta] = T[i - 1], [db, tb] = T[i]; return ta + (tb - ta) * (d - da) / (db - da || 1); } return T.length ? T[T.length - 1][1] : 2; };
  /* the painting's own sky and ground colours close the top and bottom */
  const pc = document.createElement("canvas"); pc.width = 64; pc.height = 32; const px = pc.getContext("2d", { willReadFrequently: true }); px.drawImage(pi, 0, 0, 64, 32); const PD = px.getImageData(0, 0, 64, 32).data;
  const rowColor = (y) => { let r = 0, g = 0, b = 0; for (let x = 0; x < 64; x++) { const k = (y * 64 + x) * 4; r += PD[k]; g += PD[k + 1]; b += PD[k + 2]; } return new THREE.Color().setRGB(r / 64 / 255, g / 64 / 255, b / 64 / 255, THREE.SRGBColorSpace); };
  const skyTop = rowColor(0), groundLow = rowColor(31);
  const tex = new THREE.Texture(pi); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true;
  const dirOf = (u, v, out) => { const yw = yawAt(u), p = pitchAt(v), c = Math.cos(p); return out.set(Math.sin(yw) * c, Math.sin(p), -Math.cos(yw) * c); };
  const group = new THREE.Group(), dv = new THREE.Vector3(); group.name = "painted world";
  /* far: the whole painting on a sphere round the eye */
  { const geo = new THREE.SphereGeometry(FAR, 128, 64), pos = geo.attributes.position, uv = geo.attributes.uv, col = [], v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).normalize(); const yw = Math.atan2(v.x, -v.z), p = Math.asin(Math.max(-0.999, Math.min(0.999, v.y))); let uu = yw / (Math.PI * 2) + front, vv = horizon - (Math.tan(p) * F) / GH; uu = ((uu % 1) + 1) % 1; uv.setXY(i, uu, 1 - Math.min(1, Math.max(0, vv))); const c = vv < 0 ? skyTop : vv > 1 ? groundLow : new THREE.Color(1, 1, 1); col.push(c.r, c.g, c.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, vertexColors: true, fog: false, depthWrite: false, toneMapped: false }));
    m.position.y = h; m.renderOrder = -2; m.frustumCulled = false; group.add(m); group.userData.far = m; }
  /* only the horizon: a world built of its own things keeps the painting as its sky and its far lands, always round the camera */
  if (o.horizonOnly) { const far = group.userData.far; far.position.y = 0;
    /* the painting's own ground, near the eye, as a tile: the land of a world built of its own things is laid with it */
    const gc = document.createElement("canvas"); gc.width = 512; gc.height = 256; const g2 = gc.getContext("2d", { willReadFrequently: true }), sx = ((front - 0.1 + 1) % 1) * pi.width, sw = pi.width * 0.2, sy = pi.height * Math.min(0.9, horizon + (1 - horizon) * 0.65), sh = pi.height * 0.98 - sy;
    if (sx + sw <= pi.width) g2.drawImage(pi, sx, sy, sw, sh, 0, 0, 512, 256); else { const a = pi.width - sx; g2.drawImage(pi, sx, sy, a, sh, 0, 0, 512 * a / sw, 256); g2.drawImage(pi, 0, sy, sw - a, sh, 512 * a / sw, 0, 512 * (sw - a) / sw, 256); }
    const gd = g2.getImageData(0, 0, 512, 256).data; let r = 0, g = 0, b = 0; for (let k = 0; k < gd.length; k += 16) { r += gd[k]; g += gd[k + 1]; b += gd[k + 2]; } const n = gd.length / 16, avg = new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
    const groundTile = new THREE.CanvasTexture(gc); groundTile.colorSpace = THREE.SRGBColorSpace; groundTile.wrapS = groundTile.wrapT = THREE.MirroredRepeatWrapping; groundTile.anisotropy = 8;
    return { group, horizon, sky: skyTop, ground: groundLow, far, groundTile, groundAvg: avg, follow(cam) { group.position.set(cam.position.x, cam.position.y, cam.position.z); } }; }
  /* near: the painting at its depth (the far painting is its starting shape, so it can unfold) */
  const NV = (GW + 1) * (GH + 1), Pn = new Float32Array(NV * 3), Pf = new Float32Array(NV * 3), UV = new Float32Array(NV * 2), DIST = new Float32Array(NV);
  for (let y = 0; y <= GH; y++) for (let x = 0; x <= GW; x++) { const i = y * (GW + 1) + x, u = x / GW, v = y / GH, d = distAt(disp(x, y)); DIST[i] = d; dirOf(u, v, dv); Pf[i * 3] = dv.x * FAR * 0.97; Pf[i * 3 + 1] = dv.y * FAR * 0.97; Pf[i * 3 + 2] = dv.z * FAR * 0.97; dv.multiplyScalar(Math.min(d, FAR * 0.95)); Pn[i * 3] = dv.x; Pn[i * 3 + 1] = dv.y; Pn[i * 3 + 2] = dv.z; UV[i * 2] = u; UV[i * 2 + 1] = 1 - v; }
  const idx = [], cut = o.cut ?? 1.18, R0 = o.stage ?? 6; /* nothing painted stands closer than the stage: the player's own space */
  const ok = (i, j, k) => { const A = DIST[i], B = DIST[j], C = DIST[k]; if (!isFinite(A) || !isFinite(B) || !isFinite(C)) return false; const mx = Math.max(A, B, C), mn = Math.min(A, B, C); const ground = Math.max(Math.abs(Pn[i * 3 + 1]), Math.abs(Pn[j * 3 + 1]), Math.abs(Pn[k * 3 + 1])) > h * 0.65; return mx / mn < cut && mx < FAR * 0.78 && (mn > R0 || !ground); }; /* near the player the ground is the laid ground below (tiled right round the feet); what stands there stays */
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * (GW + 1) + x, j = i + 1, k = i + GW + 1, l = k + 1; if (ok(i, k, j)) idx.push(i, k, j); if (ok(j, k, l)) idx.push(j, k, l); }
  const ng = new THREE.BufferGeometry(); ng.setAttribute("position", new THREE.BufferAttribute(Pf, 3)); ng.setAttribute("uv", new THREE.BufferAttribute(UV, 2)); ng.setIndex(NV > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
  const delta = new Float32Array(NV * 3); for (let q = 0; q < delta.length; q++) delta[q] = Pn[q] - Pf[q]; ng.morphAttributes.position = [new THREE.BufferAttribute(delta, 3)]; ng.morphTargetsRelative = true;
  const near = new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: false, toneMapped: false })); near.morphTargetInfluences = [1]; near.position.y = h; near.frustumCulled = false; group.add(near); group.userData.near = near;
  /* the ground: the painting laid on the ground as seen from the eye; it fills under the player, where the painting does not reach */
  /* under the player the painting has nothing (it is below its lowest row): the painted ground nearest the eye, tiled, in its place */
  const tc = document.createElement("canvas"); tc.width = 512; tc.height = 256; { const sx = ((front - 0.12 + 1) % 1) * pi.width, sw = pi.width * 0.24, sy = pi.height * 0.9, sh = pi.height * 0.1, t2 = tc.getContext("2d"); if (sx + sw <= pi.width) t2.drawImage(pi, sx, sy, sw, sh, 0, 0, 512, 256); else { const a = pi.width - sx; t2.drawImage(pi, sx, sy, a, sh, 0, 0, 512 * a / sw, 256); t2.drawImage(pi, 0, sy, sw - a, sh, 512 * a / sw, 0, 512 * (sw - a) / sw, 256); } }
  const tile = new THREE.CanvasTexture(tc); tile.colorSpace = THREE.SRGBColorSpace; tile.wrapS = tile.wrapT = THREE.MirroredRepeatWrapping; tile.anisotropy = 8;
  const gm = new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, tile: { value: tile }, eye: { value: h }, horizon: { value: horizon }, F: { value: F / GH }, front: { value: front }, low: { value: groundLow }, fade: { value: 1 } },
    vertexShader: "varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "uniform sampler2D map, tile; uniform float eye, horizon, F, front, fade; uniform vec3 low; varying vec3 vP; void main(){ vec3 d = vec3(vP.x, vP.y - eye, vP.z); float yw = atan(d.x, -d.z); float p = atan(d.y, length(d.xz)); float u = fract(yw / 6.2831853 + front); float v = horizon - tan(p) * F; vec3 near = texture2D(tile, vP.xz * vec2(0.16, 0.32)).rgb; vec3 c = mix(texture2D(map, vec2(u, 1.0 - min(v, 0.995))).rgb, near, max(smoothstep(0.86, 0.97, v), 1.0 - smoothstep(2.6, 4.6, length(vP.xz)))); gl_FragColor = vec4(c, fade);\n#include <colorspace_fragment>\n}", transparent: true });
  const gp = new THREE.Mesh(new THREE.CircleGeometry(FAR * 0.5, 96), gm); gp.rotation.x = -Math.PI / 2; gp.position.y = -0.04; gp.renderOrder = -1; group.add(gp); group.userData.ground = gp;
  /* the ground the player walks on: the highest painted point below knee height in each cell, gaps filled from around */
  const N = 64, S = o.walk ?? 26, HF = new Float32Array(N * N).fill(NaN);
  for (let q = 0; q < Pn.length; q += 3) { const x = Pn[q], y = Pn[q + 1] + h, z = Pn[q + 2]; if (y > 0.9 || Math.abs(x) >= S || Math.abs(z) >= S) continue; const ci = Math.round((x / (2 * S) + 0.5) * (N - 1)), cj = Math.round((z / (2 * S) + 0.5) * (N - 1)), c = cj * N + ci; if (!(HF[c] >= y)) HF[c] = y; }
  for (let pass = 0; pass < 48; pass++) { let left = 0; const nx = HF.slice(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (!isNaN(HF[j * N + i])) continue; let s = 0, w = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const v = HF[jj * N + ii]; if (!isNaN(v)) { s += v; w++; } } if (w) nx[j * N + i] = s / w; else left++; } HF.set(nx); if (!left) break; }
  for (let k = 0; k < HF.length; k++) if (isNaN(HF[k])) HF[k] = 0;
  const heightAt = (x, z) => { const fi = Math.min(N - 1.001, Math.max(0, (x / (2 * S) + 0.5) * (N - 1))), fj = Math.min(N - 1.001, Math.max(0, (z / (2 * S) + 0.5) * (N - 1))), i = Math.floor(fi), j = Math.floor(fj), tx = fi - i, tz = fj - j;
    return HF[j * N + i] * (1 - tx) * (1 - tz) + HF[j * N + i + 1] * tx * (1 - tz) + HF[(j + 1) * N + i] * (1 - tx) * tz + HF[(j + 1) * N + i + 1] * tx * tz; };
  /* the solid ground for the physics: the same heights as a mesh nobody sees */
  const lg = new THREE.PlaneGeometry(2 * S, 2 * S, N - 1, N - 1); lg.rotateX(-Math.PI / 2); { const lp = lg.attributes.position; for (let k = 0; k < lp.count; k++) lp.setY(k, heightAt(lp.getX(k), lp.getZ(k))); lp.needsUpdate = true; lg.computeVertexNormals(); }
  const land = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); land.heightAt = heightAt; land.userData.painted = true;
  const unfold = (t) => { near.morphTargetInfluences[0] = t; gm.uniforms.fade.value = Math.min(1, t * 1.4); };
  return { group, land, heightAt, unfold, walk: Math.min(S * 0.62, R0 + 4), horizon, sky: skyTop, ground: groundLow };
}

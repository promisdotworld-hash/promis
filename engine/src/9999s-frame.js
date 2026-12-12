/* ---------- front S: the world goes on to the horizon ----------
   Until now the land was a square that ended in a drop into a pale void, so every world read as the same raised island. bp.frame
   (src/lib/visual/framing.ts) says how this world meets the horizon, and pkFrameFar draws it cheaply around the playable square:
   far land that starts at the land's own edge height and rolls on (plains, dunes, hills, ranges, snow, regolith, candy hills), a city's
   far blocks, a forest's far trees, or, for space, a sky of stars and a planet with no ground at all. "void" (asked for) and "sea"
   (the water already reaches the horizon) add no far land. The hero is turned back softly at the edge of the playable square, with a line,
   never by a cliff into nothing. One mesh for the far land, one instanced mesh for far blocks or trees: a few draws. */
const PKS_FAR_SEG = 128, PKS_FAR_RINGS = 22;
function pksNoise(x, z) { const s = Math.sin(x * 0.0123 + z * 0.0071) * 0.5 + Math.sin(x * 0.0041 - z * 0.0093 + 1.7) * 0.8 + Math.sin(x * 0.027 + z * 0.019 + 4.1) * 0.25; return s / 1.55; }
function pksFarHeight(kind, x, z, t) { const n = pksNoise(x, z), d = Math.hypot(x, z);
  switch (kind) { case "plain": return n * 3; case "hills": case "candy": return (n * 0.5 + 0.5) * 26 * Math.min(1, t * 2.2); case "snow": return (n * 0.5 + 0.5) * 40 * Math.min(1, t * 2);
    case "dunes": return (Math.sin(x * 0.02 + Math.sin(z * 0.006) * 3) * 0.5 + 0.5) * 9 + n * 4; case "regolith": return n * 6 + Math.max(0, Math.sin(d * 0.004 + n) ) * 30 * t;
    case "mountains": { const ridge = 1 - Math.abs(Math.sin(x * 0.0047 + z * 0.0031 + n)); return Math.pow(t, 1.1) * (120 + ridge * 180) + n * 10; }
    case "city": case "forest": return n * 1.5; default: return n * 4; } }
function pkFrameFar(o) { const bp = o.bp, f = bp.frame; if (!f || f.edge === "void" || f.edge === "none" || f.kind === "interior") { if (f && f.kind === "space") pksSpaceSky(o); return null; }
  const half = o.half, R = Math.max(1300, half * 7), H = o.H, kind = f.kind, grp = new THREE.Group(); grp.name = "far land";
  if (f.edge === "far") { const pos = [], col = [], idx = [], cLow = new THREE.Color(f.low || "#7a9a5a"), cHigh = new THREE.Color(f.high || "#8a8580"), tmp = new THREE.Color();
    for (let j = 0; j <= PKS_FAR_RINGS; j++) { const u = j / PKS_FAR_RINGS, t = Math.pow(u, 1.8);
      for (let i = 0; i < PKS_FAR_SEG; i++) { const a = (i / PKS_FAR_SEG) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), rin = (half * 0.995) / Math.max(Math.abs(ca), Math.abs(sa)), r = rin + (R - rin) * t, x = ca * r, z = sa * r;
        const edgeH = (() => { const ex = ca * rin, ez = sa * rin; try { const h = H(ex, ez); return isFinite(h) ? h : 0; } catch (_) { return 0; } })(), far = pksFarHeight(kind, x, z, t), k = Math.min(1, t * 6), y = edgeH * (1 - k) + far * k - (j === 0 ? 0.05 : 0);
        pos.push(x, y, z); const hk = Math.max(0, Math.min(1, (far - 4) / 60)); tmp.copy(cLow).lerp(cHigh, kind === "mountains" || kind === "snow" ? hk : hk * 0.5); col.push(tmp.r, tmp.g, tmp.b); } }
    for (let j = 0; j < PKS_FAR_RINGS; j++) for (let i = 0; i < PKS_FAR_SEG; i++) { const a = j * PKS_FAR_SEG + i, b = j * PKS_FAR_SEG + ((i + 1) % PKS_FAR_SEG), c = a + PKS_FAR_SEG, d = b + PKS_FAR_SEG; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const land = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !!(bp.render && bp.render.flat) })); land.receiveShadow = false; land.userData.noSolid = true; land.userData.far = true; grp.add(land);
    /* a city fades into far blocks, a forest into far trees: one instanced mesh, set on the far land's height */
    if (kind === "city" || kind === "forest") { const n = kind === "city" ? 420 : 900, geo = kind === "city" ? new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) : new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0), mat = new THREE.MeshLambertMaterial({ color: kind === "city" ? "#8a909a" : (f.high || "#2f5a32") }), im = new THREE.InstancedMesh(geo, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); let seed = (bp.seed || 7) * 9301;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < n; i++) { const a = rnd() * 6.283, ca = Math.cos(a), sa = Math.sin(a), rin = (half * 1.02) / Math.max(Math.abs(ca), Math.abs(sa)), r = rin + Math.pow(rnd(), 1.4) * (R * 0.55 - rin), x = ca * r, z = sa * r, t = (r - rin) / (R - rin), y = pksFarHeight(kind, x, z, t) * Math.min(1, t * 6);
        if (kind === "city") s.set(14 + rnd() * 26, 18 + rnd() * rnd() * 140, 14 + rnd() * 26); else { const h = 9 + rnd() * 9; s.set(h * 0.45, h, h * 0.45); } p.set(x, y - 0.5, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.283); m4.compose(p, q, s); im.setMatrixAt(i, m4); }
      im.userData.noSolid = true; im.frustumCulled = false; grp.add(im); } }
  if (f.stars || f.planet) pksSpaceSky(o, f);
  o.scene.add(grp); if (o.objects) o.objects.set("far land", grp);
  /* the playable square ends softly: walking on past it, the hero is turned back with a line, never dropped off an edge */
  if (o.stage && o.ctl && o.ctl.body) { let said = 0; const lim = half - 4; o.stage.loop((dt) => { const p = o.ctl.body; if (!p || !isFinite(p.x)) return; const ox = Math.abs(p.x) - lim, oz = Math.abs(p.z) - lim; if (ox <= 0 && oz <= 0) return;
      if (ox > 0) { p.x = Math.sign(p.x) * (lim + ox * 0.6); if (isFinite(p.vx) && Math.sign(p.vx) === Math.sign(p.x)) p.vx *= -0.3; } if (oz > 0) { p.z = Math.sign(p.z) * (lim + oz * 0.6); if (isFinite(p.vz) && Math.sign(p.vz) === Math.sign(p.z)) p.vz *= -0.3; }
      if (performance.now() - said > 6000) { said = performance.now(); try { (o.toast || ((s) => console.info(s)))(f.kind === "sea" ? "The open sea: nothing out there but water." : f.kind === "city" ? "The streets beyond are closed off." : "The land goes on, but the adventure is here."); } catch (_) {} } }); }
  return grp; }
/* stars and a planet: space has them in any light; an alien day shows only a faint planet low in a pale sky, no stars */
function pksSpaceSky(o, f0) { const f = f0 || o.bp.frame || {}, day = (o.bp.style && o.bp.style.time) !== "night" && f.kind !== "space", g = new THREE.Group(); g.name = "space sky";
  if (f.stars && !day) { const n = 1600, pos = new Float32Array(n * 3); let s = 12345; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < n; i++) { const u = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - u * u); pos[i * 3] = r * Math.cos(a) * 800; pos[i * 3 + 1] = Math.abs(u) * 800; pos[i * 3 + 2] = r * Math.sin(a) * 800; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false })); pts.renderOrder = -9; g.add(pts); }
  if (f.planet) { const pl = new THREE.Mesh(new THREE.SphereGeometry(day ? 60 : 140, 32, 16), new THREE.MeshBasicMaterial({ color: day ? "#f3e6da" : "#c98b5a", transparent: true, opacity: day ? 0.35 : 1, fog: false, depthWrite: false })); pl.position.set(-420, day ? 160 : 260, -560); pl.renderOrder = -9; g.add(pl); }
  if (o.stage && o.camera) o.stage.loop(() => { g.position.copy(o.camera.position); }); o.scene.add(g); if (o.objects) o.objects.set("space sky", g); return g; }
try { Object.assign((globalThis.__pkTest ||= {}), { farHeight: (k, x, z, t) => pksFarHeight(k, x, z, t), frameFar: (o) => pkFrameFar(o) }); } catch (_) {}

/* ---------- karts: a race that feels like a kart race (fixer 6) ----------
   The owner, in the chat of "a kart race through a candy kingdom": "can we get it to feel much more like a kart racer, with the cars,
   characters, race, and not like a street-crime game". Before this a race was a road sports car glued to the ground, with no air and a
   bounce-back on every slope. Here:
   - pkKartModel: an engine-drawn kart (small chassis, big wheels, a seat the world's own hero sits in, bumpers, exhausts, a steering wheel);
   - pkKartPhys: arcade physics: the body rides the ground, takes real air off crests and ramps (it keeps its rise and falls by game
     gravity, then lands with a small bounce), steps up over a kerb, climbs slopes a kart could, slides along walls instead of stopping,
     drift with a hop and three spark tiers that give a boost, boost pads, a spin when struck, and a way out when wedged;
   - pkKartRace: a track (a graded ribbon road with kerbs and barrier posts through the course), a start grid and finish arch, rivals with
     seated drivers on a racing line with rubber banding, item boxes with four original items (Spark Pepper, Homing Bolt, Syrup Slick,
     Bubble Ward), a countdown, positions, a minimap and ONE race panel (lap, place, time, item).
   No other game's names, shapes or characters: the items, karts and look are Promis's own. Nothing is recoloured: every part is the
   engine's own geometry in the world's palette. */
const PKK_ITEMS = [
  { id: "pepper", name: "Spark Pepper", color: "#ff6a2a", glyph: "\u2739", glow: "#ffd04a" },
  { id: "bolt", name: "Homing Bolt", color: "#4ad8ff", glyph: "\u27B6", glow: "#e8fbff" },
  { id: "slick", name: "Syrup Slick", color: "#b8662e", glyph: "\u25C9", glow: "#ffcf8a" },
  { id: "ward", name: "Bubble Ward", color: "#a8f0ff", glyph: "\u25CE", glow: "#ffffff" },
];
/* POLISH-A: how each item looks in the world. A prize crystal is a faceted shell with a core that turns through the four item colours; the
   bolt a bright core in a halo with a ring; the slick a glossy puddle with drops; the ward a bubble round the kart; the pepper a burst of
   sparks at the kart. Each is built here so a test can count its parts. */
function pkkItemMesh(id) { const T = THREE, it = PKK_ITEMS.find((q) => q.id === id) || PKK_ITEMS[0], g = new T.Group(); g.userData.pkkItem = id;
  const add = (geo, m, y = 0) => { const k = new T.Mesh(geo, m); k.position.y = y; g.add(k); return k; };
  if (id === "box") { /* LOOK-D: a glowing see-through cube with a ? on every face, the prize turning inside it */ g.userData.cube = true;
    add(typeof pkkRBox === "function" ? pkkRBox(1.2, 1.2, 1.2, 0, 0, 0, 0.12) : new T.BoxGeometry(1.2, 1.2, 1.2), new T.MeshStandardMaterial({ color: "#bfe9ff", emissive: "#6a5cff", emissiveIntensity: 0.45, transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.1, depthWrite: false }));
    let qt = null; try { if (typeof document !== "undefined") { const cv = document.createElement("canvas"); cv.width = cv.height = 64; const x = cv.getContext("2d"); if (x) { x.clearRect(0, 0, 64, 64); x.strokeStyle = "rgba(255,255,255,0.9)"; x.lineWidth = 4; x.strokeRect(4, 4, 56, 56); x.fillStyle = "#ffffff"; x.font = "bold 44px system-ui,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("?", 32, 35); qt = new T.CanvasTexture(cv); if ("colorSpace" in qt) qt.colorSpace = "srgb"; } } } catch (e) { qt = null; }
    add(new T.BoxGeometry(1.24, 1.24, 1.24), new T.MeshBasicMaterial({ color: "#ffffff", map: qt, transparent: true, opacity: qt ? 1 : 0.25, depthWrite: false, toneMapped: false }));
    const core = add(new T.OctahedronGeometry(0.3, 0), new T.MeshBasicMaterial({ color: PKK_ITEMS[0].color, toneMapped: false })); g.userData.core = core; }
  else if (id === "bolt") { add(new T.SphereGeometry(0.32, 14, 10), new T.MeshBasicMaterial({ color: it.glow, toneMapped: false })); add(new T.SphereGeometry(0.62, 14, 10), new T.MeshBasicMaterial({ color: it.color, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
    const ring = add(new T.TorusGeometry(0.72, 0.05, 6, 24), new T.MeshBasicMaterial({ color: it.color, toneMapped: false })); g.userData.ring = ring; }
  else if (id === "slick") { const m = new T.MeshStandardMaterial({ color: it.color, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 }); const pud = add(new T.CircleGeometry(1.2, 20), m, 0); pud.rotation.x = -Math.PI / 2;
    for (const [x, z, r] of [[1.25, 0.3, 0.28], [-0.9, -0.95, 0.22], [-0.2, 1.3, 0.18]]) { const d = add(new T.CircleGeometry(r, 12), m, 0.005); d.rotation.x = -Math.PI / 2; d.position.x = x; d.position.z = z; }
    const shine = add(new T.CircleGeometry(0.35, 12), new T.MeshBasicMaterial({ color: it.glow, transparent: true, opacity: 0.5, depthWrite: false }), 0.01); shine.rotation.x = -Math.PI / 2; shine.position.set(0.35, 0.01, -0.3); }
  else if (id === "ward") { add(new T.SphereGeometry(1.6, 20, 14), new T.MeshStandardMaterial({ color: it.color, emissive: it.color, emissiveIntensity: 0.25, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }), 0.7);
    add(new T.TorusGeometry(1.62, 0.03, 6, 36), new T.MeshBasicMaterial({ color: it.glow, transparent: true, opacity: 0.7, toneMapped: false }), 0.7).rotation.x = Math.PI / 2; }
  else { /* pepper: a burst of sparks */ for (let i = 0; i < 8; i++) { const c = add(new T.ConeGeometry(0.1, 0.7, 5), new T.MeshBasicMaterial({ color: i % 2 ? it.color : it.glow, transparent: true, opacity: 0.9, toneMapped: false }), 0.6); const a = (i / 8) * Math.PI * 2; c.position.x = Math.sin(a) * 0.9; c.position.z = Math.cos(a) * 0.9; c.rotation.set(Math.PI / 2, 0, -a); } }
  return g; }
/* POLISH-A: where the minimap goes: the first slot that overlaps none of the screen's other panels (the key help, the coins, the touch stick,
   the world's hearts, the race panel), else the slot that overlaps least. Rects are { x, y, w, h } in CSS pixels. */
const pkkOverlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
function pkkPlaceRect(slots, others) { let best = slots[0], bo = Infinity; for (const s of slots) { const o = others.reduce((n, r) => n + pkkOverlap(s, r), 0); if (o === 0) return s; if (o < bo) { bo = o; best = s; } } return best; }
function pkkMiniSlots(vw, vh, size, panel) { const m = 16, below = panel ? panel.y + panel.h + 10 : 220;
  return [{ x: vw - size - m, y: below, w: size, h: size }, { x: m, y: Math.round(vh * 0.5 - size / 2), w: size, h: size }, { x: vw - size - m, y: vh - size - 90, w: size, h: size }, { x: m, y: 84 + 56, w: size, h: size }, { x: m, y: vh - size - 180, w: size, h: size }]; }
const pkkCl = (v, a, b) => Math.max(a, Math.min(b, v));

/** An engine-drawn kart, about right for a figure of 1.75 m. o: { color, trim }. The seat is where a driver's hips go. */
/* LOOK-D (1 Dec 2026): the owner's kart race looked cheap: karts were plain boxes with box drivers. A kart is now a crafted toy racer: a
   rounded body with bevelled edges, a nose cone with a racing stripe, side pods with number roundels, an engine cover, a rear spoiler on struts,
   bumpers, a seat, twin exhausts, chunky tyres with treads and spoked rims, and a helmet on its driver. All still parts of the body are ONE
   vertex-coloured mesh (one draw); each wheel is two meshes that turn (tyre, rim); the steering wheel one. Self-contained: a test loads this
   file alone, so nothing here needs another engine file (pkBevelBox is used when it is there). */
function pkkMerge(parts) { /* parts: [geometry, "#hex"]: one non-indexed geometry with position, normal and a colour per vertex */
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [g0, hex] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; if (!g.attributes.normal) g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal; c.set(hex);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
    if (g !== g0) g.dispose(); g0.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); out.computeBoundingSphere(); out.computeBoundingBox(); return out; }
/** a box with its edges cut (the craft file's bevel when it is loaded, a plain box when this file runs alone) */
function pkkRBox(w, h, d, x, y, z, b) { const g = typeof pkBevelBox === "function" ? pkBevelBox(w, h, d, b == null ? Math.min(w, h, d) * 0.22 : b) : new THREE.BoxGeometry(w, h, d); if (g.attributes.uv) g.deleteAttribute("uv"); return g.translate(x, y, z); }
const pkkStrip = (g) => { if (g.attributes.uv) g.deleteAttribute("uv"); return g; };
function pkKartModel(o = {}) {
  const T = THREE, g = new T.Group(), shell = new T.Group(), body = new T.Group(); g.add(shell); shell.add(body); shell.userData.kitCast = "kart-kart"; /* POLISH-A: the body and wheels are the stand-in a made kart replaces (LOOK2); the seat and its driver stay */
  const paint = o.color || "#e2463b", trim = o.trim || "#f4f1ea", dark = "#24272e", steel = "#c3c8cf", stripe = o.stripe || "#ffffff";
  const P = [];
  P.push([pkkRBox(1.3, 0.12, 2.05, 0, 0.2, 0, 0.04), dark]); /* the floor pan */
  P.push([pkkRBox(1.08, 0.32, 0.78, 0, 0.42, 0.62, 0.1), paint]); /* the nose */
  P.push([pkkStrip(new T.SphereGeometry(0.54, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)).scale(1, 0.5, 0.62).rotateX(Math.PI / 2).translate(0, 0.42, 1.0), paint]); /* the nose cone, round at the front */
  P.push([pkkRBox(0.2, 0.05, 1.0, 0, 0.6, 0.64, 0.02), stripe]); /* a racing stripe over the nose */
  for (const s of [-1, 1]) {
    P.push([pkkRBox(0.28, 0.38, 1.3, s * 0.62, 0.44, -0.1, 0.1), paint]); /* side pods hide the legs */
    P.push([pkkStrip(new T.CylinderGeometry(0.17, 0.17, 0.03, 20)).rotateZ(Math.PI / 2).translate(s * 0.77, 0.46, -0.05), "#ffffff"]); /* number roundel */
    P.push([pkkStrip(new T.CylinderGeometry(0.1, 0.1, 0.035, 16)).rotateZ(Math.PI / 2).translate(s * 0.775, 0.46, -0.05), paint]);
    P.push([pkkRBox(0.06, 0.34, 0.06, s * 0.36, 0.84, -1.0, 0.01), dark]); /* spoiler struts */
    P.push([pkkRBox(0.05, 0.24, 0.4, s * 0.72, 1.0, -1.04, 0.01), stripe]); /* spoiler end plates */
    P.push([pkkStrip(new T.CylinderGeometry(0.075, 0.095, 0.42, 12)).rotateX(Math.PI / 2 - 0.3).translate(s * 0.26, 0.7, -1.08), steel]); /* exhausts */
    P.push([pkkStrip(new T.TorusGeometry(0.085, 0.02, 6, 12)).translate(s * 0.26, 0.76, -1.28), "#3a3d44"]);
  }
  P.push([pkkRBox(0.95, 0.42, 0.46, 0, 0.56, -0.8, 0.12), paint]); /* the engine cover */
  P.push([pkkRBox(1.5, 0.07, 0.34, 0, 1.12, -1.05, 0.025), paint]); /* the rear wing */
  P.push([pkkRBox(1.52, 0.15, 0.22, 0, 0.3, 1.16, 0.06), trim]); P.push([pkkRBox(1.52, 0.15, 0.22, 0, 0.3, -1.12, 0.06), trim]); /* bumpers */
  P.push([pkkRBox(0.68, 0.1, 0.6, 0, 0.34, -0.25, 0.03), dark]); P.push([pkkRBox(0.68, 0.56, 0.12, 0, 0.62, -0.58, 0.04), dark]); /* the seat and its back */
  P.push([pkkStrip(new T.CylinderGeometry(0.035, 0.035, 0.5, 8)).rotateX(-0.9).translate(0, 0.62, 0.36), dark]); /* steering column */
  P.push([pkkRBox(0.16, 0.08, 0.06, -0.38, 0.5, 1.03, 0.02), "#fff4c2"]); P.push([pkkRBox(0.16, 0.08, 0.06, 0.38, 0.5, 1.03, 0.02), "#fff4c2"]); /* headlights */
  const bodyMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.12 }); bodyMat.userData.craftKind = "candy"; /* glossy toy plastic, not a wall pattern */ const bodyMesh = new T.Mesh(pkkMerge(P), bodyMat); bodyMesh.castShadow = true; bodyMesh.receiveShadow = true; bodyMesh.name = "kart-body"; bodyMesh.userData.kartBody = true; body.add(bodyMesh);
  const wheelS = new T.Group(); wheelS.position.set(0, 0.78, 0.18); wheelS.rotation.x = -0.9; body.add(wheelS);
  { const sw = new T.Mesh(pkkMerge([[pkkStrip(new T.TorusGeometry(0.17, 0.035, 8, 20)), dark], [pkkRBox(0.3, 0.04, 0.04, 0, 0, 0, 0.01), steel], [pkkRBox(0.04, 0.04, 0.17, 0, 0, -0.085, 0.01), steel]]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 })); sw.name = "kart-steer"; wheelS.add(sw); }
  /* the wheels: a chunky tyre with tread ribs and a spoked rim, each turning */
  const tyreMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), rimMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }); tyreMat.userData.craftKind = "none"; rimMat.userData.craftKind = "none";
  const wheels = []; for (const [x, z, r, wd] of [[-0.78, 0.68, 0.3, 0.34], [0.78, 0.68, 0.3, 0.34], [-0.8, -0.72, 0.36, 0.42], [0.8, -0.72, 0.36, 0.42]]) {
    const w = new T.Group(); w.position.set(x, r, z); shell.add(w);
    const tp = [[pkkStrip(new T.CylinderGeometry(r, r, wd, 22)).rotateZ(Math.PI / 2), dark]]; for (let i = 0; i < 12; i++) tp.push([pkkRBox(wd * 1.02, 0.05, 0.09, 0, r, 0, 0.015).rotateX((i / 12) * Math.PI * 2), "#15171b"]); /* tread ribs round the tyre */
    const t = new T.Mesh(pkkMerge(tp), tyreMat); t.castShadow = true; w.add(t);
    const sd = Math.sign(x), rp = [[pkkStrip(new T.CylinderGeometry(r * 0.6, r * 0.6, wd + 0.02, 18)).rotateZ(Math.PI / 2), trim], [pkkStrip(new T.CylinderGeometry(r * 0.2, r * 0.2, wd + 0.06, 10)).rotateZ(Math.PI / 2), steel]];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; rp.push([pkkRBox(0.03, r * 0.5, 0.07, sd * (wd / 2 + 0.015), 0, 0, 0.01).translate(0, r * 0.25, 0).rotateX(a), paint]); }
    const hub = new T.Mesh(pkkMerge(rp), rimMat); w.add(hub); w.userData.r = r; w.userData.front = z > 0; wheels.push(w); }
  const seat = new T.Object3D(); seat.position.set(0, 0.42, -0.22); g.add(seat);
  /* the sparks of a drift: three tiers by colour, at the rear wheels */
  const sparkMat = new T.MeshBasicMaterial({ color: "#7fd0ff", transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), sparks = [];
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.ConeGeometry(0.12, 0.5, 6), sparkMat); m.rotation.x = -Math.PI / 2; m.position.set(s * 0.8, 0.12, -1.1); m.scale.setScalar(0.01); g.add(m); sparks.push(m); }
  const flame = new T.Mesh(new T.ConeGeometry(0.12, 0.7, 8), new T.MeshBasicMaterial({ color: "#ffb24a", transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); flame.rotation.x = -Math.PI / 2 + 0.3; flame.position.set(0, 0.72, -1.4); flame.scale.setScalar(0.01); g.add(flame);
  let spin = 0;
  return { group: g, shell, body, seat, wheels, steerWheel: wheelS, kart: true, color: paint,
    roll(dt, v, steer) { spin += (v * dt) / 0.32; for (const w of wheels) { w.children[0].rotation.x = spin; w.children[1].rotation.x = spin; if (w.userData.front) w.rotation.y = -steer * 0.5; } wheelS.rotation.z = steer * 1.2; },
    sparks(tier, t) { const c = ["#7fd0ff", "#7fd0ff", "#ffa040", "#d070ff"][tier] || "#7fd0ff"; sparkMat.color.set(c); sparkMat.opacity = tier > 0 ? 0.6 + Math.sin(t * 40) * 0.3 : 0; for (const m of sparks) m.scale.setScalar(tier > 0 ? 0.8 + tier * 0.35 : 0.01); },
    boost(on, t) { flame.material.opacity = on ? 0.75 + Math.sin(t * 50) * 0.2 : 0; flame.scale.setScalar(on ? 1 + Math.sin(t * 30) * 0.2 : 0.01); } };
}
/** LOOK-D: a racing helmet on a seated driver (a shell in the kart's colour, a dark visor, a white stripe), sized and placed from the
    driver's own height. Added to the driver, so a made driver that replaces the stand-in takes the stand-in's helmet away with it. */
function pkkHelmet(drv, color) { if (!drv || typeof THREE === "undefined") return null; const T = THREE;
  let top = 1.07, hgt = 1.6; try { drv.updateMatrixWorld(true); const bb = new T.Box3(); drv.traverse((o) => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); bb.union(b); } }); if (!bb.isEmpty()) { const inv = new T.Matrix4().copy(drv.matrixWorld).invert(); bb.applyMatrix4(inv); top = bb.max.y; hgt = Math.max(0.6, bb.max.y - bb.min.y); } } catch (e) {}
  const r = Math.max(0.12, Math.min(0.24, hgt * 0.1)), cy = top - r * 0.85;
  const geo = pkkMerge([[pkkStrip(new T.SphereGeometry(r, 18, 12)).scale(1, 1.02, 1.08), color || "#e2463b"], [pkkStrip(new T.SphereGeometry(r * 1.01, 18, 8, -Math.PI * 0.32, Math.PI * 0.64, Math.PI * 0.38, Math.PI * 0.24)).translate(0, 0, 0.005), "#1d2530"], [pkkStrip(new T.TorusGeometry(r * 1.0, r * 0.08, 6, 24, Math.PI)).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 0), "#ffffff"]]);
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.2 })); m.position.set(0, cy, 0.01); m.name = "kart-helmet"; m.castShadow = true; m.userData.noSolid = true; drv.add(m); return m; }

/** Arcade kart physics, with no drawing (a test drives it in node). o: { ground(x, z), water(x, z) -> level|null, blocked(x, y, z, dx, dz, len), x, z, yaw, top (m/s), gravity, step, wall }.
    step(dt, { throttle, steer, drift, frozen, offroad }) moves it; its fields (x, y, z, yaw, v, vy, grounded, airT, drift, tier, boostT, pitch, roll, slide) are what is drawn. */
function pkKartPhys(o = {}) {
  const H = o.ground || (() => 0), wet = o.water || (() => null), blocked = o.blocked || (() => false), G = o.gravity || 20, STEP = o.step ?? 0.45, WALL = o.wall ?? 0.95, HW = 0.9;
  const s = { x: +o.x || 0, z: +o.z || 0, y: 0, yaw: +o.yaw || 0, v: 0, vy: 0, grounded: true, hop: false, airT: 0, lastAir: 0, jumps: 0, drift: 0, driftT: 0, tier: 0, boostT: 0, boosts: 0, slide: 0, spin: 0, shieldT: 0, stuckT: 0, unstuck: 0, hits: 0, landed: 0, pitch: 0, roll: 0, top: o.top || 27 };
  s.y = H(s.x, s.z);
  const wall = (x, z, L, dx, dz) => { const lv = wet(x, z), g = H(x, z); if (lv != null && lv > g + 0.6) return { wet: true, g }; const rise = g - s.y; if (s.grounded ? rise > STEP && rise / Math.max(L, 0.05) > WALL : g > s.y + 0.25) return { land: true, g }; if (blocked(s.x, s.y, s.z, dx, dz, L + 1.3)) return { solid: true, g }; return null; };
  s.place = (x, z, yaw = s.yaw) => { s.x = x; s.z = z; s.yaw = yaw; s.v = 0; s.vy = 0; s.y = H(x, z); s.grounded = true; s.drift = 0; s.spin = 0; };
  s.step = (dt, cmd = {}) => {
    dt = Math.min(0.05, Math.max(0, dt)); let th = pkkCl(cmd.throttle || 0, -1, 1); const st = pkkCl(cmd.steer || 0, -1, 1), dr = !!cmd.drift, frozen = !!cmd.frozen;
    if (s.spin > 0) { s.spin -= dt; s.yaw += dt * 10; s.v *= Math.exp(-2.5 * dt); th = 0; }
    if (s.shieldT > 0) s.shieldT -= dt; if (s.boostT > 0) s.boostT -= dt;
    const off = cmd.offroad ? 0.62 : 1, top = s.top * off * (s.boostT > 0 ? 1.4 : 1), sp0 = Math.abs(s.v);
    if (frozen) { s.v *= Math.exp(-8 * dt); th = 0; }
    if (s.grounded) {
      if (th > 0) s.v += (s.boostT > 0 ? 34 : 22) * th * (1 - pkkCl(s.v / top, 0, 1.2)) * dt; else if (th < 0) s.v += (s.v > 1 ? -40 : -12 * (1 - pkkCl(-s.v / (top * 0.35), 0, 1))) * -th * dt;
      if (s.boostT > 0 && s.v < top * 0.92 && s.spin <= 0) s.v += 16 * dt;
      s.v -= s.v * (th ? 0.12 : 0.85) * dt; if (s.v > top) s.v += (top - s.v) * Math.min(1, dt * 2);
      /* the land pulls along its fall line: a kart rolls back down what it cannot climb, gains on a descent */
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), slope = (H(s.x + fx * HW, s.z + fz * HW) - H(s.x - fx * HW, s.z - fz * HW)) / (2 * HW); s.v -= G * 0.35 * pkkCl(slope, -1.2, 1.2) * dt;
    }
    if (Math.abs(s.v) < 0.03 && !th) s.v = 0;
    const sp = Math.abs(s.v);
    /* a drift: a hop, then the tail out; held long enough the sparks turn blue, orange, purple; let go, it boosts */
    if (dr && !s.drift && s.grounded && sp > 8 && Math.abs(st) > 0.25 && s.spin <= 0) { s.drift = Math.sign(st); s.driftT = 0; s.tier = 0; s.vy = 3.4; s.grounded = false; s.hop = true; s.airT = 0; }
    if (s.drift && (!dr || sp < 5 || s.spin > 0)) { const b = s.spin > 0 ? 0 : [0, 0.7, 1.1, 1.6][s.tier]; if (b) { s.boostT = Math.max(s.boostT, b); s.boosts++; } s.drift = 0; s.driftT = 0; s.tier = 0; }
    if (s.drift && s.grounded) { s.driftT += dt * (0.6 + 0.6 * Math.abs(st)); s.tier = s.driftT > 2.3 ? 3 : s.driftT > 1.4 ? 2 : s.driftT > 0.7 ? 1 : 0; }
    const turn = 2.15 - 0.95 * pkkCl(sp / s.top, 0, 1), grip = pkkCl(sp / 3, 0, 1);
    let yr = s.drift ? s.drift * (1.25 + 0.7 * st * s.drift) * turn * 0.85 : st * turn; if (!s.grounded) yr *= s.hop ? 0.9 : 0.3;
    if (s.spin <= 0) s.yaw -= yr * grip * Math.sign(s.v || 1) * dt;
    s.slide += ((s.drift ? s.drift * 0.5 : 0) - s.slide) * Math.min(1, dt * 5);
    /* moving: a wall turns the move along it (the land's fall line, or the free side of a solid), never a dead stop */
    const dir = s.yaw + s.slide * 0.6; let mx = Math.sin(dir) * s.v * dt, mz = Math.cos(dir) * s.v * dt; const L = Math.hypot(mx, mz);
    if (L > 1e-6) {
      let nx = s.x + mx, nz = s.z + mz, w = wall(nx, nz, L, mx / L, mz / L);
      if (w) { s.hits++; let ok = false;
        if (w.land) { const e = 0.6, gx = H(nx + e, nz) - H(nx - e, nz), gz = H(nx, nz + e) - H(nx, nz - e), gl = Math.hypot(gx, gz); if (gl > 1e-6) { const ux = gx / gl, uz = gz / gl, d = mx * ux + mz * uz; if (d > 0) { const ax = mx - ux * d, az = mz - uz * d, al = Math.hypot(ax, az); if (al > 1e-6 && !wall(s.x + ax, s.z + az, al, ax / al, az / al)) { nx = s.x + ax; nz = s.z + az; ok = true; } } } }
        if (!ok) for (const a of [0.6, -0.6, 1.1, -1.1]) { const c = Math.cos(a), sn = Math.sin(a), ax = (mx * c + mz * sn) * c, az = (-mx * sn + mz * c) * c, al = Math.hypot(ax, az); if (al > 1e-6 && !wall(s.x + ax, s.z + az, al, ax / al, az / al)) { nx = s.x + ax; nz = s.z + az; ok = true; break; } }
        if (ok) { const want = Math.atan2(nx - s.x, nz - s.z) - s.slide * 0.6; s.yaw += Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)) * Math.min(1, dt * 5); s.v *= Math.exp(-dt * 1.5); } else { s.v *= 0.45; nx = s.x; nz = s.z; } }
      const g = H(nx, nz);
      if (s.grounded) { const rise = g - s.y, yb = s.y + s.vy * dt - 0.5 * G * dt * dt;
        const need = ((g - s.y) / Math.max(dt, 1e-3) - s.vy) / Math.max(dt, 1e-3); /* the vertical pull the land would need to keep it down */
        const la = 0.25, gA = H(nx + Math.sin(dir) * s.v * la, nz + Math.cos(dir) * s.v * la), yA = s.y + s.vy * la - 0.5 * G * la * la; /* and a quarter second on, the land is still well under where it flies: a real crest, not a seam between two road samples */
        if (need < -G && sp > 6 && g < yb + 0.02 && gA < yA - 0.12) { s.grounded = false; s.airT = 0; s.y = yb; } /* off a crest (the land falls away faster than it would drop): it keeps its rise and flies */
        else if (rise > 0.15 && rise <= STEP + 0.01) { s.y = g; s.vy = Math.min(s.vy, 2); } /* a kerb or a step: up and over, no launch */
        else { s.vy = pkkCl((g - s.y) / Math.max(dt, 1e-3), -14, 14); s.y = g; } }
      s.x = nx; s.z = nz;
    }
    if (!s.grounded) { s.vy -= G * dt; s.y += s.vy * dt; s.airT += dt; const g = H(s.x, s.z);
      if (s.y <= g) { s.y = g; if (s.vy < -7.5 && !s.hop) { s.vy = -s.vy * 0.2; s.landed = Math.min(0.3, s.vy * 0.04); } else { if (!s.hop && s.airT > 0.3) s.jumps++; s.lastAir = s.hop ? s.lastAir : s.airT; s.landed = Math.min(0.25, s.airT * 0.3); s.grounded = true; s.vy = 0; s.hop = false; } } }
    /* wedged: throttle held and going nowhere for over a second: back off and turn a little */
    if (th > 0.5 && sp < 0.8 && s.grounded && !frozen) { s.stuckT += dt; if (s.stuckT > 1.2) { s.stuckT = 0; s.unstuck++; s.v = -4; s.yaw += 0.7; } } else s.stuckT = 0;
    /* what is drawn: the body follows the land between its wheels, rights itself in the air, leans into a drift */
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = -fz, rz = fx;
    const tp = s.grounded ? pkkCl(Math.atan2(H(s.x - fx * HW, s.z - fz * HW) - H(s.x + fx * HW, s.z + fz * HW), 2 * HW), -0.6, 0.6) : s.pitch * 0.9 + (s.vy > 0 ? -0.08 : 0.06) * 0.1, tr = s.grounded ? pkkCl(Math.atan2(H(s.x + rx * 0.7, s.z + rz * 0.7) - H(s.x - rx * 0.7, s.z - rz * 0.7), 1.4), -0.5, 0.5) : s.roll * 0.9;
    s.pitch += (tp - s.pitch) * Math.min(1, dt * 12); s.roll += (tr + (s.drift ? -s.drift * 0.12 : -st * 0.04) - s.roll) * Math.min(1, dt * 8); s.landed = Math.max(0, s.landed - dt);
    s.kmh = Math.abs(s.v) * 3.6; return s; };
  return s;
}

/** A kart race on a course. o: { scene, ground(x, z), water(x, z), points [{ x, z }], laps, rivals (5 to 7), style: { road, edge, kerb, barrier, accent }, figure(i) -> Object3D (a seated driver for rival i), top, seed }.
    Returns { road, ground(x, z) (the race's own surface: the graded road where it runs, the land elsewhere), kart: the player's state is passed to step, step(dt, player, cmd) -> events, state, dispose }. */
/* LF1: does a closed course cross itself? (any two edges that are not neighbours intersect) */
function pkkCrosses(pts) { const n = pts.length, side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true; } return false; }
/* LF1: nothing of the world stands on the track. Placed things (houses, trees, rocks, lamps) whose footprint reaches into the road and a margin are hidden (and taken out of the physics),
   and members of the scattered dressing (instanced trees, bushes, grass) on the road are folded away, as the older race does. Returns how many were cleared. o: { objects (Map), scene, phys, keep (Object3D) } */
function pkkClearTrack(road, W, o = {}) { const T = THREE, pad = 3, grid = new Map(), key = (x, z) => Math.floor(x / 10) + "," + Math.floor(z / 10); let n = 0;
  for (const [x, z] of road.path(3)) { const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, z]); }
  const dist = (x, z, r) => { let best = Infinity; const gx = Math.floor(x / 10), gz = Math.floor(z / 10), span = Math.ceil((r + W) / 10) + 1; for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) for (const [px, pz] of grid.get(gx + a + "," + (gz + b)) || []) { const d = (px - x) * (px - x) + (pz - z) * (pz - z); if (d < best) best = d; } return Math.sqrt(best); };
  const reach = W * 0.5 + pad, under = (m) => { for (let q = m; q; q = q.parent) if (q === o.keep || (q.userData && (q.userData.pkKart || q.userData.pkkKeep))) return true; return false; };
  /* only a thing that stands on the road is taken away: never the land, the water or the sky (live: the land's tiles were "near the road" by
     their middles and the whole ground vanished, a candy circuit and a mountain road left floating over white), and a big group (a village,
     a forest) is looked into, so only its pieces on the road go */
  const BIG = 18, NEVER = /land|terrain|ground|water|sea\b|lake|river|ocean|sky|cloud|horizon|backdrop|mountain|stage|kart-/i, C3 = new T.Vector3(), S3 = new T.Vector3();
  const consider = (m, depth) => { if (!m || m.visible === false || under(m) || m.isLight || m.isCamera) return; if (NEVER.test(m.name || "") || (m.userData && (m.userData.land || m.userData.terrain || m.userData.pkkKeep))) return;
    let r = m.userData._pkkR, cx = m.userData._pkkCx, cz = m.userData._pkkCz; if (r == null) { try { const bb = new T.Box3().setFromObject(m); if (bb.isEmpty()) { r = 0; cx = m.position.x; cz = m.position.z; } else { bb.getSize(S3); bb.getCenter(C3); r = Math.max(S3.x, S3.z) / 2; cx = C3.x; cz = C3.z; } } catch (e) { r = 1; cx = m.position.x; cz = m.position.z; } m.userData._pkkR = r; m.userData._pkkCx = cx; m.userData._pkkCz = cz; } if (!Number.isFinite(r)) return;
    if (r > BIG) { if (depth < 4 && m.children && m.children.length) for (const ch of m.children.slice()) consider(ch, depth + 1); return; }
    if (dist(cx, cz, r) < reach + r) { m.visible = false; m.userData.pkkCleared = true; try { if (o.phys) o.phys.remove(m); } catch (e) {} n++; } };
  if (o.objects && o.objects.forEach) o.objects.forEach((m) => consider(m, 0));
  if (o.scene && o.scene.traverse) { const M4 = new T.Matrix4(), Z0 = new T.Matrix4().makeScale(0, 0, 0), v = new T.Vector3(), sc = new T.Vector3(), qq = new T.Quaternion(); const ims = []; o.scene.traverse((q) => { if (q.isInstancedMesh && !under(q) && q.userData._pkkDone !== q.count) ims.push(q); }); /* each dressing mesh is looked at once (again only if its count changes): the frame does not pay for it every pass */
    for (const im of ims) { let hit = false, gr = 1; try { if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere(); gr = im.geometry.boundingSphere ? im.geometry.boundingSphere.radius : 1; } catch (e) {} im.updateMatrixWorld(true);
      for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M4); M4.decompose(v, qq, sc); if (sc.x === 0 && sc.y === 0) continue; const r = gr * Math.max(sc.x, sc.z) * 0.6; v.applyMatrix4(im.matrixWorld); if (dist(v.x, v.z, r) < (o.reach ?? W * 0.5 + 1) + r) { im.setMatrixAt(i, Z0); hit = true; n++; } }
      im.userData._pkkDone = im.count; if (hit) { im.instanceMatrix.needsUpdate = true; try { im.computeBoundingSphere(); } catch (e) {} } } }
  return n; }
function pkKartRace(o = {}) {
  const scene = o.scene, Hland = o.ground || (() => 0); let laps = Math.max(1, Math.min(9, o.laps || 3)); /* FIXLIVE40: the game's own code may set the laps (G.race.setLaps) */ const W = o.width || 12, st = o.style || {}, nR = pkkCl(o.rivals == null ? 6 : o.rivals, 0, 7);
  const pts = (o.points || []).map((p) => [+p.x, +p.z]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length < 3) return null;
  /* LF1: the course is a loop that never crosses itself: a rules race through the world's named places came in a zigzag order (north, far east, south west...) and the road ribbon crossed itself. When the given order crosses, the points go round their middle. */
  if (pkkCrosses(pts)) { const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cz = pts.reduce((n, p) => n + p[1], 0) / pts.length; pts.sort((a, b) => Math.atan2(a[0] - cx, a[1] - cz) - Math.atan2(b[0] - cx, b[1] - cz)); }
  let road = null; try { road = roadRibbon(pts, { width: W, closed: true, heightAt: (x, z) => Hland(x, z), color: st.road || "#8a8f99", edge: st.edge || "#ffffff", lines: false, smooth: 8 }); } catch (e) { road = null; }
  if (!road) return null;
  const group = new THREE.Group(); group.userData.pkKart = true; if (road.group) { road.group.userData.craft = "asphalt"; group.add(road.group); } /* LOOK-B: the road is worn asphalt */
  const len = road.length;
  /* the race's ground: on the road (and its verge) the graded road, elsewhere the land: the kart rides the road's own crests */
  const ground = (x, z) => { const q = road.near(x, z, W + 6); if (q && !q.far && Math.abs(q.d) <= W * 0.5 + 1.5) return Math.max(q.y + 0.04, Hland(x, z)); return Hland(x, z); };
  const mat = (c, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...x });
  /* LOOK-D: the circuit's edge is a crafted thing, not posts. Kerbs are flat red and white blocks on the road's edge in turn; the barrier is a
     continuous rail on posts (two rails, striped in the theme's two colours per segment like a candy cane, or an armco in a neon city), so
     nothing along the road reads as a stray box. Instanced: four draws for the whole edge. */
  if (o.car) Object.assign(st, { kerb: "#3b3f46", barrier: "#b9c0c8", post: "#6a717b" }); /* a road race: steel rails and dark rumble strips, the kart's candy colours only in a kart race */
  let railOff = 0; /* the barrier's distance from the middle of the road: the car is kept inside it */
  try { const n = Math.floor(len / 3), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    const kerbGeo = pkkRBox(1.1, 0.16, 3.0, 0, 0, 0, 0.04), ka = new THREE.InstancedMesh(kerbGeo, mat(st.kerb || "#e2463b", { roughness: 0.5 }), n * 2), kb = new THREE.InstancedMesh(kerbGeo, mat("#f6f4ee", { roughness: 0.5 }), n * 2); let ia = 0, ib = 0;
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const p = road.at(i * 3 + 1.5, sd * (W * 0.5 + 0.35)); q.setFromAxisAngle(up, p.yaw); at.set(p.x, p.y + 0.06, p.z); m4.compose(at, q, sc); if (i % 2) ka.setMatrixAt(ia++, m4); else kb.setMatrixAt(ib++, m4); }
    ka.count = ia; kb.count = ib; ka.receiveShadow = kb.receiveShadow = true; ka.name = "kart-kerb"; kb.name = "kart-kerb"; ka.userData.craft = kb.userData.craft = "plaster"; group.add(ka, kb);
    const step = 6, np = Math.floor(len / step), off = W * 0.5 + 2.4, postGeo = pkkRBox(0.34, 1.25, 0.34, 0, 0.62, 0, 0.06), posts = new THREE.InstancedMesh(postGeo, mat(st.post || "#d9dde3", { metalness: 0.35, roughness: 0.4 }), np * 2);
    const railGeo = pkkRBox(0.16, 0.24, 1, 0, 0, 0, 0.05), ra = new THREE.InstancedMesh(railGeo, mat(st.barrier || "#ffffff", { roughness: 0.35, metalness: 0.15 }), np * 4), rb = new THREE.InstancedMesh(railGeo, mat(st.kerb || "#e2463b", { roughness: 0.35, metalness: 0.15 }), np * 4); let ip = 0, iA = 0, iB = 0;
    const yAt = (p) => { const h = Hland(p.x, p.z); return h > p.y + 1.5 ? p.y : Math.max(p.y, h); }; /* on the land where it meets the road, never in the air over a cut */
    for (const sd of [-1, 1]) for (let i = 0; i < np; i++) { const a = road.at(i * step, sd * off), b = road.at(((i + 1) % np) * step, sd * off), ya = yAt(a), yb = yAt(b); q.identity(); at.set(a.x, ya, a.z); m4.compose(at, q, sc); posts.setMatrixAt(ip++, m4);
      const dx = b.x - a.x, dz = b.z - a.z, dy = yb - ya, L = Math.hypot(dx, dz); if (L < 0.5 || L > step * 2.5) continue; const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, L);
      const r = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ")), s2 = new THREE.Vector3(1, 1, L + 0.05);
      for (const [hh, k] of [[0.62, 0], [1.08, 1]]) { at.set((a.x + b.x) / 2, (ya + yb) / 2 + hh, (a.z + b.z) / 2); m4.compose(at, r, s2); if ((i + k) % 2) ra.setMatrixAt(iA++, m4); else rb.setMatrixAt(iB++, m4); } }
    posts.count = ip; ra.count = iA; rb.count = iB; for (const x of [posts, ra, rb]) { x.castShadow = true; x.receiveShadow = true; x.name = "kart-barrier"; x.userData.craft = "metal"; group.add(x); } railOff = off; } catch (e) {}
  /* the start: a chequered line across the road and a crafted gantry over it: two pillars on plinths with light rings, a truss beam with a
     chequered banner both ways, and five start lights that go out one by one at the count */
  const p0 = road.at(0, 0); let lights = null;
  try { const cv = typeof document !== "undefined" ? document.createElement("canvas") : null; let tex = null; if (cv) { cv.width = 256; cv.height = 64; const x = cv.getContext("2d"); if (x) { for (let i = 0; i < 32; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? "#141414" : "#ffffff"; x.fillRect(i * 8, j * 8, 8, 8); } tex = new THREE.CanvasTexture(cv); if ("colorSpace" in tex) tex.colorSpace = "srgb"; } }
    const line = new THREE.Mesh(new THREE.PlaneGeometry(W, 2), tex ? new THREE.MeshBasicMaterial({ map: tex }) : mat("#ffffff")); line.rotation.x = -Math.PI / 2; line.rotation.z = -p0.yaw; line.position.set(p0.x, p0.y + 0.07, p0.z); group.add(line);
    const arch = new THREE.Group(); arch.position.set(p0.x, p0.y, p0.z); arch.rotation.y = p0.yaw; arch.name = "kart-gantry"; const acc = st.accent || "#ffd24a", span = W + 3.4, Hh = 6.4, parts = [];
    for (const sd of [-1, 1]) { const px = sd * (span / 2); parts.push([pkkRBox(1.5, 0.5, 1.5, px, 0.25, 0, 0.1), "#3a3f48"], [pkkRBox(0.9, Hh, 0.9, px, Hh / 2 + 0.5, 0, 0.12), acc], [pkkRBox(1.1, 0.22, 1.1, px, 2.4, 0, 0.05), "#ffffff"], [pkkRBox(1.1, 0.22, 1.1, px, 4.4, 0, 0.05), "#ffffff"], [pkkRBox(1.2, 0.4, 1.2, px, Hh + 0.6, 0, 0.08), "#3a3f48"]); }
    parts.push([pkkRBox(span + 1.2, 0.36, 1.0, 0, Hh + 1.0, 0, 0.08), "#3a3f48"], [pkkRBox(span + 1.2, 0.36, 1.0, 0, Hh - 1.2, 0, 0.08), "#3a3f48"]); /* the truss top and bottom chords */
    for (let i = 0; i <= 10; i++) { const x = -span / 2 + (i / 10) * span; parts.push([pkkRBox(0.12, 2.0, 0.12, x, Hh - 0.1, 0.42, 0.02).rotateZ(0), "#5a606b"]); }
    const frame = new THREE.Mesh(pkkMerge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 })); frame.castShadow = true; frame.receiveShadow = true; frame.userData.craft = "metal"; arch.add(frame);
    for (const zz of [-0.55, 0.55]) { const ban = new THREE.Mesh(new THREE.PlaneGeometry(span - 1.0, 1.5), tex ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) : mat("#ffffff")); ban.position.set(0, Hh - 0.1, zz); arch.add(ban); }
    const lamp = new THREE.SphereGeometry(0.28, 12, 8); lights = []; for (let i = 0; i < 5; i++) { const lm = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial({ color: "#ff2a2a", toneMapped: false })); lm.position.set((i - 2) * 0.9, Hh + 1.55, -0.3); arch.add(lm); lights.push(lm); }
    { const box = new THREE.Mesh(pkkRBox(5.0, 0.8, 0.5, 0, Hh + 1.55, -0.05, 0.08), mat("#1b1e24")); arch.add(box); }
    group.add(arch); group.userData.gantry = arch; } catch (e) {}
  /* boost pads: glowing chevron arrows on the road, pointing the way */
  const chevTex = (() => { try { if (typeof document === "undefined") return null; const cv = document.createElement("canvas"); cv.width = 64; cv.height = 128; const x = cv.getContext("2d"); if (!x) return null; x.fillStyle = "#ff7a00"; x.fillRect(0, 0, 64, 128); x.fillStyle = "#ffe14a"; for (const y0 of [8, 48, 88]) { x.beginPath(); x.moveTo(6, y0 + 30); x.lineTo(32, y0 + 6); x.lineTo(58, y0 + 30); x.lineTo(58, y0 + 40); x.lineTo(32, y0 + 18); x.lineTo(6, y0 + 40); x.closePath(); x.fill(); } const t = new THREE.CanvasTexture(cv); if ("colorSpace" in t) t.colorSpace = "srgb"; return t; } catch (e) { return null; } })();
  const pads = (o.car ? [] : [0.22, 0.55, 0.8]).map((f) => { const p = road.at(len * f, 0), m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.2), new THREE.MeshBasicMaterial({ color: chevTex ? "#ffffff" : "#ff8a1e", map: chevTex || null, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.rotation.z = -p.yaw; m.position.set(p.x, p.y + 0.08, p.z); m.name = "kart-boost"; group.add(m); return { s: len * f, x: p.x, z: p.z, m }; });
  /* item boxes: glowing see-through cubes with a ? on every face and the prize turning inside, back after a few seconds */
  const boxes = []; for (const f of o.car ? [] : [0.12, 0.42, 0.68, 0.92]) for (const sd of [-3.2, 0, 3.2]) { const p = road.at(len * f, sd), m = pkkItemMesh("box"); m.position.set(p.x, p.y + 1.1, p.z); group.add(m); boxes.push({ x: p.x, z: p.z, y: p.y + 1.1, m, back: 0 }); }
  if (scene) scene.add(group);
  /* rivals: karts with seated drivers, on the racing line, each its own pace; held near the player so the race is a race */
  const colors = ["#3b8ae2", "#3bd16b", "#e2c43b", "#b03be2", "#ff8a1e", "#f2f2f2", "#2ad1c9"], rivals = [];
  for (let i = 0; i < nR; i++) { const km = pkKartModel({ color: colors[i % colors.length] }); let drv = null; try { drv = o.figure ? o.figure(i) : null; } catch (e) { drv = null; } if (drv) { drv.position.set(0, -0.53, 0); if (drv.userData && !drv.userData.kitCast) drv.userData.kitCast = "kart-driver"; km.seat.add(drv); try { pkkHelmet(drv, colors[i % colors.length]); } catch (e) {} } km.group.userData.pkkCar = true; if (scene) scene.add(km.group);
    /* a car race: each rival drives Promis's own GT in his colour (the drawn kart only holds the place until it loads) */
    if (o.car && typeof o.carModel === "function") { const hue = [3.55, 1.9, 0.75, 4.7, 2.7, 5.5, 1.3][i % 7]; /* radians round the colour wheel: blue, green, gold, violet, teal, pink, lime */ Promise.resolve().then(() => o.carModel(hue)).then((cm) => { const cg = cm && (cm.group || cm); if (!cg || !cg.isObject3D) return; for (const ch of [...km.group.children]) ch.visible = false; km.group.add(cg); km.car = cm; }).catch(() => {}); }
    rivals.push({ i, km, s: -(5 + Math.floor(i / 2) * 5), lane: (i % 2 ? 1 : -1) * 2.6, v: 0, skill: 0.9 + ((i * 37) % 10) / 100, spin: 0, lap: 0, done: false, t: 0, slickT: 7 + i * 3, x: 0, y: 0, z: 0, yaw: 0 }); }
  const hazards = [], bolts = [], bursts = []; const ward = pkkItemMesh("ward"); ward.visible = false; group.add(ward);
  const R = { laps, count: 3.2, t: 0, lap: 1, ps: null, pmax: 0, lastQ: null, done: false, place: 1, item: null, itemFlash: 0, events: [], finished: [] };
  const progress = (r) => r.s; const field = () => nR + 1;
  /* the one race panel, a big countdown, a minimap */
  let hud = null, big = null, mini = null, miniT = 0; const doc = typeof document !== "undefined" ? document : null;
  if (doc && doc.body && o.hud !== false) { hud = doc.createElement("div"); hud.className = "pk-kart-hud"; hud.style.cssText = "position:fixed;top:calc(env(safe-area-inset-top,0px) + 76px);right:16px;z-index:6;min-width:170px;padding:10px 14px;border-radius:14px;background:rgba(12,14,20,.62);color:#fff;font:600 13px/1.5 system-ui,sans-serif;pointer-events:none"; doc.body.appendChild(hud);
    big = doc.createElement("div"); big.style.cssText = "position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:6;color:#fff;font:800 96px/1 system-ui,sans-serif;text-shadow:0 4px 24px rgba(0,0,0,.5);pointer-events:none"; doc.body.appendChild(big);
    mini = doc.createElement("canvas"); mini.width = mini.height = 150; mini.style.cssText = "position:fixed;left:16px;bottom:calc(var(--hud-reserve,0px) + 16px);z-index:6;width:150px;height:150px;border-radius:14px;background:rgba(12,14,20,.45);pointer-events:none"; doc.body.appendChild(mini); hud.style.display = "none"; mini.style.display = "none"; /* LF7: no empty boxes before the race draws into them */ }
  /* POLISH-A: the minimap takes the first free slot on the screen (never over the key help, coins, touch stick, hearts or the race panel) */
  let placeT = 0; const placeMini = () => { if (!mini || !doc || !doc.body || typeof innerWidth === "undefined") return null; const others = []; try { for (const el of doc.body.querySelectorAll("*")) { if (el === mini || el === big || mini.contains(el)) continue; const cs = getComputedStyle(el); if (cs.position !== "fixed" && cs.position !== "absolute" || cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue; const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.width > innerWidth * 0.8 || r.height > innerHeight * 0.8) continue; others.push({ x: r.left, y: r.top, w: r.width, h: r.height }); } } catch (e) {} const pr = hud && hud.getBoundingClientRect ? hud.getBoundingClientRect() : null, at = pkkPlaceRect(pkkMiniSlots(innerWidth, innerHeight, 150, pr ? { y: pr.top, h: pr.height } : null), others); mini.style.left = at.x + "px"; mini.style.top = at.y + "px"; mini.style.bottom = "auto"; return at; };
  const path = road.path(8); let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (const [x, z] of path) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); } const span = Math.max(bx1 - bx0, bz1 - bz0, 1);
  const mm = (x, z) => [10 + ((x - bx0) / span) * 130, 140 - ((z - bz0) / span) * 130];
  const drawMini = (px, pz) => { const c = mini && mini.getContext && mini.getContext("2d"); if (!c) return; if (mini.style.display === "none") mini.style.display = ""; /* LF7: shown once the track is drawn on it */ c.clearRect(0, 0, 150, 150); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 4; c.beginPath(); path.forEach(([x, z], i) => { const [a, b] = mm(x, z); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.stroke(); for (const r of rivals) { const [a, b] = mm(r.x, r.z); c.fillStyle = colors[r.i % colors.length]; c.beginPath(); c.arc(a, b, 4, 0, 6.3); c.fill(); } const [a, b] = mm(px, pz); c.fillStyle = "#ffd24a"; c.beginPath(); c.arc(a, b, 6, 0, 6.3); c.fill(); };
  const ord = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
  /* ---- nothing is driven through: the barrier, the other cars, posts, lamps, the gantry's pillars, trees and rocks ----
     Each car is two circles along its length. What stands is a footprint (the box of its lowest 1.6 m, turned as it stands), found once and
     again after the road is cleared. A head-on hit stops the car short, a glancing one scrapes along and keeps most of the speed. */
  const CAR = o.car ? { f: 1.35, r: 1.05, half: 1.0 } : { f: 0.45, r: 0.75, half: 0.7 }; let solids = null, sgrid = null, solidDirty = true; const SG = 12, skey = (x, z) => Math.floor(x / SG) + "," + Math.floor(z / SG);
  /* a footprint is per piece that stands: a merged gantry is two pillars, never one box across the road */
  const footOf = (geo) => { if (geo.userData._pkkFoot !== undefined) return geo.userData._pkkFoot; let out = null; try { const P = geo.attributes.position; let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
      /* each cell knows how tall what stands in it is: a flat strip laid over a hill (the old world's streets under a new road) is low everywhere,
         though its lowest and highest points are metres apart; live, its 1.8 m of hill became posts across the road and held a car still */
      const C = 0.75, cells = new Map(), tall = new Map(); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k2 = Math.floor(x / C) + "," + Math.floor(z / C); let t = tall.get(k2); if (!t) tall.set(k2, (t = { lo: y, hi: y })); else { if (y < t.lo) t.lo = y; if (y > t.hi) t.hi = y; } }
      for (let i = 0; i < P.count; i++) if (P.getY(i) <= y0 + 1.6) { const x = P.getX(i), z = P.getZ(i), k2 = Math.floor(x / C) + "," + Math.floor(z / C); let c = cells.get(k2); if (!c) { c = { x0: x, x1: x, z0: z, z1: z, g: -1 }; cells.set(k2, c); } if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (z < c.z0) c.z0 = z; if (z > c.z1) c.z1 = z; }
      if (cells.size > 4000) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const c of cells.values()) { x0 = Math.min(x0, c.x0); x1 = Math.max(x1, c.x1); z0 = Math.min(z0, c.z0); z1 = Math.max(z1, c.z1); } out = [{ x0, x1, z0, z1, y0, h: y1 - y0 }]; }
      else { out = []; let g = 0; for (const [k2, c] of cells) { if (c.g >= 0) continue; const box = { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, y0, h: 0 }, stack = [k2]; c.g = g; while (stack.length) { const kk = stack.pop(), tc = tall.get(kk); if (tc && tc.hi - tc.lo > box.h) { box.h = tc.hi - tc.lo; box.y0 = tc.lo; } const [a, b] = kk.split(",").map(Number); for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) { const nk = (a + da) + "," + (b + db), n = cells.get(nk); if (!n || n.g >= 0) continue; n.g = g; stack.push(nk); box.x0 = Math.min(box.x0, n.x0); box.x1 = Math.max(box.x1, n.x1); box.z0 = Math.min(box.z0, n.z0); box.z1 = Math.max(box.z1, n.z1); } } out.push(box); g++; } } } catch (e) { out = null; } geo.userData._pkkFoot = out && out.length ? out : null; return geo.userData._pkkFoot; };
  const mine = (q) => { if (q.isSkinnedMesh) return true; for (let p = q; p; p = p.parent) { if (o.skip) { try { if (o.skip(p)) return true; } catch (e) {} } if (p.userData && (p.userData.pkkCar || p.userData.pkkNoSolid || p.userData.noSolid)) return true; if (p.name === "kart-barrier" || p.name === "kart-kerb" || p.name === "kart-boost") return true; } return false; };
  const V3 = new THREE.Vector3(), M4 = new THREE.Matrix4(), MW = new THREE.Matrix4();
  const addFoot = (list, f, m) => { const c0 = V3.set(f.x0, f.y0, f.z0).applyMatrix4(m).clone(), c1 = V3.set(f.x1, f.y0, f.z0).applyMatrix4(m).clone(), c3 = V3.set(f.x0, f.y0, f.z1).applyMatrix4(m).clone(), top = V3.set(0, f.y0 + f.h, 0).applyMatrix4(m).y - c0.y;
    if (top < 0.7) return; const gy = ground((c0.x + c1.x + c3.x) / 3, (c0.z + c1.z + c3.z) / 3); if (c0.y - gy > 1.2) return; if (c0.y + top < gy + 0.4) return; /* what is buried under the road (the old world's posts under a new track's deck) is not met either */ /* only what stands on the ground: a banner, a beam or a lamp head over the road is driven under */ let ux = c1.x - c0.x, uz = c1.z - c0.z, vx = c3.x - c0.x, vz = c3.z - c0.z; const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (lu < 0.12 && lv < 0.12) return; const hx = Math.max(0.12, lu / 2), hz = Math.max(0.12, lv / 2); if (hx > 40 || hz > 40) return;
    ux = lu > 1e-6 ? ux / lu : 1; uz = lu > 1e-6 ? uz / lu : 0; vx = lv > 1e-6 ? vx / lv : -uz; vz = lv > 1e-6 ? vz / lv : ux; const cx = c0.x + (c1.x - c0.x + c3.x - c0.x) / 2, cz = c0.z + (c1.z - c0.z + c3.z - c0.z) / 2;
    const qn = road.near(cx, cz, 80); if (qn.far && Math.abs((road.near(cx, cz, 400) || {}).d || 0) > W + 60) return; if (railOff > 0 && qn && !qn.far && Math.abs(qn.d) > railOff + 0.3) return; /* behind the rail: the rail is what she meets, never a rock or a tree beyond it */ list.push({ cx, cz, ux, uz, vx, vz, hx, hz, R: Math.hypot(hx, hz) }); };
  const buildSolids = () => { const list = []; solidDirty = false; const root = scene; if (!root) { solids = []; sgrid = new Map(); return; } root.updateMatrixWorld(true);
    root.traverse((q) => { if (!q.isMesh || q.visible === false || !q.geometry || mine(q)) return; let vis = true; for (let p = q; p; p = p.parent) if (p.visible === false) { vis = false; break; } if (!vis) return; const nm = (q.name || "") + " " + (q.parent ? q.parent.name || "" : ""); if (/glow|pool|grass|flower|petal|cloud|sky|water|road|ribbon|decal|shadow|landmark|skid|smoke|flame|spark|trail|dust/i.test(nm) || q.material && ((q.material.transparent && q.material.opacity < 0.6) || (q.material.transparent && q.material.depthWrite === false))) return; /* what is only drawn over the world (marks, smoke, glows) never stops a car */
      const f = footOf(q.geometry); if (!f) return;
      if (q.isInstancedMesh) { for (let i = 0; i < q.count; i++) { q.getMatrixAt(i, M4); if (M4.elements[0] === 0 && M4.elements[5] === 0 && M4.elements[10] === 0) continue; MW.multiplyMatrices(q.matrixWorld, M4); for (const f1 of f) addFoot(list, f1, MW); } }
      else { if (q.geometry.attributes.position && q.geometry.attributes.position.count > 60000) return; const pg = q.parent && q.parent.name === "kart-gantry" ? true : false; if (!pg && q.parent && q.parent.parent === group) { /* the road's own pieces (start line, ribbon) lie flat: footOf's height drops them */ } for (const f1 of f) addFoot(list, f1, q.matrixWorld); } });
    solids = list; sgrid = new Map(); for (let i = 0; i < list.length; i++) { const b = list[i], r = b.R + 2; for (let gx = Math.floor((b.cx - r) / SG); gx <= Math.floor((b.cx + r) / SG); gx++) for (let gz = Math.floor((b.cz - r) / SG); gz <= Math.floor((b.cz + r) / SG); gz++) { const k2 = gx + "," + gz; if (!sgrid.has(k2)) sgrid.set(k2, []); sgrid.get(k2).push(i); } } };
  const hitBox = (b, px, pz, r) => { const dx = px - b.cx, dz = pz - b.cz, du = dx * b.ux + dz * b.uz, dv = dx * b.vx + dz * b.vz, lu = Math.max(-b.hx, Math.min(b.hx, du)), lv = Math.max(-b.hz, Math.min(b.hz, dv)); const qx = b.cx + b.ux * lu + b.vx * lv, qz = b.cz + b.uz * lu + b.vz * lv, ex = px - qx, ez = pz - qz, d = Math.hypot(ex, ez);
    if (d >= r) return null; if (d > 1e-4) return { nx: ex / d, nz: ez / d, pen: r - d }; const su = b.hx - Math.abs(du), sv = b.hz - Math.abs(dv); return su < sv ? { nx: b.ux * Math.sign(du || 1), nz: b.uz * Math.sign(du || 1), pen: r + su } : { nx: b.vx * Math.sign(dv || 1), nz: b.vz * Math.sign(dv || 1), pen: r + sv }; };
  const hitCar = (ax, az, r, bx, bz) => { const ex = ax - bx, ez = az - bz, d = Math.hypot(ex, ez), rr = r * 2; if (d >= rr) return null; return d > 1e-4 ? { nx: ex / d, nz: ez / d, pen: rr - d } : { nx: 1, nz: 0, pen: rr }; };
  /* a blow, not a wall that eats the car: only the speed INTO what was struck is taken (a little of it bounces back), the speed along it is kept,
     so she glances off a rail or a post and drives on. Only a hard head-on hit (over ~80 km/h straight in) costs most of the speed. */
  const shove = (k, h, ev, what) => { k.x += h.nx * h.pen; k.z += h.nz * h.pen;
    if ("vx" in k) { const vn = k.vx * h.nx + k.vz * h.nz; if (vn < 0) { const hard = -vn > 22, e = hard ? 0.15 : 0.3; k.vx -= (1 + e) * vn * h.nx; k.vz -= (1 + e) * vn * h.nz; const keep = hard ? 0.55 : 0.94; k.vx *= keep; k.vz *= keep; if (-vn > 3) { ev.push({ crash: what, hard: Math.min(1, -vn / 25) }); R.crashT = R.t; } } return; }
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), into = -(fx * h.nx + fz * h.nz) * Math.sign(k.v || 1); if (into > 0) { const was = k.v, hard = into > 0.85 && Math.abs(was) > 22; k.v *= hard ? 0.4 : 1 - into * 0.5; if (Math.abs(was) > 4 && (was - k.v) > 3) { ev.push({ crash: what, hard: into }); R.crashT = R.t; } /* she turns along what she struck, so she can drive on */ const ty = Math.atan2(-h.nz, h.nx), a1 = ty, a2 = ty + Math.PI, d1 = Math.atan2(Math.sin(a1 - k.yaw), Math.cos(a1 - k.yaw)), d2 = Math.atan2(Math.sin(a2 - k.yaw), Math.cos(a2 - k.yaw)); k.yaw += (Math.abs(d1) < Math.abs(d2) ? d1 : d2) * 0.25 * into; } };
  const pkkSolid = (k, dt, ev) => { const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    /* the barrier: kept inside it, sliding along it */
    if (railOff > 0) { const q2 = road.near(k.x, k.z, 120); if (q2 && !q2.far) { const lim = railOff - CAR.half - 0.2; if (Math.abs(q2.d) > lim && Math.abs(q2.d) < railOff + 3) { const side = Math.sign(q2.d), p = road.at(q2.s, side * lim), t = road.at(q2.s, 0); const nx = p.x - road.at(q2.s, side * (lim + 1)).x, nz = p.z - road.at(q2.s, side * (lim + 1)).z, nl = Math.hypot(nx, nz) || 1; k.x = p.x; k.z = p.z; shove(k, { nx: nx / nl, nz: nz / nl, pen: 0 }, ev, "barrier"); const ty = t.yaw, dy = Math.atan2(Math.sin(ty - k.yaw), Math.cos(ty - k.yaw)), along = Math.abs(dy) < Math.PI / 2 ? ty : ty + Math.PI; k.yaw += Math.atan2(Math.sin(along - k.yaw), Math.cos(along - k.yaw)) * Math.min(1, dt * 6); } } }
    /* the other cars */
    for (let pass = 0; pass < 2; pass++) for (const r of rivals) { const rf = Math.sin(r.yaw), rz = Math.cos(r.yaw); for (const a of [-1, 1]) for (const b of [-1, 1]) { const h = hitCar(k.x + fx * CAR.f * a, k.z + fz * CAR.f * a, CAR.r, r.x + rf * CAR.f * b, r.z + rz * CAR.f * b); if (!h) continue; /* cars trade the blow: the one behind slows, the one in front is shoved on; from the side both are pushed apart and lose a little */
          k.x += h.nx * h.pen * 0.6; k.z += h.nz * h.pen * 0.6; r.s -= (h.nx * rf + h.nz * rz) * h.pen * 0.4; const into = -(fx * h.nx + fz * h.nz) * Math.sign(k.v || 1);
          if (into > 0.5 && k.v > r.v) { const mid = (k.v + r.v) / 2; k.v = mid * 0.92; r.v = Math.max(r.v, mid); } else { k.v *= 0.985; r.v *= 0.985; } if (into > 0.3 && !(R.crashT > R.t - 0.4)) { ev.push({ crash: "car", hard: into }); R.crashT = R.t; } } }
    /* what stands */
    if (solidDirty || !solids) buildSolids(); const near = new Set(); for (const a of [-1, 1]) { const px = k.x + fx * CAR.f * a, pz = k.z + fz * CAR.f * a; for (const i of sgrid.get(skey(px, pz)) || []) near.add(i); }
    for (const i of near) { const b = solids[i]; for (const a of [-1, 1]) { const h = hitBox(b, k.x + fx * CAR.f * a, k.z + fz * CAR.f * a, CAR.r); if (h) shove(k, h, ev, "solid"); } } };
  /* rivals keep their distance: one never drives through another, nor through the player in front of it */
  const rivalsApart = (dt) => { for (const a of rivals) { if (a.laneTo == null) a.laneTo = a.lane; a.lane += (a.laneTo - a.lane) * Math.min(1, dt * 1.4); }
    for (const a of rivals) for (const b of rivals) { if (a === b || a.done || b.done) continue; const ds = b.s - a.s; if (ds > 0 && ds < 5.4 && Math.abs(a.lane - b.lane) < 2.4) { /* blocked: it pulls out to pass when the other side is clear, otherwise it follows */ const other = -Math.sign(a.laneTo || 1) * Math.max(2.6, Math.abs(a.laneTo)); const clear = rivals.every((c) => c === a || Math.abs(c.s - a.s) > 7 || Math.abs(c.lane - other) > 2.4); if (clear && a.skill >= b.skill * 0.99) a.laneTo = other; a.s = b.s - 5.4; a.v = Math.min(a.v, b.v); } } };
const api = { road, ground, group, rivals, pads, boxes, hazards, bolts, bursts, ward, state: R, items: PKK_ITEMS, placeMini, width: W,
    /** FIXLIVE40: the number of laps, read and set by the game's own code (one source of truth for laps) */ get laps() { return laps; }, setLaps(n) { laps = Math.max(1, Math.min(9, Math.round(+n || laps))); return laps; },
    field() { return nR + 1; },
    /** LF1: clear the track of the world's things (see pkkClearTrack). */
    clear(q = {}) { const n = pkkClearTrack(road, W, { ...q, keep: group, ...(railOff > 0 ? { reach: railOff + 1.2 } : {}) }); /* nothing is left standing between the road and its rail */ solidDirty = true; return n; }, solids: () => { if (solidDirty || !solids) buildSolids(); return solids; },
    /** Where a kart starts: on the grid behind the line. */
    /* LF7: the player (slot 0) starts at the back of the grid, centred, so no rival kart stands between the chase camera and the player's own kart
       (live: a yellow rival filled the screen and the player's kart sat ahead of it). Rivals keep their rows ahead. */
    grid(i = 0) { const p = i === 0 ? road.at(-(5 + Math.ceil(nR / 2) * 5) - 4, 0) : road.at(-(5 + Math.floor((i - 1) / 2) * 5) - 2, (i % 2 ? 1 : -1) * 2.6); return { x: p.x, z: p.z, yaw: p.yaw }; },
    /** Is (x, z) off the road (slower ground)? */
    offroad(x, z) { const q = road.near(x, z, W + 20); return !q || Math.abs(q.d) > W * 0.5 + 0.8; },
    /** One frame. k: the player's kart state (pkKartPhys). cmd: { use } (fire the held item). Returns the frame's events. */
    step(dt, k, cmd = {}) { const ev = [];
      /* LF1: with waitInput the race waits for the player: nothing counts down (and no clock runs) until the world is ready and the player first drives. A race that started while the world was still being built was lost before it was seen. */
      if (o.waitInput && !R.armed) { let ok = true; try { ok = !o.ready || !!o.ready(); } catch (e) { ok = true; } if (ok && cmd.go) { R.armed = true; ev.push({ armed: true }); } else if (big) big.innerHTML = ok ? `<span style="font-size:34px;font-weight:700">${o.touch ? "Touch the pedal to start" : "Press W to start"}</span>` : ""; }
      const waiting = !!o.waitInput && !R.armed; if (!waiting) R.t += dt;
      if (lights) { const go = R.count <= 0; R.goT = go ? (R.goT || 0) + dt : 0; const lit = go ? (R.goT < 1.6 ? 5 : 0) : Math.max(0, Math.min(5, Math.ceil((R.count / 3.2) * 5))); for (let i = 0; i < lights.length; i++) lights[i].material.color.set(i < lit ? (go ? "#3cff6a" : "#ff2a2a") : "#2a1414"); } /* LOOK-D: the start lights go out one by one, then green */
      if (R.count > 0 && !waiting) { const was = Math.ceil(R.count); R.count -= dt; const now = Math.ceil(R.count); if (big) big.textContent = R.count > 0 ? String(now) : "GO"; if (now !== was) ev.push({ count: now }); if (R.count <= 0) { ev.push({ go: true }); setTimeout(() => { if (big) big.textContent = ""; }, 700); } }
      const racing = R.count <= 0;
      /* the player's place along the road, unwrapped over the line; a lap counts only when the whole road was driven (never backwards over the line) */
      const q = road.near(k.x, k.z, 200); if (R.lastQ == null) { R.lastQ = q.s; R.ps = q.s > len / 2 ? q.s - len : q.s; }
      let d = q.s - R.lastQ; if (d < -len / 2) d += len; else if (d > len / 2) d -= len; R.lastQ = q.s; if (Math.abs(d) < 25) R.ps += d; R.pmax = Math.max(R.pmax, R.ps);
      const lapNow = Math.max(1, Math.floor(R.pmax / len) + 1); if (racing && !R.done && lapNow > R.lap) { R.lap = lapNow; if (R.lap > laps) { R.done = true; R.lap = laps; R.finishT = R.t; ev.push({ finished: true, place: R.place }); } else ev.push({ lap: R.lap }); }
      /* boost pads and item boxes */
      for (const p of pads) if (Math.hypot(k.x - p.x, k.z - p.z) < 2.6 && k.grounded) { if (k.boostT < 0.9) ev.push({ pad: true }); k.boostT = Math.max(k.boostT, 1.0); }
      for (const b of boxes) { if (b.back > 0) { b.back -= dt; b.m.visible = b.back <= 0; continue; } b.m.rotation.y += dt * 2; if (!b.m.userData.cube) b.m.rotation.x += dt * 1.3; else b.m.position.y = b.y + Math.sin(R.t * 2.4 + b.x) * 0.12; { const c = b.m.userData.core; if (c) { c.material.color.set(PKK_ITEMS[Math.floor(R.t * 3 + b.x) & 3].color); c.rotation.y -= dt * 5; } } if (!R.item && Math.hypot(k.x - b.x, k.z - b.z) < 2.2 && Math.abs(k.y + 0.6 - b.y) < 2.5) { b.back = 4; b.m.visible = false; const it = PKK_ITEMS[Math.floor((R.t * 997 + b.x * 13) % PKK_ITEMS.length + PKK_ITEMS.length) % PKK_ITEMS.length]; R.item = it.id; R.itemFlash = 0.8; ev.push({ item: it.id }); } }
      for (const r of rivals) for (const b of boxes) if (b.back <= 0 && Math.hypot(r.x - b.x, r.z - b.z) < 2) { b.back = 4; b.m.visible = false; }
      /* the held item, used */
      if (cmd.use && R.item && racing) { const it = R.item; R.item = null; ev.push({ used: it });
        if (it === "pepper") { k.boostT = Math.max(k.boostT, 0) + 1.3; const m = pkkItemMesh("pepper"); m.position.set(k.x, k.y, k.z); group.add(m); bursts.push({ m, t: 0 }); }
        else if (it === "ward") k.shieldT = 8;
        else if (it === "slick") { const p = road.near(k.x, k.z, 40), b = road.at(p.s - 4, p.d); hazards.push(api.hazard(b.x, b.z, b.y, "player")); }
        else if (it === "bolt") { let tgt = null, best = 1e9; for (const r of rivals) { const ahead = r.s - R.ps; if (ahead > 0 && ahead < 160 && ahead < best) { best = ahead; tgt = r; } } const m = pkkItemMesh("bolt"); m.position.set(k.x, k.y + 0.8, k.z); group.add(m); bolts.push({ m, x: k.x, y: k.y + 0.8, z: k.z, tgt, t: 0 }); } }
      if (R.itemFlash > 0) R.itemFlash -= dt;
      for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.t += dt; b.m.position.set(k.x, k.y, k.z); b.m.scale.setScalar(1 + b.t * 2.5); b.m.children.forEach((c) => (c.material.opacity = Math.max(0, 0.9 - b.t * 1.8))); if (b.t > 0.5) { group.remove(b.m); bursts.splice(i, 1); } }
      if (ward) { ward.visible = (k.shieldT || 0) > 0; if (ward.visible) { ward.position.set(k.x, k.y, k.z); ward.rotation.y += dt * 1.5; const fade = Math.min(1, k.shieldT / 1.5); ward.children[0].material.opacity = 0.22 * fade + (k.shieldT < 1.5 ? 0.08 * Math.sin(R.t * 30) : 0); } }
      /* bolts home in; a struck rival spins */
      for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t += dt; const tx = b.tgt ? b.tgt.x : b.x + Math.sin(k.yaw) * 10, tz = b.tgt ? b.tgt.z : b.z + Math.cos(k.yaw) * 10, ty = b.tgt ? b.tgt.y + 0.8 : b.y, dx = tx - b.x, dz = tz - b.z, dl = Math.hypot(dx, dz) || 1, v = 48 * dt;
        b.x += (dx / dl) * Math.min(v, dl); b.z += (dz / dl) * Math.min(v, dl); b.y += (ty - b.y) * Math.min(1, dt * 6); b.m.position.set(b.x, b.y, b.z); if (b.m.userData.ring) { b.m.userData.ring.rotation.x += dt * 9; b.m.userData.ring.rotation.y += dt * 6; }
        if ((b.tgt && dl < 1.4) || b.t > 4) { if (b.tgt && dl < 1.4) { b.tgt.spin = 1.3; b.tgt.v *= 0.3; ev.push({ struck: b.tgt.i }); } group.remove(b.m); bolts.splice(i, 1); } }
      /* slicks: whoever drives through spins (the one who dropped it gets a moment to clear it; a ward keeps the player safe) */
      for (let i = hazards.length - 1; i >= 0; i--) { const h = hazards[i]; h.t += dt; if (h.t > 30) { group.remove(h.m); hazards.splice(i, 1); continue; }
        if (!(h.by === "player" && h.t < 1.5) && Math.hypot(k.x - h.x, k.z - h.z) < 1.9 && k.grounded) { if (k.shieldT > 0) { k.shieldT = 0; } else { k.spin = 1.0; ev.push({ slipped: true }); } group.remove(h.m); hazards.splice(i, 1); continue; }
        for (const r of rivals) if (!(h.by === r.i && h.t < 1.5) && Math.hypot(r.x - h.x, r.z - h.z) < 1.9) { r.spin = 1.2; r.v *= 0.4; group.remove(h.m); hazards.splice(i, 1); ev.push({ slippedRival: r.i }); break; } }
      /* the rivals drive */
      let ahead = 0; rivalsApart(dt);
      for (const r of rivals) { if (racing && !r.done) { const gap = R.ps - r.s, band = pkkCl(1 + gap / (len * 0.5), 0.86, 1.16), bend = Math.abs(road.bend(((r.s % len) + len) % len, 30)), vmax = Math.min(k.top * 0.97, Math.sqrt(2.2 * 9.81 / Math.max(1e-4, bend))) * r.skill * band;
          if (r.spin > 0) { r.spin -= dt; r.v *= Math.exp(-2.5 * dt); } else r.v += pkkCl(vmax - r.v, -30 * dt, 16 * dt); r.s += r.v * dt; r.t += dt;
          r.slickT -= dt; if (!o.car && r.slickT <= 0) { r.slickT = 14 + ((r.i * 53) % 9); const b = road.at(r.s - 4, r.lane); hazards.push(api.hazard(b.x, b.z, b.y, r.i)); }
          if (r.s >= laps * len && !r.done) { r.done = true; R.finished.push(r.i); } }
        const p = road.at(((r.s % len) + len) % len, r.lane + Math.sin(R.t * 0.4 + r.i) * 0.8); r.x = p.x; r.z = p.z; r.y = ground(p.x, p.z); r.yaw = p.yaw + (r.spin > 0 ? R.t * 12 : 0);
        r.km.group.position.set(r.x, r.y, r.z); r.km.group.rotation.y = r.yaw; r.km.roll(dt, r.v, 0); if (r.km.car) { try { const R2 = (r.km.car.size && r.km.car.size.radius) || 0.33; for (const wh of r.km.car.wheels || []) (wh.spin || wh).rotation.x += (r.v * dt) / R2; } catch (e) {} }
        if (r.s > R.ps) ahead++; }
      pkkSolid(k, dt, ev);
      /* never held fast: if the player's car has not got anywhere for two seconds while it is driven (pinned at the rail on a bank, wedged
         in a ditch, on what the physics will not climb), it is set back on the road where it was, pointing down the road, as racing games do */
      if (R.count <= 0 && !R.done && Number.isFinite(k.x)) { const st = (R.stuck ||= { x: k.x, z: k.z, t: 0 }), driven = !!cmd.go || Math.abs(k.v || 0) > 0.8; if (Math.hypot(k.x - st.x, k.z - st.z) > 1.2 || !driven) { st.x = k.x; st.z = k.z; st.t = 0; } else if ((st.t += dt) > 2) {
        const q = road.near(k.x, k.z, 200); if (q && !q.far) { const back = q.s - 3, p0 = road.at(back, Math.max(-W * 0.25, Math.min(W * 0.25, q.d * 0.3))); k.x = p0.x; k.z = p0.z; if ("y" in k) { try { k.y = ground(k.x, k.z); } catch (e) {} } k.yaw = p0.yaw; if ("vx" in k) { k.vx = 0; k.vz = 0; } k.v = 0; if (k.spin) k.spin = 0; ev.push({ recovered: true }); }
        st.x = k.x; st.z = k.z; st.t = 0; } }
      if (!R.done) R.place = ahead + 1;
      const codeOwns = !!globalThis.__pkPlayHud; /* FIXLIVE40: the game's own code owns the HUD: one race panel, its own (it reads G.race), never two that disagree */
      if (hud) { if (codeOwns) { if (hud.style.display !== "none") hud.style.display = "none"; } else if (hud.style.display === "none") hud.style.display = ""; } /* LF7: never an empty panel: shown once it has the race in it */
      if (hud && !codeOwns) hud.innerHTML = `<div style="font-size:30px;font-weight:800;line-height:1">${ord(R.place)}<span style="font-size:14px;opacity:.7"> / ${field()}</span></div><div>Lap ${Math.min(R.lap, laps)} / ${laps}</div><div style="opacity:.8">${R.done ? "Finished " + (R.finishT || R.t).toFixed(1) + " s" : Math.max(0, R.t - 3.2).toFixed(1) + " s"}</div><div style="margin-top:4px;display:${o.car ? "none" : "block"};opacity:${R.item ? 1 : 0.55}">${R.item ? (() => { const it = PKK_ITEMS.find((i) => i.id === R.item) || {}; return `<span style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;margin-right:6px;border-radius:8px;vertical-align:middle;background:${it.color};box-shadow:0 0 10px ${it.glow};color:#fff;font-size:16px">${it.glyph}</span>${it.name} · E`; })() : "No item"}</div>`;
      if ((miniT += dt) > 0.1) { miniT = 0; drawMini(k.x, k.z); } if ((placeT -= dt) <= 0) { placeT = 1; placeMini(); }
      R.events.push(...ev); if (R.events.length > 200) R.events.splice(0, 100); return ev; },
    hazard(x, z, y, by) { const m = pkkItemMesh("slick"); m.rotation.y = (x * 7 + z * 3) % 6.28; m.position.set(x, y + 0.06, z); group.add(m); return { x, z, m, t: 0, by }; },
    dispose() { if (scene) { scene.remove(group); for (const r of rivals) scene.remove(r.km.group); } for (const el of [hud, big, mini]) if (el && el.remove) el.remove(); } };
  return api;
}

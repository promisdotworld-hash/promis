
/* ---------- the obby and 3D platformer kit (front K4, kit 4) ----------
   Runs the course of bp.obby (src/lib/kits/obby.ts): the pieces as solid boxes the hero's own controller stands on (no second physics),
   movers that carry the hero, a spinning bar and a swinging hammer that knock, tiles that fall away under the feet and come back, a belt
   that pushes, a pad that bounces, rising lava, walls in a shaft to kick up, a checkpoint at each section, instant respawn at the last one
   when the hero falls below the course or into the lava, a run timer with a best time per player and stars, gems off the path, a
   platformer camera that frames the next piece when the hero stands still, and a drop shadow under the hero for depth.
   The course stands off the land, high in the air, so nothing of the open world gets in the way. Original content only.
   The cores (pkObbyPose, pkObbyBar, pkObbyStars) are plain functions with no three.js in them, so a test loads this file alone. */

/** Where a moving piece is at time t: its offset from where it was laid (a mover runs a smooth there and back). */
function pkObbyPose(p, t) {
  if (!p.move) return { dx: 0, dy: 0, dz: 0 };
  const k = (1 - Math.cos(((t / p.move.period) + (p.move.phase || 0)) * Math.PI * 2)) / 2;
  return { dx: p.move.dx * k, dy: (p.move.dy || 0) * k, dz: p.move.dz * k };
}
/** A spinner's bar (a whole turn every period) or a hammer's head (a swing across the run): the line or point that knocks, at time t. */
function pkObbyBar(p, t) {
  if (!p.spin) return null; const ph = (t / p.spin.period + (p.spin.phase || 0)) * Math.PI * 2;
  if (p.kind === "spinner") { const a = ph, c = Math.cos(a), s = Math.sin(a); return { kind: "bar", ax: p.x - c * p.spin.len, az: p.z - s * p.spin.len, bx: p.x + c * p.spin.len, bz: p.z + s * p.spin.len, y: p.y + p.spin.h, r: 0.35 }; }
  const sw = Math.sin(ph) * 1.15; /* a hammer swings across the beam, out to 1.15 rad each way */ return { kind: "head", sw, y: p.y + p.spin.h, r: 1.0 };
}
/** Stars for a time on a course: three at or under the first mark, two under the second, one for finishing. */
function pkObbyStars(c, t) { return t <= c.stars[0] ? 3 : t <= c.stars[1] ? 2 : 1; }
/* POLISH-A: what gems give. A run that takes every gem earns the gem star (a fourth, apart from the time's three); gems ever found on a
   course are kept, and a third, two thirds and all of them unlock a spark trail, a halo over the hero and gold trims on the course. */
const PKO_UNLOCKS = [{ id: "trail", name: "Spark trail", part: 1 / 3 }, { id: "halo", name: "Gem halo", part: 2 / 3 }, { id: "gold", name: "Gold trims", part: 1 }];
function pkObbyUnlocks(found, total) { return total > 0 ? PKO_UNLOCKS.filter((u) => found >= Math.ceil(total * u.part - 1e-9)) : []; }
/* POLISH-A: each pad's trim by the course's theme: an edge strip round its top in the theme's trim colour, studs at the corners for candy and
   rainbow, posts for jungle, a glow for neon and lava; gold once all gems are found. */
function pkObbyTrimPlan(theme, look, gold) { const T = { candy: ["#ffffff", "studs", false], clouds: ["#f4f8ff", "none", false], lava: ["#2b1a14", "none", true], neon: [(look && look.accent) || "#38e1ff", "none", true], jungle: ["#6a4424", "posts", false], rainbow: ["#ffffff", "studs", false] }[theme] || ["#ffffff", "none", false];
  return { color: gold ? "#ffcf3a" : T[0], corner: T[1], glow: T[2] || !!gold, w: 0.14, h: 0.09 }; }
const pkObbyClock = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`; };

function pkObbyWorld(o = {}) {
  const { ctl, bp, scene, phys, stage, camera } = o, C0 = bp.obby; if (!C0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, half = bp.size ? bp.size / 2 : 300, O = { x: half + 260, y: 90, z: 0 };
  /* LIVE-FIX 3: a course asked in the sky is the whole world: the land the open world laid is not drawn and not stood on, so the hero sees only the course and the drop */
  if (C0.sky && o.land) { try { o.land.visible = false; o.land.userData.noSolid = true; if (o.land.userData) o.land.userData.skyHidden = true; } catch (e) { /* the course still plays */ } }
  const look = C0.look || { pads: ["#ff5d5d", "#ffa34d", "#ffe14d", "#6bdc6b", "#4dc3ff"], accent: "#ffffff", under: "#ffffff", name: "the course" };
  const byId = new Map(C0.pieces.map((p) => [p.id, p])), body = ctl.body;
  const W = { course: C0, origin: O, pieces: new Map(), gems: new Map(), clock: 0,
    state: { checkpoint: C0.pieces.find((p) => p.kind === "start").id, section: 0, respawns: 0, lastRespawnMs: 0, time: 0, running: false, finished: false, best: null, stars: 0, gems: 0, falls: 0, knocks: 0, bounces: 0, carried: 0 } };
  const key = "promis:obby:" + String(bp.id || C0.seed);
  try { const b = typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(key) || "null") : null; if (b && b.best > 0) W.state.best = b.best; } catch (e) {}
  /* the pieces: a box each (solid where it is stood on), coloured by section; the extra parts (bar, hammer, arch, flags, lava) drawn only */
  const mats = new Map(), mat = (c, e) => { const k = c + (e || ""); if (!mats.has(k)) mats.set(k, T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.55, metalness: 0.05, ...(e ? { emissive: e, emissiveIntensity: 0.55 } : {}) }) : null); return mats.get(k); };
  const neon = C0.theme === "neon", padCol = (p) => p.kind === "bounce" ? "#ffd24a" : p.kind === "belt" ? "#5a5f6b" : p.kind === "vanish" ? "#c9b8ff" : p.kind === "wall" ? "#9aa3b5" : look.pads[(p.section || 0) % look.pads.length];
  /* POLISH-A: gems ever found here, and what they unlock */
  const gemKey = key + ":gems"; let ever = new Set(); try { const g = typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(gemKey) || "[]") : []; if (Array.isArray(g)) ever = new Set(g.map(String)); } catch (e) {}
  W.ever = ever; W.unlocks = pkObbyUnlocks(ever.size, (C0.gems || []).length).map((u) => u.id); W.trimPlan = pkObbyTrimPlan(C0.theme, look, W.unlocks.includes("gold")); W.trims = [];
  /* C10: a pad's whole trim (edge strips and corner pieces) is one merged mesh, one draw per pad, not eight */
  const trimOf = (mesh, p) => { if (!T3) return; const P = W.trimPlan, m = mat(P.color, P.glow ? P.color : null), y = p.t / 2 + P.h / 2, w = p.w, d = p.d, t = P.w, parts = [];
    for (const [sx, sz, lx, lz] of [[0, d / 2 - t / 2, w, t], [0, -d / 2 + t / 2, w, t], [w / 2 - t / 2, 0, t, d - t * 2], [-w / 2 + t / 2, 0, t, d - t * 2]]) parts.push(new THREE.BoxGeometry(lx, P.h, lz).translate(sx, y, sz));
    if (P.corner !== "none") for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push((P.corner === "studs" ? new THREE.SphereGeometry(t * 1.3, 10, 8) : new THREE.CylinderGeometry(t * 0.8, t, 0.5, 6)).translate(cx * (w / 2 - t / 2), p.t / 2 + (P.corner === "studs" ? t : 0.25), cz * (d / 2 - t / 2)));
    const pos = [], nor = []; for (const g0 of parts) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g0.dispose(); if (g !== g0) g.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.computeBoundingSphere();
    const e = new THREE.Mesh(geo, m); e.userData.trim = true; e.userData.trimParts = parts.length; mesh.add(e); W.trims.push(e);
    if (typeof pksDressify === "function") pksDressify(mesh, pksStyleOf(bp)); };
  for (const p of C0.pieces) {
    if (p.kind === "hammer" || p.kind === "lava") continue;
    const box = phys && phys.add ? phys.add(O.x + p.x, O.y + p.y - p.t, O.z + p.z, p.w, p.t, p.d) : null; /* no owner: an owner without a parent reads as gone to the physics */
    let mesh = null; if (T3) { mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.t, p.d), mat(padCol(p), neon ? look.accent : null)); mesh.position.set(O.x + p.x, O.y + p.y - p.t / 2, O.z + p.z); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.obby = p.id; scene.add(mesh); if (p.kind !== "wall") trimOf(mesh, p);
      if (p.kind === "check" || p.kind === "start" || p.kind === "finish") { const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(p.w, p.d) * 0.36, 0.08, 6, 32), mat(look.accent, look.accent)); ring.rotation.x = Math.PI / 2; ring.position.set(0, p.t / 2 + 0.04, 0); mesh.add(ring); }
      if (p.kind === "check") { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), mat("#e8e8e8")); pole.position.set(p.w * 0.38, p.t / 2 + 1.2, -p.d * 0.38); mesh.add(pole); const flag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.04), mat(look.accent, look.accent)); flag.position.set(p.w * 0.38 + 0.45, p.t / 2 + 2.1, -p.d * 0.38); mesh.add(flag); mesh.userData.flag = flag; }
      if (p.kind === "finish") { for (const sd of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), mat(look.accent)); post.position.set(sd * (p.w / 2 - 0.4), p.t / 2 + 2.1, 0); mesh.add(post); } const top = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.7, 0.5), mat("#222222")); top.position.set(0, p.t / 2 + 4.2, 0); mesh.add(top); for (let i = 0; i < 10; i++) { const sq = new THREE.Mesh(new THREE.BoxGeometry(p.w / 10, 0.35, 0.52), mat(i % 2 ? "#ffffff" : "#111111")); sq.position.set(-p.w / 2 + p.w / 20 + (i * p.w) / 10, p.t / 2 + 4.2 + (i % 2 ? 0.17 : -0.17), 0); mesh.add(sq); } }
      if (p.kind === "bounce") { const top = new THREE.Mesh(new THREE.CylinderGeometry(p.w * 0.42, p.w * 0.46, 0.25, 20), mat("#ff4d6d", "#ff4d6d")); top.position.y = p.t / 2 + 0.12; mesh.add(top); }
      if (p.kind === "belt") { mesh.userData.belt = true; for (let i = 0; i < 6; i++) { const strip = new THREE.Mesh(new THREE.BoxGeometry(p.belt && Math.abs(p.belt[0]) > Math.abs(p.belt[1]) ? 0.2 : p.w * 0.9, 0.05, p.belt && Math.abs(p.belt[0]) > Math.abs(p.belt[1]) ? p.d * 0.9 : 0.2), mat("#ffd24a")); strip.position.y = p.t / 2 + 0.03; mesh.add(strip); strip.userData.k = i / 6; (mesh.userData.strips || (mesh.userData.strips = [])).push(strip); } }
      if (p.kind === "spinner") { const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, p.spin.h + 0.3, 12), mat("#333a48")); hub.position.y = p.t / 2 + (p.spin.h + 0.3) / 2; mesh.add(hub); const bar = new THREE.Mesh(new THREE.BoxGeometry(p.spin.len * 2, 0.3, 0.3), mat("#ff4d4d", "#ff2a2a")); bar.position.y = p.t / 2 + p.spin.h; mesh.add(bar); mesh.userData.bar = bar; } }
    W.pieces.set(p.id, { p, box, mesh, base: box ? { min: box.min.clone ? box.min.clone() : { ...box.min }, max: box.max.clone ? box.max.clone() : { ...box.max } } : null, off: { dx: 0, dy: 0, dz: 0 }, gone: 0, touched: 0 });
  }
  /* hammers: a beam's head that swings across it on an arm from a frame above */
  for (const p of C0.pieces.filter((q) => q.kind === "hammer")) { const beam = C0.pieces.find((q) => q.kind === "beam" && Math.hypot(q.x - p.x, q.z - p.z) < 0.5) || p; const across = beam.w > beam.d ? "z" : "x"; let head = null, arm = null;
    if (T3) { arm = new THREE.Group(); arm.position.set(O.x + p.x, O.y + p.y + p.spin.len + p.spin.h, O.z + p.z); const rod = new THREE.Mesh(new THREE.BoxGeometry(0.18, p.spin.len, 0.18), mat("#7a7f8a")); rod.position.y = -p.spin.len / 2; arm.add(rod); head = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 14), mat("#5b3a29")); head.rotation.z = Math.PI / 2; head.position.y = -p.spin.len; arm.add(head); scene.add(arm); const gl = new THREE.Mesh(new THREE.BoxGeometry(across === "z" ? 0.3 : 4, 0.3, across === "z" ? 4 : 0.3), mat("#7a7f8a")); gl.position.set(O.x + p.x, O.y + p.y + p.spin.len + p.spin.h, O.z + p.z); scene.add(gl); }
    W.pieces.set(p.id, { p, box: null, mesh: arm, across, beam, off: { dx: 0, dy: 0, dz: 0 } }); }
  /* lava: a glowing sheet under its climb that rises once the hero reaches its section */
  for (const p of C0.pieces.filter((q) => q.kind === "lava")) { let m = null; if (T3) { m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.4, p.d), new THREE.MeshStandardMaterial({ color: "#ff5a14", emissive: "#ff3a00", emissiveIntensity: 0.9, roughness: 0.4 })); m.position.set(O.x + p.x, O.y + p.lava.from, O.z + p.z); scene.add(m); } W.pieces.set(p.id, { p, box: null, mesh: m, y: p.lava.from, on: false }); }
  /* gems off the path */
  for (const g of C0.gems || []) { let m = null; if (T3) { m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat(look.accent === "#ffffff" ? "#4dd6ff" : look.accent, look.accent === "#ffffff" ? "#4dd6ff" : look.accent)); m.position.set(O.x + g.x, O.y + g.y, O.z + g.z); scene.add(m); } W.gems.set(g.id, { g, mesh: m, got: false }); }
  /* the drop shadow under the hero: always there, darker and smaller the nearer the ground, so a jump reads in depth */
  /* POLISH-A: a proper blob: a soft round falloff (a small alpha texture made here, no DOM), drawn over the pad it lies on without fighting
     it (polygon offset), sized to the hero, on whatever piece is under the feet (a mover, a falling tile) and gone over a drop */
  let shadow = null; if (T3) { const N = 64, px = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.hypot(i - N / 2 + 0.5, j - N / 2 + 0.5) / (N / 2), a = r >= 1 ? 0 : Math.pow(1 - r * r, 1.6); const q = (j * N + i) * 4; px[q] = px[q + 1] = px[q + 2] = 255; px[q + 3] = Math.round(a * 255); }
    const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); tex.needsUpdate = true; tex.magFilter = tex.minFilter = THREE.LinearFilter;
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000000", alphaMap: tex, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); shadow.renderOrder = 2; shadow.userData.blob = true; scene.add(shadow); }
  W.shadow = shadow;
  /* POLISH-A: the unlocks shown on the hero: a spark trail behind a run and a halo over the head */
  const fx = { trail: [], halo: null, ti: 0, tt: 0 }; W.fx = fx;
  const wear = () => { if (!T3) return; if (W.unlocks.includes("trail") && !fx.trail.length) for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: look.accent === "#ffffff" ? "#4dd6ff" : look.accent, transparent: true, opacity: 0, toneMapped: false, depthWrite: false })); m.visible = false; scene.add(m); fx.trail.push(m); }
    if (W.unlocks.includes("halo") && !fx.halo) { fx.halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color: "#ffe27a", toneMapped: false })); fx.halo.rotation.x = Math.PI / 2; scene.add(fx.halo); } };
  wear();
  W.gotGem = (id) => { const before = W.unlocks.length; ever.add(String(id)); try { localStorage.setItem(gemKey, JSON.stringify([...ever])); } catch (e) {} W.unlocks = pkObbyUnlocks(ever.size, (C0.gems || []).length).map((u) => u.id);
    if (W.unlocks.length > before) { const u = PKO_UNLOCKS.find((q) => q.id === W.unlocks[W.unlocks.length - 1]); toast(`Unlocked: ${u.name}`); W.lastUnlock = u.id; wear(); if (u.id === "gold") { W.trimPlan = pkObbyTrimPlan(C0.theme, look, true); for (const e of W.trims) if (e.material && e.material.color) { e.material = mat(W.trimPlan.color, W.trimPlan.color); } } } };
  /* the screen: the course's name, the run clock, checkpoints, gems, the best time and stars */
  const D = typeof document !== "undefined" && document.body ? document : null; let hud = null;
  if (D) { hud = D.createElement("div"); hud.className = "pk-obby-hud"; hud.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);padding:6px 14px;border-radius:10px;background:rgba(10,12,20,.62);color:#fff;font:600 15px system-ui,sans-serif;pointer-events:none;z-index:4;white-space:nowrap"; (D.querySelector(".pk-hud") || D.body).appendChild(hud); }
  const sections = C0.sections.length;
  W.hudText = () => { const s = W.state, st = s.finished ? " " + "&#9733;".repeat(s.stars) + "&#9734;".repeat(3 - s.stars) : ""; return `${look.name} &middot; ${pkObbyClock(s.time)} &middot; checkpoint ${s.section}/${sections} &middot; gems ${s.gems}/${W.gems.size}${s.best ? " &middot; best " + pkObbyClock(s.best) : ""}${st}${s.finished && s.gemStar ? " &#9670;" : ""}${W.unlocks.length ? " &middot; " + W.unlocks.length + "/" + PKO_UNLOCKS.length + " unlocked" : ""}`; };
  const drawHud = () => { if (hud) hud.innerHTML = W.hudText(); };
  const toast = (t) => { try { if (stage && stage.hud && stage.hud.toast) stage.hud.toast(t, 1400); } catch (e) {} W.lastToast = t; };
  const mo = (k) => { if (typeof pkMotionKit === "function") pkMotionKit(ctl, "obby", k); }; /* closer 9: obby actions read in the hero's body */
  /* where the hero stands: the piece under the feet (on its top, within its square), or null */
  const onPiece = () => { if (!body.onGround) return null; for (const q of W.pieces.values()) { if (!q.box || q.gone) continue; const b = q.box; if (body.x > b.min.x - 0.05 && body.x < b.max.x + 0.05 && body.z > b.min.z - 0.05 && body.z < b.max.z + 0.05 && Math.abs(body.y - b.max.y) < 0.25) return q; } return null; };
  const topOf = (p) => { const q = W.pieces.get(p.id); return { x: O.x + p.x + (q ? q.off.dx : 0), y: O.y + p.y + (q ? q.off.dy : 0), z: O.z + p.z + (q ? q.off.dz : 0) }; };
  /* the heading from a piece to the next on the run, for the camera and for a respawn's facing */
  const order = C0.pieces.filter((p) => p.kind !== "hammer" && p.kind !== "lava" && p.kind !== "wall");
  const nextAfter = (id) => { const i = order.findIndex((p) => p.id === id); return order[Math.min(order.length - 1, i + 1)]; };
  const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  W.respawn = (why = "fall") => { const cp = byId.get(W.state.checkpoint), at = topOf(cp), nx = nextAfter(cp.id), t0 = W.clock;
    ctl.place(at.x, at.y + 0.05, at.z, nx ? yawTo(cp, nx) : ctl.yaw); body.vx = body.vy = body.vz = 0;
    for (const q of W.pieces.values()) { if (q.p.kind === "lava") { q.y = q.p.lava.from; q.on = false; } if (q.p.kind === "vanish" && q.gone) restore(q); q.touched = 0; }
    W.state.respawns++; mo("respawn"); if (why === "fall") W.state.falls++; W.state.lastRespawnMs = Math.round((W.clock - t0) * 1000); W.lastRespawn = why; };
  const sink = (q) => { if (!q.box) return; q.box.min.y = -1e6; q.box.max.y = -1e6 + 0.01; if (q.mesh) q.mesh.visible = false; q.gone = W.clock; };
  function restore(q) { if (!q.box || !q.base) return; q.box.min.y = q.base.min.y; q.box.max.y = q.base.max.y; if (q.mesh) q.mesh.visible = true; q.gone = 0; q.touched = 0; }
  /* walls in a shaft are the only things meant to be climbed (and kicked off); every other piece is a floor */
  W.canClimb = (x, y, z, fx, fz) => { for (const q of W.pieces.values()) { if (!q.box || q.p.kind !== "wall") continue; const b = q.box, px = x + fx * 0.9, pz = z + fz * 0.9; if (px > b.min.x - 0.2 && px < b.max.x + 0.2 && pz > b.min.z - 0.2 && pz < b.max.z + 0.2 && y < b.max.y) return true; } return false; };
  let idle = 0;
  W.step = (dt) => {
    dt = Math.min(0.05, dt || 0.016); W.clock += dt; const s = W.state; if (W.paused) return; /* a test may pause the course (no falls read) while it measures the hero elsewhere */
    /* movers first, so a hero on one is carried before anything else reads where it stands */
    const under0 = onPiece();
    for (const q of W.pieces.values()) { const p = q.p; if (!p.move || !q.box) continue; const np = pkObbyPose(p, W.clock), ddx = np.dx - q.off.dx, ddy = np.dy - q.off.dy, ddz = np.dz - q.off.dz; q.off = np;
      q.box.min.x += ddx; q.box.max.x += ddx; q.box.min.y += ddy; q.box.max.y += ddy; q.box.min.z += ddz; q.box.max.z += ddz; if (q.mesh) q.mesh.position.set(O.x + p.x + np.dx, O.y + p.y - p.t / 2 + np.dy, O.z + p.z + np.dz);
      if (under0 === q) { body.x += ddx; body.y += ddy; body.z += ddz; s.carried++; } }
    const under = onPiece();
    if (under) { const p = under.p;
      if (p.kind === "check" && p.section > s.section) { s.checkpoint = p.id; s.section = p.section; mo("checkpoint"); toast(`Checkpoint ${p.section}`); if (under.mesh && under.mesh.userData.flag) under.mesh.userData.flag.rotation.y = 0.6; }
      if (p.kind === "start" && s.finished) { s.finished = false; s.time = 0; s.running = false; s.section = 0; s.checkpoint = p.id; s.gems = 0; s.gemStar = false; for (const gq of W.gems.values()) { gq.got = false; if (gq.mesh) gq.mesh.visible = true; } }
      if (p.kind === "finish" && s.running && !s.finished) { s.finished = true; s.running = false; s.stars = pkObbyStars(C0, s.time); s.gemStar = W.gems.size > 0 && s.gems >= W.gems.size; if (s.gemStar) { W.gemStars = (W.gemStars || 0) + 1; toast("Gem star"); } const better = !s.best || s.time < s.best; if (better) { s.best = Math.round(s.time * 10) / 10; try { localStorage.setItem(key, JSON.stringify({ best: s.best, stars: s.stars, at: Date.now() })); } catch (e) {} try { if (typeof pkAuthority === "function") { const a = pkAuthority({ world: String(bp.id || bp.name || "") }); a.load().then(() => a.save("obby:" + C0.seed, { best: s.best, stars: s.stars })).catch(() => {}).finally(() => { try { a.dispose(); } catch (e) {} }); } } catch (e) {} }
        mo("finish"); toast(`Finished in ${pkObbyClock(s.time)}${better ? " (best)" : ""}`); }
      if (p.kind === "bounce") { body.vy = p.bounce || 18; body.onGround = false; s.bounces++; mo("bounce"); }
      if (p.kind === "belt" && p.belt) { body.x += p.belt[0] * dt; body.z += p.belt[1] * dt; if (under.mesh && under.mesh.userData.strips) for (const st of under.mesh.userData.strips) { st.userData.k = (st.userData.k + dt * 0.25) % 1; const L = Math.max(p.w, p.d); if (Math.abs(p.belt[0]) > Math.abs(p.belt[1])) st.position.x = (st.userData.k - 0.5) * L * Math.sign(p.belt[0]); else st.position.z = (st.userData.k - 0.5) * L * Math.sign(p.belt[1]); } }
      if (p.kind === "vanish" && !under.touched) under.touched = W.clock; }
    if (!s.running && !s.finished && under && under.p.kind !== "start") s.running = true;
    if (!s.running && !s.finished && !under && body.y > O.y - 2) { const st = byId.get(C0.pieces.find((p) => p.kind === "start").id); if (Math.hypot(body.x - (O.x + st.x), body.z - (O.z + st.z)) > st.w / 2 + 0.3) s.running = true; }
    if (s.running) s.time += dt;
    /* tiles that fall away: a moment after they are stood on, back a while later */
    for (const q of W.pieces.values()) { if (q.p.kind !== "vanish") continue; if (q.touched && !q.gone) { const k = (W.clock - q.touched) / q.p.vanish.after; if (q.mesh) q.mesh.position.y = O.y + q.p.y - q.p.t / 2 + (k > 0.6 ? Math.sin(W.clock * 60) * 0.04 : 0); if (k >= 1) sink(q); } else if (q.gone && W.clock - q.gone > q.p.vanish.back) restore(q); }
    /* spinning bars and swinging hammers knock the hero off: never through a jump that clears them */
    for (const q of W.pieces.values()) { const p = q.p; if (!p.spin) continue; const bar = pkObbyBar(p, W.clock);
      if (p.kind === "spinner") { if (q.mesh && q.mesh.userData.bar) q.mesh.userData.bar.rotation.y = -Math.atan2(bar.bz - bar.az, bar.bx - bar.ax);
        const ax = O.x + bar.ax, az = O.z + bar.az, bx = O.x + bar.bx, bz = O.z + bar.bz, vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((body.x - ax) * vx + (body.z - az) * vz) / L2)), cx = ax + vx * t, cz = az + vz * t, d = Math.hypot(body.x - cx, body.z - cz), by = O.y + bar.y;
        if (d < (body.r || 0.35) + bar.r && body.y < by + 0.15 && body.y + 1.7 > by - 0.15 && !(q.cool > W.clock)) { const nx = (body.x - cx) / (d || 1), nz = (body.z - cz) / (d || 1); body.vx = nx * 7; body.vz = nz * 7; body.vy = 6; body.onGround = false; q.cool = W.clock + 0.5; s.knocks++; mo("knock"); } }
      else { const beam = q.beam, ax = q.across, hx = O.x + p.x + (ax === "x" ? Math.sin(bar.sw) * p.spin.len : 0), hz = O.z + p.z + (ax === "z" ? Math.sin(bar.sw) * p.spin.len : 0), hy = O.y + p.y + p.spin.len + p.spin.h - Math.cos(bar.sw) * p.spin.len;
        if (q.mesh) { if (ax === "x") q.mesh.rotation.z = bar.sw; else q.mesh.rotation.x = -bar.sw; }
        const d = Math.hypot(body.x - hx, body.z - hz); if (d < 1.2 + (body.r || 0.35) && body.y < hy + 0.9 && body.y + 1.7 > hy - 0.9 && !(q.cool > W.clock)) { const push = Math.sign(Math.cos(bar.sw * 0) * (ax === "x" ? body.x - hx : body.z - hz)) || 1; if (ax === "x") body.vx = push * 9; else body.vz = push * 9; body.vy = 5; body.onGround = false; q.cool = W.clock + 0.6; s.knocks++; mo("knock"); } void beam; } }
    /* rising lava: from when the hero reaches its section; touched, it is a fall */
    for (const q of W.pieces.values()) { const p = q.p; if (p.kind !== "lava") continue; if (!q.on && s.section >= p.section) q.on = true; if (q.on) q.y = Math.min(p.lava.to, q.y + p.lava.rise * dt); if (q.mesh) q.mesh.position.y = O.y + q.y; if (q.on && body.y < O.y + q.y + 0.15 && Math.hypot(body.x - (O.x + p.x), body.z - (O.z + p.z)) < p.w / 2) { W.respawn("lava"); break; } }
    /* below the course is a fall: straight back at the last checkpoint */
    if (body.y < O.y + C0.fallY) W.respawn("fall");
    /* gems */
    for (const gq of W.gems.values()) { if (gq.got) continue; if (gq.mesh) { gq.mesh.rotation.y += dt * 2; gq.mesh.position.y = O.y + gq.g.y + Math.sin(W.clock * 2 + gq.g.x) * 0.15; } if (Math.hypot(body.x - (O.x + gq.g.x), body.y + 0.9 - (O.y + gq.g.y), body.z - (O.z + gq.g.z)) < 1.3) { gq.got = true; s.gems++; if (gq.mesh) gq.mesh.visible = false; toast("Gem"); W.gotGem(gq.g.id); } }
    if (fx.trail.length) { fx.tt += dt; const run = Math.hypot(body.vx, body.vz) > 2 || !body.onGround; if (fx.tt > 0.04 && run) { fx.tt = 0; const m = fx.trail[fx.ti++ % fx.trail.length]; m.visible = true; m.position.set(body.x, body.y + 0.5, body.z); m.material.opacity = 0.9; m.scale.setScalar(1); } for (const m of fx.trail) if (m.visible) { m.material.opacity -= dt * 1.6; m.scale.multiplyScalar(1 - dt * 1.2); m.rotation.y += dt * 6; if (m.material.opacity <= 0) m.visible = false; } }
    if (fx.halo) { fx.halo.position.set(body.x, body.y + 2.05 + Math.sin(W.clock * 3) * 0.04, body.z); fx.halo.rotation.z += dt * 1.5; }
    /* the drop shadow */
    if (shadow) { let gy = -Infinity; for (const q of W.pieces.values()) { if (!q.box || q.gone) continue; const b = q.box; if (body.x > b.min.x && body.x < b.max.x && body.z > b.min.z && body.z < b.max.z && b.max.y <= body.y + 0.15 && b.max.y > gy) gy = b.max.y; }
      const h = body.y - gy, size = Math.max(0.9, (body.r || 0.35) * 3.2); shadow.visible = isFinite(gy) && h < 14; if (shadow.visible) { shadow.position.set(body.x, gy + 0.02, body.z); const k = Math.max(0.4, 1 - h / 10); shadow.scale.set(size * (0.7 + 0.3 * k), 1, size * (0.7 + 0.3 * k)); shadow.material.opacity = 0.6 * k; } W.shadowOn = shadow.visible ? gy : null; }
    /* the camera frames the next piece while the hero stands still a moment (never while moving: the player's own aim wins) */
    const moving = Math.hypot(body.vx, body.vz) > 0.6 || !body.onGround; idle = moving ? 0 : idle + dt;
    if (idle > 1.2 && under) { const nx = nextAfter(under.p.id); if (nx && nx !== under.p) { const want = yawTo(under.p, nx); let d = want - ctl.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; ctl.yaw += d * Math.min(1, dt * 1.6); W.framed = (W.framed || 0) + 1; } }
    drawHud();
  };
  /* the hero starts on the start pad facing the first piece; the camera behind and a little above */
  { const st = C0.pieces.find((p) => p.kind === "start"), nx = nextAfter(st.id), at = topOf(st); ctl.place(at.x, at.y + 0.05, at.z, nx ? yawTo(st, nx) : 0); if (ctl.pitch != null) ctl.pitch = Math.max(ctl.pitch, 0.3); }
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  W.top = topOf; W.piece = (id) => W.pieces.get(id); W.nextAfter = nextAfter;
  W.remove = () => { if (hud) hud.remove(); };
  return W;
}

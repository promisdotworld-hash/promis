
  /* ----- movement ----- */
  const PW = 0.28, PH = 1.75, stepMax = first && world.blocks ? 0.6 : 1.05; let swim = false;
  const hits = (x, y, z) => { for (const a of [-PW, PW]) for (const b of [-PW, PW]) for (const t of [0.05, 0.9, PH]) if (world.solid(x + a, y + t, z + b)) return true; return false; };
  const groundMax = (x, z, y) => Math.max(world.ground(x - PW, z - PW, y), world.ground(x + PW, z - PW, y), world.ground(x - PW, z + PW, y), world.ground(x + PW, z + PW, y));
  // Over the shoulder: the camera looks where you aim, from behind and beside the hero, and comes closer when something is in the way.
  /* Where the gun points: the spot under the crosshair (the first solid thing along the look, or far ahead), the foe being fought, or,
     sprinting without shooting, nowhere: the gun rides low until the next shot. */
  /* Standing with the middle of the body over a drop, the hero slips off the edge the way it overhangs instead of hanging in the air. */
  const slideOff = (dt) => { let dx = 0, dz = 0; for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (world.ground(P.x + ox * PW, P.z + oz * PW, P.y + 0.3) < P.y - 0.3) { dx += ox; dz += oz; } const l = Math.hypot(dx, dz); if (l < 0.5) return; const nx = P.x + (dx / l) * dt * 3, nz = P.z + (dz / l) * dt * 3; if (!hits(nx, P.y, nz)) { P.x = nx; P.z = nz; } };
  /* The driver sits in the vehicle: the figure is put on the seat as part of the vehicle, so it leans and bumps with it, and is taken
     back into the world when they get out. The seat is found once from the vehicle's own shape. */
  let seated = null, seatedPc = null; const SB = new THREE.Box3();
  const seatDriver = () => { const k = P.car;
    if (seated && (seated !== k || seatedPc !== pc)) { if (seatedPc && seatedPc !== pc) seatedPc.group.removeFromParent(); else { scene.add(pc.group); pc.group.scale.setScalar(1); pc.group.rotation.set(0, P.yaw, 0); pc.group.position.set(P.x, P.y, P.z); } seated = null; seatedPc = null; }
    if (!k || seated === k || !k.m || !k.m.group) return;
    const g = k.m.group, keep = [g.position.clone(), g.rotation.clone()]; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true); SB.makeEmpty(); g.traverse((o) => { if (o.isMesh && o !== pc.group && !pc.group.getObjectById(o.id)) SB.expandByObject(o); }); g.position.copy(keep[0]); g.rotation.copy(keep[1]); g.updateMatrixWorld(true);
    if (SB.isEmpty()) return; const s = g.scale.x || 1, hgt = SB.max.y - SB.min.y, len = SB.max.z - SB.min.z, figH = pc.height || 1.8, cx = (SB.min.x + SB.max.x) / 2;
    /* The seat is where the driver can be seen: the vehicle is felt from above along its middle, and the driver sits on the surface
       there, in the cockpit if it has one (the lowest place between the front and the back) and on top of it if it is closed. The
       figure is never put inside the body, where nobody would see it. */
    const meshes = []; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true); g.traverse((o) => { if (o.isMesh && !pc.group.getObjectById(o.id) && o !== pc.group) meshes.push(o); });
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0); let best = null;
    if (k.m.model) for (let i = 0; i <= 12; i++) { const z = SB.min.z + len * (0.22 + (0.5 * i) / 12); let top = -Infinity; for (const dx of [-0.12, 0, 0.12]) { ray.set(new THREE.Vector3(cx + dx * (SB.max.x - SB.min.x), SB.max.y + 1, z), down); const h = ray.intersectObjects(meshes, false)[0]; if (h) top = Math.max(top, h.point.y); } if (top === -Infinity) continue; const score = top + Math.abs(z - (SB.min.z + len * 0.42)) * 0.15; if (!best || score < best.score) best = { z, top, score }; }
    g.position.copy(keep[0]); g.rotation.copy(keep[1]); g.updateMatrixWorld(true);
    const seatTop = best && best.top < SB.min.y + hgt * 0.8 ? Math.max(SB.min.y + hgt * 0.2, best.top) : SB.min.y + hgt * (k.def.boat ? 0.45 : 0.32), seatZ = best && best.top < SB.min.y + hgt * 0.8 ? best.z : (SB.min.z + SB.max.z) / 2 - len * 0.06;
    g.add(pc.group); pc.group.scale.setScalar(1 / s); pc.group.rotation.set(0, 0, 0); pc.group.position.set(cx / s, (seatTop - figH * 0.26) / s, seatZ / s); seated = k; seatedPc = pc; };
  const AIMP = new THREE.Vector3(), AIMD = new THREE.Vector3();
  const aimPoint = () => { const sprint = keys.has("ShiftLeft") && P.moving > 1.05 && P.onGround && !zoom; if (P.dead || P.car || (sprint && P.swing <= 0.05 && !(P.raise > 0))) return false; return lookPoint(); };
  const lookPoint = () => { if (P.dead || P.car) return null;
    if (first) { camera.getWorldDirection(AIMD); const o = camera.position, near = Math.max(3, (P.x - o.x) * AIMD.x + (P.y + 1.3 - o.y) * AIMD.y + (P.z - o.z) * AIMD.z + 2.5); let t = near; for (; t < 60; t += 0.75) if (world.solid(o.x + AIMD.x * t, o.y + AIMD.y * t, o.z + AIMD.z * t)) break; for (const m of M) if (m.alive && m.c) { const q = (m.x - o.x) * AIMD.x + (m.y + m.c.height * 0.6 - o.y) * AIMD.y + (m.z - o.z) * AIMD.z; if (q > near - 1.5 && q < t && Math.hypot(o.x + AIMD.x * q - m.x, o.z + AIMD.z * q - m.z) < m.c.radius + 0.2) t = q; } return AIMP.copy(o).addScaledVector(AIMD, t); }
    const T = P.target; if (T && T.alive && T.c) return AIMP.set(T.x, T.y + (T.c.hover || 0) + T.c.height * 0.6, T.z); return null; };
  /* The camera does not pass through the game's own models (a sign, a roof edge, a cart): a short ray from the hero's head to where the
     camera wants to be is tested against the placed models close to that line, and the camera stops in front of the first one. */
  const CRC = new THREE.Raycaster(), CRO = new THREE.Vector3(), CRD = new THREE.Vector3(), CNEAR = [];
  const propHit = (ox, oy, oz, tx, ty, tz) => { CRO.set(ox, oy, oz); CRD.set(tx - ox, ty - oy, tz - oz); const L = CRD.length(); if (L < 0.05) return L; CRD.divideScalar(L); CNEAR.length = 0;
    for (const h of placed) { const b = h.userData.bs; if (!b || !h.visible || h.userData.cam === false) continue; const t = Math.max(0, Math.min(L, (b.center.x - ox) * CRD.x + (b.center.y - oy) * CRD.y + (b.center.z - oz) * CRD.z)), dx = ox + CRD.x * t - b.center.x, dy = oy + CRD.y * t - b.center.y, dz = oz + CRD.z * t - b.center.z; if (dx * dx + dy * dy + dz * dz < (b.radius + 0.3) * (b.radius + 0.3)) CNEAR.push(h); }
    if (!CNEAR.length) return L; CRC.set(CRO, CRD); CRC.near = 0.3; CRC.far = L; const hit = CRC.intersectObjects(CNEAR, true).find((q) => q.object.isMesh && q.object.visible && !(q.object.material && q.object.material.transparent && q.object.material.opacity < 0.5)); return hit ? hit.distance : L; };
  /* See-through: a model between the camera and the hero fades to see-through while it is in the way and comes back after. Its
     materials are swapped for dithered copies only while that lasts. */
  const SEE = new Map(), SEEWANT = new Set(), SHH = new THREE.Vector3(), SEEX = new Set(); let seeT = 0;
  const ditherOf = (m) => { const x = m.clone(), prev = m.onBeforeCompile, u = { value: 1 }; x.userData.fade = u; x.userData.baseOpacity = m.opacity != null ? m.opacity : 1; if (prev) x.onBeforeCompile = prev; x.transparent = true; x.depthWrite = false; /* a smooth glass-like fade, not a screen-door dither: no grain on screen */ x.customProgramCacheKey = () => (m.customProgramCacheKey ? m.customProgramCacheKey() : "") + "pgsee"; return x; };
  const seeThrough = (dt, from, to) => { SEEWANT.clear(); CRO.copy(from); CRD.copy(to).sub(from); const L = CRD.length();
    if (L > 0.5) { CRD.divideScalar(L); CNEAR.length = 0; for (const h of placed) { const b = h.userData.bs; if (!b || !h.visible) continue; const t = Math.max(0, Math.min(L, (b.center.x - from.x) * CRD.x + (b.center.y - from.y) * CRD.y + (b.center.z - from.z) * CRD.z)), dx = from.x + CRD.x * t - b.center.x, dy = from.y + CRD.y * t - b.center.y, dz = from.z + CRD.z * t - b.center.z; if (dx * dx + dy * dy + dz * dz < b.radius * b.radius) CNEAR.push(h); }
      if (CNEAR.length) { CRC.set(CRO, CRD); CRC.near = 0.4; CRC.far = L - 0.3; for (const q of CRC.intersectObjects(CNEAR, true)) { let o = q.object; while (o && !CNEAR.includes(o)) o = o.parent; if (o) SEEWANT.add(o); } } }
    /* Anything else between the lens and the hero (a game's own trees and rocks, a shrine, a house that is not a placed model) is found by
       a ray a few times a second and seen through the same way: the hero is never hidden in a crown of leaves or behind a wall. */
    if ((seeT -= dt) <= 0) { seeT = 0.12; SEEX.clear(); if (L > 0.5) { CRC.set(CRO, CRD); CRC.near = 0.4; CRC.far = L - 0.5;
        for (const q of CRC.intersectObjects(scene.children, true)) { const o = q.object; if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || o.userData.terrain) continue;
          let r = o, mine = false; for (let a = o; a; a = a.parent) if (a === pc.group || (a.userData && a.userData.char) || (P.car && P.car.m && a === P.car.m.group) || a === world.water) { mine = true; break; } if (mine) continue; /* the ship or car the hero rides, and the sea, are never turned to glass */
          while (r.parent && r.parent !== scene && r.parent.parent && r.parent.children.length <= 8) r = r.parent;
          if (r.userData.seeR == null) { const bb = new THREE.Box3().setFromObject(r); r.userData.seeR = bb.isEmpty() ? 0 : bb.getSize(SHH).length() / 2; }
          if (r.userData.seeR > 0.9 && r.userData.seeR < 18) SEEX.add(r); } } }
    for (const h of SEEX) SEEWANT.add(h);
    for (const h of SEEWANT) if (!SEE.has(h)) { const swaps = []; h.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material)) { swaps.push([o, o.material]); o.material = ditherOf(o.material); } }); SEE.set(h, { k: 1, swaps }); }
    for (const [h, f] of SEE) { const want = SEEWANT.has(h) ? 0.16 : 1; f.k += (want - f.k) * Math.min(1, dt * 9); for (const [o] of f.swaps) if (o.material.userData.fade) { o.material.userData.fade.value = f.k; o.material.opacity = o.material.userData.baseOpacity * f.k; } if (want === 1 && f.k > 0.985) { for (const [o, m] of f.swaps) { o.material.dispose(); o.material = m; } SEE.delete(h); } } };
  /* Inside a room the camera is inside it too, under the ceiling and within the walls, so a room reads as a room and not as a box seen from the sky. */
  const inRoomCam = () => { const R = roomAt(P.x, P.y, P.z); if (!R) return; const p = camera.position; p.x = clamp(p.x, R.cx - R.w / 2 + 0.35, R.cx + R.w / 2 - 0.35); p.z = clamp(p.z, R.cz - R.d / 2 + 0.35, R.cz + R.d / 2 - 0.35); p.y = clamp(p.y, R.y0 + 0.8, R.y0 + R.hgt - 0.3); };
  const shoulderCam = () => { if (!shoulder) return; const yw = fp.yaw + feel.y, pt = fp.pitch + feel.p, cp = Math.cos(pt), fx = -Math.sin(yw) * cp, fy = Math.sin(pt), fz = -Math.cos(yw) * cp, rx = Math.cos(yw), rz = -Math.sin(yw), ox = camera.position.x, hk = Math.max(0.8, Math.min(2.2, (pc.height || 1.8) / 1.8)), oy = camera.position.y + 0.3 + ((pc.height || 1.8) - 1.8) * 0.85, oz = camera.position.z; const d = 3.3 * hk, side = 0.75 * hk, /* a tall hero is framed the same as a normal one: the camera keeps its distance in hero heights */ cx = ox - fx * d + rx * side, cz = oz - fz * d + rz * side, floor = world.blocks ? -1e9 : world.ground(clamp(cx, 1, N - 1), clamp(cz, 1, N - 1), oy + 1) + 0.35; camera.position.set(cx, Math.max(oy - fy * d, floor), cz); inRoomCam(); SHH.set(ox, oy - 0.2, oz); seeThrough(1 / 60, SHH, camera.position); }; /* the distance is the player's alone: it never changes by itself. The lens only rises above ground it would sink into, and whatever stands between it and the hero turns see-through */
  /* Climbing, the way the best adventure games do it: walk into a wall, a ladder, a cliff or a tower and keep pushing, and the hero takes hold
     and climbs. W goes up, S goes down, A and D go along the face, Space lets go with a jump. At the top, or under an overhang such as the floor
     of a lookout, the hero pulls up and over onto the first place there is room to stand. A wall up to about head height is simply vaulted.
     A game can turn it off with player.climb: false. */
  const CLIMB = c.player.climb !== false && !world.blocks;
  const faceSolid = (ux, uz, x = P.x, y = P.y, z = P.z) => { if (x < 2 || z < 2 || x > N - 2 || z > N - 2) return false; for (const d of [0.32, 0.55]) for (const h of [0.35, 0.8, 1.25]) if (hits(x + ux * d, y + h, z + uz * d)) return true; return false; };
  const ledgeAt = (ux, uz, reach, y0 = P.y) => { for (const d of [0.4, 0.75, 1.1, 1.45]) { const x = P.x + ux * d, z = P.z + uz * d; for (let h = 0.45; h <= reach + 0.01; h += 0.15) { const g = groundMax(x, z, y0 + h); if (g > y0 + 0.3 && g <= y0 + reach && g > world.seaY - 0.3 && !hits(x, g + 0.03, z)) return { x, y: g + 0.01, z }; } } return null; };
  const mantleTo = (L, ux, uz) => { P.mantle = { x0: P.x, y0: P.y, z0: P.z, x1: L.x, y1: L.y, z1: L.z, t: 0, dur: 0.32 + Math.max(0, L.y - P.y) * 0.13, yaw: Math.atan2(ux, uz) }; P.clim = null; P.vx = P.vz = P.vy = 0; };
  const climbStep = (dt, ix, iz) => {
    if (P.mantle) { const m = P.mantle; m.t += dt; const k = Math.min(1, m.t / m.dur), up = Math.min(1, k / 0.65), fw = Math.max(0, (k - 0.4) / 0.6); P.y = m.y0 + (m.y1 - m.y0) * (1 - (1 - up) * (1 - up)) + Math.sin(Math.min(1, k) * Math.PI) * 0.12; P.x = m.x0 + (m.x1 - m.x0) * fw; P.z = m.z0 + (m.z1 - m.z0) * fw; P.vx = P.vz = P.vy = 0; P.onGround = false; P.climbT = 0.2; P.climbYaw = m.yaw; if (k >= 1) { P.mantle = null; P.y = m.y1; P.onGround = true; } return true; }
    const W = P.clim; if (!W) return false;
    if (P.car || swim || P.dead) { P.clim = null; return false; }
    const il = Math.hypot(ix, iz), f = il ? (ix * W.ux + iz * W.uz) / il : 0, px = -W.uz, pz = W.ux, sd = il ? (ix * px + iz * pz) / il : 0, sp = c.player.climbSpeed || 2.6; W.t += dt;
    P.vx = P.vz = P.vy = 0; P.onGround = false; P.climbT = 0.25; P.climbYaw = Math.atan2(W.ux, W.uz);
    if (keys.has("Space") && W.t > 0.3) { P.clim = null; P.vx = -W.ux * 4.5; P.vz = -W.uz * 4.5; P.vy = 7.5; return true; } /* let go with a leap back */
    if (f > 0.3) { const ny = P.y + sp * dt * f; if (hits(P.x, ny + 0.02, P.z)) { const L = ledgeAt(W.ux, W.uz, 3.3); if (L) mantleTo(L, W.ux, W.uz); } else P.y = ny; }
    else if (f < -0.3) { const ny = P.y - sp * dt * -f, g = groundMax(P.x, P.z, P.y + 0.1); if (ny <= g + 0.02) { P.y = g; P.clim = null; P.onGround = true; return true; } P.y = ny; }
    if (Math.abs(sd) > 0.3) { const nx = P.x + px * Math.sign(sd) * sp * 0.7 * dt, nz = P.z + pz * Math.sign(sd) * sp * 0.7 * dt; if (!hits(nx, P.y + 0.02, nz) && faceSolid(W.ux, W.uz, nx, P.y, nz)) { P.x = nx; P.z = nz; } }
    if (P.clim && !faceSolid(W.ux, W.uz)) { const L = ledgeAt(W.ux, W.uz, 2.4); if (L) mantleTo(L, W.ux, W.uz); else { P.clim = null; } } /* over the top, or the face ran out */
    return true; };
  const takeHold = (dt, ix, iz) => { /* pushing on into something too tall to step up: vault it, or take hold and climb */
    if (!CLIMB || P.car || swim || P.dead || P.clim || P.mantle || P.floatT > 0 || P.grap || !(P.onGround || P.climbT > 0)) return false;
    const il = Math.hypot(ix, iz); if (il < 0.5) return false; const ux = ix / il, uz = iz / il; if (!faceSolid(ux, uz)) return false;
    P.pushT = (P.pushT || 0) + dt; if (P.pushT < 0.12) return false; P.pushT = 0;
    const L = ledgeAt(ux, uz, 2.15); if (L) { mantleTo(L, ux, uz); return true; }
    /* only what has a top to stand on is climbed: a face that goes on up forever, or a building with no roof to stand on, is just a wall */
    let top = -1; for (let h = 0.5; h <= 40; h += 0.5) if (!faceSolid(ux, uz, P.x, P.y + h, P.z)) { top = h; break; } if (top < 0 || !ledgeAt(ux, uz, 2.4, P.y + top - 1.2)) return false;
    P.clim = { ux, uz, t: 0 }; return true; };
  const movePlayer = (dt, ix, iz, speed) => {
    if (climbStep(dt, ix, iz)) return;
    let pushed = false;
    /* a hill is felt: a steep climb takes it out of the legs (half pace at its steepest), a gentle one barely; going down is free */
    if (P.onGround && !swim && !P.car && (ix || iz) && !world.blocks) { const il = Math.hypot(ix, iz) || 1, ax0 = P.x + (ix / il) * 0.7, az0 = P.z + (iz / il) * 0.7, ga = world.H(ax0, az0), gh = world.H(P.x, P.z), grade = (ga - gh) / 0.7; if (grade > 0.3 && Math.abs(P.y - gh) < 0.25 && Math.abs(world.ground(ax0, az0, P.y + 1.1) - ga) < 0.1) speed *= clamp(1 - (grade - 0.3) * 0.55, 0.5, 1); } /* the land itself only: steps, decks and rooftops are walked as they are */
    const k = Math.min(1, dt * (P.onGround || swim || top || click ? 12 : arts.air)); P.vx = lerp(P.vx, ix * speed, k); P.vz = lerp(P.vz, iz * speed, k);
    for (let ax = 0; ax < 2; ax++) { const v = ax ? P.vz : P.vx; if (Math.abs(v) < 0.001) continue; const nx = ax ? P.x : P.x + v * dt, nz = ax ? P.z + v * dt : P.z;
      /* Deep water stops you at the shore, like a wall: nobody walks on down under the sea by holding forward. Wading in to the knees is
         fine, a dock or a bridge over the water is ground, a boat goes anywhere, and someone already in deep water can always come out. */
      if (!P.car && !world.sky && !c.world.swim && !world.blocks) { const gn = groundMax(nx, nz, P.y + 0.6), gh = groundMax(P.x, P.z, P.y + 0.6); if (gn < world.seaY - 0.55 && gn < gh - 0.001) { if (ax) P.vz = 0; else P.vx = 0; continue; } }
      if (!hits(nx, P.y, nz) || hits(P.x, P.y + 0.02, P.z)) { P.x = nx; P.z = nz; } /* already wedged inside something: let the step through so nobody stays stuck */ else { const g = groundMax(nx, nz, P.y); if (P.onGround && g > P.y && g - P.y <= stepMax && !hits(nx, g + 0.001, nz)) {
        /* A rise that keeps on going up ahead (a ladder, a cliff with holds, a stack of crates) is climbed, not walked: hand over hand at a
           climber's pace, facing it. A step, a kerb or a stair is still walked up in a stride. */
        const rise = g - P.y, ux = ax ? 0 : Math.sign(v), uz = ax ? Math.sign(v) : 0, tall = rise > 0.42 && !swim && !P.car && hits(nx + ux * 0.35, P.y + 1.7, nz + uz * 0.35);
        if (!tall) { P.x = nx; P.z = nz; P.y = g; } else { P.climbT = 0.32; P.climbYaw = Math.atan2(ux, uz); if ((P.climbE || 0) >= rise) { P.climbE -= rise; P.x = nx; P.z = nz; P.y = g; } else { if (ax) P.vz = 0; else P.vx = 0; } } } else { if (P.floatT > 0 && !swim && !P.car && Math.abs(v) > 1 && P.y < 180 && (P.wallT > 0 ? P.y < P.wallY0 + 14 : (P.wallY0 = P.y, true))) { P.wallT = 0.15; P.wallYaw = ax ? (v > 0 ? 0 : Math.PI) : (v > 0 ? Math.PI / 2 : -Math.PI / 2); } /* gravity boots: run on up the wall */ if (ax) P.vz = 0; else P.vx = 0; pushed = true; } } }
    if (pushed) { if (takeHold(dt, ix, iz)) return; } else P.pushT = 0;
    if (P.grap) { const G = P.grap, dx = G.x - P.x, dy = G.y - P.y, dz = G.z - P.z, d = Math.hypot(dx, dy, dz), st = Math.min(d, 24 * dt); G.t += dt; /* the hook pulls straight to a point above the ledge, then lets the hero drop onto it */
      if (d < 0.9 || G.t > 2.2 || P.dead) { scene.remove(G.rope); G.rope.geometry.dispose(); P.grap = null; P.vy = 2; P.vx = dx * 2; P.vz = dz * 2; }
      else { P.x += (dx / d) * st; P.y += (dy / d) * st; P.z += (dz / d) * st; P.vy = 0; P.vx = P.vz = 0; P.onGround = false; P.yaw = Math.atan2(dx, dz); const a = G.rope.geometry.attributes.position; a.setXYZ(0, P.x, P.y + 1.2, P.z); a.setXYZ(1, G.x, G.top + 0.1, G.z); a.needsUpdate = true; G.rope.geometry.computeBoundingSphere(); } }
    /* climbing: the hands reach at a climber's pace (2 m a second), and the climber faces what is climbed */
    if (P.climbT > 0) { P.climbT -= dt; P.climbE = Math.min(1.1, (P.climbE || 0) + 2.1 * dt); P.yaw = turn(P.yaw, P.climbYaw, Math.min(1, dt * 14)); } else P.climbE = 0.5;
    if (P.wallT > 0) { P.wallT -= dt; P.vy = Math.max(P.vy, 5.5); P.onGround = false; if (Math.random() < dt * 30) GLOW.emit(P.x, P.y + 0.1, P.z, 0, -0.6, 0, col("#c9a8ff"), 0.16, 0.45); } /* up the wall while the boots hold and the player keeps running into it; over the top it walks on */
    if (P.clim || P.mantle) P.vy = 0; else P.vy -= 26 * dt;
    if (P.floatT > 0) { P.floatT -= dt; if (!P.onGround) P.vy += 26 * 0.62 * dt; if (P.vy < -7) P.vy = lerp(P.vy, -7, Math.min(1, dt * 6)); if (Math.random() < dt * 24) GLOW.emit(P.x + (Math.random() - 0.5) * 0.5, P.y + 0.1, P.z + (Math.random() - 0.5) * 0.5, 0, -0.4, 0, col("#c9a8ff"), 0.18, 0.5); } /* gravity boots */
    { const W0 = wellAt(P.x, P.z); if (W0 && !P.car) { const top = W0.top(), inCol = P.y < top + 0.4;
        if (P.wellWas !== W0) W0.dir = P.y < W0.gy + 1.2 ? 1 : P.onGround || P.vy < 0 ? -1 : 1; /* stepping in from the ground it lifts; from anything higher (the island it reaches) it lets down */
        if (inCol) { if (W0.dir < 0 && P.onGround && P.y < W0.gy + 0.6) W0.dir = 0; /* down at the foot it rests: it lifts again when you step in anew */
          if (W0.dir > 0 && P.y >= top - 0.05) { W0.dir = 0; if (!W0.told) { W0.told = true; say("Step back into the light to float down."); } } else if (W0.dir > 0 && P.y < top) { P.vy = Math.max(P.vy, Math.min(7, 1.5 + (top - P.y) * 1.2)); P.onGround = false; } else if (W0.dir < 0) P.vy = Math.max(P.vy, -3.2); else if (P.vy < -3.2) P.vy = lerp(P.vy, -3.2, Math.min(1, dt * 5));
          } P.wellWas = W0; } else P.wellWas = null; }
    if (WELLS.length) updWells(dt);
    stepDungeons(dt);
    let ny = P.y + P.vy * dt; swim = false;
    const wellDown = P.wellWas && P.wellWas.dir < 0, wellUp = P.wellWas && P.wellWas.dir > 0; /* a well carries you through the island it reaches, up or down */
    if (P.vy <= 0) { const g = wellDown ? world.ground(P.x, P.z, 200) : groundMax(P.x, P.z, P.y); if (ny <= g) { ny = g; const hitV = -P.vy; P.vy = 0; if (!P.onGround && hitV > 16.5 && !P.car && !P.dead && !(arts.state && (arts.state.slam || arts.state.leap))) { /* a long fall hurts and a very long one kills: about 5 m is free, 10 m costs a third, 25 m and more is the end */ const dmg = Math.round((hitV - 16.5) * 4.6); if (dmg > 0) { P.invuln = 0; hurtPlayer(dmg + eq("defense") * 0.6, null, ""); shake = Math.max(shake, Math.min(0.6, dmg / 60)); if (P.dead) say("You fell too far."); } } P.onGround = true; } else if (P.onGround && ny - g < 0.55) { ny = g; P.vy = 0; } else P.onGround = false; }
    else if (!wellUp && hits(P.x, ny, P.z)) { P.vy = 0; ny = P.y; } else P.onGround = false;
    if (world.sky) { if (P.onGround && ny > world.seaY + 0.2 && [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].every(([a, b]) => world.H(P.x + a, P.z + b) > world.seaY)) P.safe = [P.x, P.z]; if (ny < world.seaY - 9 && !P.dead) { const s0 = P.safe || [world.spawn.x + 0.5, world.spawn.z + 3.2]; P.x = s0[0]; P.z = s0[1]; ny = world.ground(P.x, P.z, 200) + 0.05; P.vx = P.vz = P.vy = 0; P.invuln = 0; hurtPlayer(P.hp * 4 + 999, null, ""); say("You fell off the island."); } } /* in the sky there is no sea to swim in: falling off the island is a death like any other, and the body lies where they last stood */
    else if (ny < world.seaY - 0.95) { ny = world.seaY - 0.95; P.vy = 0; P.onGround = true; swim = true; }
    P.y = ny;
    /* Hard floor: whatever happened this step, the hero never ends up inside the land (only the sea lets you sink in) */
    if (!world.sky && !world.blocks && !swim && !P.car) { const fl = world.H(P.x, P.z); if (P.y < fl - 0.02) { P.y = fl; if (P.vy < 0) P.vy = 0; P.onGround = true; } }
    safetyNet(dt);
  };
  /* Safety net, for every game and every way of moving (keys all at once, clicks, spells, dashes, hooks, knock-backs): if the middle of
     the hero's body is inside the land or a building for more than an instant, the hero is put back where they last stood free, or
     failing that on the nearest open ground. Edges brushing a slope or a wall never count, only the body's core. */
  let netT = 0, netSafe = null;
  const coreIn = (x, y, z) => world.solid(x, y + 0.55, z) && world.solid(x, y + 1.15, z);
  function safetyNet(dt) {
    if (world.blocks || P.car || P.dead || P.grap || P.wellWas || P.y > 228 || !isFinite(P.x + P.y + P.z)) { if (!isFinite(P.x + P.y + P.z) && netSafe) { [P.x, P.y, P.z] = netSafe; P.vx = P.vy = P.vz = 0; } netT = 0; return; }
    if (!coreIn(P.x, P.y, P.z)) { netT = 0; if (P.onGround && !hits(P.x, P.y + 0.02, P.z)) netSafe = [P.x, P.y, P.z]; return; }
    if ((netT += dt) < 0.12) return; netT = 0;
    let to = netSafe && !coreIn(netSafe[0], netSafe[1], netSafe[2]) && Math.hypot(netSafe[0] - P.x, netSafe[2] - P.z) < 40 ? netSafe : null;
    if (!to) { const top = Math.max(P.y, world.H(P.x, P.z)) + 2; outer: for (let r = 0.6; r <= 12; r += 0.6) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r, y = world.ground(x, z, top);
        if (y > world.seaY - 0.5 && !hits(x, y + 0.02, z)) { to = [x, y, z]; break outer; } } }
    if (!to) to = [world.spawn.x + 0.5, world.ground(world.spawn.x + 0.5, world.spawn.z + 3.2, 200), world.spawn.z + 3.2];
    P.x = to[0]; P.y = to[1] + 0.02; P.z = to[2]; P.vx = P.vz = 0; P.vy = 0; P.onGround = true; P.goal = null; P.step = null;
  }
  const TOK = new Set(); /* the foes whose turn it is to fight */
  const turn = (from, to, k) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return from + d * k; };
  const SEP = [];
  /* stepping up onto a kerb, a ledge or the end of a bridge is a snap of up to a metre in one frame in the physics: the body eases up
     over a few frames instead, so it reads as a step and not as a stutter. Falling, jumping and riding are shown as they are. */
  let VY = null, VYdt = 1 / 60; /* swimming: a hero with a swim stroke lies along the surface with the back just out of the water, one without treads water with the head and shoulders out */
  const SWV = new THREE.Vector3(); let swimHip = null;
  const swimY = () => { const w = world.waveAt ? world.waveAt(P.x, P.z) : world.seaY; if (swimHip === null) { swimHip = false; pc.group.traverse((b) => { if (!swimHip && b.isBone && /hip|pelvis/i.test(b.name)) swimHip = b; }); }
    if (!swimHip) return w - 0.6; swimHip.getWorldPosition(SWV); const rel = SWV.y - pc.group.position.y; return w - 0.1 - Math.max(-0.4, Math.min(1.4, rel)); }; /* the hips ride just under the surface, whatever pose the stroke puts the body in */
  const visY = () => { if (VY == null || !P.onGround || P.car || P.y < VY - 0.02 || P.y - VY > 1.6) VY = P.y; else VY += (P.y - VY) * Math.min(1, VYdt * 16); return VY; };
  const stepMonster = (m, tx, tz, speed, dt) => { const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz); if (d < 0.05) return false; const s = Math.min(d, speed * dt), fly = m.c.hover > 0, nx = m.x + (dx / d) * s, nz = m.z + (dz / d) * s; let moved = false;
    if (world.walkable(nx, m.z, m.y, fly)) { m.x = nx; moved = true; } if (world.walkable(m.x, nz, m.y, fly)) { m.z = nz; moved = true; } m.yaw = turn(m.yaw, Math.atan2(dx, dz), Math.min(1, dt * 9)); return moved; };
  /** A foe's blow on the ground around it: hurts the players inside the ring, never the foes. */
  const slamAt = (m, r, dmg) => { const x = m.x, y = m.y, z = m.z; audio.play("explode_big", { at: m, vol: 1 }); audio.play("earth", { at: m, vol: 0.7 }); ring(x, y, z, r, "#ff6a3d", 0.5); burst(x, y + 0.2, z, "#6b5a4a", 22, 7); shine(x, y + 0.5, z, m.def.projectile, 30, r * 0.8, 0.6, 0.6, 2, 3);
    if (!P.dead && Math.hypot(P.x - x, P.z - z) < r && P.y - y < 2.2) { strike(P, dmg, m); P.vy = 6; P.onGround = false; } if (net.on) for (const o of net.list()) if (!o.dead && Math.hypot(o.x - x, o.z - z) < r) strike(o, dmg, m); };
  const strike = (T, dmg, m) => { if (T === P) hurtPlayer(dmg, m); else net.send(T.id, { t: "d", a: dmg, i: M.indexOf(m) }); };
  const updMonster = (m, dt, d) => {
    const def = m.def;
    if (net.on && !net.host) return net.follow(m, dt, d); // in a room only the host thinks for the monsters
    let T = P, dT = d; if (net.on) for (const r of net.list()) { const x = dist(m, r); if (!r.dead && (x < dT || T.dead)) { T = r; dT = x; } }
    if (!m.alive) { if (m.c) { if (m.c.dead > 0 && m.c.dead < 3) m.c.animate(dt, 0, 0, 0); else m.c.group.visible = false; } if (!def.boss && !m.once && (m.respawn -= dt) <= 0 && dT > (c.mode ? 12 : 34)) { m.alive = true; m.hp = def.hp; m.x = m.hx; m.z = m.hz; m.y = world.ground(m.x, m.z, 200); m.state = "idle"; m.fx = { freeze: 0, stun: 0, dot: null }; if (m.c) { scene.remove(m.c.group); m.c = null; } } return; }
    if (dT > 96) { if (m.c) m.c.group.visible = false; if (m.state !== "idle") { m.state = "idle"; m.hot = false; } return; }
    const cr = body(m); cr.group.visible = d < 110;
    if (m.fx.dot) { m.fx.dot.t -= dt; m.fx.dot.acc = (m.fx.dot.acc || 0) + dt; if (m.fx.dot.acc >= 1) { m.fx.dot.acc = 0; const n = Math.max(1, Math.round(m.fx.dot.dps)); m.hp -= n; floatAt(m.x, m.y + cr.height + 0.2, m.z, n, ""); burst(m.x, m.y + cr.height * 0.5, m.z, m.fx.dot.color, 3, 2); if (m.hp <= 0) return kill(m, m.by); } if (m.fx.dot && m.fx.dot.t <= 0) m.fx.dot = null; }
    m.fx.freeze = Math.max(0, m.fx.freeze - dt); m.fx.stun = Math.max(0, m.fx.stun - dt); const speed = def.speed * (m.fx.freeze > 0 ? 0.45 : 1); let moving = 0;
    if (m.state !== "return" && !T.dead && started && (m.hunt || dT < (m.hot ? def.aggro * 1.7 + 4 : def.aggro))) { if (m.state !== "chase") { m.state = "chase"; m.hot = true; if (dT < 30) audio.play(audio.voiceOf(def), { at: m, vol: 0.5, gap: 0.5, rate: def.boss ? 0.8 : 1 }); } } else if (m.state === "chase") { m.state = "return"; m.hot = false; }
    if (m.state === "chase" && !m.hunt && Math.hypot(m.x - m.hx, m.z - m.hz) > 38) { m.state = "return"; m.hot = false; }
    if (m.fx.stun > 0) { /* held in place */ }
    else if (m.state === "chase") {
      /* A foe that fights: it winds up before it strikes (a glow at its feet, a sound, the strike drawn back), so a strike can be
         seen coming and rolled out of or stepped back from. Only a few close in at once while the rest circle and wait their turn.
         Shooters keep their distance. Heavy beasts charge. A boss gets angry at half health: faster, and slams the ground. */
      m.atk -= dt; const reach = def.range, ranged = def.attack === "ranged", heavy = def.boss || (def.scale || 1) > 1.5 || /brute|golem|giant|ogre|dragon/.test(def.shape || ""), ang = Math.atan2(T.x - m.x, T.z - m.z), turnTo = (k) => (m.yaw = turn(m.yaw, ang, Math.min(1, dt * k)));
      if (def.boss && !m.rage && m.hp < def.hp * 0.5) { m.rage = true; shake = Math.max(shake, 0.25); ring(m.x, m.y, m.z, 6, "#ff3b30", 0.8); audio.play("roar", { at: m, vol: 1, rate: 0.75 }); floatAt(m.x, m.y + cr.height + 0.8, m.z, "enraged", "crit"); }
      const sp = speed * (m.rage ? 1.3 : 1), mine = !ranged && (TOK.has(m) || T !== P);
      if (m.flinch > 0) { m.flinch -= dt; }
      else if (m.wind > 0) { m.wind -= dt; turnTo(m.atkKind === "charge" ? 12 : 5); if (rand() < dt * 40) { const a = rand() * TAU, r = m.atkKind === "slam" ? 4.5 * rand() : cr.radius + 0.3; GLOW.emit(m.x + Math.cos(a) * r, m.y + 0.15, m.z + Math.sin(a) * r, 0, 1.2, 0, col(m.atkKind === "slam" ? "#ff3b30" : "#ff9a3c"), 0.3, 0.45); }
        if (m.wind <= 0) { const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
          if (m.atkKind === "charge") { m.dash = 0.6; m.dx = fx; m.dz = fz; m.dashHit = false; audio.play("swing", { at: m, vol: 0.8, rate: 0.7 }); }
          else if (m.atkKind === "slam") { m.atk = def.rate * 1.6; if (!m.played) m.swing = 1; shake = Math.max(shake, 0.3); slamAt(m, 4.5, def.damage * 1.4); }
          else if (ranged) { m.atk = def.rate * (m.rage ? 0.7 : 1); m.swing = 1; const v = new THREE.Vector3(T.x - m.x, T.y + 1.2 - (m.y + cr.height * 0.6 + cr.hover), T.z - m.z).normalize(); const gun = def.weapon && c.weapons[def.weapon].cls === "gun"; v.x += (rand() - 0.5) * (gun ? 0.09 : 0); v.z += (rand() - 0.5) * (gun ? 0.09 : 0); if (gun && cr.tip) { cr.tip.getWorldPosition(tmpV); GLOW.emit(tmpV.x, tmpV.y, tmpV.z, 0, 0, 0, col("#ffd27a"), 0.7, 0.06); } shoot("m", m.x + v.x * 0.5, m.y + cr.height * 0.6 + cr.hover, m.z + v.z * 0.5, v, gun ? 60 : 16, def.damage, gun ? col("#fff2b0") : def.projectile, { src: m, size: gun ? 0.1 : 0.26, life: 2.5, victim: T, kind: gun ? "bullet" : "magic" }); if (gun) sfx("shot", { at: m }); else audio.play("cast", { at: m, vol: 0.5 }); if (net.on) net.all({ t: "s", p: [m.x + v.x * 0.5, m.y + cr.height * 0.6 + cr.hover, m.z + v.z * 0.5, v.x, v.y, v.z].map((n) => +n.toFixed(2)), sp: 16, c: hex(def.projectile), z: 0.26 }); }
          else { m.atk = def.rate * (m.rage ? 0.7 : 1); if (!m.played) m.swing = 1; m.hitT = 0.1; m.victim = T; const lx = m.x + fx * 0.6, lz = m.z + fz * 0.6; if (world.walkable(lx, lz, m.y, cr.hover > 0)) { m.x = lx; m.z = lz; } audio.play(heavy ? "swing_blade" : "swing", { at: m, vol: 0.6, rate: heavy ? 0.75 : 1.05 }); } } }
      else if (m.dash > 0) { m.dash -= dt; const nx = m.x + m.dx * 15 * dt, nz = m.z + m.dz * 15 * dt; if (world.walkable(nx, nz, m.y, cr.hover > 0)) { m.x = nx; m.z = nz; moving = 1.3; } else m.dash = 0; if (rand() < 0.6) DUST.emit(m.x, m.y + 0.1, m.z, -m.dx * 2, 0.8, -m.dz * 2, col("#b8ad9c"), 0.45, 0.5, 0, 2);
        if (!m.dashHit && Math.hypot(T.x - m.x, T.z - m.z) < cr.radius + 0.9) { m.dashHit = true; strike(T, def.damage * 1.3, m); if (T === P) { P.vy = 5; P.onGround = false; } } if (m.dash <= 0) m.atk = def.rate * 1.4; }
      else {
        if (ranged) { if (dT < reach * 0.45) { const bx = m.x - Math.sin(ang) * 3, bz = m.z - Math.cos(ang) * 3; if (stepMonster(m, bx, bz, sp * 0.8, dt)) moving = 1; turnTo(10); } else if (dT > reach * 0.85) { if (stepMonster(m, T.x, T.z, sp, dt)) moving = 1; } else { const s = m.side || (m.side = rand() < 0.5 ? 1 : -1), a = ang + Math.PI + s * 0.5; if (stepMonster(m, T.x + Math.sin(a) * dT, T.z + Math.cos(a) * dT, sp * 0.4, dt)) moving = 0.5; turnTo(10); } }
        else { const want = mine ? reach * 0.85 : reach + 2.4 + (m.ring || (m.ring = rand() * 1.5)); if (dT > want + 0.4) { if (stepMonster(m, T.x, T.z, sp, dt)) moving = 1; }
          else if (!mine || m.atk > 0) { const s = m.side || (m.side = rand() < 0.5 ? 1 : -1), a = ang + Math.PI + s * 0.6; if (rand() < dt * 0.3) m.side = -s; if (stepMonster(m, T.x + Math.sin(a) * want, T.z + Math.cos(a) * want, sp * 0.45, dt)) moving = 0.5; turnTo(8); } else turnTo(10); }
        const charger = !ranged && (heavy || /quadruped|wolf|bear/.test(def.shape || "")) && !def.boss;
        let kind = "";
        if (charger && dT > 6 && dT < 15 && m.atk <= 0 && rand() < dt * 0.8) kind = "charge";
        else if (dT <= reach + 0.25 && m.atk <= 0 && (ranged || mine)) kind = m.rage && rand() < 0.35 ? "slam" : "hit";
        else if (def.boss && m.rage && dT < 4 && m.atk <= 0) kind = "slam";
        if (kind) { m.atkKind = kind; m.wind = m.windMax = ranged ? 0.4 : kind === "slam" ? 1.0 : kind === "charge" ? 0.55 : heavy ? 0.7 : 0.45; m.played = false;
          if (!ranged && kind !== "charge" && cr.act) { m.played = cr.act("attack", 0.55 / (m.windMax + 0.15)); }
          if (kind === "slam") { rune(m.x, m.y, m.z, 4.5, "#ff3b30", m.windMax + 0.2); audio.play("roar", { at: m, vol: 0.8, rate: 0.9 }); } else if (rand() < 0.5 || heavy) audio.play(audio.voiceOf(def), { at: m, vol: 0.45, gap: 0.3, rate: heavy ? 0.85 : 1.05 }); } }
      if (m.hitT > 0 && (m.hitT -= dt) <= 0) { const V = m.victim || T, dx = V.x - m.x, dz = V.z - m.z, l = Math.hypot(dx, dz) || 1, front = (dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw)) / l; if (l <= def.range * 1.3 + 0.4 && front > 0.2) strike(V, def.damage * (heavy ? 1.2 : 1), m); else if (V === P) floatAt(P.x, P.y + 2.2, P.z, "dodged", "good"); }
    } else if (m.state === "return") { m.hp = Math.min(def.hp, m.hp + def.hp * dt * 0.25); if (!stepMonster(m, m.hx, m.hz, speed * 1.3, dt) || Math.hypot(m.x - m.hx, m.z - m.hz) < 1) m.state = "idle"; moving = 1; }
    else if (def.speed > 0) { if ((m.wt -= dt) <= 0) { m.wt = 3 + rand() * 5; const a = rand() * TAU, r = rand() * 6; m.tx = m.hx + Math.cos(a) * r; m.tz = m.hz + Math.sin(a) * r; } if (Math.hypot(m.tx - m.x, m.tz - m.z) > 0.4 && stepMonster(m, m.tx, m.tz, speed * 0.4, dt)) moving = 0.5; else m.tx = m.x, m.tz = m.z; }
    m.y = lerp(m.y, world.ground(m.x, m.z, m.y), Math.min(1, dt * 14)); m.swing = Math.max(0, m.swing - dt * 2.6); m.moving = moving;
    cr.group.position.set(m.x, m.y + cr.hover, m.z); cr.group.rotation.y = m.yaw; if (d < 60) { const fight = m.state === "chase" && !T.dead && dT < 40; cr.aimAt = fight ? (m.aimV || (m.aimV = new THREE.Vector3())).set(T.x, T.y + 1.25, T.z) : cr.weaponKind === "gun" ? false : null; cr.lookAt = fight ? cr.aimAt : null; cr.animate(dt, moving, m.swing, 0); } /* the legs are paced by how far the body really goes (groundSpeed in the characters), so nothing slides */
  };

  /* ----- labels and hud ----- */
  const v3 = new THREE.Vector3();
  const place2d = (e, x, y, z) => { v3.set(x, y, z).project(camera); if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) { e.style.display = "none"; return; } e.style.display = ""; e.style.left = (v3.x * 0.5 + 0.5) * el.clientWidth + "px"; e.style.top = (-v3.y * 0.5 + 0.5) * el.clientHeight + "px"; };
  const npcMark = (n) => (n.def.quests.some((id) => Q[id] && Q[id].s === "ready") ? "<b>?</b> " : n.def.quests.some((id) => !Q[id] && !locked(id)) ? "<b>!</b> " : "");
  const updLabels = () => {
    for (const m of M) { const d = m.alive && m.c ? dist(m, P) : 99, show = started && d < 30 && (m.hot || m === P.target || d < 13 || m.def.boss);
      if (!show) { if (m.label) m.label.style.display = "none"; continue; }
      if (!m.label) { m.label = h("div", "pg-label" + (m.def.boss ? " boss" : ""), m.def.aggro > 0 || m.hot ? `${esc(m.def.name)} <small>${m.def.level}</small><div class="pg-bar pg-hp"><i></i></div>` : `<span style="opacity:.8">${esc(m.def.name)}</span>`); /* a peaceful animal wears its name, not a level and a health bar */ labels.appendChild(m.label); }
      { const bar = m.label.querySelector("i"); if (bar) bar.style.transform = `scaleX(${clamp(m.hp / m.def.hp, 0, 1)})`; } place2d(m.label, m.x, m.y + m.c.height + m.c.hover + 0.35, m.z); }
    if (net.on) net.labels();
    for (const n of NPCS) { if (!started || dist(n, P) > 26) { if (n.label) n.label.style.display = "none"; continue; } if (!n.label) { n.label = h("div", "pg-label npc"); labels.appendChild(n.label); n.mark = null; } const mk = npcMark(n); if (n.mark !== mk) { n.mark = mk; n.label.innerHTML = mk + esc(n.def.name); } place2d(n.label, n.x, n.y + 2.15, n.z); }
  };
  let slow = 0;
  const updHud = (dt) => {
    hpI.style.transform = `scaleX(${clamp(P.hp / maxHp(), 0, 1)})`; mpI.style.transform = `scaleX(${clamp(P.mp / Math.max(1, maxMp()), 0, 1)})`; xpI.style.transform = `scaleX(${clamp(P.xp / xpNext(), 0, 1)})`;
    for (const s of slotEls) { const cd = s.s.type === "attack" ? (P.reload > 0 ? P.reload / wOf().reload : P.atk * wOf().speed) : s.s.type === "skill" ? (P.cd[s.s.id] || 0) / c.skills[s.s.id].cooldown : s.s.type === "item" ? (P.cd["i:" + s.s.id] || 0) / 1.5 : 0; s.cd.style.transform = `scaleY(${clamp(cd, 0, 1)})`; }
    if ((slow -= dt) > 0) return; slow = 0.12;
    if (dirty) { dirty = false; renderHot(); bName.textContent = `${c.player.name}${chain.title ? " · " + chain.title : ""} · level ${P.level}`; for (const n of NPCS) n.mark = null; if (panelKind === "bag") panel.innerHTML = bagHtml();
      questEl.innerHTML = Object.keys(Q).filter((k) => Q[k].s !== "done").slice(0, 4).map((k) => { const q = c.quests[k], st = Q[k]; return `<div><b>${esc(q.title)}</b>${st.s === "ready" ? `Return to ${esc((giverOf(k) || { def: { name: "" } }).def.name)}` : q.kill ? `${esc(c.monsters[q.kill.monster].name)}: ${st.n}/${q.kill.count}` : q.collect ? `${esc(c.items[q.collect.item].name)}: ${P.inv[q.collect.item] || 0}/${q.collect.count}` : `Find ${esc(world.landmarks.find((l) => l.id === q.reach).name)}`}</div>`; }).join("") || (c.goal.text && !won ? `<div><b>Goal</b>${esc(c.goal.text)}</div>` : ""); }
    for (const s of slotEls) s.n.textContent = s.s.type === "attack" ? (wOf().cls === "gun" ? (P.reload > 0 ? "..." : P.ammo[wOf().id] === undefined ? wOf().mag : P.ammo[wOf().id]) : "") : s.s.type === "item" ? P.inv[s.s.id] || 0 : s.s.type === "build" ? Object.values(P.blocks).reduce((a, b) => a + b, 0) || "" : "";
    hpT.textContent = `${Math.ceil(P.hp)} / ${maxHp()}`; mpT.textContent = `${Math.floor(P.mp)} / ${maxMp()}`; bGold.textContent = c.mode ? `${P.frags} / ${c.mode.target}` : `${P.gold} gold`;
    if (c.mode && over.hidden) { // a round ends when somebody reaches the target
      if (net.on) for (const r of net.list()) if (r.round > P.round) { P.round = r.round; P.frags = 0; say("A new round begins.", true); }
      const lead = P.frags >= c.mode.target ? "You win" : net.on ? (net.list().find((r) => r.round === P.round && r.frags >= c.mode.target) || { name: "" }).name : "";
      if (lead) showOver(lead === "You win" ? "You win the round" : `${lead} wins the round`, `First to ${c.mode.target}.`, "Next round", () => { if (P.frags >= c.mode.target || net.list().some((r) => r.round === P.round && r.frags >= c.mode.target)) P.round++; P.frags = 0; P.dead = true; respawn(); emit("round", P.round); }); }
    const t = P.target && P.target.alive ? P.target : null; targetEl.hidden = !t; if (t) { const k = t.def.name + t.def.level; if (targetEl.dataset.k !== k) { targetEl.dataset.k = k; targetEl.innerHTML = `${esc(t.def.name)} <small>level ${t.def.level}${t.def.boss ? " · boss" : ""}</small><div class="pg-bar pg-hp"><i></i></div>`; } targetEl.querySelector("i").style.transform = `scaleX(${clamp(t.hp / t.def.hp, 0, 1)})`; }
    const rm = ROOMS.find((R) => P.y > R.y0 - 1 && Math.abs(P.x - R.cx) < R.w / 2 + 1 && Math.abs(P.z - R.cz) < R.d / 2 + 3), lm = rm ? null : world.landmarks.find((l) => Math.hypot(l.x - P.x, l.z - P.z) < l.r), zn = rm ? rm.r.name : lm ? lm.name : world.biomeAt(P.x, P.z).name;
    if (zn !== zoneName) { zoneName = zn; zoneEl.innerHTML = esc(zn) + (lm ? `<small>${esc(world.biomeAt(P.x, P.z).name)}</small>` : ""); zoneEl.style.opacity = "1"; clearTimeout(zoneEl.t); zoneEl.t = setTimeout(() => (zoneEl.style.opacity = "0"), 2600); emit("zone", zn); }
    if (lm) for (const k of Object.keys(Q)) if (Q[k].s === "active" && c.quests[k].reach === lm.id) { Q[k].n = 1; checkQuest(k); }
    const S = 132, span = 72, sc = S / span; mctx.fillStyle = hex(c.world.water); mctx.fillRect(0, 0, S, S); mctx.imageSmoothingEnabled = false; mctx.drawImage(world.mapCanvas, P.x - span / 2, P.z - span / 2, span, span, 0, 0, S, S);
    const dot = (x, z, color, r) => { const px = (x - P.x) * sc + S / 2, pz = (z - P.z) * sc + S / 2; if (px < 0 || pz < 0 || px > S || pz > S) return; mctx.fillStyle = color; mctx.fillRect(px - r, pz - r, r * 2, r * 2); };
    for (const l of world.landmarks) dot(l.x, l.z, "#ffffff", 3); for (const m of M) if (m.alive && Math.abs(m.x - P.x) < 36 && Math.abs(m.z - P.z) < 36) dot(m.x, m.z, m.def.boss ? "#ff3df2" : "#ff4b4b", m.def.boss ? 3 : 1.5); for (const n of NPCS) dot(n.x, n.z, "#ffd45a", 2.5); if (net.on) { for (const r of net.list()) dot(r.x, r.z, "#5ab4ff", 2.5); net.hud(); }
    const a = first ? fp.yaw + Math.PI : P.yaw; mctx.save(); mctx.translate(S / 2, S / 2); mctx.rotate(-a + Math.PI); mctx.fillStyle = "#fff"; mctx.strokeStyle = "#000"; mctx.beginPath(); mctx.moveTo(0, -7); mctx.lineTo(5, 6); mctx.lineTo(-5, 6); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore();
  };

  /* ----- saving ----- */
  let saveT = 0;
  function save() { if (!started || window.__pgFresh) return; try { localStorage.setItem(SAVE, JSON.stringify({ v: 1, p: { x: P.x, y: P.y, z: P.z, hp: P.hp, mp: P.mp, level: P.level, xp: P.xp, gold: P.gold, inv: P.inv, weapon: P.weapon, armor: P.armor, trinket: P.trinket, blocks: P.blocks, kills: P.kills, granted: P.granted, taken: P.taken }, q: Q, e: [...edits], won })); } catch (e) {} portals.sagaOut(); }
  const load = () => { try { const s = JSON.parse(localStorage.getItem(SAVE) || "null"); if (!s || s.v !== 1 || !s.p) return false; const p = s.p;
    for (const k of ["x", "y", "z", "hp", "mp", "level", "xp", "gold", "kills"]) if (Number.isFinite(p[k])) P[k] = p[k]; P.inv = {}; for (const k of Object.keys(p.inv || {})) if ((c.items[k] || c.weapons[k]) && p.inv[k] > 0) P.inv[k] = p.inv[k] | 0;
    if (c.weapons[p.weapon]) P.weapon = p.weapon; P.inv[P.weapon] = P.inv[P.weapon] || 1; P.armor = c.items[p.armor] ? p.armor : ""; P.trinket = c.items[p.trinket] ? p.trinket : ""; P.granted = p.granted && typeof p.granted === "object" ? p.granted : {}; P.taken = p.taken && typeof p.taken === "object" ? p.taken : {}; P.blocks = {}; for (const k of Object.keys(p.blocks || {})) if (world.palette[+k]) P.blocks[k] = p.blocks[k] | 0;
    for (const k of Object.keys(s.q || {})) if (c.quests[k] && s.q[k] && ["active", "ready", "done"].includes(s.q[k].s)) Q[k] = { s: s.q[k].s, n: s.q[k].n | 0 };
    if (world.blocks && Array.isArray(s.e)) for (const [k, id] of s.e) { const [x, y, z] = String(k).split(",").map(Number); if (world.palette[id] || id === 0) { world.setB(x, y, z, id); edits.set(k, id); } }
    won = !!s.won; P.level = clamp(P.level | 0, 1, 999); P.hp = clamp(P.hp, 1, maxHp()); if (world.solid(P.x, P.y + 1, P.z) || !(P.x > 1 && P.z > 1 && P.x < N - 1 && P.z < N - 1)) { P.x = world.spawn.x + 0.5; P.z = world.spawn.z + 3.2; P.y = world.ground(P.x, P.z, 200); }
    pc.setWeapon(wOf()); setViewModel(); return true; } catch (e) { return false; } };

  /* ----- frame ----- */
  /* Resolution follows the device: when frames take too long the picture is drawn with fewer pixels (down to one per screen point),
     and climbs back while there is time to spare, so a laptop on a big screen keeps a steady frame rate instead of stuttering. */
  const PRMAX = Math.min(window.devicePixelRatio || 1, low ? 1.25 : 1.75), PRMIN = Math.min(0.75, PRMAX); /* a slow machine draws a little softer rather than stutter */ let prNow = PRMAX, ftAvg = 16, prT = 0;
  const adapt = (real) => { ftAvg += (Math.min(real, 0.1) * 1000 - ftAvg) * 0.05; if ((prT += real) < 1.5) return; prT = 0; const next = ftAvg > 21 ? Math.max(PRMIN, prNow - 0.25) : ftAvg < 13 ? Math.min(PRMAX, prNow + 0.125) : prNow; if (Math.abs(next - prNow) > 0.01) { prNow = next; renderer.setPixelRatio(prNow); resize(); } };
  const resize = () => { const w = el.clientWidth || 800, hh = el.clientHeight || 600; renderer.setSize(w, hh, false); if (post) post.setSize(w, hh); if (!top) { camera.aspect = w / hh; camera.updateProjectionMatrix(); } };
  resize(); if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(el); else window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => { paused = document.hidden; if (paused) save(); });
  const camT = new THREE.Vector3(P.x, P.y + 1.5, P.z); let stepD = 0, footSink = 0, airT = 0, cullT = 0, last = performance.now(), idleT = 0, frames = 0, camD = cam.dist, camYaw = 0, fxT = 0, camLift = 0;
  const update = (dt) => { VYdt = dt;
    // input to movement
    let ix = 0, iz = 0, speed = c.player.speed, inF = 0, inR = 0; const free = !P.dead && !panelKind && over.hidden;
    if (free) {
      const f = inF = (keys.has("KeyW") || (keys.has("ArrowUp") && !click) ? 1 : 0) - (keys.has("KeyS") || (keys.has("ArrowDown") && !click) ? 1 : 0) - stick.y, r = inR = (keys.has("KeyD") || (keys.has("ArrowRight") && !click) ? 1 : 0) - (keys.has("KeyA") || (keys.has("ArrowLeft") && !click) ? 1 : 0) + stick.x;
      if (click) { if (keys.has("ArrowLeft")) cam.yaw += dt * 1.8; if (keys.has("ArrowRight")) cam.yaw -= dt * 1.8; }
      if (top) { ix = r; iz = -f; } else { const y = first ? fp.yaw : cam.yaw; ix = -Math.sin(y) * f + Math.cos(y) * r; iz = -Math.cos(y) * f - Math.sin(y) * r; }
      { const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; } } /* two keys at once is a diagonal at the same pace, never 41% faster than the legs can carry */
      if (ix || iz) { P.goal = null; if (top && stick.id < 0 && !P.step) P.step = { x: Math.floor(P.x) + 0.5 + Math.sign(Math.round(ix)), z: Math.floor(P.z) + 0.5 + Math.sign(Math.round(iz)), t: 0 }; }
      if (P.step) { const dx = P.step.x - P.x, dz = P.step.z - P.z, d = Math.hypot(dx, dz); P.step.t += dt; if (d < 0.1 || P.step.t > 0.5) { P.step = null; ix = iz = 0; } else { ix = dx / d; iz = dz / d; } }
      else if (P.goal) { const g = P.goal, tx = g.m ? g.m.x : g.x, tz = g.m ? g.m.z : g.z, d = Math.hypot(tx - P.x, tz - P.z), stop = g.m ? (wOf().cls === "melee" ? wOf().range * 0.8 + g.m.c.radius : wOf().range * 0.8) : g.npc ? 2.4 : 0.3;
        if (g.m && !g.m.alive) P.goal = null; else if (d <= stop) { if (g.npc) talk(g.npc); if (!g.m) P.goal = null; } else { ix = (tx - P.x) / d; iz = (tz - P.z) / d; g.stuck = (g.stuck || 0) + (Math.hypot(P.vx, P.vz) < 0.4 ? dt : -g.stuck); if (g.stuck > 1.2) P.goal = null; } }
      const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
      arts.jump(keys.has("Space") || jumpHeld);
      if (keys.has("ShiftLeft") && (first || third)) speed *= 1.35;
    }
    if (P.slow > 0) { P.slow -= dt; speed *= 0.55; } if (swim) speed *= 0.6;
    if (feel.slide) { ix = feel.slide.dx; iz = feel.slide.dz; speed = c.player.speed * (0.8 + feel.slide.t * 1.5); } else if (feel.crouch > 0.5) speed *= 0.55;
    if (P.dash > 0) { P.dash -= dt; const a = facing(); ix = Math.sin(a); iz = Math.cos(a); speed = 26; }
    { const q = arts.steer(dt, ix, iz, speed); ix = q[0]; iz = q[1]; speed = q[2]; }
    if (P.car) { // driving: the player goes where the car goes
      const car = P.car; street.drive(car, dt, inF, inR, keys.has("Space") || jumpHeld);
      if (P.car) { P.x = car.x; P.z = car.z; P.y = car.y; P.vx = P.vz = P.vy = 0; P.moving = 0; P.yaw = car.yaw; P.onGround = true; }
    } else { movePlayer(dt, ix, iz, speed); P.moving = clamp(Math.hypot(P.vx, P.vz) / c.player.speed, 0, 1.3); }
    street.tick(dt);
    if (P.reload > 0 && (P.reload -= dt) <= 0) { P.reload = 0; P.ammo[wOf().id] = wOf().mag; dirty = true; }
    for (let i = tracers.length - 1; i >= 0; i--) if ((tracers[i].t -= dt) <= 0) { scene.remove(tracers[i].l); tracers[i].l.geometry.dispose(); tracers.splice(i, 1); }
    // timers
    P.atk = Math.max(0, P.atk - dt); P.swing = Math.max(0, P.swing - dt * 3); P.cast = Math.max(0, P.cast - dt * 2.2); P.invuln = Math.max(0, P.invuln - dt); P.shield = Math.max(0, P.shield - dt);
    for (const k of Object.keys(P.cd)) if ((P.cd[k] -= dt) <= 0) delete P.cd[k];
    if (!P.dead) { P.mp = Math.min(maxMp(), P.mp + dt * (1.2 + P.level * 0.15)); if (!M.some((m) => m.hot)) P.hp = Math.min(maxHp(), P.hp + dt * maxHp() * 0.015); }
    if (P.dot && !P.dead) { P.dot.t -= dt; P.dot.acc = (P.dot.acc || 0) + dt; if (P.dot.acc >= 1) { P.dot.acc = 0; P.hp -= P.dot.dps; floatAt(P.x, P.y + 2, P.z, "-" + Math.round(P.dot.dps), "me"); if (P.hp <= 0) { P.hp = 1; } } if (P.dot.t <= 0) P.dot = null; }
    if (P.pending && (P.pending.t -= dt) <= 0) { const p = P.pending; P.pending = null; if (p.color) ring(P.x + Math.sin(facing()) * 1.2, P.y + 0.6, P.z + Math.cos(facing()) * 1.2, 1.6, p.color, 0.25); melee(p.dmg, p.range, p.effect, p.cleave); { const fa = facing(); breakAt(P.x + Math.sin(fa) * (0.6 + p.range * 0.5), P.y + 0.8, P.z + Math.cos(fa) * (0.6 + p.range * 0.5), p.dmg, 0.5 + p.range * 0.4, [Math.sin(fa) * 4, Math.cos(fa) * 4]); } }
    // fighting
    const t = P.target; if (t && (!t.alive || dist(t, P) > 46)) P.target = null;
    if (free && !first && wOf().cls !== "gun" && P.target && P.target.alive) { const m = P.target, d = dist(m, P); if (d <= wOf().range + body(m).radius) { P.yaw = turn(P.yaw, Math.atan2(m.x - P.x, m.z - P.z), Math.min(1, dt * 12)); if (m.hot || (P.goal && P.goal.m === m)) attack(); } }
    if (free && first && atkHeld && !P.car) { const w = wOf(), foe = M.some((m) => m.alive && Math.abs(m.x - P.x) < 40 && inArc(m, w.cls === "melee" ? w.range : 40, 0.94)), b = world.blocks ? castBlock(5) : null;
      if (foe || !b) { attack(); mineT = 0; } else { const k = b.x + "," + b.y + "," + b.z; if (k !== mineKey) { mineKey = k; mineT = 0; } mineT += dt; if (P.swing <= 0) { P.swing = 1; sfx("dig"); }
        if (mineT > 0.38 && b.y > 0) { const id = world.getB(b.x, b.y, b.z); burst(b.x + 0.5, b.y + 0.5, b.z + 0.5, world.palette[id], 9, 3.5); editBlock(b.x, b.y, b.z, 0); P.blocks[id] = (P.blocks[id] || 0) + 1; P.lastBlock = id; mineT = 0; dirty = true; emit("mine", b); } } } else mineT = 0;
    if (first && world.blocks) { const b = castBlock(5); hi.visible = !!b; if (b) hi.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5); }
    // player model
    pc.group.visible = !first || shoulder || !!P.car; seatDriver(); /* the driver is seen in the seat, hands on the wheel */
    /* Feet on the ground: the body stands on the highest point under its footprint so it never sinks into a hill, but on a slope that
       point is uphill of the feet. Where the ground under the footprint is one even slope the figure is drawn down onto the middle of it;
       at the edge of a step it stays on the step. */
    { let want = 0; if (P.onGround && !swim && !P.car && !world.blocks) { const c0 = world.ground(P.x, P.z, P.y + 0.3), drop = P.y - c0; if (drop > 0.02 && drop < 0.75) { const ax = (world.ground(P.x + PW, P.z, P.y + 0.3) + world.ground(P.x - PW, P.z, P.y + 0.3)) / 2, az = (world.ground(P.x, P.z + PW, P.y + 0.3) + world.ground(P.x, P.z - PW, P.y + 0.3)) / 2; if (Math.abs(ax - c0) < 0.12 && Math.abs(az - c0) < 0.12) want = drop; else if (drop > 0.3) slideOff(dt); } else if (drop >= 0.75) slideOff(dt); } footSink += (want - footSink) * Math.min(1, dt * 18); }
    /* a short drop off a kerb or a bump is a step down, not a jump: the air pose waits until the fall is real */
    airT = P.onGround || swim || P.car ? 0 : airT + dt; const airborne = !P.onGround && !swim && !P.car && (P.vy > 0.5 || airT > 0.22 || P.y - world.ground(P.x, P.z, P.y + 0.05) > 0.9);
    /* Draw distance for the game's own models: a small prop is not drawn far away where it would be a few pixels, a house further, a
       landmark always; and only what is near casts a shadow. Checked a few times a second; rooms high above keep their own switch. */
    if ((cullT -= dt) <= 0) { cullT = 0.3; const cx0 = camera.position.x, cz0 = camera.position.z; for (const h of placed) { const b = h.userData.bs; if (!b || b.center.y > 200) continue; const r = b.radius, d = Math.hypot(b.center.x - cx0, b.center.z - cz0) - r, far = r < 1.2 ? 60 : r < 4 ? 120 : r < 12 ? 220 : 1e9, show = d < far; if (h.visible !== show) h.visible = show; const sh = show && r > 0.7 && d < (r > 6 ? 90 : 45); if (h.userData.sh !== sh) { h.userData.sh = sh; h.traverse((o) => { if (o.isMesh) o.castShadow = sh; }); } } }
    chance.tick(); portals.tick(dt); festive.tick(dt); contact.tick(dt); farm.tick(dt, performance.now()); waves.tick(dt); race.tick(dt); zone.tick(dt); capture.tick(dt);
    pc.aimAt = pc.weaponKind === "gun" && (!first || shoulder) ? aimPoint() : null; pc.lookAt = !first || shoulder ? (pc.aimAt || lookPoint()) : null;
    if (P.raise > 0) { P.raise -= dt; if (pc.aimReady >= 0.7) { P.raise = 0; attack(); } } /* a shot asked for mid-sprint waits the blink it takes to bring the gun up */
    if (P.car) { /* seated in the vehicle: placed by seatDriver */ }
    else if (shoulder) { P.yaw = fp.yaw + Math.PI; pc.group.position.set(P.x, (swim ? swimY() : visY() - footSink), P.z); if (!swim && !P.car && !world.blocks) pc.group.position.y = Math.max(pc.group.position.y, world.ground(P.x, P.z, P.y + 0.3) - 0.08); pc.group.rotation.y = P.yaw; }
    if (!first && !P.car) { if (P.moving > 0.15 && !(P.climbT > 0) && !(P.target && P.target.alive && P.atk > 0)) P.yaw = turn(P.yaw, Math.atan2(P.vx, P.vz), Math.min(1, dt * 12)); pc.group.position.set(P.x, (swim ? swimY() : visY() - footSink), P.z); if (!swim && !P.car && !world.blocks) pc.group.position.y = Math.max(pc.group.position.y, world.ground(P.x, P.z, P.y + 0.3) - 0.08); pc.group.rotation.y = P.yaw; }
    const climbing = P.climbT > 0 && !P.car && !swim; pc.animate(dt, P.car ? 0 : P.moving, P.car ? 0 : P.swing, P.car ? 0 : P.cast, { air: airborne && !P.car && !climbing, swim: swim && !P.car, drive: !!P.car, climb: climbing, speed: P.car || climbing ? 0 : Math.hypot(P.vx, P.vz) }); arts.update(dt); audio.update(dt);
    /* footsteps: soft on grass and sand, hard on paving, stone and anything built, wood indoors */
    if (P.onGround && !swim && !P.car && !P.dead && P.moving > 0.2) { stepD += Math.hypot(P.vx, P.vz) * dt; if (stepD > (P.moving > 1.05 ? 1.75 : 1.3)) { stepD = 0; const inRoom = ROOMS.some((R) => P.y > R.y0 - 1 && Math.abs(P.x - R.cx) < R.w / 2 + 1), hard = world.blocks || world.isLane(P.x, P.z) || world.isRoad(P.x, P.z) || P.y - world.H(P.x, P.z) > 0.25; audio.play(inRoom ? "step_wood" : hard ? "step_hard" : "step_soft", { vol: (first && !shoulder ? 0.3 : 0.42) * (P.moving > 1.05 ? 1.2 : 1), jitter: 0.14 }); } } else stepD = 0;
    fxT += dt; const wpn = wOf();
    if (pc.tip && !first && P.swing > 0 && wpn.cls === "melee" && 1 - P.swing > 0.18 && 1 - P.swing < 0.55) { pc.tip.getWorldPosition(tmpV); GLOW.emit(tmpV.x, tmpV.y, tmpV.z, 0, 0, 0, lite(wpn.color, 0.5), 0.28, 0.2); }
    if (P.cast > 0.2 && !first && pc.parts.handR) { pc.parts.handR.getWorldPosition(tmpV); GLOW.emit(tmpV.x, tmpV.y, tmpV.z, (rand() - 0.5), 0.8, (rand() - 0.5), lite(c.theme.accent, 0.3), 0.3, 0.4, -0.5, 1); }
    if (P.dash > 0) shine(P.x, P.y + 1, P.z, c.theme.accent, 3, 0.4, 0.6, 0.35);
    if (P.moving > 0.7 && P.onGround && !swim && !P.car && !first && fxT > 0.26) { fxT = 0; DUST.emit(P.x + (rand() - 0.5) * 0.4, P.y + 0.05, P.z + (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.6, 0.5, (rand() - 0.5) * 0.6, world.blocks ? col("#9a8a74") : world.biomeAt(P.x, P.z).ground.clone().lerp(WHITE, 0.3), 0.32, 0.55, 0, 2); } feel.update(dt);
    bubble.visible = P.shield > 0 && !first; if (bubble.visible) { bubble.position.set(P.x, P.y + 1, P.z); bubble.material.uniforms.t.value += dt; }
    tRing.visible = !!(P.target && P.target.alive); if (tRing.visible) { const m = P.target, r = body(m).radius + 0.35; tRing.position.set(m.x, m.y + 0.12, m.z); tRing.scale.setScalar(r); }
    // world
    TOK.clear(); { const close = []; for (const m of M) if (m.alive && m.state === "chase" && m.def.attack !== "ranged" && Math.abs(m.x - P.x) < 30 && Math.abs(m.z - P.z) < 30) close.push(m); close.sort((a, b) => (b.def.boss ? 1 : 0) - (a.def.boss ? 1 : 0) || dist(a, P) - dist(b, P)); for (const m of close.slice(0, 2)) TOK.add(m); } /* only two close in on the player at once */
    for (const m of M) updMonster(m, dt, dist(m, P));
    { /* foes keep their own room: two bodies never stand in one another, and a big one (a boss) is walked round, never stood inside */
      const act = SEP; act.length = 0; for (const m of M) if (m.alive && m.c && !m.c.dead && Math.abs(m.x - P.x) < 70 && Math.abs(m.z - P.z) < 70) act.push(m);
      for (let i = 0; i < act.length; i++) { const a = act[i]; for (let j = i + 1; j < act.length; j++) { const b = act[j], dx = b.x - a.x, dz = b.z - a.z, want = ((a.c.body || a.c.radius) + (b.c.body || b.c.radius)) * 0.8; if (Math.abs(dx) > want || Math.abs(dz) > want || (a.c.hover > 0) !== (b.c.hover > 0)) continue; const d = Math.hypot(dx, dz); if (d >= want) continue;
        const ux = d > 0.01 ? dx / d : Math.cos(i * 2.4), uz = d > 0.01 ? dz / d : Math.sin(i * 2.4), push = Math.min(want - d, Math.max(0.6, want) * dt * 6), wa = a.def.boss && !b.def.boss ? 0.05 : b.def.boss && !a.def.boss ? 0.95 : 0.5;
        const go = (m, k) => { const nx = m.x + ux * k, nz = m.z + uz * k, fly = m.c.hover > 0; if (world.walkable(nx, m.z, m.y, fly)) m.x = nx; if (world.walkable(m.x, nz, m.y, fly)) m.z = nz; };
        go(a, -push * wa); go(b, push * (1 - wa)); } } }
    for (const n of NPCS) { const d = dist(n, P); if (d < 40) { if (d < 7) n.yaw = turn(n.yaw, Math.atan2(P.x - n.x, P.z - n.z), Math.min(1, dt * 4)); n.c.group.rotation.y = n.yaw; n.c.lookAt = d < 6 && !P.dead ? (n.lookV || (n.lookV = new THREE.Vector3())).set(P.x, P.y + 1.55, P.z) : null; n.c.animate(dt, 0, 0, 0); } }
    breakTick(dt);
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; let end = (s.life -= dt) <= 0;
      if (s.target && s.target.alive) { const tg = s.target, sp = Math.hypot(s.vx, s.vy, s.vz), dx = tg.x - s.x, dy = tg.y + tg.c.height * 0.5 + tg.c.hover - s.y, dz = tg.z - s.z, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * 7); s.vx = lerp(s.vx, (dx / d) * sp, k); s.vy = lerp(s.vy, (dy / d) * sp, k); s.vz = lerp(s.vz, (dz / d) * sp, k); }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.m.position.set(s.x, s.y, s.z); if (s.kind === "magic") { s.tt += dt; const near = first && Math.hypot(s.x - camera.position.x, s.y - camera.position.y, s.z - camera.position.z) < 3.5; s.m.visible = !near; if (near) s.tt = 0; while (s.tt > 0.014) { s.tt -= 0.014; GLOW.emit(s.x + (rand() - 0.5) * s.size * 0.6, s.y + (rand() - 0.5) * s.size * 0.6, s.z + (rand() - 0.5) * s.size * 0.6, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6, s.cc, s.size * 2.6, 0.32, 0, 2); } } else s.m.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      if (!end && s.owner === "p" && c.pvp && net.on) for (const r of net.list()) if (!r.dead && Math.hypot(r.x - s.x, r.z - s.z) < 0.6 && s.y > r.y - 0.2 && s.y < r.y + 1.95) { if (s.aoe) explode(s.x, r.y, s.z, s.aoe, s.dmg, s.effect, s.color); else net.strike(r, s.dmg); burst(s.x, s.y, s.z, s.color, 6, 3); end = true; break; }
      if (!end && s.owner === "p") { for (const m of M) if (m.alive && m.c && Math.hypot(m.x - s.x, m.z - s.z) < m.c.radius + 0.4 && s.y > m.y - 0.3 && s.y < m.y + m.c.height + m.c.hover + 0.5) { if (s.aoe) explode(s.x, m.y, s.z, s.aoe, s.dmg, s.effect, s.color); else { hurtMonster(m, s.dmg, s.effect); burst(s.x, s.y, s.z, s.color, 6, 3); } end = true; break; } }
      else if (!end && s.owner === "m") { const V = s.victim || P; if (Math.hypot(V.x - s.x, V.z - s.z) < 0.65 && s.y > V.y - 0.2 && s.y < V.y + 1.95) { strike(V, s.dmg, s.src); burst(s.x, s.y, s.z, s.color, 6, 3); end = true; } }
      if (!end && s.owner === "p" && BREAK.length && breakAt(s.x, s.y, s.z, s.dmg, 0.2, [s.vx, s.vz])) { if (s.aoe) explode(s.x, s.y, s.z, s.aoe, s.dmg, s.effect, s.color); else burst(s.x, s.y, s.z, s.color, 6, 3); end = true; }
      if (!end && !world.blocks && s.y > world.H(s.x, s.z) + 0.05 && world.solid(s.x, s.y, s.z)) { if (s.aoe) explode(s.x, s.y, s.z, s.aoe, s.dmg, s.effect, s.color); else burst(s.x, s.y, s.z, s.color, 5, 2.5); end = true; } /* a shot stops at a wall, a rock or a crate, it does not fly on through */
      if (!end && (world.blocks ? world.getB(s.x | 0, Math.floor(s.y), s.z | 0) > 0 : s.y < world.H(s.x, s.z))) { if (s.aoe) explode(s.x, world.ground(s.x, s.z, s.y + 2), s.z, s.aoe, s.dmg, s.effect, s.color); else burst(s.x, s.y, s.z, s.color, 5, 2.5); end = true; }
      if (end) { if (s.kind === "magic") { shine(s.x, s.y, s.z, s.cc, 10, 2.5, s.size * 1.6, 0.4); if (!s.aoe) audio.play(audio.elementOf(s.effect, s.cc), { at: s, vol: 0.5, gap: 0.04 }); } scene.remove(s.m); s.m.material.dispose(); shots.splice(i, 1); } }
    GLOW.step(dt); DUST.step(dt);
    runeTick(dt);
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.life; r.m.scale.setScalar(Math.max(0.01, r.r * Math.min(1, k * 1.4))); r.m.material.opacity = 1 - k; if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); } }
    stepPicks(dt); stepGates(dt);
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.t += dt; d.m.position.set(d.x, d.y + Math.sin(d.t * 3) * 0.12, d.z); d.m.rotation.y += dt * 2; if (rand() < dt * 6) GLOW.emit(d.x + (rand() - 0.5) * 0.3, d.y - 0.2, d.z + (rand() - 0.5) * 0.3, 0, 0.9, 0, lite(d.m.material.color, 0.4), 0.18, 0.7); if (!P.dead && Math.hypot(d.x - P.x, d.z - P.z) < 1.7 && Math.abs(d.y - P.y) < 3) { give(d.id, d.n); sfx("pick"); emit("pickup", d.id); d.t = 999; } if (d.t > 150) { scene.remove(d.m); drops.splice(i, 1); } }
    for (const g of world.glows) if (g.mesh && !g.plane) { g.mesh.rotation.y += dt * 1.5; g.mesh.position.y = g.y + Math.sin(performance.now() / 500 + g.x) * 0.08; }
    if (net.on) net.tick(dt);
    world.flush();
    if (c.world.time === "cycle") { dayT += dt / 420; const s = Math.sin(dayT * TAU), k = clamp(s * 0.8 + 0.5, 0.08, 1); setDay(k, k < 0.75 ? clamp(1 - Math.abs(k - 0.42) / 0.33, 0, 1) : 0); sunDir.set(Math.cos(dayT * TAU) * 0.8, Math.max(0.18, s), 0.35).normalize(); }
    if ((saveT += dt) > 12) { saveT = 0; save(); }
    if (first && !P.car) { camera.position.set(P.x, P.y + (swim ? 1.1 : 1.62) + feel.camY, P.z); camera.rotation.order = "YXZ"; camera.rotation.set(fp.pitch + feel.p, fp.yaw + feel.y, feel.roll); shoulderCam(); camera.updateMatrixWorld(); } // aim follows the look even between frames
    if (world.movers && world.movers.length) { /* gliding platforms move, and whoever stands on one goes with it */ const before = P.onGround && !P.car ? world.moverAt(P.x, P.z, P.y + 0.05) : null; world.tickMovers(performance.now() / 1000);
      if (before && Math.abs(before.y - before.dy - P.y) < 0.35) { P.x += before.dx; P.z += before.dz; P.y = Math.max(P.y + before.dy, before.y); } }
    emit("tick", dt); for (const f of updates) f(dt);
    /* After the game's own per-frame code, whatever it did: the hero never stands below the ground it is on, and its figure is never
       drawn sunk into it. This is the last word every frame, so no game's own ground code can push the hero under. */
    if (!world.blocks && !P.car && !swim && !P.dead && !P.grap && !P.wellWas && P.y < 228 && P.y > world.seaY - 0.2) { const gy = world.ground(P.x, P.z, P.y + 0.5);
      if (P.y < gy - 0.05) { P.y = gy; if (P.vy < 0) P.vy = 0; P.onGround = true; } if (pc.group.position.y < gy - 0.12) pc.group.position.y = gy - 0.08; }
  };
  const frame = () => {
    const now = performance.now(), real = (now - last) / 1000, dt = Math.min(0.05, real); last = now; frames++; if (started && !document.hidden && real < 0.5) adapt(real);
    if (started && !paused) { try { update(arts.time(dt)); } catch (e) { if (!frame.failed) { frame.failed = true; console.error("[promis] a step of the game failed", e); } } } else { /* one failing step never freezes the picture; the error is reported once, so a test robot still sees it */ idleT += dt; for (const n of NPCS) n.c.animate(dt, 0, 0, 0); pc.animate(dt, 0, 0, 0); pc.group.position.set(P.x, P.y, P.z); pc.group.rotation.y = P.yaw; pc.group.visible = true; }
    // camera
    shake = Math.max(0, shake - dt); const sx = (rand() - 0.5) * shake * 0.5, sy = (rand() - 0.5) * shake * 0.5;
    if (!started) { if (top) { const a = el.clientWidth / Math.max(1, el.clientHeight), z = 15; camera.left = -z * a; camera.right = z * a; camera.top = z; camera.bottom = -z; camera.updateProjectionMatrix(); camera.position.set(P.x, P.y + 60, P.z + 42); camera.lookAt(P.x, P.y, P.z); } else { const a = idleT * 0.12 + 0.6; camera.position.set(P.x + Math.sin(a) * 24, P.y + 11, P.z + Math.cos(a) * 24); camera.lookAt(world.spawn.x, P.y + 2, world.spawn.z); } }
    else if (P.car && !top) { const k = P.car, cd = street.camDist(); camT.lerp(v3.set(k.x, k.y + 1.3, k.z), Math.min(1, dt * 10)); camYaw = turn(camYaw, street.camYaw(k), Math.min(1, dt * 3.2)); camera.rotation.order = "XYZ"; camera.position.set(camT.x + Math.sin(camYaw) * cd + sx, Math.max(camT.y + 2.7, world.ground(clamp(camT.x + Math.sin(camYaw) * cd, 1, N - 1), clamp(camT.z + Math.cos(camYaw) * cd, 1, N - 1), camT.y + 4) + 1) + sy, camT.z + Math.cos(camYaw) * cd); camera.lookAt(camT); cam.yaw = camYaw; fp.yaw = k.yaw + Math.PI; fp.pitch = 0; seeThrough(dt, camT, camera.position); }
    else if (first) { pc.group.visible = shoulder; if (camera.fov !== undefined) { const want = zoom && wOf().cls === "gun" ? (wOf().kind === "sniper" ? 16 : 48) : 75 + feel.fovAdd + arts.fovAdd; if (Math.abs(camera.fov - want) > 0.3) { camera.fov = lerp(camera.fov, want, Math.min(1, dt * 14)); camera.updateProjectionMatrix(); } } camera.position.set(P.x + sx, P.y + (swim ? 1.1 : 1.62) + sy + feel.camY, P.z); camera.rotation.order = "YXZ"; camera.rotation.set(fp.pitch + feel.p, fp.yaw + feel.y, feel.roll); shoulderCam(); }
    else if (top) { const a = el.clientWidth / Math.max(1, el.clientHeight), z = cam.zoom; camera.left = -z * a; camera.right = z * a; camera.top = z; camera.bottom = -z; camera.updateProjectionMatrix(); camT.lerp(v3.set(P.x, P.y, P.z), Math.min(1, dt * 8)); camera.position.set(camT.x + sx, camT.y + 60, camT.z + 42 + sy); camera.lookAt(camT.x + sx, camT.y, camT.z + sy); }
    else { camT.lerp(v3.set(P.x, P.y + 1.5, P.z), Math.min(1, dt * 10)); const cp = Math.cos(cam.pitch); const ux = Math.sin(cam.yaw) * cp, uy = Math.sin(cam.pitch), uz = Math.cos(cam.yaw) * cp; const dd = cam.dist; /* the distance is the player's: set with the wheel, never changed by the world. Ground under the lens lifts it; anything in the way turns see-through */ camD = lerp(camD, dd, Math.min(1, dt * (dd < camD ? 14 : 2.2))); let cx = camT.x + ux * camD, cy = camT.y + uy * camD, cz = camT.z + uz * camD; cy = Math.max(cy, world.ground(clamp(cx, 1, N - 1), clamp(cz, 1, N - 1), cy + 2) + 0.5);
      if (!world.blocks && !roomAt(P.x, P.y, P.z)) { /* a hill between the lens and the hero never hides the hero: the line from the lens to the hero's chest is kept clear of the land, by lifting the lens to look over the crest */
        const by = camT.y - 0.75; let need = 0; for (let i = 1; i <= 14; i++) { const t = i / 15, x = camT.x + (cx - camT.x) * t, z = camT.z + (cz - camT.z) * t, line = by + (cy - by) * t, gy = world.ground(clamp(x, 1, N - 1), clamp(z, 1, N - 1), line + 1.5) + 0.45; if (gy > line && t > 0.08) need = Math.max(need, (gy - line) / t); }
        camLift = lerp(camLift, Math.min(need, 14), Math.min(1, dt * (need > camLift ? 16 : 2.5))); cy += camLift; }
      camera.position.set(cx + sx, cy + sy, cz); inRoomCam(); camera.lookAt(camT); seeThrough(dt, camT, camera.position); }
    if (started) street.fov(dt);
    if (!world.sky && !world.blocks && camera.position.y < world.seaY + 0.45) camera.position.y = world.seaY + 0.45; /* the camera never goes below the sea surface */
    if (dressed && dressed.update) dressed.update(dt, now); if (world.pgT) world.pgT.value = now / 1000;
    sun.position.set(P.x + sunDir.x * 90, P.y + sunDir.y * 90, P.z + sunDir.z * 90); sun.target.position.set(P.x, P.y, P.z);
    if (CINE) CINE.update(dt, camera, P);
    if (dome) dome.position.copy(camera.position); if (clouds) for (const m of clouds.children) { m.position.x += dt * 0.8; if (m.position.x > N * 1.5) m.position.x = -N / 2; }
    if (motes) { motes.position.set(camera.position.x, camera.position.y, camera.position.z); motes.rotation.y += dt * 0.02; const p = motes.geometry.attributes.position, fall = c.world.particles === "snow" || c.world.particles === "ash" ? -1.4 : c.world.particles === "petals" ? -0.9 : 0.35; for (let i = 1; i < p.count * 3; i += 3) { p.array[i] += fall * dt; if (p.array[i] < -22) p.array[i] = 22; else if (p.array[i] > 22) p.array[i] = -22; } p.needsUpdate = true; }
    if (vm) vm.visible = started && !P.car && !feel.scoped;
    { const hpx = cv.height || 600, kk = top ? 0 : hpx / (2 * Math.tan(((camera.fov || 60) * Math.PI) / 360)), oo = top ? hpx / Math.max(1, camera.top - camera.bottom) : 0; for (const mt of [GLOW.mat, DUST.mat, GLOW.halo, stars && stars.material]) if (mt) { mt.uniforms.k.value = kk; mt.uniforms.ortho.value = oo; }
      if (GLOW.halo) GLOW.halo.uniforms.fade.value = 0.75 + Math.sin(now / 400) * 0.08 + (1 - dayK) * 0.35; if (stars) { stars.position.copy(camera.position); stars.material.uniforms.fade.value = clamp(1.2 - dayK * 1.6, 0, 1); } if (grass) grass.userData.t.value = now / 1000; if (WATER) { WATER.userData.t.value = now / 1000; if (WATER.userData.night) WATER.userData.night.value = 1 - dayK; }; }
    if (started) { updLabels(); updHud(dt); }
    if (raw.showcase && ST) storyFrame(dt, now);
    else if (raw.showcase) { const a = now * 0.00011 + 0.6, r = 21 + Math.sin(now * 0.00007) * 5; P.hp = maxHp(); pc.group.visible = true; if (vm) vm.visible = false; camera.position.set(P.x + Math.sin(a) * r, Math.max(world.ground(P.x + Math.sin(a) * r, P.z + Math.cos(a) * r, P.y + 30) + 3, P.y + 8 + Math.sin(now * 0.00009) * 3), P.z + Math.cos(a) * r); camera.lookAt(P.x, P.y + 2.2, P.z); }
    if (post) post.render(); else renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(frame);

  /* ----- start ----- */
  const start = () => {
    if (started) return; started = true; for (const e of [bars, map, questEl, hot, corner, touchEl, cross]) e.style.visibility = "";
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} audio.start();
    const had0 = load(), sag = portals.sagaIn(), came = portals.arrive(), had = had0 || (sag && !came); fp.yaw = Math.PI; cam.yaw = 0; camT.set(P.x, P.y + 1.5, P.z); world.flush();
    if (!had) for (const k of Object.keys(c.quests)) if (!giverOf(k) && !locked(k)) startQuest(k);
    dirty = true; if (!came) say(had ? "Welcome back." : c.goal.text || `Welcome to ${c.title}.`, true); if (pc.waiting) say("Your hero is on the way…"); if (first && !touch && cv.requestPointerLock && typeof navigator !== "undefined" && navigator.userActivation && navigator.userActivation.isActive) { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } /* LF6: the pointer is locked only right after the player's own click or key, never by itself when the world arrives */
    if (c.multiplayer) net.start();
    if (c.leaderboard) chain.start();
    emit("start", had);
  };
  // A story: a film of the world in acts. Each act is a place; the camera rests there, then flies to the next as the page scrolls, and the hero waits at the place it is heading for.
  // The page needs no script of its own: an element with data-story (taller than the screen) sets the progress by its scroll position, elements with data-act="0", "1"... get the class is-on while their act is on screen, and the CSS variable --story on the data-story element runs from 0 to 1.
  const ST = raw.showcase && raw.story && Array.isArray(raw.story.acts) && raw.story.acts.length ? (() => {
    const base = c.world.time === "night" ? 0.24 : c.world.time === "dusk" ? 0.55 : 1, marks = world.landmarks || [];
    const acts = raw.story.acts.slice(0, 8).map((a, i) => { a = a || {}; const l = marks.find((x) => x.id === a.at) || marks.find((x) => x.type === a.at) || marks[i % Math.max(1, marks.length)] || { x: P.x, z: P.z, r: 10 };
      return { x: l.x, z: l.z, r: l.r || 8, dist: clamp(+a.distance || (l.r || 8) * 1.5 + 12, 8, 70), high: clamp(+a.height || (l.r || 8) * 0.6 + 9, 3, 40), angle: a.angle != null && isFinite(+a.angle) ? (+a.angle * Math.PI) / 180 : i * 1.9 + 0.6, light: a.light != null && isFinite(+a.light) ? clamp(+a.light, 0.12, 1) : base, warm: clamp(+a.warm || 0, 0, 1) }; });
    const stage = document.querySelector("[data-story]"), cards = [...document.querySelectorAll("[data-act]")];
    return { acts, want: 0, at: 0, home: -1, on: -2, stage, cards };
  })() : null;
  function storyFrame(dt, now) {
    const n = ST.acts.length;
    if (ST.stage) { const r = ST.stage.getBoundingClientRect(), room = Math.max(1, r.height - innerHeight), k = clamp(-r.top / room, 0, 1); ST.want = k * (n - 1); ST.stage.style.setProperty("--story", k.toFixed(4)); }
    ST.at += (ST.want - ST.at) * (1 - Math.exp(-Math.min(dt, 0.1) * 2.6));
    const i = Math.min(n - 1, Math.floor(ST.at + 1e-4)), f = ST.at - i, A = ST.acts[i], B = ST.acts[Math.min(n - 1, i + 1)];
    const t = clamp((f - 0.3) / 0.7, 0, 1), e = t * t * (3 - 2 * t), far = Math.hypot(B.x - A.x, B.z - A.z), lift = Math.sin(e * Math.PI) * Math.min(26, far * 0.22);
    const fx = A.x + (B.x - A.x) * e, fz = A.z + (B.z - A.z) * e, ang = A.angle + (B.angle - A.angle) * e + now * 0.00005, dist = A.dist + (B.dist - A.dist) * e + lift * 0.8, high = A.high + (B.high - A.high) * e + lift;
    const gy = world.ground(fx, fz, 80), cx = fx + Math.sin(ang) * dist, cz = fz + Math.cos(ang) * dist;
    camera.position.set(cx, Math.max(world.ground(cx, cz, 90) + 3, gy + high), cz); camera.lookAt(fx, gy + 2.4 + lift * 0.3, fz);
    setDay(A.light + (B.light - A.light) * e, A.warm + (B.warm - A.warm) * e);
    const near = e < 0.5 ? i : Math.min(n - 1, i + 1);
    if (near !== ST.home) { ST.home = near; const H = ST.acts[near], hx = H.x + Math.sin(H.angle) * H.r * 0.3, hz = H.z + Math.cos(H.angle) * H.r * 0.3; P.x = hx; P.z = hz; P.y = world.ground(hx, hz, 80); P.vy = 0; }
    P.hp = maxHp(); pc.group.visible = true; if (vm) vm.visible = false;
    const on = f < 0.34 ? i : f > 0.9 ? Math.min(n - 1, i + 1) : -1; // the words of an act are on screen while the camera rests there
    if (on !== ST.on) { ST.on = on; for (const el of ST.cards) el.classList.toggle("is-on", +el.getAttribute("data-act") === on); emit("act", on, ST.at); }
  }
  const playBtns = [...document.querySelectorAll("[data-play]")];
  /* The game's own start screen is a card over the live world, never a page that hides it: whatever the game wrote, the layer around
     its play button is made see-through and the card holding it is kept to a readable size, so the world moves behind the title. */
  const startCard = () => { const b = playBtns[0]; if (!b || raw.showcase) return; const vw = innerWidth, vh = innerHeight; let o = null, card = null; for (let e = b.parentElement; e && e !== document.body; e = e.parentElement) { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (r.width >= vw * 0.9 && r.height >= vh * 0.85 && (cs.position === "fixed" || cs.position === "absolute")) { o = e; break; } card = e; }
    if (!o) return; o.classList.add("pg-start-o"); if (card && card !== o) card.classList.add("pg-start-c");
    if (!document.getElementById("pg-start-css")) { const st = h("style"); st.id = "pg-start-css"; st.textContent = `.pg-start-o{background:linear-gradient(90deg,#0008 0%,#0003 55%,#0000 100%)!important;background-image:none;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;align-items:center!important;justify-content:flex-start!important;place-items:center start!important;padding:clamp(12px,4vw,56px)!important;box-sizing:border-box;overflow:auto}.pg-start-o::before,.pg-start-o::after{display:none!important}.pg-start-c{width:min(560px,92vw)!important;max-width:min(560px,92vw)!important;max-height:min(86vh,760px);overflow:auto;margin:0!important;padding:clamp(18px,3vw,30px)!important;box-sizing:border-box;border-radius:20px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 18px 60px #0007}.pg-start-c h1,.pg-start-c .start-title,.pg-start-c [class*=title]{font-size:clamp(30px,5.2vw,58px)!important;line-height:.95!important}.pg-start-c p{font-size:15px!important}.pg-start-c [class*=keys]{gap:6px!important}.pg-start-c [class*=keys]>*{padding:7px 10px!important;font-size:13px!important}.pg-start-c .pg-pk{width:100%!important}@media (max-width:640px){.pg-start-o{justify-content:center!important;align-items:flex-end!important}}`; document.head.appendChild(st); }
    if (card && card !== o) { const bg = getComputedStyle(card).backgroundColor; const m = /rgba?\(([^)]+)\)/.exec(bg || ""); const p = m ? m[1].split(",").map((x) => +x) : null; if (!p || (p.length > 3 && p[3] < 0.3)) card.style.background = "rgba(12,10,28,.78)"; else if (p.length < 4 || p[3] > 0.9) card.style.background = `rgba(${p[0]},${p[1]},${p[2]},.86)`; } };
  try { startCard(); } catch (e) {}
  /* The title screen's choices: a hero to play and a way to play. Changing either builds the game again with the choice in it. */
  const picker = (() => { if ((c.heroes.length < 2 && c.modes.length < 2 && c.maps.length < 2) || raw.showcase || !playBtns.length) return null; const sel = { hero: c.heroPick, mode: c.modePick, map: c.mapPick };
    if (!document.getElementById("pg-pk-css")) { const st = h("style"); st.id = "pg-pk-css"; st.textContent = `.pg-pk{width:min(940px,92vw);margin:0 auto 22px;text-align:center;font:500 14px/1.4 var(--pg-font,system-ui)}.pg-pk-modes{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:0 0 14px}.pg-pk-modes .pg-pk-m{font:inherit;font-weight:700;padding:9px 16px;border-radius:999px;border:2px solid #ffffff40;background:#0006;color:#fff;cursor:pointer;transition:transform .15s,background .15s}.pg-pk-modes .pg-pk-m[aria-pressed=true]{background:var(--pg-accent,#ffd24a);border-color:transparent;color:#111;transform:translateY(-1px)}.pg-pk-row{display:flex;gap:10px;overflow-x:auto;padding:6px 4px 12px;scroll-snap-type:x mandatory;justify-content:safe center}.pg-pk-row::-webkit-scrollbar{height:6px}.pg-pk-row::-webkit-scrollbar-thumb{background:#fff4;border-radius:9px}.pg-pk-h{flex:0 0 auto;width:92px;box-sizing:border-box;scroll-snap-align:center;padding:0;border:3px solid #ffffff30;border-radius:16px;background:#0007;color:#fff;cursor:pointer;overflow:hidden;transition:transform .15s,border-color .15s,box-shadow .15s}.pg-pk-h:hover{transform:translateY(-3px)}.pg-pk-h[aria-pressed=true]{border-color:var(--pg-accent,#ffd24a);box-shadow:0 0 0 3px #0008,0 10px 30px -6px var(--pg-accent,#ffd24a);transform:translateY(-4px) scale(1.04)}.pg-pk-h img,.pg-pk-h i{display:block;width:100%;height:96px;object-fit:cover;object-position:50% 12%;background:linear-gradient(#ffffff22,#0000)}.pg-pk-h i{font:800 38px/96px var(--pg-font,system-ui);font-style:normal}.pg-pk-h span{display:block;padding:5px 4px 7px;font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pg-pk-maps{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:0 0 14px}.pg-pk-mp{width:150px;border:3px solid #ffffff30;border-radius:14px;overflow:hidden;background:#0007;color:#fff;cursor:pointer;transition:transform .15s,border-color .15s}.pg-pk-mp:hover{transform:translateY(-2px)}.pg-pk-mp[aria-pressed=true]{border-color:var(--pg-accent,#ffd24a);transform:translateY(-3px);box-shadow:0 10px 28px -8px var(--pg-accent,#ffd24a)}.pg-pk-mp img,.pg-pk-mp i{display:block;width:100%;height:76px;object-fit:cover;background:linear-gradient(135deg,#ffffff30,#0000)}.pg-pk-mp span{display:block;padding:5px 6px 7px;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pg-pk-info{min-height:44px;margin:2px auto 0;max-width:620px;opacity:.92}.pg-pk-info b{font-size:17px;color:var(--pg-accent,#ffd24a)}.pg-pk-info em{font-style:normal;opacity:.7;margin-left:6px;text-transform:uppercase;letter-spacing:.08em;font-size:11px}`; document.head.appendChild(st); }
    const box = h("div", "pg-pk"), info = h("div", "pg-pk-info");
    if (c.modes.length > 1) { const row = h("div", "pg-pk-modes"); for (const m of c.modes) { const b = h("div", "pg-pk-m", esc(m.name)); b.setAttribute("role", "button"); b.tabIndex = 0; b.title = m.text; b.setAttribute("aria-pressed", String(m.id === sel.mode)); b.onclick = () => { sel.mode = m.id; for (const x of row.children) x.setAttribute("aria-pressed", String(x === b)); info.innerHTML = `<b>${esc(m.name)}</b><br>${esc(m.text)}`; sfx("ui"); }; row.appendChild(b); } box.appendChild(row); }
    if (c.maps.length > 1) { const row = h("div", "pg-pk-maps"); for (const m of c.maps) { const b = h("div", "pg-pk-mp", (m.picture ? `<img alt="" loading="lazy" src="${esc(m.picture)}">` : "<i></i>") + `<span>${esc(m.name)}</span>`); b.setAttribute("role", "button"); b.tabIndex = 0; b.title = m.text; b.setAttribute("aria-pressed", String(m.id === sel.map)); b.onclick = () => { sel.map = m.id; for (const x of row.children) x.setAttribute("aria-pressed", String(x === b)); info.innerHTML = `<b>${esc(m.name)}</b><br>${esc(m.text)}`; sfx("ui"); }; row.appendChild(b); } box.appendChild(row); }
    const showHero = (x) => { info.innerHTML = `<b>${esc(x.name)}</b>${x.role ? `<em>${esc(x.role)}</em>` : ""}<br>${esc(x.text)}`; };
    if (c.heroes.length > 1) { const row = h("div", "pg-pk-row"); for (const x of c.heroes) { const b = h("div", "pg-pk-h", (x.portrait ? `<img alt="" loading="lazy" src="${esc(x.portrait)}">` : `<i style="background:${esc(x.color)}">${esc(x.name[0] || "?")}</i>`) + `<span>${esc(x.name.replace(/^(Captain|Old|Sir|Madam|Lady|Lord|Doctor|Dr\.?) /, "").split(" ")[0])}</span>`); b.setAttribute("role", "button"); b.tabIndex = 0; b.setAttribute("aria-pressed", String(x.id === sel.hero)); b.onclick = () => { sel.hero = x.id; for (const y of row.children) y.setAttribute("aria-pressed", String(y === b)); showHero(x); sfx("ui"); }; row.appendChild(b); } box.appendChild(row); const cur = c.heroes.find((x) => x.id === sel.hero); if (cur) showHero(cur); setTimeout(() => { const on = row.querySelector("[aria-pressed=true]"); if (on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + 46; }, 50); }
    box.appendChild(info); const b0 = playBtns[0]; b0.parentNode.insertBefore(box, b0);
    return { changed: () => sel.hero !== c.heroPick || sel.mode !== c.modePick || sel.map !== c.mapPick, commit() { try { if (c.heroes.length) localStorage.setItem("pg-hero:" + c.title, sel.hero); if (c.modes.length) localStorage.setItem("pg-mode:" + c.title, sel.mode); if (c.maps.length) localStorage.setItem("pg-map:" + c.title, sel.map); sessionStorage.setItem("pg-autoplay", c.title); } catch (e) {} location.reload(); } }; })();
  const autoplay = (() => { try { if (sessionStorage.getItem("pg-autoplay") === c.title) { sessionStorage.removeItem("pg-autoplay"); return true; } } catch (e) {} return false; })();
  if (world.dress) { // the world is shown once its real models are in place, never the plain shapes first
    const veil = document.createElement("div"); veil.className = "pg-veil"; veil.innerHTML = "<i></i><span>Loading the world</span>"; el.appendChild(veil); cv.style.transition = "opacity .9s ease"; cv.style.opacity = "0";
    let lifted = false; const lift = () => { if (lifted) return; lifted = true; cv.style.opacity = "1"; veil.classList.add("off"); setTimeout(() => veil.remove(), 1000); };
    (listeners.dressed = listeners.dressed || []).push(lift); setTimeout(lift, 20000); // never held back for long if the library is slow or unreachable
  }
  if (raw.showcase) { el.classList.add("pg-show"); for (const s of document.querySelectorAll("[data-start]")) { s.hidden = true; s.style.display = "none"; } setTimeout(start, 0); } // a film of the world: no interface, a slow camera around the hero
  else if (raw.autostart) setTimeout(start, 0);
  else if ((() => { try { const a = JSON.parse(sessionStorage.getItem("pg-arrive") || "null"); return !!(a && c.saga && a.saga === c.saga); } catch (e) { return false; } })()) { for (const s of document.querySelectorAll("[data-start]")) { s.hidden = true; s.style.display = "none"; } setTimeout(start, 0); } // stepping out of a portal: straight into the world
  else if (autoplay) { for (const s of document.querySelectorAll("[data-start]")) { s.hidden = true; s.style.display = "none"; } setTimeout(start, 0); } // the game was built again with a new hero or mode: straight in
  else if (playBtns.length) for (const b of playBtns) b.addEventListener("click", () => { if (picker && picker.changed()) return picker.commit(); const s = b.closest("[data-start]") || document.querySelector("[data-start]"); if (s) s.hidden = true, s.style.display = "none"; start(); });
  else { over.innerHTML = `<div><h2>${esc(c.title)}</h2><p>${esc(c.tagline)}</p><button class="pg-b">Play</button></div>`; over.hidden = false; over.querySelector("button").onclick = () => { over.hidden = true; start(); }; }
  if (c.warnings.length) console.warn("[promis-game] " + c.warnings.join("\n[promis-game] "));

  const game = { _test: { step: (dt) => update(dt), get fp() { return fp; }, get cam() { return cam; }, get footSink() { return footSink; } }, version: VERSION, config: c, warnings: c.warnings, THREE, scene, camera, renderer, world, player: P, monsters: M, npcs: NPCS, picks: PICK, gates: GATES, rooms: ROOMS, doors: DOORS, quests: Q,
    story(p) { if (ST && p != null && !ST.stage) ST.want = clamp(+p || 0, 0, ST.acts.length - 1); return ST ? { acts: ST.acts.length, at: ST.at } : null; },
    on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return game; }, onUpdate(fn) { updates.push(fn); return game; },
    start, save, say, give, drop, equip, gainXp, startQuest, useSkill, dodge: arts.dodge, audio, get arts() { return arts.state; }, get effects() { return arts.live; }, mark: (reach = 12) => arts.spot(reach), attack: tryAttack, equip, burst, ring, explode, hurtPlayer,
    spawn(id, x, z) { const def = c.monsters[id]; if (!def || (net.on && !net.host)) return null; x = clamp(x, 3, N - 3); z = clamp(z, 3, N - 3); if (net.on) net.all({ t: "sp", id, x, z }); return addMonster(def, x, z); },
    get body() { return pc; }, cars: CARS, street, dressed, place: placeModel, placed, library: c.libraryBase, model: libUrl, get frags() { return P.frags; }, reload, enter(i) { if (CARS[i]) { P.car = CARS[i]; } }, leave: leaveCar,
    postScore: () => chain.post(), checkChain: () => chain.check(),
    get players() { return net.list(); }, get online() { return net.on; }, get isHost() { return !net.on || net.host; }, net,
    teleport(x, z) { P.x = clamp(x, 2, N - 2); P.z = clamp(z, 2, N - 2); P.y = world.ground(P.x, P.z, 200); P.vy = 0; camT.set(P.x, P.y + 1.5, P.z); },
    step(dt) { if (started) update(dt); }, get started() { return started; }, get frames() { return frames; }, get dress() { return dressed; }, get farm() { return farm; }, get waves() { return waves.state; }, get race() { return race; }, get zone() { return zone.state; }, get capture() { return capture.state; }, get tables() { return chance.tables; }, debugHero: () => (pc.debug ? pc.debug() : null), breakables: () => BREAK.filter((b) => !b.dead), keys, look: fp, cam,
    dispose() { renderer.setAnimationLoop(null); window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", offKey); renderer.dispose(); el.innerHTML = ""; } };
  return game;
}

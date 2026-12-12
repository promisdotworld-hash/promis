
  /* ----- streets: driving, traffic, people and police -----
     Cars have weight, grip and drift (Space is the handbrake), lean into corners, take damage and can burn out.
     In a city the streets come alive: traffic keeps to its lane on the street grid and brakes for whatever is ahead,
     people walk the pavements and run from trouble, and any car on the street can be taken with E. Running people over,
     ramming cars or shooting near people raises the heat, and police cars hunt the player until they get away.
     Everything here is local to this player. */
  const street = (() => {
    const city = world.layout === "city", G = 30, fh = Math.floor(N / 2), DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
    const lines = []; for (let k = -12; k <= 12; k++) { const v = fh + 0.5 + G * k; if (v > 9 && v < N - 9) lines.push(v); } // street centres, the same on both axes
    const road = (x, z) => x > 2 && z > 2 && x < N - 2 && z < N - 2 && world.isRoad(x, z);
    const inside = (v) => v > lines[0] - 0.5 && v < lines[lines.length - 1] + 0.5;
    const TRAFFIC = [], COPS = [], PEDS = [], SKIN = ["#f1c9a5", "#e0ac83", "#c68a62", "#8d5a3b", "#5c3a24", "#f5d7bd"], CLOTH = ["#2f3b52", "#7a2e2e", "#3f6b4a", "#c9a227", "#5a4a7a", "#d9d4cc", "#1f1f24", "#4b77a8", "#a8554b", "#6b6f78"], PAINT = ["#c0392b", "#2c3e50", "#ecf0f1", "#16a085", "#f39c12", "#7f8c8d", "#1b1b22", "#2980b9", "#8e44ad", "#d35400"];
    let heat = 0, calm = 0, bust = 0, spawnT = 0, wasAtk = 0, eng = null, siren = null, sirenT = 0;
    const pick = (a, r = rand) => a[(r() * a.length) | 0];
    const yawOf = (d) => Math.atan2(DX[d], DZ[d]);
    const lane = (nx, nz, d, off, along) => ({ x: nx + DX[d] * along - DZ[d] * off, z: nz + DZ[d] * along + DX[d] * off }); // right hand side of the road for heading d
    const exits = (nx, nz, from) => [0, 1, 2, 3].filter((d) => d !== (from + 2) % 4 && inside(nx + DX[d] * G) && inside(nz + DZ[d] * G) && road(nx + DX[d] * G * 0.5, nz + DZ[d] * G * 0.5));
    /** A route over the street grid: toward the next corner, then out of it in a chosen direction. */
    const route = (a, off, choose) => { // a: { nx, nz, d, wp, phase }
      if (a.phase === 0) { a.wp = lane(a.nx, a.nz, a.d, off, -2.8); a.phase = 1; return; }
      const opts = exits(a.nx, a.nz, a.d); const d = opts.length ? choose(opts) : (a.d + 2) % 4;
      a.wp = lane(a.nx, a.nz, d, off, 2.8); a.d = d; a.nx += DX[d] * G; a.nz += DZ[d] * G; a.phase = 0; a.turning = 1.2;
    };
    const wander = (a) => (o) => (rand() < 0.55 && o.includes(a.d) ? a.d : pick(o));
    const nearest = (v) => lines.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), lines[0]);
    const toward = (a, tx, tz) => (o) => o.slice().sort((p, q) => Math.hypot(a.nx + DX[p] * G - tx, a.nz + DZ[p] * G - tz) - Math.hypot(a.nx + DX[q] * G - tx, a.nz + DZ[q] * G - tz))[rand() < 0.85 ? 0 : o.length - 1];
    /** A free place on the grid, out of the player's way. */
    const spot = (near, minD, maxD) => { for (let t = 0; t < 60; t++) { const nx = pick(lines), nz = pick(lines); if (!road(nx, nz)) continue; const o = exits(nx, nz, -9); if (!o.length) continue; const d = pick(o), k = 0.15 + rand() * 0.7, x = nx + DX[d] * G * k, z = nz + DZ[d] * G * k, dd = Math.hypot(x - P.x, z - P.z); if (dd < minD || (near && dd > maxD)) continue; return { nx: nx + DX[d] * G, nz: nz + DZ[d] * G, d, x, z }; } return null; };

    // ---------- cars ----------
    const lightbar = (g) => { const red = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: "#ff2a2a" })), blue = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: "#2a6bff" })); for (const [m, x] of [[red, 0.32], [blue, -0.32]]) { m.scale.set(0.5, 0.16, 0.24); m.position.set(x, 1.62, -0.15); g.add(m); } return [red, blue]; };
    const newCar = (cop, at) => { const color = cop ? "#1c2333" : pick(PAINT), def = { name: cop ? "Police car" : "Car", color: col(color), speed: cop ? 32 : 24, count: 0 }, models = cop ? [] : Object.values(c.vehicles).filter((v) => v.model), md = models.length && rand() < 0.7 ? pick(models) : null, m = makeCar(def.color, md && md.model), k = { def, x: at.x, z: at.z, y: world.ground(at.x, at.z, 200), yaw: yawOf(at.d), v: 0, vs: 0, hp: 100, m, cop, ai: { nx: at.nx, nz: at.nz, d: at.d, phase: 0, wp: null, turning: 0 }, hit: 0, honk: 0, cruise: cop ? 20 : 8 + rand() * 4 };
      for (const w of m.wheels) w.rotation.order = "YXZ"; m.group.rotation.order = "YXZ"; if (cop) k.lights = lightbar(m.group); route(k.ai, 1.75, wander(k.ai)); scene.add(m.group); return k; };
    const wreck = (k) => { if (k.dead) return; k.dead = true; k.v = k.vs = 0; explode(k.x, k.y + 0.8, k.z, 4.5, 70, "burn", "#ff7a2a"); k.m.group.traverse((o) => { if (o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.22); } }); k.m.group.scale.y = 0.82; if (k.lights) for (const l of k.lights) l.visible = false;
      if (P.car === k) { leaveCar(); hurtPlayer(35); } if (Math.hypot(k.x - P.x, k.z - P.z) < 5 && !P.car) hurtPlayer(30); for (const p of PEDS) if (p.state !== "down" && Math.hypot(p.x - k.x, p.z - k.z) < 5) knock(p, p.x - k.x, p.z - k.z, 9); };
    const crash = (k, imp) => { if (imp < 6.5 || k.dead) return; k.hp -= (imp - 5.5) * 2.4; if (P.car === k || Math.hypot(k.x - P.x, k.z - P.z) < 30) { if (P.car === k) shake = Math.max(shake, Math.min(0.45, imp * 0.022)); sfx("hit"); } burst(k.x + Math.sin(k.yaw) * 2, k.y + 0.7, k.z + Math.cos(k.yaw) * 2, "#d9d9d9", 8, imp * 0.35); if (k.hp <= 0) wreck(k); };
    const corners = [[2.15, 0.88], [2.15, -0.88], [-2.05, 0.88], [-2.05, -0.88], [0, 0.95], [0, -0.95]];
    const blocked = (k, x, z) => { const sy = Math.sin(k.yaw), cy = Math.cos(k.yaw); for (const [f, r] of corners) { const px = x + sy * f - cy * r, pz = z + cy * f + sy * r, g = world.ground(px, pz, k.y + 1.3); if (k.def.boat ? world.solid(px, k.y + 0.9, pz) || world.ground(px, pz, 200) > world.seaY - 0.45 : world.solid(px, k.y + 0.9, pz) || g < world.seaY - 0.3 || g - k.y > 1.15 || px < 1 || pz < 1 || px > N - 1 || pz > N - 1) return true; } return false; };
    /** The player's car: engine, brakes, steering that tightens at low speed, grip, and a slide when the handbrake is on. */
    const drive = (k, dt, inF, inR, hb) => {
      if (k.dead) { leaveCar(); return; }
      if (!k.placed) { k.placed = true; const lane = (x, z, yaw) => { const y0 = k.y, w0 = k.yaw; k.yaw = yaw; k.y = k.def.boat ? world.seaY - 0.3 : world.ground(x, z, 200); let ok = true; for (const d of [0, 3, 6, 9]) if (blocked(k, x + Math.sin(yaw) * d, z + Math.cos(yaw) * d)) { ok = false; break; } if (!ok) { k.y = y0; k.yaw = w0; } return ok; }; if (!lane(k.x, k.z, k.yaw)) { find: for (let r = 0; r < 18; r += 1.5) for (let a = 0; a < 10; a++) for (let t = 0; t < 8; t++) { const x = k.x + Math.cos(a * 0.63) * r, z = k.z + Math.sin(a * 0.63) * r; if (lane(x, z, t * 0.785)) { k.x = x; k.z = z; break find; } } } } /* a car parked against a tree or a wall is rolled out to open ground, facing a clear run, the first time someone takes the wheel */
      const max = k.def.speed * (k.boostT > 0 ? 1.32 : 1) * (k.spinT > 0 ? 0.35 : 1); let v = k.v, s = k.vs || 0; if (k.boostT > 0) { k.boostT -= dt; v += 24 * dt; } if (k.spinT > 0) { k.spinT -= dt; k.yaw += dt * 9; } /* a boost (a drift let go, a turbo) and a spin-out (hit by a rival's item) */
      if (inF > 0) v += (v < -0.5 ? 30 : 17 * (1 - Math.max(0, v) / max * 0.82)) * inF * dt;
      else if (inF < 0) v += (v > 0.5 ? -32 : -13) * -inF * dt;
      else v -= Math.sign(v) * Math.min(Math.abs(v), (2.4 + Math.abs(v) * 0.22) * dt);
      if (hb) v -= Math.sign(v) * Math.min(Math.abs(v), 6 * dt);
      v = clamp(v, -max * 0.38, max);
      const sp = Math.abs(v), yr = inR * (2.6 / (1 + sp / 24)) * clamp(sp / 3.2, 0, 1) * (hb ? 1.5 : 1) * Math.sign(v || 1);
      k.yaw -= yr * dt; k.steer = lerp(k.steer || 0, -inR * 0.5, Math.min(1, dt * 10));
      s -= yr * v * dt * (hb ? 0.85 : 0.3); s *= Math.exp(-(hb ? 1.15 : 7.5) * dt); v *= 1 - Math.min(0.5, Math.abs(s) * 0.012 * dt * 60) * dt; // a slide eats speed
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), wx = fx * v - fz * s, wz = fz * v + fx * s, nx = k.x + wx * dt, nz = k.z + wz * dt;
      breakCar(k, nx, nz, wx, wz);
      if (!blocked(k, nx, nz)) { k.x = nx; k.z = nz; }
      else { const ax = !blocked(k, nx, k.z), az = !blocked(k, k.x, nz); let slid = ax || az; if (ax) k.x = nx; else if (az) k.z = nz;
        if (!slid) for (const t of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const a = Math.atan2(wx, wz) + t, l = Math.hypot(wx, wz) * dt * 0.7, qx = k.x + Math.sin(a) * l, qz = k.z + Math.cos(a) * l; if (!blocked(k, qx, qz)) { k.x = qx; k.z = qz; k.yaw += t * 0.08 * Math.sign(v || 1); slid = true; break; } } /* a glancing hit turns the car along the wall or the tree instead of stopping it dead */
        const imp = Math.hypot(wx, wz) * (slid ? 0.5 : 1); v *= slid ? 0.8 : -0.22; s *= 0.4; crash(k, imp); }
      k.y = lerp(k.y, k.def.boat ? (world.waveAt ? world.waveAt(k.x, k.z) - 0.2 : world.seaY - 0.3) : world.ground(k.x, k.z, k.y + 1), Math.min(1, dt * 12)); k.acc = (v - k.v) / Math.max(dt, 1e-3); k.v = v; k.vs = s;
      if (Math.abs(s) > 3.2 && sp > 6 && rand() < dt * 30) for (const r of [0.85, -0.85]) DUST.emit(k.x - fx * 1.9 - fz * r, k.y + 0.2, k.z - fz * 1.9 + fx * r, (rand() - 0.5) * 0.8, 0.6 + rand() * 0.5, (rand() - 0.5) * 0.8, col("#d6d6d6"), 0.7, 0.9, -0.4, 1.4);
      if (sp > 7) for (const m of M) if (m.alive && Math.hypot(m.x - k.x, m.z - k.z) < 2 + (m.c ? m.c.radius : 0.5)) { hurtMonster(m, sp * 3, "none"); k.v *= 0.75; }
      for (const o of [...TRAFFIC, ...COPS]) bump(k, o);
      for (const p of PEDS) if (p.state !== "down" && Math.hypot(p.x - k.x, p.z - k.z) < 1.5) { if (sp > 4.5) { knock(p, wx, wz, sp); addHeat(1); } else flee(p, k.x, k.z); }
    };
    /** Two cars meet: they push apart, trade speed and both take the hit. */
    const bump = (a, b) => { if (a === b) return; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > 2.5 || d < 1e-3) return; const nx = dx / d, nz = dz / d, push = (2.5 - d) * 0.5;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push; const av = a.v * (Math.sin(a.yaw) * nx + Math.cos(a.yaw) * nz), bv = b.v * (Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz), rel = av - bv;
      if (rel <= 0) return; a.v -= Math.sign(a.v) * Math.min(Math.abs(a.v), rel * 0.6); b.v = Math.max(b.v, rel * 0.45); b.hit = 2.5; crash(a, rel); crash(b, rel); if (a === P.car && rel > 7) addHeat(b.cop ? 1 : 0.35); };
    /** Traffic and police: steer for the next point, brake for what is in front. */
    const ahead = (k) => { const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), look = 5 + Math.abs(k.v) * 0.7; let best = 99; const test = (x, z, w) => { const rx = x - k.x, rz = z - k.z, f = rx * fx + rz * fz, l = Math.abs(rx * fz - rz * fx); if (f > 0.5 && f < look && l < w && f < best) best = f; };
      test(P.x, P.z, 1.7); for (const o of TRAFFIC) if (o !== k && !o.dead) test(o.x, o.z, 1.6); for (const o of COPS) if (o !== k && !o.dead) test(o.x, o.z, 1.6); for (const p of PEDS) if (p.state !== "down") test(p.x, p.z, 1.4); for (const o of CARS) if (o !== P.car) test(o.x, o.z, 1.7); return best; };
    const steerTo = (k, tx, tz, want, dt) => { const d = turn(0, Math.atan2(tx - k.x, tz - k.z) - k.yaw, 1), rate = 2.4 * clamp(Math.abs(k.v) / 3, 0.25, 1); k.yaw += clamp(d, -rate * dt, rate * dt); k.steer = lerp(k.steer || 0, clamp(d, -0.5, 0.5), Math.min(1, dt * 8));
      const target = want * (1 - Math.min(0.7, Math.abs(d) * 0.8)); k.v += clamp(target - k.v, -18 * dt, (k.cop ? 14 : 7) * dt); return d; };
    const aiDrive = (k, dt) => {
      if (k.dead) { if (rand() < dt * 6) DUST.emit(k.x + (rand() - 0.5), k.y + 1.2, k.z + (rand() - 0.5), (rand() - 0.5) * 0.4, 1.4, (rand() - 0.5) * 0.4, col("#2a2a2a"), 1.1, 2.2, -0.3, 0.6); return; }
      const dP = Math.hypot(k.x - P.x, k.z - P.z); let want = k.cruise;
      if (k.hit > 0) { k.hit -= dt; want = 0; }
      if (k.cop && heat >= 1 && !P.dead) {
        if (dP < 28) { const tx = P.x + (P.car ? Math.sin(P.car.yaw) * P.car.v * 0.4 : 0), tz = P.z + (P.car ? Math.cos(P.car.yaw) * P.car.v * 0.4 : 0); want = P.car ? 30 : dP < 7 ? 0 : 12; steerTo(k, tx, tz, want, dt); }
        else { if (Math.hypot(k.ai.wp.x - k.x, k.ai.wp.z - k.z) < 2.2) route(k.ai, 1.75, toward(k.ai, P.x, P.z)); steerTo(k, k.ai.wp.x, k.ai.wp.z, 24, dt); }
      } else {
        if (Math.hypot(k.ai.wp.x - k.x, k.ai.wp.z - k.z) < 1.8) route(k.ai, 1.75, wander(k.ai));
        const gap = ahead(k); if (gap < 99) { want = Math.min(want, Math.max(0, (gap - 3.2) * 1.6)); if (gap < 4 && (k.honk -= dt) <= 0 && dP < 18) { k.honk = 3 + rand() * 3; beep(k); } }
        steerTo(k, k.ai.wp.x, k.ai.wp.z, want, dt);
      }
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), nx = k.x + fx * k.v * dt, nz = k.z + fz * k.v * dt;
      if (k.cop && dP < 28 && blocked(k, nx, nz)) { k.v = -4; k.yaw += dt * 2; } else if (!blocked(k, nx, nz) || !k.cop) { k.x = nx; k.z = nz; }
      k.y = lerp(k.y, world.ground(k.x, k.z, k.y + 1), Math.min(1, dt * 10));
      if (k.cop && P.car && !P.car.dead) bump(k, P.car);
      if (!k.cop) for (const p of PEDS) if (p.state !== "down" && Math.abs(k.v) > 6 && Math.hypot(p.x - k.x, p.z - k.z) < 1.3) knock(p, fx * k.v, fz * k.v, Math.abs(k.v));
    };
    const WAKE = col("#f4f8ff");
    const pose = (k, dt) => { const g = k.m.group; if (g.rotation.order !== "YXZ") { g.rotation.order = "YXZ"; for (const w of k.m.wheels) w.rotation.order = "YXZ"; } const lean = clamp((k.vs || 0) * -0.03 + (k.steer || 0) * Math.abs(k.v) * -0.006, -0.12, 0.12), pitch = clamp((k.acc || 0) * -0.004, -0.06, 0.06); let tp = 0, tr = 0; if (!k.def.boat) { const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), y = k.y + 1.2, gy = (qx, qz) => clamp(Math.max(world.ground(qx, qz, y), world.seaY - 0.3), k.y - 1.2, k.y + 1.2), gf = gy(k.x + fx * 1.8, k.z + fz * 1.8), gb = gy(k.x - fx * 1.8, k.z - fz * 1.8), gl = gy(k.x - fz * 0.9, k.z + fx * 0.9), gr = gy(k.x + fz * 0.9, k.z - fx * 0.9); tp = k.air ? 0 : clamp(-Math.atan2(gf - gb, 3.6), -0.3, 0.3); tr = k.air ? 0 : clamp(Math.atan2(gl - gr, 1.8), -0.22, 0.22); } else if (world.waveAt) { /* a boat rides the swell under it: bow up the face of a wave, heeled over on its flank, more when it is small */ const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), L = 2.2, wf = world.waveAt(k.x + fx * L, k.z + fz * L), wb = world.waveAt(k.x - fx * L, k.z - fz * L), wl = world.waveAt(k.x - fz, k.z + fx), wr = world.waveAt(k.x + fz, k.z - fx); tp = clamp(-Math.atan2(wf - wb, L * 2) * 1.3, -0.25, 0.25); tr = clamp(Math.atan2(wl - wr, 2) * 1.3, -0.2, 0.2); } /* the body follows the ground under its wheels: nose up a slope, side down a bank */ g.position.set(k.x, k.y, k.z); g.rotation.set(lerp(g.rotation.x, pitch + tp, Math.min(1, dt * 8)), k.yaw, lerp(g.rotation.z, lean + tr, Math.min(1, dt * 8)));
      if (k.def.boat && world.waveAt && Math.abs(k.v) > 2 && Math.random() < dt * Math.min(40, Math.abs(k.v) * 3)) { const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), sd = Math.random() < 0.5 ? -1 : 1, bx = k.x - fx * 2.2 * Math.sign(k.v) + fz * sd * 0.6, bz = k.z - fz * 2.2 * Math.sign(k.v) - fx * sd * 0.6; GLOW.emit(bx, world.waveAt(bx, bz) + 0.05, bz, fz * sd * 1.2, 0.6, -fx * sd * 1.2, WAKE, 0.28, 0.9); } /* the wake: white water thrown off the stern on both sides */
      k.m.wheels.forEach((w, i) => { w.rotation.x += (k.v * dt) / (w.userData.r || 0.345); if (i < (k.m.wheels.length > 2 ? 2 : 1)) w.rotation.y = k.steer || 0; }); /* a wheel turns once for every turn of its own rim along the road */ };

    // ---------- people ----------
    const person = () => ({ shape: "humanoid", colors: { skin: col(pick(SKIN)), body: col(pick(CLOTH)), accent: col(pick(CLOTH)), hair: col(pick(["#1c1410", "#3a2a1c", "#6b4a2e", "#c9a46b", "#8a8a8a", "#2a2a2a"])), eyes: col("#1b1b1b") }, features: rand() < 0.15 ? ["hat"] : [] });
    const newPed = (at) => { const p = { x: at.x, z: at.z, y: world.ground(at.x, at.z, 200), yaw: yawOf(at.d), side: rand() < 0.5 ? 1 : -1, speed: 1.15 + rand() * 0.5, state: "walk", t: 0, ai: { nx: at.nx, nz: at.nz, d: at.d, phase: 0, wp: null }, c: makeCreature(person()) }; route(p.ai, 4.6 * p.side, wander(p.ai)); scene.add(p.c.group); return p; };
    const flee = (p, fx, fz) => { if (p.state === "down") return; p.state = "flee"; p.t = 6 + rand() * 3; p.fx = fx; p.fz = fz; };
    function knock(p, vx, vz, sp) { if (p.state === "down") return; p.state = "down"; p.t = 0; p.vx = vx * 0.7; p.vz = vz * 0.7; p.vy = 2 + sp * 0.18; p.c.dead = 0.001; burst(p.x, p.y + 1, p.z, "#b8302a", 6, 3); sfx("hurt"); for (const q of PEDS) if (q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 18) flee(q, p.x, p.z); emit("knock", p); }
    const pedStep = (p, dt, dP) => {
      p.c.group.visible = dP < 85; if (dP > 85 && p.state !== "down") { p.t = 0; return; }
      if (p.state === "down") { p.t += dt; if (p.vy !== undefined && p.t < 1.4) { p.vy -= 20 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.vx *= 1 - dt * 2; p.vz *= 1 - dt * 2; const g = world.ground(p.x, p.z, p.y + 1); p.y = Math.max(g, p.y + p.vy * dt); if (p.y <= g) { p.vy = 0; p.vx *= 0.5; p.vz *= 0.5; } } p.c.animate(dt, 0, 0, 0); p.c.group.position.set(p.x, p.y, p.z);
        if (p.t > 14 && dP > 40) { scene.remove(p.c.group); const at = spot(true, 40, 80); if (at) { const q = newPed(at); Object.assign(p, q); } else p.t = 0; } return; }
      let mv = 0;
      if (p.state === "flee") { p.t -= dt; const ax = p.x - p.fx, az = p.z - p.fz, d = Math.hypot(ax, az) || 1, sp = 4.6, nx = p.x + (ax / d) * sp * dt, nz = p.z + (az / d) * sp * dt; p.yaw = turn(p.yaw, Math.atan2(ax, az), Math.min(1, dt * 8)); if (world.walkable(nx, p.z, p.y, false)) p.x = nx; if (world.walkable(p.x, nz, p.y, false)) p.z = nz; mv = 1.25; if (p.t <= 0) { p.state = "walk"; p.ai.nx = nearest(p.x); p.ai.nz = nearest(p.z); p.ai.d = (rand() * 4) | 0; p.ai.phase = 1; route(p.ai, 4.6 * p.side, wander(p.ai)); } }
      else { const w = p.ai.wp, dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz); if (d < 0.8) route(p.ai, 4.6 * p.side, wander(p.ai)); else { let blockedBy = false; for (const k of TRAFFIC) if (!k.dead && Math.abs(k.v) > 2 && Math.hypot(k.x - p.x, k.z - p.z) < 3.2 && world.isRoad(p.x + dx / d, p.z + dz / d)) blockedBy = true; if (!blockedBy) { const sp = p.speed, nx = p.x + (dx / d) * sp * dt, nz = p.z + (dz / d) * sp * dt; if (world.walkable(nx, nz, p.y, false)) { p.x = nx; p.z = nz; mv = 0.45; } else route(p.ai, 4.6 * p.side, wander(p.ai)); p.yaw = turn(p.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6)); } } }
      p.y = lerp(p.y, world.ground(p.x, p.z, p.y + 1), Math.min(1, dt * 12)); p.c.group.position.set(p.x, p.y, p.z); p.c.group.rotation.y = p.yaw; if (dP < 60) p.c.animate(dt, mv, 0, 0);
    };

    // ---------- heat and police ----------
    const heatEl = add("div", "pg-street"); heatEl.hidden = true; const speedo = add("div", "pg-speedo"); speedo.hidden = true;
    if (!document.getElementById("pg-street-css")) { const s = h("style"); s.id = "pg-street-css"; s.textContent = `.pg-street{position:absolute;top:22px;right:166px;font:700 22px/1 var(--pg-font,system-ui);letter-spacing:4px;color:#fff;text-shadow:0 2px 8px #000;pointer-events:none}.pg-street i{font-style:normal;opacity:.25}.pg-street.hot b{animation:pg-blink .5s steps(2) infinite}@keyframes pg-blink{50%{opacity:.35}}.pg-speedo{position:absolute;right:18px;bottom:96px;min-width:118px;padding:10px 14px;border-radius:12px;background:var(--pg-panel,#0009);color:var(--pg-text,#fff);font:12px/1.2 var(--pg-font,system-ui);text-align:right;pointer-events:none}.pg-speedo b{display:block;font-size:30px;line-height:1;font-variant-numeric:tabular-nums}.pg-speedo s{display:block;height:4px;margin-top:8px;border-radius:2px;background:#ffffff26;text-decoration:none;overflow:hidden}.pg-speedo s i{display:block;height:100%;background:var(--pg-accent,#fff);transform-origin:left}`; document.head.appendChild(s); }
    let shown = "";
    const showHeat = () => { const n = Math.ceil(heat - 0.001), hot = n > 0 && COPS.some((k) => !k.dead && Math.hypot(k.x - P.x, k.z - P.z) < 40), key = n + (hot ? "h" : ""); if (key === shown) return; shown = key; heatEl.hidden = n <= 0; heatEl.className = "pg-street" + (hot ? " hot" : ""); heatEl.innerHTML = "<b>" + "★".repeat(n) + "</b><i>" + "★".repeat(5 - n) + "</i>"; };
    function addHeat(n) { if (!c.police || !city || c.mode) return; const was = Math.ceil(heat - 0.001); heat = clamp(heat + n, 0, 5); calm = 0; const now = Math.ceil(heat - 0.001); if (now > was) { if (was === 0) say("The police are after you. Lose them.", true); emit("heat", now); } showHeat(); }
    const busted = () => { const lost = Math.floor(P.gold * 0.15); P.gold -= lost; heat = 0; calm = 0; bust = 0; if (P.car) leaveCar(); for (const k of COPS) scene.remove(k.m.group); COPS.length = 0; P.x = world.spawn.x + 0.5; P.z = world.spawn.z + 3.2; P.y = world.ground(P.x, P.z, 200); P.vx = P.vz = P.vy = 0; dirty = true; showHeat(); say(lost ? `Busted. The fine was ${lost} gold.` : "Busted.", true); emit("busted", lost); };

    // ---------- sound ----------
    const tone = (type, f, g) => { const o = ac.createOscillator(), gn = ac.createGain(), lp = ac.createBiquadFilter(); o.type = type; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 900; gn.gain.value = 0; o.connect(lp).connect(gn).connect(ac.destination); o.start(); return { o, gn, lp, g }; };
    function beep(k) { if (!sound || !ac) return; try { const o = ac.createOscillator(), gn = ac.createGain(), t = ac.currentTime, v = 0.05 * clamp(1 - Math.hypot(k.x - P.x, k.z - P.z) / 30, 0, 1); o.type = "square"; o.frequency.value = 410; gn.gain.setValueAtTime(v, t); gn.gain.setValueAtTime(0, t + 0.28); o.connect(gn).connect(ac.destination); o.start(t); o.stop(t + 0.3); } catch (e) {} }
    const sounds = (dt) => { if (!ac) return; try {
      if (!eng) { eng = [tone("sawtooth", 50, 0.035), tone("square", 25, 0.02)]; siren = tone("triangle", 650, 0.03); siren.lp.frequency.value = 3000; }
      const k = P.car, on = sound && k && !k.dead, sp = on ? Math.abs(k.v) : 0, gear = sp % 9, f = 42 + sp * 4.2 + gear * 3; for (const e of eng) { e.o.frequency.setTargetAtTime(e === eng[0] ? f : f / 2, ac.currentTime, 0.05); e.gn.gain.setTargetAtTime(on ? e.g * (0.6 + Math.min(1, Math.abs(k.acc || 0) / 10) * 0.4) : 0, ac.currentTime, 0.08); e.lp.frequency.value = 500 + sp * 40; }
      let near = 99; for (const c2 of COPS) if (!c2.dead) near = Math.min(near, Math.hypot(c2.x - P.x, c2.z - P.z)); sirenT += dt; siren.o.frequency.setTargetAtTime(sirenT % 0.9 < 0.45 ? 620 : 920, ac.currentTime, 0.02); siren.gn.gain.setTargetAtTime(sound && heat >= 1 ? siren.g * clamp(1 - near / 70, 0, 1) : 0, ac.currentTime, 0.1);
    } catch (e) {} };

    // ---------- the tick ----------
    const tick = (dt) => {
      const k = P.car; speedo.hidden = !k; if (k) { const kmh = Math.round(Math.abs(k.v) * 3.6 * 1.6); speedo.innerHTML = `${esc(k.def.name)}<b>${kmh}</b>km/h<s><i style="transform:scaleX(${clamp(k.hp / 100, 0, 1)})"></i></s>`; if (k.hp < 40 && rand() < dt * (k.hp < 20 ? 14 : 6)) DUST.emit(k.x + Math.sin(k.yaw) * 1.8, k.y + 1.1, k.z + Math.cos(k.yaw) * 1.8, (rand() - 0.5) * 0.4, 1.3, (rand() - 0.5) * 0.4, col(k.hp < 20 ? "#2a2a2a" : "#8a8a8a"), 0.9, 1.6, -0.3, 0.6); if (k.hp < 20 && rand() < dt * 10) GLOW.emit(k.x + Math.sin(k.yaw) * 1.9, k.y + 1, k.z + Math.cos(k.yaw) * 1.9, (rand() - 0.5), 1.2, (rand() - 0.5), col("#ff7a2a"), 0.5, 0.5, -0.5, 1); }
      for (const o of CARS) pose(o, dt);
      if (!city) { sounds(dt); return; }
      for (const t of TRAFFIC) { aiDrive(t, dt); pose(t, dt); }
      for (const t of COPS) { aiDrive(t, dt); pose(t, dt); if (t.lights && !t.dead) { const on = (performance.now() / 180 | 0) % 2 === 0; t.lights[0].visible = heat >= 1 ? on : false; t.lights[1].visible = heat >= 1 ? !on : false; if (heat >= 1 && rand() < dt * 20) GLOW.emit(t.x, t.y + 1.75, t.z, 0, 0.2, 0, col(on ? "#ff3030" : "#3070ff"), 1.4, 0.12); } }
      for (const p of PEDS) pedStep(p, dt, Math.hypot(p.x - P.x, p.z - P.z));
      // shooting where people can see it
      if (P.atk > wasAtk + 0.01 && wOf().cls === "gun") { let seen = false; for (const p of PEDS) if (p.state !== "down" && Math.hypot(p.x - P.x, p.z - P.z) < 24) { flee(p, P.x, P.z); seen = true; } if (seen) addHeat(0.3); } wasAtk = P.atk;
      // keep the streets full around the player, without anything appearing in sight
      if ((spawnT -= dt) <= 0) { spawnT = 1;
        for (const t of TRAFFIC.slice()) if (Math.hypot(t.x - P.x, t.z - P.z) > 120 || (t.dead && Math.hypot(t.x - P.x, t.z - P.z) > 60)) { scene.remove(t.m.group); TRAFFIC.splice(TRAFFIC.indexOf(t), 1); }
        while (TRAFFIC.length < c.traffic) { const at = spot(true, 45, 95); if (!at) break; TRAFFIC.push(newCar(false, at)); }
        const want = heat >= 1 ? Math.min(4, Math.ceil(heat)) : 0; for (const t of COPS.slice()) if ((heat < 1 && Math.hypot(t.x - P.x, t.z - P.z) > 50) || Math.hypot(t.x - P.x, t.z - P.z) > 140 || t.dead && Math.hypot(t.x - P.x, t.z - P.z) > 60) { scene.remove(t.m.group); COPS.splice(COPS.indexOf(t), 1); }
        while (COPS.filter((t) => !t.dead).length < want) { const at = spot(true, 50, 90); if (!at) break; COPS.push(newCar(true, at)); }
      }
      if (heat > 0) { let near = 99; for (const t of COPS) if (!t.dead) near = Math.min(near, Math.hypot(t.x - P.x, t.z - P.z)); calm = near < 38 ? 0 : calm + dt; if (calm > 12) { calm = 0; heat = Math.max(0, Math.ceil(heat - 0.001) - 1); if (heat <= 0) { heat = 0; say("You lost them.", true); emit("heat", 0); } }
        if (!P.car && !P.dead && near < 6 && COPS.some((t) => !t.dead && Math.hypot(t.x - P.x, t.z - P.z) < 6 && Math.abs(t.v) < 3)) { if ((bust += dt) > 2.2) busted(); } else bust = Math.max(0, bust - dt); }
      showHeat(); sounds(dt);
    };
    /** Paint on the streets: dashed centre lines between corners and zebra crossings at them, in one draw call. */
    const paint = () => { const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), tp = new THREE.Vector3(), marks = [];
      for (const a of lines) for (const b of lines) for (const axis of [0, 1]) { const x0 = axis ? a : b, z0 = axis ? b : a, dx = axis ? 0 : 1, dz = axis ? 1 : 0; if (!road(x0, z0) || !road(x0 + dx * G * 0.5, z0 + dz * G * 0.5)) continue;
        for (let u = 5.5; u < G - 5; u += 3.2) marks.push([x0 + dx * u, z0 + dz * u, axis ? 0 : Math.PI / 2, 0.16, 1.7]);
        for (let w = -2.6; w <= 2.7; w += 0.9) marks.push([x0 + dx * 4.3 + dz * w, z0 + dz * 4.3 + dx * w, axis ? 0 : Math.PI / 2, 0.42, 1.6]); }
      if (!marks.length) return; const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#d9d6cc", transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), marks.length);
      marks.forEach(([x, z, r, w, l], i) => { M4.compose(tp.set(x, world.ground(x, z, 200) + 0.03, z), q.setFromEuler(e.set(0, r, 0)), sc.set(w, 1, l)); im.setMatrixAt(i, M4); }); im.receiveShadow = true; im.renderOrder = 1; scene.add(im); };
    const init = () => { for (const k of CARS) { if (k.hp === undefined) k.hp = 100; if (k.vs === undefined) k.vs = 0; } if (!city) return; paint(); for (let i = 0; i < c.pedestrians; i++) { const at = spot(false); if (at && Math.hypot(at.x - world.spawn.x, at.z - world.spawn.z) > 4) PEDS.push(newPed(at)); } for (let i = 0; i < c.traffic; i++) { const at = spot(false); if (at && Math.hypot(at.x - world.spawn.x, at.z - world.spawn.z) > 14) TRAFFIC.push(newCar(false, at)); } };
    /** Take the nearest car on the street. The driver gets out and runs. */
    const take = () => { let best = null, bd = 3.8; for (const t of [...TRAFFIC, ...COPS]) if (!t.dead) { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < bd) { bd = d; best = t; } } if (!best) return null;
      (best.cop ? COPS : TRAFFIC).splice((best.cop ? COPS : TRAFFIC).indexOf(best), 1); if (best.cop) { addHeat(2); for (const l of best.lights) l.visible = false; } else if (COPS.some((t) => !t.dead && Math.hypot(t.x - P.x, t.z - P.z) < 30)) addHeat(1);
      const at = { x: best.x - Math.cos(best.yaw) * 1.8, z: best.z + Math.sin(best.yaw) * 1.8, nx: best.ai.nx, nz: best.ai.nz, d: best.ai.d }; if (PEDS.length < c.pedestrians + 6 && world.walkable(at.x, at.z, best.y, false)) { const p = newPed(at); flee(p, P.x, P.z); PEDS.push(p); }
      best.v = 0; best.ai = null; CARS.push(best); return best; };
    return { drive, tick, init, take, get heat() { return heat; }, addHeat, traffic: TRAFFIC, police: COPS, people: PEDS, camDist: () => (P.car ? Math.max(7.2, ((P.car.def.model && P.car.def.model.height) || 4.3) * 1.75) : 8.5), /* fixed for the vehicle's size: the view never zooms by itself */
      /** Where the chase camera looks from: behind the car, swinging out when it slides. */
      camYaw: (k) => k.yaw + Math.PI - clamp(Math.atan2(k.vs || 0, Math.abs(k.v) + 1), -0.7, 0.7) * 0.55,
      fov: (dt) => { if (!camera.isPerspectiveCamera || first) return; const want = 58; if (Math.abs(camera.fov - want) > 0.15) { camera.fov = lerp(camera.fov, want, Math.min(1, dt * (P.car ? 3 : 9))); camera.updateProjectionMatrix(); } } };
  })();
  street.init();

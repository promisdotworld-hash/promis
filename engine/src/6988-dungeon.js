
  /* ----- dungeons -----
     A dungeon is a stone arch out in the world and a run of halls behind it. Each hall is closed in, lit by its own fire, with pillars
     to fight round; its foes wake when you step in and the way on (the glowing door in the far wall) opens only when they are all down.
     The last hall holds the boss; beating it pays the reward and leads back out under the arch. The halls are built far above the world,
     out of sight, like the rooms of houses: they are drawn only while someone is inside. The south door of every hall is the way out. */
  const DUNG = (c.world.dungeons || []).map((v, di) => {
    const ids = v.monsters.filter((id) => c.monsters[id]), boss = c.monsters[v.boss] ? v.boss : null; if (!ids.length && !boss) return null;
    const l = (v.at && world.landmarks.find((q) => q.id === v.at)) || world.spawn, ex = clamp(l.x + 0.5 + v.x, 4, N - 4), ez = clamp(l.z + 0.5 + v.z, 4, N - 4), ey = world.ground(ex, ez, 200);
    if (ey < world.seaY + 0.1) return null;
    const S = v.size, H = 7.5, t = 0.6, cols = Math.max(1, Math.floor((N - 8) / (S + 6))), spot = (k) => [clamp(4 + S / 2 + (k % cols) * (S + 6), S / 2 + 3, N - S / 2 - 3), clamp(N - S / 2 - 8 - (di * 2 + Math.floor(k / cols)) * (S + 8), S / 2 + 3, N - S / 2 - 3)]; /* halls side by side, never stacked: the ground under a spot has one height */
    const fl = new THREE.MeshLambertMaterial({ color: col(v.floor, "#4a4552") }), wl = new THREE.MeshLambertMaterial({ color: col(v.wall, "#6d6577") }), lightC = col(v.light, "#ffb070");
    const levels = [];
    for (let k = 0; k < v.rooms; k++) {
      const y0 = 330, [cx, cz] = spot(k), grp = new THREE.Group(), tri = [];
      const box = (xa, ya, za, xb, yb, zb, mat, bare) => { const m = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, yb - ya, zb - za), mat); m.position.set((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2); m.receiveShadow = m.castShadow = true; grp.add(m); if (bare) return m; const q = [[xa, ya, za], [xb, ya, za], [xb, ya, zb], [xa, ya, zb], [xa, yb, za], [xb, yb, za], [xb, yb, zb], [xa, yb, zb]]; for (const [a, b, e] of [[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]) tri.push(...q[a], ...q[b], ...q[e]); return m; };
      const xa = cx - S / 2, xb = cx + S / 2, za = cz - S / 2, zb = cz + S / 2;
      box(xa - t, y0 - 0.5, za - t, xb + t, y0, zb + t, fl); box(xa - t, y0, za - t, xb + t, y0 + H, za, wl); box(xa - t, y0, zb, xb + t, y0 + H, zb + t, wl); box(xa - t, y0, za, xa, y0 + H, zb, wl); box(xb, y0, za, xb + t, y0 + H, zb, wl); box(xa - t, y0 + H, za - t, xb + t, y0 + H + 0.3, zb + t, wl, true);
      for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const qx = cx + px * S * 0.26, qz = cz + pz * S * 0.22; box(qx - 0.55, y0, qz - 0.55, qx + 0.55, y0 + H, qz + 0.55, wl); }
      /* the way on: a door-shaped glow in the far wall, dim red while foes stand, bright when the hall is clear; and the way out behind */
      const glowM = new THREE.MeshBasicMaterial({ color: 0x8a2b2b, transparent: true, opacity: 0.9 }), glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.8), glowM); glow.position.set(cx, y0 + 1.4, za + 0.03); grp.add(glow);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.8), new THREE.MeshBasicMaterial({ color: lightC.clone().multiplyScalar(0.55) })); back.position.set(cx, y0 + 1.4, zb - 0.03); back.rotation.y = Math.PI; grp.add(back);
      const lamp = new THREE.PointLight(lightC, 40, S * 1.5, 1.4); lamp.position.set(cx, y0 + H - 1.2, cz); grp.add(lamp);
      for (const s of [-1, 1]) { const fire = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: lightC })); fire.position.set(cx + s * 1.6, y0 + 3.1, za + 0.35); grp.add(fire); }
      grp.visible = false; scene.add(grp); world.shape(tri);
      const R = { r: { name: v.rooms > 1 ? `${v.name}, hall ${k + 1}` : v.name, door: "" }, cx, cz, y0, w: S, d: S, t, hgt: H, grp, things: [], made: true, dung: true };
      /* a puzzle hall: three stone plates that glow while stood on and fade after eight seconds; the far door needs all three alight at once */
      let plates = null; if (v.puzzle === "plates" && k === Math.min(1, v.rooms - 1)) { plates = [[-0.3, 0.05], [0.3, 0.05], [0, -0.28]].map(([fx, fz]) => { const px = cx + fx * S, pz = cz + fz * S, mat = new THREE.MeshStandardMaterial({ color: col(v.wall, "#6d6577"), emissive: lightC.clone(), emissiveIntensity: 0.05, roughness: 0.6 }), mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.12, 24), mat); mesh.position.set(px, y0 + 0.06, pz); mesh.receiveShadow = true; grp.add(mesh); return { x: px, z: pz, mat, t: 0 }; }); }
      /* a lever hall: three levers of three colours; three runes over the far door glow in the order they must be pulled. A wrong pull resets them all */
      let levers = null, runes = null; if (v.puzzle === "levers" && k === Math.min(1, v.rooms - 1)) { const cols3 = ["#ff5a4e", "#f2c230", "#4fd8ff"];
        levers = [[-0.34, 0.08], [0, -0.3], [0.34, 0.08]].map(([fx, fz], i) => { const px = cx + fx * S, pz = cz + fz * S, base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), wl); base.position.set(px, y0 + 0.25, pz); grp.add(base); const arm = new THREE.Group(); arm.position.set(px, y0 + 0.5, pz); const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), new THREE.MeshStandardMaterial({ color: "#3b332c", roughness: 0.8 })); stick.position.y = 0.5; const knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({ color: cols3[i], emissive: new THREE.Color(cols3[i]), emissiveIntensity: 0.5 })); knob.position.y = 1; arm.add(stick, knob); arm.rotation.x = 0.6; grp.add(arm); return { x: px, z: pz, arm, pulled: false, near: false }; });
        runes = cols3.map((cc) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(cc).multiplyScalar(0.25) })); grp.add(m); return { m, on: new THREE.Color(cc), off: new THREE.Color(cc).multiplyScalar(0.2) }; }); }
      ROOMS.push(R); levels.push({ R, y0, cx, cz, glowM, mobs: [], entered: false, cleared: false, plates, levers, runes, order: null, prog: 0, wrongT: 0, solved: !plates && !levers });
    }
    /* the arch: two stone legs, a lintel and a gate of the dungeon's light */
    const arch = new THREE.Group(), st = new THREE.MeshStandardMaterial({ color: col(v.wall, "#6d6577").clone().lerp(new THREE.Color("#ffffff"), 0.35), emissive: lightC.clone().multiplyScalar(0.12), roughness: 0.85 });
    const leg = (w, hh, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), st); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; arch.add(m); };
    leg(0.7, 3.6, 0.7, -1.35, 1.8, 0); leg(0.7, 3.6, 0.7, 1.35, 1.8, 0); leg(3.6, 0.7, 0.9, 0, 3.85, 0);
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(2, 3.4), new THREE.MeshBasicMaterial({ color: lightC, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); gate.position.set(0, 1.75, 0); arch.add(gate);
    const yaw = Math.atan2(world.spawn.x + 0.5 - ex, world.spawn.z + 0.5 - ez); arch.rotation.y = yaw; arch.position.set(ex, ey - 0.05, ez); scene.add(arch); for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: lightC })); rune.position.set(Math.cos(a) * 1.75, 1.9 + Math.sin(a) * 2.25, 0.5); arch.add(rune); } /* a ring of glowing stones that reads from any side */
    return { v, ids, boss, ex, ez, ey, yaw, gate, levels, S, done: false, at: -1, cd: 0 };
  }).filter(Boolean);
  let dFade = null, dEl = null;
  const dGo = (D, k) => { dFade = { t: 0, D, k, moved: false }; };
  const dLeave = (D) => { for (const L of D.levels) { for (const m of L.mobs) if (m.alive) { m.alive = false; m.once = true; if (m.c) m.c.group.visible = false; } L.mobs.length = 0; if (!D.done) { L.entered = false; L.cleared = false; L.glowM.color.set(0x8a2b2b); if (L.plates) { L.solved = false; for (const q of L.plates) { q.t = 0; q.mat.emissiveIntensity = 0.05; } } if (L.levers) { L.solved = false; L.order = null; L.prog = 0; for (const q of L.levers) q.pulled = false; } } } D.at = -1; };
  const dSpawn = (D, L, last) => { const S = D.S, n = D.v.perRoom, cx = L.cx, cz = L.cz; for (let i = 0; i < (last && D.boss ? Math.max(0, n - 2) : n) && D.ids.length; i++) { const def = c.monsters[D.ids[i % D.ids.length]]; let x = cx, z = cz - S * 0.18; for (let tries = 0; tries < 20; tries++) { const qx = cx + (rand() - 0.5) * (S - 5), qz = cz - S * 0.18 + (rand() - 0.5) * (S * 0.42); if (Math.abs(world.ground(qx, qz, L.y0 + 0.5) - L.y0) < 0.2 && !world.solid(qx, L.y0 + 1, qz)) { x = qx; z = qz; break; } } /* never inside a pillar */ const m = addMonster(def, x, z); m.y = L.y0; m.once = true; m.dung = L; L.mobs.push(m); }
    if (last && D.boss) { const m = addMonster(c.monsters[D.boss], cx, cz - S * 0.25); m.y = L.y0; m.once = true; m.dung = L; L.mobs.push(m); say(`${c.monsters[D.boss].name} waits in the last hall.`, true); } };
  const stepDungeons = (dt) => {
    if (!DUNG.length) return;
    if (dFade) { if (!dEl) { dEl = h("div"); dEl.style.cssText = "position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4"; ui.appendChild(dEl); } dFade.t += dt; dEl.style.opacity = String(clamp(dFade.t < 0.2 ? dFade.t / 0.2 : 1 - (dFade.t - 0.3) / 0.35, 0, 1));
      if (!dFade.moved && dFade.t >= 0.2) { dFade.moved = true; const { D, k } = dFade; P.vy = 0; P.vx = P.vz = 0;
        if (k < 0) { dLeave(D); const fx = Math.sin(D.yaw), fz = Math.cos(D.yaw); P.x = D.ex + fx * 2.4; P.z = D.ez + fz * 2.4; P.y = world.ground(P.x, P.z, 200); D.cd = 2; }
        else { const L = D.levels[k]; D.at = k; P.x = L.cx; P.z = L.cz + D.S / 2 - 2; P.y = L.y0 + 0.05; P.yaw = Math.PI; if (typeof cam !== "undefined" && cam) cam.yaw = 0; if (!L.entered) { L.entered = true; if (!D.done) dSpawn(D, L, k === D.levels.length - 1); else { L.cleared = true; L.glowM.color.copy(col(D.v.light, "#ffb070")); } say(L.R.r.name); if (L.plates && !L.solved) say(`Light all ${L.plates.length} plates at once: each fades eight seconds after you step off.`, true); if (L.levers && !L.solved) say("Pull the levers in the order the runes over the door show.", true); } } }
      if (dFade.t > 0.7) dFade = null; return; }
    for (const D of DUNG) { D.gate.material.opacity = 0.45 + Math.sin(performance.now() / 300) * 0.15; D.cd = Math.max(0, D.cd - dt);
      if (D.at < 0) { if (!P.dead && !P.car && D.cd <= 0 && Math.hypot(P.x - D.ex, P.z - D.ez) < 1.3 && Math.abs(P.y - D.ey) < 2.5) dGo(D, 0); continue; }
      const L = D.levels[D.at]; if (!L) continue;
      if (P.dead || P.y < L.y0 - 6 || Math.abs(P.x - L.cx) > D.S || Math.abs(P.z - L.cz) > D.S) { dLeave(D); continue; } /* died or left some other way: the halls reset */
      if (L.plates && !L.solved) { let lit = 0; for (const q of L.plates) { if (Math.hypot(P.x - q.x, P.z - q.z) < 1 && Math.abs(P.y - L.y0) < 1) { if (q.t <= 0) audio.play("gem", { vol: 0.6 }); q.t = 8; } q.t = Math.max(0, q.t - dt); if (q.t > 0) lit++; q.mat.emissiveIntensity = q.t > 0 ? 0.6 + 0.4 * Math.min(1, q.t / 2) * (q.t < 2 ? 0.5 + 0.5 * Math.sin(q.t * 20) : 1) : 0.05; }
        if (lit === L.plates.length) { L.solved = true; for (const q of L.plates) q.mat.emissiveIntensity = 1.2; audio.play("chest", { vol: 0.6 }); say(L.mobs.some((m) => m.alive) ? "The plates hold. Now clear the hall." : "The plates hold.", true); } }
      if (L.levers && !L.solved) { if (!L.order) L.order = [0, 1, 2].sort(() => rand() - 0.5);
        const ph = Math.floor(performance.now() / 650) % 4; L.runes.forEach((r, i) => { r.m.position.set(L.cx + (i - 1) * 0.6, L.y0 + 3.3, L.cz - D.S / 2 + 0.25); r.m.material.color.copy(ph < 3 && L.order[ph] === i ? r.on : r.off); }); /* the order, shown over and over: the first colour, the second, the third, a pause */
        if (L.wrongT > 0) { L.wrongT -= dt; if (L.wrongT <= 0) { for (const q of L.levers) q.pulled = false; L.prog = 0; } }
        L.levers.forEach((q, i) => { const d = Math.hypot(P.x - q.x, P.z - q.z), was = q.near; q.near = d < 1.2 && Math.abs(P.y - L.y0) < 1.2; q.arm.rotation.x += ((q.pulled ? -0.6 : 0.6) - q.arm.rotation.x) * Math.min(1, dt * 10);
          if (q.near && !was && !q.pulled && L.wrongT <= 0) { q.pulled = true; if (L.order[L.prog] === i) { L.prog++; audio.play("gem", { vol: 0.6 }); if (L.prog === L.levers.length) { L.solved = true; audio.play("chest", { vol: 0.6 }); say(L.mobs.some((m) => m.alive) ? "The levers hold. Now clear the hall." : "The levers hold.", true); } } else { L.wrongT = 0.9; audio.play("hit", { vol: 0.6 }); say("Wrong lever. They all spring back."); } } }); }
      if (!L.cleared && L.solved && L.mobs.every((m) => !m.alive)) { L.cleared = true; L.glowM.color.copy(col(D.v.light, "#ffb070")); audio.play("chest", { vol: 0.5 }); say(D.at === D.levels.length - 1 ? `${D.v.name}: cleared` : "The way on is open.", true);
        if (D.at === D.levels.length - 1 && !D.done) { D.done = true; const r = D.v.reward; if (r.item) give(r.item, r.count, true); if (r.gold) P.gold += r.gold; if (r.xp) gainXp(r.xp); say(`Reward: ${[r.item && (c.items[r.item] || c.weapons[r.item]) ? (c.items[r.item] || c.weapons[r.item]).name + (r.count > 1 ? " x" + r.count : "") : "", r.gold ? r.gold + " gold" : "", r.xp ? r.xp + " xp" : ""].filter(Boolean).join(", ")}`, true); } }
      const near = Math.abs(P.y - L.y0) < 2 && Math.abs(P.x - L.cx) < 1.4;
      if (near && P.z < L.cz - D.S / 2 + 1.2 && L.cleared) dGo(D, D.at < D.levels.length - 1 ? D.at + 1 : -1);
      else if (near && P.z > L.cz + D.S / 2 - 0.9) dGo(D, -1); }
  };

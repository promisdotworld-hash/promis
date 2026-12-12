  /* ----- the zone and the points -----
     zone: the battle royale loop. A wall of light closes on a random spot in steps; outside it everyone loses health, more with each
     step, and bots head inside. With lastStanding, the last one alive wins and the fallen do not come back.
       zone: { phases, wait (seconds before each closing), shrink (seconds a closing takes), end (final radius), damage, lastStanding }
     capture: the territory loop. Places on the map are taken by standing in them alone; each one held scores every second for its
     side, and the first side to the target wins. Foes are sent to the points to take them back.
       capture: { points: [landmarkIds], radius, time (seconds to take a point), target (score to win) } */
  const zone = (() => {
    const Z = c.zone; if (!Z) return { tick() {}, state: null };
    const rMax = N * 0.62, rEnd = Math.max(4, Z.end || 10), phases = Math.max(1, Z.phases || 5), st = { r: rMax, from: rMax, to: rMax, cx: N / 2, cz: N / 2, fx: N / 2, fz: N / 2, tx: N / 2, tz: N / 2, phase: 0, t: Z.wait || 40, closing: false, hurtT: 0, won: false };
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.MeshBasicMaterial({ color: Z.color || "#5aa8ff", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    wall.scale.set(st.r, 140, st.r); wall.position.set(st.cx, 40, st.cz); wall.renderOrder = 5; scene.add(wall);
    const hud = topLine("pg-br");
    if (!document.getElementById("pg-zn-css")) { const s = h("style"); s.id = "pg-zn-css"; s.textContent = `.pg-br{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:6px 16px;border-radius:999px;background:#000b;color:#fff;font:700 14px/1.2 var(--pg-font,system-ui);pointer-events:none;white-space:nowrap;font-variant-numeric:tabular-nums}.pg-br b{color:var(--pg-accent,#ffd24a)}.pg-br.out{background:#7a1020d0}`; document.head.appendChild(s); }
    const next = () => { st.phase++; st.from = st.r; st.to = st.phase >= phases ? rEnd : rEnd + (rMax - rEnd) * Math.pow(1 - st.phase / phases, 1.25); st.fx = st.cx; st.fz = st.cz; const room = Math.max(0, st.from - st.to) * 0.85, a = rand() * TAU, d = rand() * room; let tx = st.cx + Math.cos(a) * d, tz = st.cz + Math.sin(a) * d; tx = clamp(tx, st.to + 2, N - st.to - 2); tz = clamp(tz, st.to + 2, N - st.to - 2); st.tx = tx; st.tz = tz; st.closing = true; st.t = Z.shrink || 25; say("The zone is closing.", true); sfx("quest"); };
    let armed = false;
    return { state: st,
      tick(dt) { if (!started || st.won) { hud.hidden = true; return; }
        if (!armed) { armed = true; if (Z.lastStanding) for (const m of M) if (m.def.aggro > 0) m.once = true; }
        st.t -= dt; if (st.closing) { const k = 1 - Math.max(0, st.t) / (Z.shrink || 25); st.r = st.from + (st.to - st.from) * k; st.cx = st.fx + (st.tx - st.fx) * k; st.cz = st.fz + (st.tz - st.fz) * k; if (st.t <= 0) { st.closing = false; st.t = st.phase >= phases ? 1e9 : Z.wait || 40; } } else if (st.t <= 0 && st.phase < phases) next();
        wall.scale.set(st.r, 140, st.r); wall.position.set(st.cx, 40, st.cz); wall.material.opacity = 0.16 + Math.sin(performance.now() / 300) * 0.04;
        const dmg = (Z.damage || 2) * (1 + st.phase * 0.6), out = (x, z) => Math.hypot(x - st.cx, z - st.cz) > st.r;
        if ((st.hurtT -= dt) <= 0) { st.hurtT = 1; if (!P.dead && out(P.x, P.z)) { P.hp -= dmg; floatAt(P.x, P.y + 2.1, P.z, "-" + Math.round(dmg), "me"); pc.flash = 0.1; if (P.hp <= 0) { P.hp = 0.001; P.invuln = 0; hurtPlayer(9999, null, ""); } }
          for (const m of M) if (m.alive && out(m.x, m.z)) applyHit(m, dmg, "", "zone"); }
        /* bots are not fools: anyone outside heads for the middle of the zone */
        for (const m of M) if (m.alive && Math.hypot(m.hx - st.cx, m.hz - st.cz) > st.r * 0.8) { const a = rand() * TAU, rr = rand() * st.r * 0.6; m.hx = clamp(st.cx + Math.cos(a) * rr, 4, N - 4); m.hz = clamp(st.cz + Math.sin(a) * rr, 4, N - 4); if (m.state === "idle") { m.tx = m.hx; m.tz = m.hz; } }
        if (Z.lastStanding && !P.dead) { const left = M.filter((m) => m.alive && m.def.aggro > 0).length; if (!left) { st.won = true; sfx("level"); emit("victory"); showOver(Z.title || "Last one standing", Z.text || "Everyone else is down.", "Play again", () => location.reload()); } st.left = left; }
        const o = out(P.x, P.z); hud.classList.toggle("out", o); hud.hidden = false; hud.innerHTML = `${o ? "<b>Outside the zone</b> · " : ""}${st.closing ? "Zone closing" : st.phase >= phases ? "Final zone" : `Zone closes in <b>${Math.ceil(st.t)}</b>s`}${Z.lastStanding ? ` · ${st.left != null ? st.left : ""} left` : ""}`; } };
  })();

  const capture = (() => {
    const C0 = c.capture; if (!C0 || !C0.points.length) return { tick() {}, state: null };
    const rad = C0.radius || 7, need = C0.time || 8, target = C0.target || 200, col0 = new THREE.Color("#c8c8c8"), mine = new THREE.Color(c.theme.accent || "#4ab3ff"), foe = new THREE.Color("#ff4a4a");
    const pts = C0.points.map((id, i) => { const l = world.landmarks.find((q) => q.id === id); if (!l) return null; const x = l.x + 0.5, z = l.z + 0.5, y = world.ground(x, z, 200);
      const disk = new THREE.Mesh(new THREE.RingGeometry(rad - 0.5, rad, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col0, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false })); disk.position.set(x, y + 0.08, z); scene.add(disk);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(rad - 0.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col0, transparent: true, opacity: 0.18, toneMapped: false, depthWrite: false })); fill.position.set(x, y + 0.06, z); scene.add(fill);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 8), new THREE.MeshStandardMaterial({ color: "#d8d8d8" })); pole.position.set(x, y + 3, z); scene.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshBasicMaterial({ color: col0, side: THREE.DoubleSide })); flag.position.set(x + 0.8, y + 5.4, z); scene.add(flag);
      return { id, name: l.name || id, x, z, y, disk, fill, flag, own: 0, prog: 0, letter: "ABCDEFGH"[i] }; }).filter(Boolean);
    if (!pts.length) return { tick() {}, state: null };
    const st = { me: 0, them: 0, points: pts, won: false }, hud = topLine("pg-br");
    if (!document.getElementById("pg-zn-css")) { const s = h("style"); s.id = "pg-zn-css"; s.textContent = `.pg-br{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:6px 16px;border-radius:999px;background:#000b;color:#fff;font:700 14px/1.2 var(--pg-font,system-ui);pointer-events:none;white-space:nowrap;font-variant-numeric:tabular-nums}.pg-br b{color:var(--pg-accent,#ffd24a)}.pg-br.out{background:#7a1020d0}`; document.head.appendChild(s); }
    let armed = false;
    return { state: st,
      tick(dt) { if (!started || st.won) { hud.hidden = true; return; }
        if (!armed) { armed = true; let i = 0; for (const m of M) if (m.alive && m.def.aggro > 0 && !m.def.boss) { const p = pts[i++ % pts.length]; m.hx = p.x + (rand() - 0.5) * rad; m.hz = p.z + (rand() - 0.5) * rad; m.tx = m.hx; m.tz = m.hz; } } /* the other side is sent out to hold the points */
        for (const p of pts) { const meIn = !P.dead && Math.hypot(P.x - p.x, P.z - p.z) < rad, foesIn = M.some((m) => m.alive && m.def.aggro > 0 && Math.hypot(m.x - p.x, m.z - p.z) < rad);
          const push = meIn && !foesIn ? 1 : foesIn && !meIn ? -1 : 0; if (push) { p.prog = clamp(p.prog + (push * dt) / need, -1, 1); if (p.prog >= 1 && p.own !== 1) { p.own = 1; say(`${p.name} is yours.`, true); sfx("level"); ring(p.x, p.y, p.z, rad, c.theme.accent, 0.8); emit("capture", p.id, "me"); } else if (p.prog <= -1 && p.own !== -1) { p.own = -1; say(`${p.name} was taken.`); emit("capture", p.id, "them"); } else if (p.own === 1 && p.prog < 0) p.own = 0; else if (p.own === -1 && p.prog > 0) p.own = 0; }
          const k = p.own === 1 ? mine : p.own === -1 ? foe : col0; p.disk.material.color.copy(k); p.flag.material.color.copy(k); p.fill.material.color.copy(p.prog >= 0 ? mine : foe); p.fill.scale.setScalar(Math.max(0.02, Math.abs(p.prog))); p.flag.position.y = p.y + 1.2 + Math.abs(p.prog) * 4.2; }
        st.me += pts.filter((p) => p.own === 1).length * dt; st.them += pts.filter((p) => p.own === -1).length * dt;
        if (st.me >= target || st.them >= target) { st.won = true; const win = st.me >= target; sfx(win ? "level" : "die"); emit("captureend", win); showOver(win ? (C0.title || "The map is yours") : "They hold the map", win ? C0.text || `First to ${target}.` : `They reached ${target} first.`, "Play again", () => location.reload()); }
        hud.hidden = false; hud.innerHTML = `<b>${Math.floor(st.me)}</b> · ${pts.map((p) => `<span style="color:${p.own === 1 ? "var(--pg-accent,#4ab3ff)" : p.own === -1 ? "#ff6a6a" : "#ddd"}">${p.letter}</span>`).join(" ")} · ${Math.floor(st.them)} <span style="opacity:.7">/ ${target}</span>`; } };
  })();

/* ---------- how a fight feels in a world ----------
   pkFightFeel(kit, o) gives the hero of a built world a way out and a way to stand: a dodge roll with a short time in which nothing can
   touch him, a block that holds off a blow from the front (and, raised just in time, throws the striker off balance), and it gives a boss
   a fight in three parts: at two thirds it calls down marked ground that bursts, at one third it does so faster, and once only, near its
   end, a last great ring that must be rolled through, blocked or stepped out of. Every danger is drawn on the ground before it lands.
   o: { scene, stage, ctl, input, H, playing(), hurtHero(n, x, z), guard(s), toast(a, b), hero() }.
   One key does both: G (or left Alt) while moving is the roll, held while standing is the block. Times are in seconds and are what the
   tests hold: roll 0.38 (untouchable 0.42), again after 0.8; a block raised less than 0.22 ago is a parry; a marked ground bursts after 1.1,
   the last ring after 1.5. */
const PKFF = { roll: 0.38, safe: 0.42, again: 0.8, speed: 11.5, parry: 0.22, mark: 1.1, last: 1.5, lastR: 8.5 };
function pkFightFeel(kit, o) {
  const { scene, stage, ctl, input, H } = o, T = PKFF, marks = [], bosses = new Map(); let rollT = 0, safeT = 0, coolT = 0, blockT = -1, wantBlock = false, held = false, disposed = false, rolls = 0, parries = 0, blocks = 0;
  const sfx = (n, v) => { try { kit.sfx(n, { vol: v || 0.4 }); } catch (e) {} }, hero = () => (o.hero ? o.hero() : null), body = () => ctl.body;
  const dirOf = () => { const b = body(); let x = 0, z = 0; if (b && Math.hypot(b.vx || 0, b.vz || 0) > 0.8) { x = b.vx; z = b.vz; } else { const h = hero(), yaw = h && h.group ? h.group.rotation.y : 0; x = Math.sin(yaw); z = Math.cos(yaw); } const L = Math.hypot(x, z) || 1; return [x / L, z / L]; };
  let rd = [0, 1];
  const api = {
    times: T, get rolling() { return rollT > 0; }, get safe() { return safeT > 0; }, get blocking() { return blockT >= 0; }, get marks() { return marks.length; }, stats: () => ({ rolls, parries, blocks }), facing: () => { const h = hero(); return h && h.group ? h.group.rotation.y : 0; },
    /** The dodge roll: a burst the way the hero moves (or faces), untouchable for a moment. False while one runs or just after. */
    roll() { const b = body(); if (!b || rollT > 0 || coolT > 0 || disposed) return false; rd = dirOf(); rollT = T.roll; safeT = T.safe; coolT = T.again; blockT = -1; rolls++; ctl.slideX = rd[0]; ctl.slideZ = rd[1]; ctl.slideV = T.speed * 1.5; ctl.slideT = T.roll; /* the controller's own low slide carries the body over the ground, with its collisions */ if (o.guard) o.guard(T.safe); sfx("swing", 0.35); const h = hero(); if (h && h.act) try { h.act("roll", 1.6); } catch (e) {} return true; },
    /** Raises or lowers the guard. */
    block(on) { wantBlock = !!on; if (!on) blockT = -1; else if (blockT < 0 && rollT <= 0) blockT = 0; return blockT >= 0; },
    /** A blow is coming from f (a foe, or anything with x and z; nothing means from all round). True when it does not land: rolled through, or blocked from the front. */
    absorb(f, amount) { if (safeT > 0) return true; if (blockT < 0) return false; const b = body(); if (!b) return false; if (f && f.x != null) { const h = hero(), yaw = h && h.group ? h.group.rotation.y : 0, dx = f.x - b.x, dz = f.z - b.z, L = Math.hypot(dx, dz) || 1; if ((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / L < 0.1) return false; /* a guard covers the front only */
        b.vx = -(dx / L) * 3.5; b.vz = -(dz / L) * 3.5; if (blockT <= T.parry) { parries++; if (f.hurt && f.alive !== false) try { f.hurt(6, b.x, b.z, true, { parry: true }); } catch (e) {} if (f.stun != null) f.stun = Math.max(f.stun || 0, 1.1); if (stage.hitStop) stage.hitStop(0.09, 0.05); sfx("parry", 0.55); if (o.toast) o.toast("Parried"); } else { blocks++; sfx("block", 0.45); } }
      else { blocks++; sfx("block", 0.45); } if (stage.shake) try { stage.shake(0.12, 0.14); } catch (e) {} return true; },
    /** Ground marked for a burst: a ring that fills, then lands on whoever stands in it. */
    mark(x, z, r, after, n) { if (marks.length >= 14 || disposed) return null; const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r, 40), new THREE.MeshBasicMaterial({ color: "#ff4a3a", transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })), fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: "#ff4a3a", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })), g = new THREE.Group(); ring.rotation.x = fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(0.01); g.add(ring, fill); g.position.set(x, H(x, z) + 0.14, z); scene.add(g); const m = { x, z, r, t: 0, T: Math.max(0.3, after || T.mark), n: n || 1, g, fill }; marks.push(m); return m; },
    /** A boss took a blow: its fight moves on when its health passes two thirds, one third, and once only near the end. */
    foeHit(f) { if (!f || !f.isBoss || !f.max) return 0; let s = bosses.get(f); if (!s) { s = { phase: 1, last: false, t: 0 }; bosses.set(f, s); } const k = Math.max(0, f.hp) / f.max;
      if (s.phase < 2 && k <= 0.66) { s.phase = 2; s.t = 0.2; if (o.toast) o.toast(f.name || "The boss", "The ground is marked: move"); sfx("quest", 0.5); if (stage.shake) try { stage.shake(0.3, 0.4); } catch (e) {} }
      if (s.phase < 3 && k <= 0.33) { s.phase = 3; s.t = 0.2; if (f.A && f.A.speed) f.A.speed *= 1.2; if (o.toast) o.toast(f.name || "The boss", "It is angry now"); if (stage.shake) try { stage.shake(0.4, 0.5); } catch (e) {} }
      if (!s.last && k <= 0.12 && f.alive !== false && f.hp > 0) { s.last = true; api.mark(f.x, f.z, T.lastR, T.last, 2); if (o.toast) o.toast(f.name || "The boss", "Its last strike: roll through it"); sfx("level", 0.5); }
      return s.phase; },
    phaseOf: (f) => (bosses.get(f) || { phase: 1 }).phase, lastUsed: (f) => !!(bosses.get(f) || {}).last,
    update(dt, play) { if (disposed) return; const b = body(); if (coolT > 0) coolT -= dt; if (safeT > 0) safeT -= dt;
      if (play !== false && input) { const down = !!(input.down && (input.down("KeyG") || input.down("AltLeft"))), tap = down && !held; held = down; const moving = !!(input.down && (input.down("KeyW") || input.down("KeyA") || input.down("KeyS") || input.down("KeyD") || input.down("ArrowUp") || input.down("ArrowDown") || input.down("ArrowLeft") || input.down("ArrowRight")));
        if (tap && moving) api.roll(); else if (down && !moving && rollT <= 0) api.block(true); else if (!down && !wantBlock && blockT >= 0) blockT = -1; if (!down && wantBlock && blockT < 0 && rollT <= 0) blockT = 0; }
      if (blockT >= 0) blockT += dt;
      if (rollT > 0 && b) { rollT -= dt; if (!b.onGround) { b.vx = rd[0] * T.speed; b.vz = rd[1] * T.speed; } const h = hero(); if (h && h.group) { const k = 1 - Math.max(0, rollT) / T.roll; h.group.scale.y = 1 - Math.sin(k * Math.PI) * 0.35; if (rollT <= 0) h.group.scale.y = 1; } }
      for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; m.t += dt; const k = Math.min(1, m.t / m.T); m.fill.scale.setScalar(Math.max(0.01, k)); m.fill.material.opacity = 0.18 + k * 0.4;
        if (k >= 1) { if (b && play !== false && Math.hypot(b.x - m.x, b.z - m.z) < m.r && !api.absorb(null, m.n) && o.hurtHero) o.hurtHero(m.n, m.x, m.z); sfx("explode", 0.4); if (stage.shake) try { stage.shake(0.25, 0.3); } catch (e) {} m.g.removeFromParent(); m.g.traverse((q) => { if (q.geometry) q.geometry.dispose(); if (q.material) q.material.dispose(); }); marks.splice(i, 1); } }
      if (o.foes) for (const f of o.foes()) if (f && f.isBoss && f.alive !== false && f.hp < f.max) api.foeHit(f); /* read from its health each frame: a blow it parried or a power from afar moves the fight on as well */
      for (const [f, s] of bosses) { if (f.alive === false) { bosses.delete(f); continue; } if (s.phase < 2 || play === false || !b) continue; s.t -= dt; if (s.t <= 0) { s.t = s.phase >= 3 ? 2.4 : 3.8; if (Math.hypot(b.x - f.x, b.z - f.z) < 60) { const n = s.phase >= 3 ? 3 : 2; for (let i = 0; i < n; i++) { const a = i * 2.1 + s.phase, r0 = i === 0 ? 0 : 3.5; api.mark(b.x + Math.cos(a) * r0, b.z + Math.sin(a) * r0, 2.6, T.mark, 1); } } } } },
    dispose() { disposed = true; for (const m of marks) m.g.removeFromParent(); marks.length = 0; bosses.clear(); const h = hero(); if (h && h.group) h.group.scale.y = 1; } };
  return api;
}

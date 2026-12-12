  /* ---------- things break ----------
     The small things standing about the world (crates, barrels, fences, lamps, carts, sweets, snowmen, signs, stalls) take hits. A shot, a
     blade, a blast or a car breaks them into pieces that tumble, bounce and settle, with a crack and a puff of dust, and where they stood is
     open ground again; a crate or a barrel sometimes held a few coins. Something hit but not yet broken shudders. Big things (houses,
     towers, keeps, trees) stand. A game can keep everything whole with world.breakable: false, or one model with break: false. */
  const BREAK = [], DEBRIS = [], BRK_GEO = new THREE.BoxGeometry(1, 1, 1);
  const BRK_BIG = /tree|pine|palm|oak|birch|willow|house|home|hut|cottage|tower|keep|castle|wall|gate|bridge|dock|pier|well|temple|church|shrine|hall|inn|tavern|shop|forge|mill|ship|boat|statue|monument|arch|cliff|mountain/i, BRK_LOOT = /crate|barrel|box|pot|vase|jar|sack|present|gift|basket|cask|urn/i;
  const breakAdd = (holder, ref) => { if (c.world.breakable === false || world.blocks) return; const o = holder.userData.opt || {}; if (o.break === false || o.kind === "chest" || /chest/i.test(String(ref))) return; if (BRK_BIG.test(String(ref)) && !BRK_LOOT.test(String(ref)) && o.break !== true) return;
    const b = new THREE.Box3().setFromObject(holder), sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z; if (b.isEmpty() || (o.break !== true && (sy > 3.6 || Math.max(sx, sz) > 3.6 || sy < 0.2))) return;
    let tone = null; holder.traverse((m) => { if (!tone && m.isMesh && m.material && m.material.color) tone = m.material.color.clone(); }); if (!tone || tone.getHSL({}).l > 0.92) tone = new THREE.Color("#8a6a4a");
    BREAK.push({ h: holder, box: b, hp: 10 + sx * sy * sz * 7, x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, r: Math.max(sx, sz) / 2, y0: b.min.y, top: b.max.y, tone, loot: BRK_LOOT.test(String(ref)), solid: o.solid !== false, shake: 0 }); };
  (listeners.placed = listeners.placed || []).push(breakAdd);
  const smash = (b, push) => { if (b.dead) return; b.dead = true; scene.remove(b.h); if (b.solid && world.unshape) world.unshape(b.box);
    const n = Math.min(18, 8 + Math.round(b.r * 6)), sz = Math.max(0.08, Math.min(0.45, b.r * 0.32)), mat = new THREE.MeshStandardMaterial({ color: b.tone, roughness: 0.85 }), mat2 = new THREE.MeshStandardMaterial({ color: b.tone.clone().multiplyScalar(0.7), roughness: 0.9 }), px = push ? push[0] : 0, pz = push ? push[1] : 0, pl = Math.hypot(px, pz) || 1, h = b.top - b.y0;
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(BRK_GEO, i % 3 ? mat : mat2); const s = sz * (0.5 + rand() * 0.9); m.scale.set(s * (0.6 + rand()), s * (0.4 + rand() * 0.6), s * (0.6 + rand())); m.position.set(b.x + (rand() - 0.5) * b.r * 1.4, b.y0 + rand() * h, b.z + (rand() - 0.5) * b.r * 1.4); m.rotation.set(rand() * 6, rand() * 6, rand() * 6); m.castShadow = true; scene.add(m);
      const a = rand() * TAU, out = 1.5 + rand() * 3.5; DEBRIS.push({ m, vx: Math.cos(a) * out + (px / pl) * Math.min(9, pl) * 0.6, vy: 2.5 + rand() * 4.5, vz: Math.sin(a) * out + (pz / pl) * Math.min(9, pl) * 0.6, sx: (rand() - 0.5) * 12, sz: (rand() - 0.5) * 12, life: 3 + rand() * 1.5, s0: m.scale.clone(), mats: [mat, mat2] }); }
    burst(b.x, b.y0 + h * 0.5, b.z, "#cbbfae", 14, 3.5); burst(b.x, b.y0 + h * 0.4, b.z, b.tone, 10, 4.5);
    if (!audio.play("break", { at: { x: b.x, y: b.y0, z: b.z }, vol: 0.8 })) synth("hit");
    if (b.loot && rand() < 0.45) { const g = 1 + ((rand() * 4) | 0); P.gold += g; floatAt(b.x, b.top + 0.6, b.z, "+" + g + " gold", "gold"); audio.play("coin", { vol: 0.5 }); }
    emit("broke", b.h); };
  /* a hit at a point: whatever small thing is there takes the damage, and breaks when it has taken enough */
  const breakAt = (x, y, z, dmg, rad = 0.35, push = null) => { let hit = null; for (const b of BREAK) { if (b.dead || Math.abs(x - b.x) > b.r + rad || Math.abs(z - b.z) > b.r + rad || y < b.y0 - 0.4 || y > b.top + 0.4) continue; hit = b; b.hp -= dmg; b.shake = 0.3; if (b.hp <= 0) smash(b, push); } return hit; };
  const breakAround = (x, y, z, r, dmg) => { for (const b of BREAK) if (!b.dead && Math.hypot(b.x - x, b.z - z) < r + b.r && y > b.y0 - r && y < b.top + r) { b.hp -= dmg * 1.5; b.shake = 0.3; if (b.hp <= 0) smash(b, [b.x - x, b.z - z]); } };
  /* a car through a fence or a stack of crates: they burst and fly, the car loses a little pace and the driver feels it */
  const breakCar = (k, nx, nz, wx, wz) => { const sp = Math.hypot(wx, wz); if (sp < 3.5 || k.def.boat) return; for (const b of BREAK) { if (b.dead || Math.hypot(b.x - nx, b.z - nz) > b.r + 1.9 || k.y + 1.5 < b.y0 || k.y > b.top) continue; smash(b, [wx * 1.2, wz * 1.2]); k.v *= 0.9; if (P.car === k) shake = Math.max(shake, Math.min(0.3, 0.06 + b.r * 0.08)); } };
  const breakTick = (dt) => {
    for (const b of BREAK) if (b.shake > 0 && !b.dead) { b.shake = Math.max(0, b.shake - dt); const k = b.shake / 0.3; b.h.rotation.z = Math.sin(b.shake * 60) * 0.06 * k; b.h.rotation.x = Math.cos(b.shake * 50) * 0.04 * k; }
    for (let i = DEBRIS.length - 1; i >= 0; i--) { const d = DEBRIS[i], m = d.m; d.life -= dt; d.vy -= 22 * dt; m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt; m.rotation.x += d.sx * dt; m.rotation.z += d.sz * dt;
      const g = world.ground(m.position.x, m.position.z, m.position.y + 0.5); if (m.position.y < g + 0.04) { m.position.y = g + 0.04; if (d.vy < -1.5) { d.vy *= -0.32; d.vx *= 0.6; d.vz *= 0.6; d.sx *= 0.5; d.sz *= 0.5; } else { d.vy = 0; d.vx *= 0.85; d.vz *= 0.85; d.sx *= 0.8; d.sz *= 0.8; } }
      if (d.life < 0.7) m.scale.copy(d.s0).multiplyScalar(Math.max(0.001, d.life / 0.7));
      if (d.life <= 0) { scene.remove(m); for (const q of d.mats) if (!DEBRIS.some((o, j) => j !== i && o.mats.includes(q))) q.dispose(); DEBRIS.splice(i, 1); } } };

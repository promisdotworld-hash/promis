// Foes that fight: a wind-up before each blow, a roll that slips it, only two closing in at once, and a boss that rages.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 22000));
  const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 300)));
  const out = await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); const g = game, P = g.player, w = g.world, c = g.config, run = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); }; run(10);
    let best = null; for (let t = 0; t < 30000 && !best; t++) { const x = 20 + Math.random() * (w.N - 40), z = 20 + Math.random() * (w.N - 40), y = w.ground(x, z, 200); if (y < w.seaY + 0.5 || y > 60) continue; let ok = true; for (let a = 0; a < 16 && ok; a++) for (let r = 2; r <= 9; r += 1.5) { const qx = x + Math.cos(a * 0.39) * r, qz = z + Math.sin(a * 0.39) * r, gy = w.ground(qx, qz, 200); if (Math.abs(gy - y) > 1.6 || w.solid(qx, gy + 1, qz)) { ok = false; break; } } if (ok) best = [x, z]; }
    const [bx, bz] = best; for (const m of g.monsters) { m.alive = false; m.respawn = 1e9; if (m.c) m.c.group.visible = false; }
    const id = Object.keys(c.monsters).filter((k) => !c.monsters[k].boss && c.monsters[k].attack !== "ranged").sort((a, b) => c.monsters[b].hp - c.monsters[a].hp)[0], def = c.monsters[id]; def.hp = 5000; def.aggro = 30; def.damage = 10;
    const res = { id };
    /* 1: a blow comes after a visible wind-up */
    g.teleport(bx, bz); P.hp = 9999; const f = g.spawn(id, bx, bz + 2.2); run(2); let wind = 0, hurtAt = -1, hp0 = P.hp; for (let i = 0; i < 240; i++) { g.step(1 / 60); if (f.wind > 0) wind = Math.max(wind, f.windMax); if (hurtAt < 0 && P.hp < hp0) hurtAt = i; P.x = bx; P.z = bz; } res.windup = +wind.toFixed(2); res.hitAfterFrames = hurtAt;
    /* 2: rolling as the wind-up ends slips the blow */
    let slipped = 0, tried = 0; for (let k = 0; k < 4; k++) { f.atk = 0; f.wind = 0; f.x = bx; f.z = bz + 2.2; g.teleport(bx, bz); run(1); for (let i = 0; i < 200 && !(f.wind > 0); i++) { g.step(1 / 60); P.x = bx; P.z = bz; } if (!(f.wind > 0)) continue; tried++; while (f.wind > 0.12) { g.step(1 / 60); P.x = bx; P.z = bz; } const h = P.hp; P.vx = 6; g.dodge(); run(40); if (P.hp === h) slipped++; } res.rollSlips = slipped + "/" + tried;
    /* 3: of five, only two close in at once */
    f.alive = false; if (f.c) f.c.group.visible = false; const five = []; for (let i = 0; i < 5; i++) five.push(g.spawn(id, bx + Math.cos(i * 1.26) * 7, bz + Math.sin(i * 1.26) * 7)); g.teleport(bx, bz); let maxClose = 0; for (let i = 0; i < 360; i++) { g.step(1 / 60); P.x = bx; P.z = bz; P.hp = 9999; const close = five.filter((m) => Math.hypot(m.x - P.x, m.z - P.z) < def.range + 0.8).length; if (i > 120) maxClose = Math.max(maxClose, close); } res.closeAtOnce = maxClose; res.spread = five.map((m) => +Math.hypot(m.x - P.x, m.z - P.z).toFixed(1));
    for (const m of five) { m.alive = false; if (m.c) m.c.group.visible = false; }
    /* 4: a boss rages at half health */
    const bid = Object.keys(c.monsters).find((k) => c.monsters[k].boss); if (bid) { const B = g.spawn(bid, bx, bz + 3); B.def.aggro = 30; run(5); B.hp = B.def.hp * 0.45; let slam = false; for (let i = 0; i < 600; i++) { g.step(1 / 60); P.x = bx; P.z = bz; P.hp = 9999; if (B.atkKind === "slam" && B.wind > 0) slam = true; } res.boss = { rage: !!B.rage, slam }; }
    return res; });
  console.log("FOES " + JSON.stringify(out) + " ERR " + JSON.stringify(errs)); await shot("foes"); };

// The hero moving by the animation library: standing, walking, running, jumping, rolling, striking while running, casting, throwing, being hit and falling.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 24000)); if (process.env.CAMYAW) await p.evaluate((v) => { window.__camYaw = v; }, Number(process.env.CAMYAW));
  const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); const g = game, P = g.player, w = g.world; for (let i = 0; i < 10; i++) g.step(1 / 60); P.invuln = 1e9; for (const m of g.monsters) { m.alive = false; m.respawn = 1e9; if (m.c) m.c.group.visible = false; }
    let best = null; for (let t = 0; t < 30000 && !best; t++) { const x = 20 + Math.random() * (w.N - 40), z = 20 + Math.random() * (w.N - 40), y = w.ground(x, z, 200); if (y < w.seaY + 0.5 || y > 60) continue; let ok = true; for (let a = 0; a < 16 && ok; a++) for (let r = 2; r <= 9; r += 1.5) { const qx = x + Math.cos(a * 0.39) * r, qz = z + Math.sin(a * 0.39) * r, gy = w.ground(qx, qz, 200); if (Math.abs(gy - y) > 1.2 || w.solid(qx, gy + 1, qz)) { ok = false; break; } } if (ok) best = [x, z]; }
    window.__home = best; });
  const pose = async (label, fn, frames) => { const info = await p.evaluate((fn, frames) => { const g = game, P = g.player, [bx, bz] = window.__home; g.teleport(bx, bz); P.vx = P.vz = 0; P.yaw = 0; P.target = null; g.cam.yaw = Math.PI * (window.__camYaw || 0.62); g.cam.pitch = 0.18; g.cam.dist = 5.2; if (g.look) { g.look.yaw = Math.PI; g.look.pitch = 0; } const key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c })); for (let i = 0; i < 40; i++) g.step(1 / 60);
      new Function("g", "P", "key", fn)(g, P, key); for (let i = 0; i < frames; i++) { g.step(1 / 60); P.x = window.__home[0]; P.z = window.__home[1]; } g.cam.yaw = Math.PI * (window.__camYaw || 0.62); for (let i = 0; i < 2; i++) g.step(1 / 60); const d = g.body.debug ? g.body.debug() : {}; for (const c of ["KeyW", "ShiftLeft", "Space"]) key(c, false); return { cur: d.cur, t: d.time }; }, fn, frames); await sleep(450); await shot("mo-" + label); return label + ":" + info.cur; };
  const out = [];
  out.push(await pose("idle", "", 30));
  out.push(await pose("walk", "key('KeyW', true)", 28));
  out.push(await pose("run", "key('KeyW', true); key('ShiftLeft', true)", 22));
  out.push(await pose("jump", "key('Space', true)", 16));
  out.push(await pose("roll", "key('KeyW', true); for (let i = 0; i < 10; i++) g.step(1 / 60); g.dodge()", 12));
  out.push(await pose("strike-still", "g.attack()", 14));
  out.push(await pose("strike-run", "key('KeyW', true); for (let i = 0; i < 20; i++) g.step(1 / 60); g.attack()", 14));
  out.push(await pose("cast", "P.mp = 999; const id = Object.keys(g.config.skills).find((k) => ['bolt','nova','meteor','beam','chain'].includes(g.config.skills[k].kind)) || Object.keys(g.config.skills)[0]; P.level = 50; g.useSkill(id)", 12));
  out.push(await pose("throw", "P.mp = 999; P.level = 50; g.config.skills.t = { ...Object.values(g.config.skills)[0], id: 't', kind: 'lob', cost: 1, level: 1 }; g.useSkill('t')", 18));
  out.push(await pose("hurt", "P.invuln = 0; g.hurtPlayer(1); P.invuln = 1e9", 8));
  out.push(await pose("death", "P.invuln = 0; P.hp = 1; g.hurtPlayer(99999)", 70));
  console.log("MOTION " + JSON.stringify(out) + " ERR " + JSON.stringify(errs)); };

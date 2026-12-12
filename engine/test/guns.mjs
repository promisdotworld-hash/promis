// Guns, reloads, rounds and cars.
export default async ({ p, sleep, shot, demo }) => {
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); }); await sleep(900);
  const r = await p.evaluate(async (demo) => {
    const g = game, P = g.player, out = {}, run = (n) => { for (let i = 0; i < n; i++) g.step(0.05); }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    run(5); P.invuln = 1e9; const w = g.config.weapons[P.weapon]; out.weapon = [w.kind, w.cls, w.mag];
    const m = g.monsters.find((x) => x.alive && !x.def.boss); let ang = 0; for (; ang < 6.2; ang += 0.4) { let clear = true; for (let t = 0.6; t < 7; t += 0.4) if (g.world.solid(m.x + Math.sin(ang) * t, m.y + 1.6, m.z + Math.cos(ang) * t)) { clear = false; break; } if (clear) break; } g.teleport(m.x + Math.sin(ang) * 7, m.z + Math.cos(ang) * 7); m.def.speed = 0; g.look.yaw = 0; g.look.pitch = -0.05; g.cam.yaw = 0; P.yaw = Math.PI; P.target = m; await wait(1400); // a real frame, so the camera stands where the player is
    let shots = 0; for (let i = 0; i < 400 && m.alive; i++) { g.look.pitch = Math.atan2(m.y + 1 - (P.y + 1.62), Math.hypot(m.x - P.x, m.z - P.z)); g.look.yaw = Math.atan2(-(m.x - P.x), -(m.z - P.z)); if (i % 6 === 0) await wait(300); P.atk = 0; g.attack(); shots++; run(1); }
    out.killed = !m.alive; out.shots = shots; out.frags = g.frags; const id = P.weapon; out.ammoLeft = P.ammo[id];
    P.ammo[id] = 0; g.reload(); out.reloading = P.reload > 0; run(Math.ceil(w.reload / 0.05) + 3); out.reloaded = P.ammo[id] === w.mag;
    if (g.config.mode) { P.frags = g.config.mode.target; await wait(900); out.roundOver = document.querySelector(".pg-over h2")?.textContent; document.querySelector(".pg-over button")?.click(); out.afterRound = [P.frags, P.round, P.dead]; }
    if (g.cars.length) { const car = g.cars[0], x0 = car.x, z0 = car.z; g.teleport(car.x + 2.5, car.z); run(2); window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" })); window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" })); out.inCar = P.car === car;
      g.keys.add("KeyW"); run(50); g.keys.delete("KeyW"); out.drove = +Math.hypot(car.x - x0, car.z - z0).toFixed(1); out.speed = +car.v.toFixed(1); out.rides = +Math.hypot(P.x - car.x, P.z - car.z).toFixed(2); await wait(1200); }
    return out; }, demo);
  console.log("GUNS " + JSON.stringify(r)); await shot("drive");
  if (r.inCar) console.log("EXIT " + JSON.stringify(await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" })); return { out: !game.player.car, d: +Math.hypot(game.player.x - game.cars[0].x, game.player.z - game.cars[0].z).toFixed(1) }; })));
};

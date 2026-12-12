// Every vehicle: walk to its side, press E, drive forward and turn, and check the driver sits in it and it actually moves.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 24000)); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(400);
  const r = await p.evaluate(() => { const g = game, P = g.player, key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c })), step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); }; P.invuln = 1e9; for (const m of g.monsters) m.def.aggro = 0; step(10);
    const out = []; g.cars.slice(0, 4).forEach((k, i) => { if (k.dead) return; const len = (k.def.model && k.def.model.height) || 4.3; g.teleport(k.x + Math.cos(k.yaw) * (len * 0.25 + 1.4), k.z - Math.sin(k.yaw) * (len * 0.25 + 1.4)); step(5); key("KeyE", true); key("KeyE", false); step(3);
      const inCar = P.car === k, x0 = k.x, z0 = k.z; key("KeyW", true); step(120); const fwd = Math.hypot(k.x - x0, k.z - z0); key("KeyA", true); const y0 = k.yaw; step(40); key("KeyA", false); const turned = Math.abs(k.yaw - y0); key("KeyW", false); step(60);
      let par = g.body.group.parent, seatedIn = false; while (par) { if (par === k.m.group) seatedIn = true; par = par.parent; } const vis = g.body.group.visible;
      out.push({ name: k.def.name, inCar, moved: +fwd.toFixed(1), turned: +turned.toFixed(2), seatedIn, vis }); if (i === 0) window.__k = k; key("KeyE", true); key("KeyE", false); step(5); out[out.length - 1].out = !P.car && g.body.group.parent === g.scene; });
    const k = window.__k; if (k) { g.teleport(k.x + 2, k.z); step(3); key("KeyE", true); key("KeyE", false); step(30); } return out; });
  console.log("DRIVE " + JSON.stringify(r) + " ERR " + JSON.stringify(errs)); await sleep(800); await shot("drive-seat"); };

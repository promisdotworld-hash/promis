// The race: countdown, a car at the line, gates passed in order, laps, rivals moving, a finish with a place and a best time.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 16000)); await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const r = await p.evaluate(() => { const g = game, R = g.race, S = R.state, P = g.player, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); }, key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c })), out = { gates: R.gates.length, rivals: S.rivals.length };
    step(30); out.inCar = !!P.car; out.counting = S.count > 0; const k = P.car; const x0 = k.x, z0 = k.z; step(60 * 3.4); out.go = S.count <= 0;
    key("KeyW", true); step(60 * 3); key("KeyW", false); out.drove = +Math.hypot(k.x - x0, k.z - z0).toFixed(1); out.rivalMoved = S.rivals.length ? +(S.rivals[0].u).toFixed(3) : null;
    for (let lap = 0; lap < 3; lap++) for (let i = 0; i < R.gates.length; i++) { const gt = R.gates[S.cp]; k.x = gt.x; k.z = gt.z; step(3); }
    const gt = R.gates[S.cp]; k.x = gt.x; k.z = gt.z; step(3); out.done = S.done; out.lap = S.lap; out.place = S.place; out.time = +S.t.toFixed(1); out.best = +S.best.toFixed(1); out.over = !!document.querySelector(".pg-over:not([hidden])"); return out; });
  console.log("RACE " + JSON.stringify(r)); await shot("race"); };

// The zone closes in steps, hurts whoever is outside, sends bots inside; the points are taken by standing in them and score.
export default async ({ p, sleep }) => { await sleep(Number(process.env.W || 14000)); await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const r = await p.evaluate(() => { const g = game, Z = g.zone, C = g.capture, P = g.player, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); }, out = {};
    if (Z) { out.r0 = Math.round(Z.r); step(60 * 4); out.closing = Z.closing; step(60 * 5); out.r1 = Math.round(Z.r); P.x = 4; P.z = 4; P.y = g.world.ground(4, 4, 200); const hp = P.hp; step(60 * 2.2); out.hurtOutside = Math.round(hp - P.hp); out.hud = document.querySelector(".pg-br")?.textContent; }
    if (C) { const pt = C.points[0]; P.dead = false; P.hp = 999; for (const m of g.monsters) if (Math.hypot(m.x - pt.x, m.z - pt.z) < 12) m.alive = false; P.x = pt.x; P.z = pt.z; P.y = g.world.ground(pt.x, pt.z, 200); step(60 * 10); out.own = pt.own; out.score = +C.me.toFixed(1); out.capHud = document.querySelectorAll(".pg-br")[document.querySelectorAll(".pg-br").length - 1]?.textContent; }
    return out; });
  console.log("ZONE " + JSON.stringify(r)); };

// Close look at every kind of character the engine can draw, and the player in each pose.
export default async ({ p, sleep, shot, demo }) => {
  await p.evaluate(() => { document.querySelector(".pg-over button")?.click(); }); await sleep(600);
  await p.evaluate(() => { const g = game, P = g.player; P.invuln = 1e9; for (let i = 0; i < 4; i++) g.step(0.05); for (const m of g.monsters) { m.def.aggro = 0; m.def.speed = 0; }
    const ids = Object.keys(g.config.monsters), x0 = P.x, z0 = P.z; g.teleport(x0, z0); let i = 0;
    for (const id of ids) { const m = g.spawn(id, x0 - 6 + (i % 5) * 3, z0 - 6 - Math.floor(i / 5) * 3.5); if (m) { m.def.aggro = 0; m.yaw = 0; } i++; }
    g.cam.yaw = 0; g.cam.dist = 13; g.cam.pitch = 0.3; P.yaw = Math.PI; g.teleport(x0 + 0.5, z0 + 2.5); });
  await sleep(2500); await shot("portrait");
  await p.evaluate(() => { const g = game, P = g.player; g.cam.dist = 4.2; g.cam.pitch = 0.18; g.cam.yaw = 0.5; P.yaw = 0.5; P.cast = 1; }); await sleep(250); await shot("cast");
  await p.evaluate(() => { const g = game, P = g.player; P.swing = 1; P.atk = 0; }); await sleep(180); await shot("swing");
};

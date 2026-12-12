export default async ({ p, shot, sleep }) => {
  await shot("title");
  await p.evaluate(() => { document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  await p.evaluate(() => { const g = game, P = g.player; for (let i = 0; i < 20; i++) g.step(0.05); const d = (m) => Math.hypot(m.x - P.x, m.z - P.z); const m = g.monsters.filter((x) => x.alive && !x.def.boss).sort((a, b) => d(a) - d(b))[0]; g.teleport(m.x, m.z + 5); g.look.yaw = 0; g.look.pitch = -0.15; g.cam.yaw = 0; P.target = m; for (let i = 0; i < 12; i++) { g.step(0.05); } });
  await sleep(2500); await shot("play");
};

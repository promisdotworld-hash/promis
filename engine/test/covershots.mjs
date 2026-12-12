// Pictures for the showcase band: the game running with every piece of interface hidden, from a few angles near the town and a foe.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 24000));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); });
  await sleep(600);
  await p.evaluate(() => { const g = game, cv = g.renderer.domElement; for (const el of cv.parentElement.querySelectorAll("*")) if (el !== cv && !el.contains(cv)) el.style.visibility = "hidden"; g.player.invuln = 1e9; for (let i = 0; i < 20; i++) g.step(0.05); });
  const spots = JSON.parse(process.env.SPOTS || "[[0,0,0.1],[1.6,4,0.05],[3.4,8,0.12]]");
  for (const [i, [yaw, back, pitch]] of spots.entries()) {
    await p.evaluate(([yaw, back, pitch]) => { const g = game, P = g.player, s = g.world.spawn, d = (m) => Math.hypot(m.x - s.x, m.z - s.z); const m = g.monsters.filter((x) => x.alive && !x.def.boss).sort((a, b) => d(a) - d(b))[0];
      const x = s.x + 0.5 + Math.sin(yaw) * back, z = s.z + 3 + Math.cos(yaw) * back; g.teleport(x, z); P.yaw = yaw + Math.PI; if (g.look) { g.look.yaw = yaw; g.look.pitch = pitch; } g.cam.yaw = yaw; g.cam.pitch = 0.3; if (m && !g.config.peaceful) { m.x = P.x - Math.sin(yaw) * 7 + 1.5; m.z = P.z - Math.cos(yaw) * 7; m.y = g.world.ground(m.x, m.z, 200); }
      for (let k = 0; k < 40; k++) g.step(1 / 60); }, [yaw, back, pitch]);
    await sleep(1600); await shot("cover" + i); }
};

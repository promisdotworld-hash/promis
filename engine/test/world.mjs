// The whole world is the game's own: views of the village, a far place, and the open land.
export default async ({ p, sleep, shot }) => {
  await sleep(Number(process.env.W || 30000));
  const a = await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); const g = game; for (let i = 0; i < 5; i++) g.step(0.05); let loaded = 0; for (const h of g.placed) if (h.children.length) loaded++;
    return { placed: g.placed.length, loaded, monsters: g.monsters.length, npcs: g.npcs.length, warnings: g.warnings, landmarks: g.world.landmarks.map((l) => l.id) }; });
  console.log("WORLD " + JSON.stringify(a));
  const view = async (name, fn, arg) => { await p.evaluate(fn, arg); await sleep(2400); await shot(name); };
  await view("square", () => { const g = game, s = g.world.spawn; g.teleport(s.x + 0.5, s.z + 6); g.cam.yaw = 0; g.player.yaw = 0; g.cam.dist = 15; g.cam.pitch = 0.32; for (let i = 0; i < 4; i++) g.step(0.05); });
  await view("land", () => { const g = game, s = g.world.spawn; g.teleport(s.x + 30, s.z + 26); g.cam.yaw = 0.8; g.cam.dist = 16; g.cam.pitch = 0.3; for (let i = 0; i < 4; i++) g.step(0.05); });
  for (const [i, id] of a.landmarks.filter((x, k) => k > 0).slice(0, 2).entries()) await view("place" + i, (id) => { const g = game, l = g.world.landmarks.find((q) => q.id === id); g.teleport(l.x + 0.5, l.z + 7.5); g.cam.yaw = 0; g.player.yaw = 0; g.cam.dist = 15; g.cam.pitch = 0.3; g.player.hp = 9999; for (let i = 0; i < 4; i++) g.step(0.05); }, id);
};

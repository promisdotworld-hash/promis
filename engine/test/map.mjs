// The lie of the land: the map as the game draws it, and whether every place can be stood on.
import fs from "node:fs";
export default async ({ p, sleep, shot, demo }) => { await sleep(Number(process.env.W || 24000));
  const a = await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); const g = game, w = g.world, P = g.player; for (let i = 0; i < 6; i++) g.step(0.05); const mc = typeof w.mapCanvas === "function" ? w.mapCanvas() : w.mapCanvas;
    return { map: mc && mc.toDataURL ? mc.toDataURL("image/png") : null, shape: g.config.world.map.shape, spawn: [Math.round(w.spawn.x), Math.round(w.spawn.z)], size: w.N, places: w.landmarks.map((l) => ({ id: l.id, at: [l.x, l.z], dry: w.ground(l.x + 0.5, l.z + 0.5, 200) > w.seaY, clear: !w.solid(l.x + 0.5, w.ground(l.x + 0.5, l.z + 0.5, 200) + 1, l.z + 3.5) })), feet: +(P.y - w.ground(P.x, P.z, P.y)).toFixed(2), warnings: g.warnings }; });
  if (a.map) fs.writeFileSync(`/tmp/map-${demo}.png`, Buffer.from(a.map.split(",")[1], "base64")); delete a.map; console.log("MAP " + JSON.stringify(a));
  await p.evaluate(() => { const g = game; if (g.look) { g.look.pitch = -0.25; } g.cam.dist = 14; g.cam.pitch = 0.45; g.cam.yaw = 0.8; for (let i = 0; i < 3; i++) g.step(0.05); }); await sleep(1500); await shot("start"); };

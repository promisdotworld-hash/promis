// The world dressed with library models, and the look of a kind of world.
export default async ({ p, shot, sleep, demo }) => {
  await p.evaluate(() => { window.__dressed = -1; window.game.on("dressed", (n) => (window.__dressed = n)); document.querySelector(".pg-over button")?.click(); });
  for (let i = 0; i < 60; i++) { await sleep(1000); if (await p.evaluate(() => window.__dressed >= 0)) break; }
  await p.evaluate(() => { const g = window.game; g.cam.pitch = Number(window.PITCH || 0.3); g.cam.dist = Number(window.DIST || 16); g.cam.yaw = Number(window.YAW || 0.6); for (let i = 0; i < 20; i++) g.step(1 / 60); });
  await sleep(1500); console.log("DRESS", await p.evaluate(() => JSON.stringify({ groups: window.__dressed, calls: window.game.renderer.info.render.calls, tris: window.game.renderer.info.render.triangles })));
  await shot("dress-" + (process.env.TAG || "x"));
};

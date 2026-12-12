// How shooting looks and feels in first person: flash, kick, aim, scope, slide.
export default async ({ p, shot, sleep }) => {
  await p.evaluate(() => document.querySelector(".pg-over button")?.click()); await sleep(900);
  const r = await p.evaluate(() => { const g = window.game, out = {}, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); };
    const m = g.monsters.find((q) => q.alive && !q.def.boss); g.teleport(m.x, m.z + 9); g.look.yaw = 0; g.look.pitch = -0.02; step(5);
    const p0 = g.look.pitch; g.attack(); step(1); out.kickView = +(g.camera.rotation.x - p0).toFixed(3); step(40); out.settled = +(g.camera.rotation.x - g.look.pitch).toFixed(3);
    out.cross = getComputedStyle(document.querySelector(".pg-cross")).getPropertyValue("--g"); return out; });
  console.log("FEEL", JSON.stringify(r));
  await p.evaluate(() => { const g = window.game; g.attack(); g.step(1 / 60); }); await sleep(30); await shot("fire");
  await p.evaluate(() => { const g = window.game; g.keys.add("KeyW"); g.keys.add("ShiftLeft"); for (let i = 0; i < 40; i++) g.step(1 / 60); g.keys.add("KeyC"); for (let i = 0; i < 12; i++) g.step(1 / 60); }); await sleep(200);
  console.log("SLIDE", await p.evaluate(() => JSON.stringify({ slide: !!document.querySelector(".pg-cross") && window.game.camera.position.y - window.game.player.y })));
  await shot("slide");
};

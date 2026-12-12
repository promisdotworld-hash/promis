export default async ({ p, sleep }) => {
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); }); await sleep(800);
  const f0 = await p.evaluate(() => game.frames); await sleep(3000); const f1 = await p.evaluate(() => game.frames);
  console.log("MINE " + JSON.stringify(await p.evaluate(async (fps) => { const g = game, P = g.player; g.teleport(g.world.spawn.x + 0.5, g.world.spawn.z + 6.5); for (let i = 0; i < 5; i++) g.step(0.05); g.look.pitch = -1.45;
    await new Promise((r) => setTimeout(r, 1500)); document.querySelector("canvas.pg-view").dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true })); for (let i = 0; i < 30; i++) g.step(0.05); window.dispatchEvent(new PointerEvent("pointerup", {}));
    const mined = Object.values(P.blocks).reduce((a, b) => a + b, 0); document.querySelector("canvas.pg-view").dispatchEvent(new PointerEvent("pointerdown", { button: 2, bubbles: true })); g.step(0.05);
    return { fps, mined, after: Object.values(P.blocks).reduce((a, b) => a + b, 0), lock: document.pointerLockElement ? 1 : 0 }; }, (f1 - f0) / 3)));
};

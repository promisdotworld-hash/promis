export default async ({ p, sleep, shot }) => { await sleep(16000); await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  await p.evaluate(() => { const g = game, key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c })); for (let i = 0; i < 60 * 3.6; i++) g.step(1 / 60); key("KeyW", true); for (let i = 0; i < 60 * 1.2; i++) g.step(1 / 60); });
  await sleep(2500); await shot("racego"); };

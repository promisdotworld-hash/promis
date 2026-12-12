// The farm loop: sow, water, grow, harvest, sell, buy land, and growth that goes on while away.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 16000)); await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const r = await p.evaluate(() => { const g = game, P = g.player, key = (c) => { window.dispatchEvent(new KeyboardEvent("keydown", { code: c })); window.dispatchEvent(new KeyboardEvent("keyup", { code: c })); }, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); };
    const F = g.farm, out = { plots: F.plots.length, owned: F.state.owned, gold0: P.gold }; F.tick(0.016, 0); out.gold0 = P.gold; const pl = F.plots[0]; P.x = pl.x; P.z = pl.z; P.y = pl.y + 0.3; step(10);
    key("KeyE"); step(2); out.planted = pl.kind; out.goldAfterSeed = P.gold; key("KeyE"); step(2); out.wet = pl.wet;
    if (!pl.kind) { out.near = F.near && String(F.near()); out.pos = [P.x, P.z, pl.x, pl.z]; out.used = F.use(); out.after = pl.kind; out.started = g.started; out.panel = !document.querySelector('.pg-panel')?.hidden; return out; } const grow = g.config.farm.crops[pl.kind].grow; let stages = new Set(); for (let t = 0; t < grow * 60 * 1.6 && pl.p < 1; t++) { if (!pl.wet) { key("KeyE"); } g.step(1 / 60); stages.add(pl.stage); } out.stages = [...stages]; out.ripe = pl.p >= 1;
    key("KeyE"); step(2); out.inBag = P.inv[out.planted] || 0; out.empty = !pl.kind;
    const bin = F.bin; P.x = bin.x; P.z = bin.z + 1.2; step(5); key("KeyE"); step(2); const sell = document.querySelector('[data-fm="sell"]'); out.panel = !!sell; if (sell) sell.click(); out.gold = P.gold; out.left = P.inv[out.planted] || 0;
    P.gold += 500; document.querySelector('[data-fm-seed]')?.click(); const land = document.querySelector('[data-fm="land"]'); if (land) land.click(); out.ownedAfter = F.state.owned; return out; });
  console.log("FARM " + JSON.stringify(r)); await shot("field"); };

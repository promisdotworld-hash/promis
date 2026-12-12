// The survivor loop: a wave comes, it is cleared, an upgrade is chosen, the next wave is bigger.
export default async ({ p, sleep }) => { await sleep(Number(process.env.W || 14000)); await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const r = await p.evaluate(() => { const g = game, S = g.waves, P = g.player, step = (n) => { for (let i = 0; i < n; i++) { P.hp = 999; g.step(1 / 60); } }, out = { have: !!S };
    step(60 * 6); out.wave1 = S.wave; step(120); out.spawned = S.alive.length; out.hunting = S.alive.filter((m) => m.hunt).length; step(120); const near = S.alive.map((m) => Math.hypot(m.x - P.x, m.z - P.z)); out.closing = Math.round(Math.min(...near));
    for (const m of S.alive) m.alive = false; step(5); out.panel = !!document.querySelector("[data-wv-pick]"); const sp0 = g.config.player.speed, hp0 = P.hp; document.querySelector("[data-wv-pick]")?.click(); step(2); out.picked = !S.picking;
    step(60 * 6); out.wave2 = S.wave; step(240); out.spawned2 = S.alive.length; out.foes = g.monsters.filter((m) => m.alive).length; return out; });
  console.log("WAVES " + JSON.stringify(r)); };

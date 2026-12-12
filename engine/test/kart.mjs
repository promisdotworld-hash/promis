// Kart rules: an item box gives an item, Q uses it (a turbo boosts), a drift held through a bend boosts when let go.
export default async ({ p, sleep }) => { await sleep(16000); await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const r = await p.evaluate(() => { const g = game, S = g.race.state, P = g.player, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); }, key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c })), out = {};
    step(60 * 3.6); const k = P.car; out.kind = g.config.vehicles.kart.kind; out.items = g.config.race.items; out.drift = g.config.race.drift;
    const B = g.race.boxes; out.boxes = B.length; if (B.length) { k.x = B[0].x; k.z = B[0].z; step(3); } out.item = S.item; out.count = S.count; out.done = S.done;
    S.item = "turbo"; key("KeyQ", true); key("KeyQ", false); step(2); out.boost = +(k.boostT || 0).toFixed(2);
    k.v = 16; key("Space", true); key("KeyA", true); for (let i = 0; i < 100; i++) { k.vs = 3; k.v = Math.max(k.v, 12); g.step(1 / 60); } key("Space", false); key("KeyA", false); k.vs = 0; step(3); out.driftBoost = +(k.boostT || 0).toFixed(2); return out; });
  console.log("KART " + JSON.stringify(r)); };

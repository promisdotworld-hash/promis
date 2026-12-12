// Things to pick up, chests, gates, and whether all of it survives leaving the page and coming back.
export default async ({ p, sleep, shot }) => {
  await sleep(Number(process.env.W || 26000));
  const a = await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); const g = game, P = g.player; for (let i = 0; i < 6; i++) g.step(0.05); P.hp = 99999;
    const picks = g.picks, loose = picks.filter((k) => k.v.kind === "pick"), chests = picks.filter((k) => k.v.kind === "chest"), inv0 = { ...P.inv }, gold0 = P.gold, out = { placed: picks.length, loose: loose.length, chests: chests.length, gates: g.gates.length };
    const k = loose[0]; if (k) { const bob0 = k.h.position.y; g.step(0.2); out.bobs = Math.abs(k.h.position.y - bob0) > 0.001; g.teleport(k.x, k.z); g.step(0.05); g.step(0.05); out.pickTaken = k.got && !k.h.visible; out.pickGave = (P.inv[k.v.item] || 0) - (inv0[k.v.item] || 0); }
    const ch = chests[0]; if (ch) { const n0 = P.inv[ch.v.item] || 0; g.teleport(ch.x + 0.8, ch.z); for (let i = 0; i < 12; i++) g.step(0.05); out.chestOpen = ch.got && ch.h.rotation.x < -0.2; out.chestGave = (P.inv[ch.v.item] || 0) - n0; out.chestGold = P.gold - gold0; g.step(0.05); out.chestOnce = (P.inv[ch.v.item] || 0) - n0 === out.chestGave; }
    const gt = g.gates[0]; if (gt) { g.teleport(gt.x, gt.z); g.step(0.05); out.gateMoved = +Math.hypot(P.x - gt.tx, P.z - gt.tz).toFixed(1); g.step(0.05); out.gateStays = Math.hypot(P.x - gt.tx, P.z - gt.tz) < 8; out.landClear = !g.world.solid(P.x, P.y + 1, P.z); }
    g.save(); out.at = [Math.round(P.x), Math.round(P.z)]; out.taken = Object.keys(P.taken).length; out.inv = JSON.stringify(P.inv); out.warnings = g.warnings; return out; });
  console.log("PICKS " + JSON.stringify(a)); await shot("picks");
  await p.reload({ waitUntil: "load" }); await sleep(Number(process.env.W2 || 22000));
  const b = await p.evaluate(() => { const btn = [...document.querySelectorAll(".pg-over button")]; (btn.find((x) => /continue|resume/i.test(x.textContent)) || btn[0])?.click(); const g = game, P = g.player; for (let i = 0; i < 6; i++) g.step(0.05); return { started: g.started, at: [Math.round(P.x), Math.round(P.z)], taken: Object.keys(P.taken).length, inv: JSON.stringify(P.inv), hidden: g.picks.filter((k) => k.got).length, buttons: btn.map((x) => x.textContent) }; });
  console.log("RELOAD " + JSON.stringify(b) + " same=" + (b.inv === a.inv && b.taken === a.taken && b.at[0] === a.at[0] && b.at[1] === a.at[1]));
};

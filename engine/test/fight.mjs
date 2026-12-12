// Plays the game by stepping it: walks to the nearest monster, fights it with attacks and every skill, and reports what happened.
export default async ({ p, shot, sleep }) => {
  await p.evaluate(() => { document.querySelector(".pg-over button")?.click(); });
  await sleep(600);
  const r = await p.evaluate(() => {
    const g = game, P = g.player, out = { log: [] }, d = (m) => Math.hypot(m.x - P.x, m.z - P.z);
    const y0 = P.y; for (let i = 0; i < 40; i++) g.step(0.05); out.settled = [+y0.toFixed(2), +P.y.toFixed(2), P.onGround];
    // walk with the keyboard for two seconds
    const x0 = P.x, z0 = P.z; g.keys.add("KeyW"); for (let i = 0; i < 40; i++) g.step(0.05); g.keys.delete("KeyW"); out.walked = +Math.hypot(P.x - x0, P.z - z0).toFixed(1);
    const m = g.monsters.filter((x) => x.alive && !x.def.boss).sort((a, b) => a.def.level - b.def.level || d(a) - d(b))[0];
    g.teleport(m.x + 2, m.z); P.target = m; out.foe = m.def.name; const hp0 = P.hp;
    let n = 0; while (m.alive && n++ < 600) { g.attack(); if (n === 30) for (const s of Object.keys(g.config.skills)) g.useSkill(s); g.step(0.05); }
    out.killed = !m.alive; out.steps = n; out.level = P.level; out.xp = P.xp; out.gold = P.gold; out.hpLost = +(hp0 - P.hp).toFixed(0); out.kills = P.kills; out.quests = JSON.stringify(g.quests);
    return out;
  });
  console.log("FIGHT " + JSON.stringify(r)); await sleep(1500); await shot("fight");
};

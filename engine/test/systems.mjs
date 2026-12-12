export default async ({ p, shot, sleep, demo }) => {
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); }); await sleep(400);
  const r = await p.evaluate(async (demo) => {
    const g = game, P = g.player, out = {}, run = (n) => { for (let i = 0; i < n; i++) g.step(0.05); }, q = (s) => document.querySelector(s), click = (s) => { const e = q(s); if (!e) throw new Error("missing " + s); e.click(); };
    run(10);
    // talk to the first quest giver, accept, do the quest, hand it in
    const npc = g.npcs.find((n) => n.def.quests.length); g.teleport(npc.x + 1.2, npc.z); run(2); window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" })); window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
    out.talk = !q(".pg-panel").hidden && q(".pg-panel h2").textContent; click('.pg-panel [data-q^="a:"]'); const qid = Object.keys(g.quests)[0], Q = g.config.quests[qid]; out.accepted = g.quests[qid].s;
    if (Q.kill) { const list = g.monsters.filter((m) => m.def.id === Q.kill.monster).slice(0, Q.kill.count); click('.pg-panel [data-x="close"]'); for (const m of list) { g.teleport(m.x + 1.5, m.z); P.target = m; g.look.yaw = Math.atan2(-(m.x - P.x), -(m.z - P.z)); g.look.pitch = -0.3; let n = 0; while (m.alive && n++ < 400) { P.hp = 9999; g.attack(); run(1); } } P.hp = 50; }
    out.afterKills = g.quests[qid].s; out.level = P.level; const gold0 = P.gold;
    g.teleport(npc.x + 1.2, npc.z); run(2); window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" })); click('.pg-panel [data-q^="f:"]'); out.finished = g.quests[qid].s; out.goldReward = P.gold - gold0; click('.pg-panel [data-x="close"]');
    // shop
    const shop = g.npcs.find((n) => n.def.sells.length); P.gold += 500; g.teleport(shop.x + 1.2, shop.z); run(2); window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" })); const before = JSON.stringify(P.inv); click(".pg-panel [data-buy]"); out.bought = JSON.stringify(P.inv) !== before; click('.pg-panel [data-x="close"]');
    // bag: equip another weapon if one is owned
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyI" })); out.bag = q(".pg-panel h3").textContent; const w = [...document.querySelectorAll(".pg-panel [data-w]")].find((b) => !b.classList.contains("eq")); if (w) { w.click(); out.equipped = P.weapon; } click('.pg-panel [data-x="close"]');
    // every skill once
    P.level = 10; P.mp = 999; const foe = g.monsters.find((m) => m.alive && !m.def.boss); g.teleport(foe.x + 3, foe.z); P.target = foe; out.skills = {}; for (const s of g.config.player.skills) { g.useSkill(s); out.skills[s] = !!P.cd[s]; run(8); }
    run(40);
    // save, then death
    g.save(); out.saved = !!localStorage.getItem("pg:" + g.config.title + ":" + g.config.seed); const inv = Object.keys(P.inv).length;
    g.hurtPlayer(99999, null); out.dead = P.dead; out.overlay = q(".pg-over h2")?.textContent; out.invAfterDeath = [inv, Object.keys(P.inv).length]; q(".pg-over button").click(); out.respawned = !P.dead && P.hp > 0;
    out.warn = g.warnings; return out;
  }, demo);
  console.log("SYSTEMS " + JSON.stringify(r));
  if (demo === "voxel") { await p.evaluate(() => { const g = game; g.teleport(g.world.spawn.x + 0.5, g.world.spawn.z + 6.5); g.look.pitch = -1.45; }); await sleep(800); await p.evaluate(() => document.querySelector("canvas.pg-view").dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }))); await sleep(9000);
    const mined = await p.evaluate(() => { window.dispatchEvent(new PointerEvent("pointerup", {})); return Object.values(game.player.blocks).reduce((a, b) => a + b, 0); }); await p.evaluate(() => document.querySelector("canvas.pg-view").dispatchEvent(new PointerEvent("pointerdown", { button: 2, bubbles: true }))); await sleep(600);
    console.log("BLOCKS " + JSON.stringify({ mined, afterPlace: await p.evaluate(() => { game.save(); return Object.values(game.player.blocks).reduce((a, b) => a + b, 0); }) })); }
  // reload: progress must still be there
  await p.reload({ waitUntil: "load" }); await sleep(2500); await p.evaluate(() => { document.querySelector(".pg-over button")?.click(); }); await sleep(600);
  console.log("RELOAD " + JSON.stringify(await p.evaluate(() => ({ level: game.player.level, quests: game.quests, gold: game.player.gold, weapon: game.player.weapon, blocks: game.player.blocks }))));
  await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyI" })); }); await sleep(1500); await shot("bag");
};

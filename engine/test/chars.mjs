// Generated figures as the player, the people and the creatures: they must load, stand on the ground at their height, and move when they walk.
export default async ({ p, sleep, shot, demo }) => {
  await sleep(Number(process.env.W || 28000));
  const a = await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); const g = game, P = g.player; for (let i = 0; i < 6; i++) g.step(0.05);
    const kinds = (list) => list.reduce((o, x) => { const k = x.c ? x.c.kind : "none"; o[k] = (o[k] || 0) + 1; return o; }, {});
    const pc = g.body, y0 = pc.group.children[0].position.y, r0 = pc.group.children[0].rotation.z; g.cam.yaw = Math.PI; P.yaw = Math.PI; g.keys.add("KeyW"); let hop = 0, sway = 0; const from = [P.x, P.z]; for (let i = 0; i < 24; i++) { g.step(0.05); hop = Math.max(hop, pc.group.children[0].position.y - y0); sway = Math.max(sway, Math.abs(pc.group.children[0].rotation.z - r0)); } g.keys.delete("KeyW");
    const dbg = pc.debug(); let bones = 0; pc.group.traverse((o) => { if (o.isBone) bones++; }); return { rig: { bones, clip: dbg.cur, clips: Object.values(dbg.clips).filter(Boolean).length, weaponInHand: !!pc.tip }, player: { kind: pc.kind, height: +pc.height.toFixed(2), walked: +Math.hypot(P.x - from[0], P.z - from[1]).toFixed(1), hop: +hop.toFixed(3), sway: +sway.toFixed(3) }, npcs: kinds(g.npcs), monsters: kinds(g.monsters.filter((m) => m.c)), monstersTotal: g.monsters.length, warnings: g.warnings }; });
  console.log("CHARS " + JSON.stringify(a));
  await p.evaluate(() => { const g = game; g.teleport(g.world.spawn.x + 0.5, g.world.spawn.z + 4); g.cam.yaw = Math.PI; g.player.yaw = Math.PI; g.cam.dist = 7; g.cam.pitch = 0.2; g.keys.add("KeyW"); for (let i = 0; i < 5; i++) g.step(0.05); g.keys.delete("KeyW"); }); await sleep(2000); await shot("walk");
  await p.evaluate(() => { const g = game; g.cam.yaw = 0; g.cam.dist = 6; g.cam.pitch = 0.15; for (let i = 0; i < 3; i++) g.step(0.05); }); await sleep(2000); await shot("front");
  await p.evaluate(() => { const g = game, n = g.npcs[0]; g.teleport(n.x + 2.2, n.z + 1.5); g.cam.dist = 6.5; g.cam.pitch = 0.2; g.cam.yaw = 0.9; for (let i = 0; i < 4; i++) g.step(0.05); }); await sleep(2000); await shot("npc");
  await p.evaluate(() => { const g = game, m = g.monsters.find((x) => x.alive && !x.def.boss); g.teleport(m.x + 3, m.z + 1); g.player.hp = 9999; g.cam.dist = 7; g.cam.pitch = 0.25; for (let i = 0; i < 8; i++) g.step(0.05); }); await sleep(2200); await shot("monster");
};

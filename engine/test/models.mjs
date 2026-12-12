// A character given as a glTF file: it must load, replace the built in body, play its clips and hold its weapon.
export default async ({ p, sleep, shot }) => {
  await p.evaluate(() => { window.__models = null; game.on("models", (u) => (window.__models = u)); document.querySelector(".pg-over button")?.click(); });
  for (let i = 0; i < 40 && !(await p.evaluate(() => window.__models)); i++) await sleep(500);
  const r = await p.evaluate(async () => { const g = game, P = g.player, out = { loaded: window.__models, warnings: g.warnings }; for (let i = 0; i < 4; i++) g.step(0.05);
    const pc = g.body; out.playerKind = pc.kind; out.playerHeight = +pc.height.toFixed(2); let bone = null; pc.group.traverse((o) => { if (o.name === "legL" && !bone) bone = o; }); const a0 = bone ? bone.quaternion.toArray().map((v) => +v.toFixed(3)) : null;
    g.cam.yaw = Math.PI; g.keys.add("KeyW"); for (let i = 0; i < 12; i++) g.step(0.05); const a1 = bone ? bone.quaternion.toArray().map((v) => +v.toFixed(3)) : null;
    out.dbg = pc.debug && pc.debug(); out.moving = +P.moving.toFixed(2); out.pos = [P.x, P.z].map((v) => +v.toFixed(1)); out.overHidden = document.querySelector(".pg-over").hidden; out.panelHidden = document.querySelector(".pg-panel").hidden; out.dead = P.dead; out.car = !!P.car; out.started = g.started; out.walkClipMoves = !!bone && JSON.stringify(a0) !== JSON.stringify(a1);
    let hand = null; pc.group.traverse((o) => { if (o.name === "handR") hand = o; }); out.weaponInHand = !!hand && hand.children.length > 0;
    const m = g.monsters.find((x) => x.def.model); if (m) { g.teleport(m.x + 4, m.z); for (let i = 0; i < 4; i++) g.step(0.05); out.monsterKind = m.c && m.c.kind; out.monsterHeight = m.c && +m.c.height.toFixed(2); }
    g.cam.dist = 5; g.cam.pitch = 0.2; g.cam.yaw = 0.6; P.yaw = 0.6; return out; });
  console.log("MODELS " + JSON.stringify(r)); await sleep(1500); await shot("model");
};

// A hero with a gun: how it is held standing, walking and aiming, seen from the side and the front.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 26000));
  const a = await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); const g = game, P = g.player; for (let i = 0; i < 6; i++) g.step(0.05); P.invuln = 1e9; for (const m of g.monsters) m.def.aggro = 0; const pc = g.body; let hand = null; pc.group.traverse((o) => { if (o.isBone && o.name === "hand_r") hand = o; }); const T = g.THREE, f = new T.Vector3(0, 0, 1).applyQuaternion(hand.getWorldQuaternion(new T.Quaternion())), body = new T.Vector3(0, 0, 1).applyQuaternion(pc.group.getWorldQuaternion(new T.Quaternion()));
    return { landmarks: g.world.landmarks.map((l) => l.id), clip: pc.debug().cur, gunLevel: +f.y.toFixed(2), gunAlongBody: +f.dot(body).toFixed(2), weapon: P.weapon }; });
  console.log("SHOOT " + JSON.stringify(a));
  for (const [n, yaw] of [["side", Math.PI / 2], ["front", 0], ["back", Math.PI]]) { await p.evaluate((yaw) => { const g = game; g.cam.yaw = yaw; g.cam.dist = 4.2; g.cam.pitch = 0.12; for (let i = 0; i < 3; i++) g.step(0.05); }, yaw); await sleep(1500); await shot("gun-" + n); }
};

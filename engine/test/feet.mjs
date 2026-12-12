// Standing on a slope and looking around: both soles on the ground, the head turned toward the aim. Close views from the side.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 24000));
  const info = await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); const g = game, P = g.player, T = g.THREE, w = g.world; P.invuln = 1e9; for (const q of g.monsters) { q.alive = false; q.respawn = 1e9; if (q.c) q.c.group.visible = false; }
    let best = null; for (let t = 0; t < 20000 && !best; t++) { const x = 20 + Math.random() * (w.N - 40), z = 20 + Math.random() * (w.N - 40), y = w.ground(x, z, 200); if (y < w.seaY + 0.5) continue; const sx = w.ground(x + 0.6, z, 200) - w.ground(x - 0.6, z, 200); if (Math.abs(sx) > 0.35 && Math.abs(sx) < 0.8 && Math.abs(w.ground(x, z + 0.6, 200) - w.ground(x, z - 0.6, 200)) < 0.1) best = [x, z, sx]; }
    g.teleport(best[0], best[1]); g.look.yaw = 0; g.look.pitch = 0.1; for (let k = 0; k < 40; k++) g.step(1 / 60);
    window.__n = 0; const R = Object.getPrototypeOf(g.renderer || {}), info = { hasRenderer: !!g.renderer, keys: Object.keys(g).filter((k) => /render|camera|scene/i.test(k)) };
    if (g.renderer) { const orig = g.renderer.render.bind(g.renderer); g.renderer.render = (s, c) => { if (window.__cam && c === g.camera) { window.__n++; const [a, d, h] = window.__cam, b = g.body.group.position; c.position.set(b.x + Math.sin(a) * d, b.y + h, b.z + Math.cos(a) * d); c.lookAt(b.x, b.y + 0.8, b.z); c.updateMatrixWorld(); } return orig(s, c); }; }
    const b = {}; g.body.group.traverse((o) => { if (o.isBone) b[o.name] = o; }); const hy = (n) => +(b[n].getWorldPosition(new T.Vector3()).y - g.body.group.position.y).toFixed(3);
    return { ...info, slope: best[2], shinL: hy("shin_l"), shinR: hy("shin_r"), sink: +(P.y - g.body.group.position.y).toFixed(2) }; });
  console.log("FEET " + JSON.stringify(info));
  for (const [i, a] of [[0, Math.PI / 2], [1, -Math.PI / 2], [2, Math.PI * 0.8]]) { await p.evaluate((a) => { window.__cam = [game.player.yaw + a, 2.6, 0.9]; }, a); await sleep(700); await shot("feet" + i); }
  console.log("RENDERS " + await p.evaluate(() => window.__n));
};

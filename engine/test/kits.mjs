// The building kit up close: a bridge where a road crosses water, and cover in an arena, each in the world's own material.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 16000));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); });
  await sleep(400);
  const r = await p.evaluate(() => { const g = game, w = g.world, cv0 = g.renderer.domElement; for (const el of cv0.parentElement.querySelectorAll("*")) if (el !== cv0 && !el.contains(cv0)) el.style.visibility = "hidden"; g.player.invuln = 1e9;
    let spot = null; const L = w.landmarks; for (const pth of g.config.world.paths || []) { const A = L.find((q) => q.id === pth.from), B = L.find((q) => q.id === pth.to); if (!A || !B) continue; for (let t = 0; t <= 1 && !spot; t += 0.01) { const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t; if (w.H(x, z) < w.seaY - 0.3) spot = [x, z, Math.atan2(B.x - A.x, B.z - A.z)]; } if (spot) break; }
    if (!spot && w.arena) spot = [w.N / 2 + 6, w.arena[0] + 14, 0.6];
    if (!spot) return { none: true };
    const R = g.renderer, orig = R.render.bind(R), [sx, sz, a] = spot, y = w.seaY + 0.5; R.render = (s, c) => { if (c === g.camera) { c.position.set(sx + Math.cos(a) * 9 + Math.sin(a) * 4, y + 4.5, sz - Math.sin(a) * 9 + Math.cos(a) * 4); c.lookAt(sx, y + 0.3, sz); c.updateMatrixWorld(); } return orig(s, c); };
    g.teleport(sx + 30, sz + 30); return { spot, kit: g.config.world.kit, layout: g.config.world.layout }; });
  console.log("KIT " + JSON.stringify(r)); await sleep(1500); await shot("kit-" + (process.env.TAG || "x"));
};

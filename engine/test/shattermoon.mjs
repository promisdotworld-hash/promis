// Shattermoon 64, Lunavale: the generated village must arrive at the right size, be solid, and be seen.
export default async ({ p, sleep, shot }) => {
  await sleep(Number(process.env.W || 25000));
  const a = await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} document.querySelector(".pg-over button")?.click(); const g = game; for (let i = 0; i < 4; i++) g.step(0.05);
    const size = (h) => { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; h.updateMatrixWorld(true); h.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); lo = [Math.min(lo[0], b.min.x), Math.min(lo[1], b.min.y), Math.min(lo[2], b.min.z)]; hi = [Math.max(hi[0], b.max.x), Math.max(hi[1], b.max.y), Math.max(hi[2], b.max.z)]; }); return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], lo[1]]; };
    window.__m = g.placed.map((h) => { const d = size(h); return { x: +h.position.x.toFixed(1), z: +h.position.z.toFixed(1), h: +d[1].toFixed(2), w: +d[0].toFixed(1), d: +d[2].toFixed(1), base: +(d[3] - g.player.y).toFixed(1), loaded: h.children.length > 0 }; });
    return { placed: g.placed.length, loaded: window.__m.filter((m) => m.loaded).length, tallest: window.__m.slice().sort((x, y) => y.h - x.h).slice(0, 3), floating: window.__m.filter((m) => m.base > 5).length, warnings: g.warnings, monsters: g.monsters.length, npcs: g.npcs.length, quests: Object.keys(g.config.quests).length }; });
  console.log("WORLD " + JSON.stringify(a));
  const b = await p.evaluate(() => { const g = game, P = g.player, walk = (n) => { g.keys.add("KeyW"); for (let i = 0; i < n; i++) g.step(0.05); g.keys.delete("KeyW"); }, home = [P.x, P.z];
    let west = 0, best = 0; for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { g.teleport(home[0], home[1]); g.cam.yaw = yaw; P.yaw = yaw; const x0 = P.x; walk(10); if (x0 - P.x > best) { best = x0 - P.x; west = yaw; } }
    const t = window.__m[2]; g.teleport(t.x + t.w / 2 + 2.5, t.z); g.cam.yaw = west; P.yaw = west; const from = [P.x, P.z]; walk(120); const inside = Math.abs(P.x - t.x) < t.w / 2 - 0.8 && Math.abs(P.z - t.z) < t.d / 2 - 0.8;
    g.teleport(home[0], home[1]); const y0 = P.y; g.keys.add("Space"); let top = 0; for (let i = 0; i < 30; i++) { g.step(0.03); top = Math.max(top, P.y - y0); if (i === 2) g.keys.delete("Space"); }
    return { freeWalk: +best.toFixed(1), tavern: t, moved: +Math.hypot(P.x - from[0], P.z - from[1]).toFixed(1), endedInside: inside, jumpHeight: +top.toFixed(2) }; });
  console.log("MOVE " + JSON.stringify(b));
  for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) { await p.evaluate((yaw) => { const g = game, w = window.__m[0]; g.teleport(w.x + 0.5, w.z + 5); g.cam.yaw = yaw; g.player.yaw = yaw; g.cam.dist = 14; g.cam.pitch = 0.28; for (let k = 0; k < 4; k++) g.step(0.05); }, yaw); await sleep(2200); await shot("view" + i); }
};

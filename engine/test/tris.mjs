// Where the triangles go: the heaviest things drawn in one frame, by name and count.
export default async ({ p, sleep }) => { await sleep(Number(process.env.W || 20000));
  const r = await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); const g = game; for (let i = 0; i < 10; i++) g.step(1 / 60);
    const rows = []; g.scene.traverseVisible((o) => { if (!o.isMesh || !o.geometry) return; const gi = o.geometry.index, n = (gi ? gi.count : o.geometry.attributes.position.count) / 3, k = o.isInstancedMesh ? o.count : 1; let top = o; while (top.parent && top.parent !== g.scene) top = top.parent; rows.push({ name: (top.name || top.type) + "/" + (o.name || o.material?.name || ""), tris: Math.round(n * k), inst: k, sk: !!o.isSkinnedMesh }); });
    const by = {}; for (const r of rows) { const key = r.name.slice(0, 50); by[key] = by[key] || { tris: 0, n: 0, sk: r.sk }; by[key].tris += r.tris; by[key].n++; }
    const sorted = Object.entries(by).sort((a, b) => b[1].tris - a[1].tris).slice(0, 25); const total = rows.reduce((t, r) => t + r.tris, 0);
    const skinned = rows.filter((r) => r.sk).reduce((t, r) => t + r.tris, 0);
    const t0 = performance.now(); for (let i = 0; i < 60; i++) g.step(1 / 60); const stepMs = (performance.now() - t0) / 60;
    return { total, skinned, stepMs: +stepMs.toFixed(2), info: g.renderer.info.render, sorted }; });
  console.log("TRIS " + JSON.stringify(r)); };

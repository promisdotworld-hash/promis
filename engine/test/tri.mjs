export default async ({ p, sleep }) => {
  await p.evaluate(() => document.querySelector(".pg-over button")?.click()); await sleep(1500);
  console.log("TRI " + JSON.stringify(await p.evaluate(() => { const g = game, out = {}; for (const m of g.monsters) { if (!m.c || out[m.def.shape]) continue; let t = 0; m.c.group.traverse((o) => { if (o.isMesh && o.geometry.index) t += o.geometry.index.count / 3; }); out[m.def.shape] = Math.round(t); } let pt = 0; g.scene.traverse((o) => { if (o.isInstancedMesh) pt = o.count * o.geometry.attributes.position.count / 3; }); out.grass = pt; out.calls = g.renderer.info.render.calls; out.tris = g.renderer.info.render.triangles; return out; })));
};

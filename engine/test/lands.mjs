// A land from above: the map as drawn, and the world seen from high over the start, to judge a coastline, relief and rivers.
import fs from "node:fs";
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 20000));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const info = await p.evaluate(() => { const g = game, cv0 = g.renderer.domElement; for (const el of cv0.parentElement.querySelectorAll("*")) if (el !== cv0 && !el.contains(cv0)) el.style.visibility = "hidden"; w = g.world, N = w.N; let land = 0, water = 0, hi = -1e9; for (let z = 0; z < N; z += 2) for (let x = 0; x < N; x += 2) { const y = w.H(x, z); if (y > w.seaY) land++; else water++; hi = Math.max(hi, y); }
    const R = g.renderer, orig = R.render.bind(R); R.render = (s, c) => { if (c === g.camera) { const P = g.player; c.position.set(P.x + 26, P.y + 30, P.z + 40); c.lookAt(P.x, P.y, P.z - 6); c.updateMatrixWorld(); } return orig(s, c); };
    return { map: g.config.world.map, land: +(land / (land + water)).toFixed(2), top: +hi.toFixed(1), sea: +w.seaY.toFixed(1), png: w.mapCanvas.toDataURL("image/png") }; });
  fs.writeFileSync(`${process.env.PG_OUT || "/tmp/pgt"}/land-${process.env.TAG || "x"}-map.png`, Buffer.from(info.png.split(",")[1], "base64")); delete info.png;
  console.log("LAND " + JSON.stringify(info)); await sleep(1500); await shot("land-" + (process.env.TAG || "x"));
};

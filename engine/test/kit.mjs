// The Quaternius library in the engine: kit pieces placed into a world, mixed across packs, and characters animated by the shared library.
export default async ({ p, shot, sleep }) => {
  await p.evaluate(() => document.querySelector(".pg-over button")?.click()); await sleep(1500);
  await p.evaluate(() => { const g = window.game, P = g.player, x = P.x, z = P.z - 10;
    g.place("lib:city/Building_Large_2", x - 14, z - 10, { yaw: 0.3 }); g.place("lib:city/Building_Small_1", x + 12, z - 8, { yaw: -0.4 });
    g.place("lib:village/Prop_Chimney", x - 4, z - 2); for (let i = 0; i < 6; i++) g.place("lib:nature/CommonTree_" + (1 + (i % 5)), x - 18 + i * 7, z + 4 + (i % 2) * 3);
    g.place("lib:nature/TwistedTree_2", x + 6, z + 2, { tint: "#ff9ec2" }); g.place("lib:station/Column_Astra", x + 2, z - 6, { glow: "#3df2ff" }); g.place("lib:props/Stall_Cart_Empty", x - 6, z + 1, { yaw: 1.2 }); g.place("lib:scifi/Prop_Crate_Large", x - 8, z - 1);
    g.teleport(x, z + 9); g.cam.yaw = 0; g.cam.pitch = 0.25; g.cam.dist = 11; });
  for (let i = 0; i < 45; i++) { await sleep(2000); if (await p.evaluate(() => window.game.body.kind === "model" && window.game.placed.every((h) => h.children.length))) break; } await p.evaluate(() => { for (let i = 0; i < 30; i++) window.game.step(1 / 60); });
  const r = await p.evaluate(() => { const g = window.game; return { placed: g.placed.length, loaded: g.placed.filter((h) => h.children.length).length, body: g.body.kind, clips: g.body.debug ? g.body.debug().clips : null }; });
  console.log("KIT", JSON.stringify(r)); await sleep(800); await shot("kit");
  await p.evaluate(() => { const g = window.game; g.keys.add("KeyW"); for (let i = 0; i < 20; i++) g.step(1 / 60); }); await sleep(400); await shot("kit-walk");
};

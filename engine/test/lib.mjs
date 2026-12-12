// Models from the Promis library: a character, a car on the street and a gun in the hand.
export default async ({ p, shot, sleep }) => {
  await p.evaluate(() => document.querySelector(".pg-over button")?.click()); await sleep(14000);
  const r = await p.evaluate(() => { const g = window.game, car = g.cars[0]; g.teleport(car.x - 3, car.z - 5); g.cam.yaw = Math.PI * 1.15; g.cam.pitch = 0.28; g.cam.dist = 8; for (let i = 0; i < 60; i++) g.step(1 / 60);
    return { wheels: car.m.wheels.length, carKids: car.m.group.children.length, body: g.body.kind, warnings: g.warnings }; });
  console.log("LIB", JSON.stringify(r)); await sleep(1500); await shot("lib");
};

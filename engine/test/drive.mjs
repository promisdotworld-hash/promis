// Driving, traffic, people and police in the city demo, stepped deterministically.
export default async ({ p, shot, sleep }) => {
  await p.evaluate(() => document.querySelector(".pg-over button")?.click()); await sleep(1200);
  const r = await p.evaluate(() => {
    const g = window.game, S = g.street, out = {}, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); };
    out.traffic = S.traffic.length; out.people = S.people.length;
    const t0 = S.traffic.map((k) => [k.x, k.z]); step(240); out.trafficMoved = S.traffic.filter((k, i) => Math.hypot(k.x - t0[i][0], k.z - t0[i][1]) > 3).length;
    const onRoad = S.traffic.filter((k) => g.world.isRoad(k.x, k.z)).length; out.trafficOnRoad = onRoad;
    const p0 = S.people.map((q) => [q.x, q.z]); step(120); out.peopleMoved = S.people.filter((q, i) => Math.hypot(q.x - p0[i][0], q.z - p0[i][1]) > 0.5).length;
    // get in the nearest parked car and drive
    const car = g.cars.slice().sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0]; g.teleport(car.x + 1.5, car.z); g.enter(g.cars.indexOf(car));
    const x0 = car.x, z0 = car.z; g.keys.add("KeyW"); step(150); out.speed = +car.v.toFixed(1); out.moved = +Math.hypot(car.x - x0, car.z - z0).toFixed(1);
    g.keys.add("KeyD"); g.keys.add("Space"); step(40); out.slide = +Math.abs(car.vs).toFixed(2); g.keys.delete("Space"); g.keys.delete("KeyD"); step(60); out.gripBack = +Math.abs(car.vs).toFixed(2);
    out.hp = Math.round(car.hp); out.inCar = !!g.player.car;
    // run someone over: the heat goes up and the police come
    g.keys.clear(); car.v = 0; step(5); const ped = S.people.find((q) => q.state !== "down"); car.x = ped.x - Math.sin(car.yaw) * 4; car.z = ped.z - Math.cos(car.yaw) * 4; ped.state = "walk"; ped.speed = 0; car.v = 14; car.vs = 0; for (let i = 0; i < 40 && ped.state !== "down"; i++) { ped.x = car.x + Math.sin(car.yaw) * 1; ped.z = car.z + Math.cos(car.yaw) * 1; g.step(1 / 60); }
    out.knocked = ped.state === "down"; out.heat = +S.heat.toFixed(2); step(130); out.police = S.police.length;
    return out;
  });
  console.log("DRIVE", JSON.stringify(r)); await sleep(400); await shot("drive");
};

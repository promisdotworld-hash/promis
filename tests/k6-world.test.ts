// @ts-nocheck
/* Front K6: kit 6, the western open world, planned from words and played in a real world in the node engine. The plan gives a town whose
   buildings play the frontier's roles, homesteads with roads to them, camps, herds, the horse by the stable and mesas when asked; in the
   world the horse comes to the whistle, is ridden through the engine's own mount with a gait that matches its speed and a bond that grows,
   game animals graze until a fast hero comes near and then flee, a clean shot gives a pelt sold at the store, Steady Eye marks up to six and
   fires. Fails on the code before it: there was no western kit, plan or world. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { WESTERN, planWestern } from "@/lib/kits/western";
import { pickKit, applyKit } from "@/lib/kits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a frontier town in the wild west with my horse";

describe("front K6: the western kit, planned and played", () => {
  it("the plan: five town roles on the town's own buildings, homesteads with roads, camps by the roads, herds, the horse by the stable, mesas when asked", () => {
    for (const words of [WORDS, "en gränsstad i vilda västern med min häst", "a cowboy life on a ranch by the red mesas"]) {
      const bp = planWestern(planFor(words).bp, words), W = bp.western;
      expect(W.town.map((b) => b.role).sort()).toEqual(["church", "saloon", "sheriff", "stable", "store"]);
      expect(W.homesteads.length).toBeGreaterThanOrEqual(2); expect(W.roads.length).toBe(W.homesteads.length); expect(W.camps.length).toBeGreaterThanOrEqual(1);
      for (const h of W.homesteads) { const ts = W.town.reduce((s, b) => s + Math.hypot(b.x - h.x, b.z - h.z), 0) / W.town.length; expect(ts).toBeGreaterThan(55); }
      expect(W.herds.map((h) => h.kind)).toEqual(expect.arrayContaining(["deer", "rabbit", "boar"]));
      const ride = bp.life.rides.find((r) => r.id === W.horse.id); expect(ride.kind).toBe("horse");
      const st = W.town.find((b) => b.role === "stable"); expect(Math.hypot(ride.x - st.x, ride.z - st.z)).toBeLessThan(st.r + 9);
      for (const b of W.town) expect(bp.structures.some((q) => q.id === b.id && q.role === b.role)).toBe(true);
      expect(W.encounter).toEqual([120, 180]); if (/mesa/.test(words)) expect(W.mesas.length).toBeGreaterThan(0);
    }
  });
  it("the kit is chosen from the brief or from words that ask for a western, never from a place noun alone", () => {
    expect(pickKit("anything", { brief: { kit: "western" } }).id).toBe("western"); expect(pickKit(WORDS).id).toBe("western"); expect(pickKit("en gränsstad i vilda västern").id).toBe("western"); expect(pickKit("a cowboy on the range").id).toBe("western");
    for (const w of ["a quiet ranch by a lake", "a saloon in a harbour town", "a stable full of horses"]) expect(pickKit(w)?.id).not.toBe("western");
    const bp = applyKit(planFor(WORDS).bp, WORDS); expect(bp.kit).toBe("western"); expect(bp.western).toBeTruthy(); expect(WESTERN.n).toBe(6);
  });
  it("in a world: the horse comes to the whistle, is ridden with a gait that matches its speed and a growing bond, and walks, trots and gallops", async () => {
    await quiet(async () => {
      const bp = WESTERN.apply(planFor(WORDS).bp, WORDS), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(90);
      const W = w.western; expect(W).toBeTruthy(); for (let i = 0; i < 40 && !(w.life && w.life.more && w.life.more.rides && w.life.more.rides.length); i++) await tick(15); /* the life layer (and its rides) is laid after the world opens */ const L = w.life.more, k = L.rides.find((q) => String(q.r.id) === "west-horse"); expect(k).toBeTruthy();
      const g = k.v.group, b = w.ctl.body; w.ctl.place(g.position.x + 25, w.phys.groundAt(g.position.x + 25, g.position.z, 500) + 0.1, g.position.z, 0); await tick(10);
      expect(W.whistle()).toBe(true); for (let i = 0; i < 80 && k.come; i++) await tick(15); /* it trots over and stops beside the hero */ expect(Math.hypot(g.position.x - b.x, g.position.z - b.z)).toBeLessThan(4.5);
      expect(W.brush()).toBe(true); expect(W.feed()).toBe(true); const bond0 = W.bond.bond;
      L.mount(k); await tick(10); expect(L.riding).toBe(k); const seen = new Set();
      for (const v of [1.5, 4, 8, 14]) { k.car.speed = v; await tick(20, 1000 / 60, () => { k.car.speed = v; }); seen.add(W.gait.gait); expect(Math.abs(W.gait.cadence * W.gait.len - Math.abs(k.car.speed))).toBeLessThan(0.05); }
      expect([...seen].sort()).toEqual(["canter", "gallop", "trot", "walk"]); expect(W.bond.bond).toBeGreaterThan(bond0); expect(k.car.topSpeed).toBeCloseTo(W.bond.top, 5);
      L.dismount(); await tick(10); expect(L.riding).toBe(null);
    });
  });
  it("in a world: game animals graze while the hero is far and still, flee from a fast hero, a clean shot gives a pelt sold at the store, Steady Eye marks six and fires", async () => {
    await quiet(async () => {
      const bp = WESTERN.apply(planFor(WORDS).bp, WORDS), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(60);
      const W = w.western, deer = W.animals.find((a) => a.kind === "deer"); expect(W.animals.length).toBeGreaterThanOrEqual(9);
      const far = { x: deer.x + 80, z: deer.z }; w.ctl.place(far.x, w.phys.groundAt(far.x, far.z, 500) + 0.1, far.z, 0); await tick(700); expect(deer.state).toBe("graze");
      /* a still hero, close and facing it: one clean shot */
      const sx = deer.x + 14, sz = deer.z; w.ctl.place(sx, w.phys.groundAt(sx, sz, 500) + 0.1, sz, 0); w.ctl.body.vx = 0; w.ctl.body.vz = 0; w.ctl.yaw = Math.atan2(sx - deer.x, sz - deer.z); W.paused = true; await tick(2); W.paused = false;
      const pelt = W.shoot(deer.id); expect(pelt.grade).toBe(3); expect(W.pelts.length).toBe(1);
      /* the others nearby heard it and run */
      await tick(90); const others = W.animals.filter((a) => !a.dead && Math.hypot(a.x - deer.x, a.z - deer.z) < 40); expect(others.some((a) => a.state === "flee")).toBe(true);
      /* a hero who comes fast at a grazing boar sends it running away */
      const boar = W.animals.find((a) => a.kind === "boar"); for (let i = 0; i < 300; i++) boar.step(1 / 60, { x: boar.x + 40, z: boar.z, speed: 0 }); expect(boar.state).toBe("graze");
      for (let i = 0; i < 120; i++) boar.step(1 / 60, { x: boar.x + 12, z: boar.z, speed: 11 }); expect(boar.state).toBe("flee");
      /* sell at the store */
      const store = W.plan.town.find((b) => b.role === "store"); w.ctl.place(store.x + store.r + 2, w.phys.groundAt(store.x + store.r + 2, store.z, 500) + 0.1, store.z, 0); await tick(4);
      const coin0 = W.coin, got = W.sell(); expect(got).toBeGreaterThan(0); expect(W.coin).toBe(coin0 + got); expect(W.pelts.length).toBe(0);
      /* Steady Eye: time slows, six marks at most, fire takes them */
      expect(W.steady()).toBe(true); const ids = W.animals.filter((a) => !a.dead).map((a) => a.id); for (const id of ids) W.mark(id); expect(W.eye.marks.length).toBe(Math.min(6, ids.length)); expect(W.eye.step(0)).toBe(0.25);
      const shots = W.fire(); expect(shots.length).toBe(Math.min(6, ids.length)); expect(W.eye.on).toBe(false);
    });
  });
  it("in a world: honour from an encounter changes the greeting and the price at the store; a camp heals and cooks", async () => {
    await quiet(async () => {
      const bp = WESTERN.apply(planFor(WORDS).bp, WORDS), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(30); const W = w.western;
      const greet0 = W.greet("keeper"), price0 = W.honour.price; W.enc.next = 0; const r0 = W.road ? null : W.plan.roads[0].pts[1]; const e = W.enc.step(1, true, W.honour.v); expect(e).toBeTruthy();
      const good = e.choices.reduce((a, c) => (c.honour > a.honour ? c : a)); for (let i = 0; i < 6; i++) { W.enc.active = { kind: e.kind, choices: e.choices }; W.choose(good.id); }
      expect(W.honour.v).toBeGreaterThan(0.15); expect(W.greet("keeper")).not.toBe(greet0); expect(W.honour.price).toBeLessThan(price0);
      const c = W.plan.camps[0]; w.ctl.place(c.x, w.phys.groundAt(c.x, c.z, 500) + 0.1, c.z, 0); await tick(4); W.camp.raw = 1; expect(W.cookAtCamp()).toBe(true); expect(W.restAtCamp()).toBeTruthy();
      expect(W.onRoad(r0[0], r0[1])).toBe(true);
    });
  });
});

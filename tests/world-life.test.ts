// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* The world's life (blueprint.life): people, foes, quests, vehicles, pickups, weather, the hero's abilities and the rules, built by the engine and
   built again live. The module runs here in node on three.js with a stand-in kit, stage and page. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

describe("the engine builds a world's life", () => {
  it("people talk, pickups count, foes fall, a quest runs to its end, a vehicle is driven and left, and all of it goes away again", async () => {
    const el = () => { const e = { style: {}, children: [], innerHTML: "", textContent: "", appendChild(c) { this.children.push(c); }, remove() { this.removed = true; }, ls: {}, addEventListener(k, f) { (this.ls[k] ||= []).push(f); }, removeEventListener(k, f) { this.ls[k] = (this.ls[k] || []).filter((x) => x !== f); }, blur() {}, focus() {}, value: "", querySelector() { return el(); }, getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|measure)/.test(k) ? () => ({ addColorStop() {}, width: 10 }) : () => {}), set: (t, k, v) => ((t[k] = v), true) }); }, width: 0, height: 0 }; return e; };
    const listeners = {}; globalThis.document = { createElement: el, body: el(), pointerLockElement: null }; globalThis.addEventListener = (k, f) => ((listeners[k] ||= []).push(f)); globalThis.removeEventListener = (k, f) => { listeners[k] = (listeners[k] || []).filter((x) => x !== f); };
    globalThis.THREE = THREE; globalThis.LIB_BASE = "https://promis.world/library/"; globalThis.PKCAM = { mode: "play" }; globalThis.bpwWet = () => false; globalThis.carFromModel = () => { throw new Error("no wheels"); }; globalThis.setTimeout = (f) => 0;
    const src = fs.readFileSync("engine/src/99999b-world-life.js", "utf8"); const pkWorldLife = new Function(src + "\nreturn pkWorldLife;")();
    const loops = [], scene = new THREE.Scene(), bodies = [];
    const stage = { scene, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), loop: (f) => { loops.push(f); return () => loops.splice(loops.indexOf(f), 1); } };
    scene.fog = new THREE.FogExp2("#fff", 0.002);
    const ctl = { body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, place(x, y, z) { Object.assign(this.body, { x, y, z }); }, tune(p) { this.t = { ...this.t, ...p }; return { speed: 8 }; } };
    const phys = { body: (x, y, z) => ({ x, y, z }), move() {}, add(m) { bodies.push(m); }, remove(m) { bodies.splice(bodies.indexOf(m), 1); } };
    let foeList = []; const kit = { character: async (o) => ({ group: new THREE.Group(), animate() {}, act() {}, model: o.model }), model: async () => null, sfx() {},
      foes: (o) => ({ list: foeList, targets: () => foeList.filter((f) => f.alive), add(a) { const f = { ...a, alive: true, hp: a.hp, max: a.hp, h: a.height, ch: a.character, hurt(n) { f.hp -= n; if (f.hp <= 0) { f.alive = false; o.onDeath(f); } } }; foeList.push(f); return f; }, update() {} }),
      vehicle: (kind) => { kinds.push(kind); return { group: new THREE.Group(), wheels: [] }; }, car: (o) => { carOpts.push(o); return { x: o.x, z: o.z, yaw: o.yaw, update() { this.x += 1; }, place(x, z) { this.x = x; this.z = z; } }; } }; const kinds = [], carOpts = [];
    const events = []; const B = { event: (t, id) => events.push(t + ":" + id), reveal() {} };
    const bp = { spawn: { x: 0, z: 0, yaw: 0 }, style: { time: "day" }, water: { kind: "sea", level: -0.6 }, life: {
      npcs: [{ id: "n1", name: "Old Salt", role: "harbour master", x: 2, z: 0, lines: ["Ahoy.", "The Gull sank last night."], wander: 4 }],
      foes: [{ id: "f1", name: "wreck crab", kind: "swarm", count: 3, x: 1, z: 1, r: 2, hp: 20 }, { id: "f2", name: "Captain Gnash", kind: "boss", count: 1, x: 3, z: 3, r: 1, hp: 50 }],
      quests: [{ id: "q1", title: "The Gull", giver: "Old Salt", steps: [{ kind: "collect", target: "ship clue", count: 2 }, { kind: "defeat", target: "crab", count: 3 }, { kind: "reach", target: "the dock", x: 0, z: 0 }], reward: "A pirate hat" }],
      vehicles: [{ id: "v1", kind: "jeep", x: 0, z: 2, yaw: 0 }, { id: "v2", kind: "boat", x: 0, z: 8, yaw: 0 }],
      pickups: [{ id: "p1", name: "ship clue", count: 2, x: 0, z: 0, r: 1 }], env: { weather: "storm", fogDensity: 0.01, time: "night" }, hero: { speed: 10, doubleJump: true, glide: true, hearts: 4, scale: 1.2 }, rules: { timeLimit: 300, score: true, respawn: true } } };
    const api = { hero: { group: new THREE.Group(), act() {} }, play: null };
    const camera = new THREE.PerspectiveCamera();
    const h = await pkWorldLife(kit, { bp, life: bp.life, stage, scene, camera, ctl, input: { down: () => false }, H: () => 0, phys, build: B, api });
    const tick = (n = 1) => { for (let i = 0; i < n; i++) for (const f of [...loops]) f(0.05); };
    const key = (code) => (listeners.keydown || []).forEach((f) => f({ code }));
    tick(5); expect([h.npcs.length, h.foes.length, h.items.length, h.cars.length, h.quests.length]).toEqual([1, 4, 2, 2, 1]); expect(events.some((e) => e.startsWith("SPAWN_NPC"))).toBe(true); expect(events.some((e) => e.startsWith("PLACE_VEHICLE"))).toBe(true); expect(ctl.t.speed).toBe(10); expect(scene.fog.density).toBeCloseTo(0.01);
    ctl.body.x = 2; ctl.body.z = 0.5; key("KeyE"); expect(h.state.si).toBe(1); /* talked to the giver */
    for (const it of h.items) { ctl.body.x = it.x; ctl.body.z = it.z; ctl.body.y = it.y - 0.9; tick(1); } expect(h.state.have["ship clue"]).toBe(2); expect(h.state.si).toBe(2);
    for (const f of h.foes) if (f.kind === "swarm") f.hurt(99); expect(h.state.si).toBe(3);
    ctl.body.x = 0; ctl.body.z = 0; tick(8); expect(h.state.qi).toBe(1); /* reached the dock: the quest is done */
    ctl.body.x = 0; ctl.body.z = 2; key("KeyE"); tick(3); expect(h.state.driving).toBeTruthy(); expect(bodies.length).toBe(0); key("KeyE"); expect(h.state.driving).toBeNull(); expect(bodies.length).toBe(1);
    expect(kinds).toContain("jeep"); /* a jeep is drawn as a jeep, not a buggy */
    h.dispose(); expect(loops.length).toBe(0); expect(scene.children.length).toBe(0); expect((listeners.keydown || []).length).toBe(0); expect(bodies.length).toBe(0);
  });
  it("is hooked into the world: built with it, rebuilt live on a promis-life message, swapped when its made models arrive, the sky set before the stage", () => {
    const w = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"), k = fs.readFileSync("engine/src/9-kit.js", "utf8");
    expect(w).toMatch(/api\.applyLife = \(L\) =>/); expect(w).toMatch(/d\.type === "promis-life"/); expect(w).toMatch(/type: "promis-life-applied"/); expect(w).toMatch(/pkWorldLife\(kit, \{ bp, life: L/); expect(w).toMatch(/const e = bp\.life && bp\.life\.env/);
    expect(k).toMatch(/tune\(p = \{\}\) \{ if \(p\.speed > 0\) speed = \+p\.speed/); expect(fs.readFileSync("engine/promis-game.js", "utf8")).toMatch(/async function pkWorldLife\(kit, c\)/);
  });
});

describe("the world's life, round two", () => {
  const setup = (over = {}) => {
    const el = () => { const e = { style: {}, children: [], innerHTML: "", textContent: "", appendChild(c) { this.children.push(c); }, remove() { this.removed = true; }, ls: {}, addEventListener(k, f) { (this.ls[k] ||= []).push(f); }, removeEventListener(k, f) { this.ls[k] = (this.ls[k] || []).filter((x) => x !== f); }, blur() {}, focus() {}, value: "", querySelector() { return el(); }, getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|measure)/.test(k) ? () => ({ addColorStop() {}, width: 10 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); } }; return e; };
    const listeners = {}; globalThis.document = { createElement: el, body: el(), pointerLockElement: null }; globalThis.addEventListener = (k, f) => ((listeners[k] ||= []).push(f)); globalThis.removeEventListener = (k, f) => { listeners[k] = (listeners[k] || []).filter((x) => x !== f); };
    globalThis.THREE = THREE; globalThis.LIB_BASE = "https://promis.world/library/"; globalThis.PKCAM = { mode: "play" }; globalThis.bpwWet = () => false; globalThis.carFromModel = () => { throw new Error("no wheels"); }; globalThis.setTimeout = () => 0;
    const pkWorldLife = new Function(fs.readFileSync("engine/src/99999b-world-life.js", "utf8") + "\nreturn pkWorldLife;")();
    const loops = [], scene = new THREE.Scene(), days = [], tints = [];
    const stage = { scene, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), loop: (f) => { loops.push(f); return () => loops.splice(loops.indexOf(f), 1); }, cinematic: true, daylight: (k) => days.push(k), skyTint: (a, b) => tints.push([a, b]), ...(over.stage || {}) };
    const ctl = { body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, place(x, y, z) { Object.assign(this.body, { x, y, z }); }, tune() { return {}; } };
    const added = []; const phys = { body: (x, y, z) => ({ x, y, z }), move() {}, add(m) { added.push(m); }, remove(m) { const i = added.indexOf(m); if (i >= 0) added.splice(i, 1); } };
    let foeList = []; const hurts = [], carOpts = [], models = [], foeOpts = {};
    const kit = { character: async () => ({ group: new THREE.Group(), animate() {}, act() {} }), model: async () => null, sfx() {}, carModel: async (r) => { models.push(r); return { group: new THREE.Group(), wheels: [] }; },
      foes: (o) => { foeOpts.o = o; const hz = { list: foeList, targets: () => foeList.filter((f) => f.alive), add(a) { const f = { ...a, alive: true, hp: a.hp, max: a.hp, h: a.height, ch: a.character, hurt(n) { f.hp -= n; if (f.hp <= 0) { f.alive = false; o.onDeath(f); } } }; foeList.push(f); return f; }, update() {}, hit: (a) => o.onHurtHero(a) }; return hz; },
      vehicle: () => ({ group: new THREE.Group(), wheels: [] }), car: (o) => { carOpts.push(o); return { x: o.x, z: o.z, yaw: o.yaw, update() {}, place() {} }; } };
    const health = { hearts: 5, max: 5, hurt(n, x, z) { hurts.push(n); this.at = [x, z]; this.hearts -= n; }, heal() { this.hearts++; }, setMax(m) { this.max = m; } };
    const api = { hero: { group: new THREE.Group(), act() {} }, play: over.noPlay ? null : { health } };
    const run = (life, bp0 = {}, progress, extra = {}) => { foeList = []; const bp = { spawn: { x: 0, z: 0, yaw: 0 }, style: { time: "day", sky: ["#3a7bd5", "#cfe3ff"] }, water: null, ...bp0, life }; return pkWorldLife(kit, { bp, life, stage, scene, camera: new THREE.PerspectiveCamera(), ctl, input: { down: () => false }, H: () => 0, phys, build: { event() {}, reveal() {} }, api, progress, ...extra }); };
    const tick = (n = 1) => { for (let i = 0; i < n; i++) for (const f of [...loops]) f(0.05); };
    const key = (code) => (listeners.keydown || []).forEach((f) => f({ code }));
    return { run, tick, key, ctl, health, hurts, days, tints, carOpts, models, stage, getFoes: () => foeList, foeOpts, added, scene };
  };
  it("one set of hearts: the first play's, hurt and healed by the life's foes and pickups, no second heart row", async () => {
    const S = setup(), h = await S.run({ foes: [{ id: "f", name: "crab", kind: "melee", count: 1, x: 5, z: 5, r: 1, hp: 20 }], pickups: [{ id: "p", name: "rum", count: 1, x: 0, z: 0, r: 1, heals: true }], hero: { hearts: 7 } });
    expect(S.health.max).toBe(7); expect(h.state.max).toBe(0); /* the life layer keeps no hearts of its own */
    S.foeOpts.o.onHurtHero(8); S.foeOpts.o.onHurtHero(16); expect(S.hurts).toEqual([1, 2]); const it = h.items[0]; S.ctl.body.x = it.x; S.ctl.body.z = it.z; S.ctl.body.y = it.y - 0.9; S.tick(1); expect(S.health.hearts).toBe(3);
    h.dispose(); expect(S.health.max).toBe(5); });
  it("a rebuild keeps what was done: things found, the quest step, the score", async () => {
    const S = setup({ noPlay: true }), life = { npcs: [{ id: "n", name: "Old Salt", role: "harbour master", x: 2, z: 0, lines: ["Ahoy."] }], pickups: [{ id: "p", name: "clue", count: 3, x: 0, z: 0, r: 2 }], quests: [{ id: "q", title: "Clues", giver: "Old Salt", steps: [{ kind: "collect", target: "clue", count: 3 }] }] };
    let h = await S.run(life); S.ctl.body.x = 2; S.ctl.body.z = 0.5; S.key("KeyE"); expect(h.state.si).toBe(1); const it = h.items[0]; S.ctl.body.x = it.x; S.ctl.body.z = it.z; S.ctl.body.y = it.y - 0.9; S.tick(1); expect(h.items.filter((i) => i.got).length).toBe(1);
    const prog = h.progress(); h.dispose({ next: life }); h = await S.run(life, {}, prog);
    expect(h.items.filter((i) => i.got).length).toBe(1); expect(h.state.si).toBe(1); expect(h.state.score).toBe(prog.score); expect(h.state.have.clue).toBe(1); h.dispose(); });
  it("the hour and the sky change live: the cinematic sky moves to night under a storm and back when the life goes", async () => {
    const S = setup(), h = await S.run({ env: { time: "night", weather: "storm", sky: ["#101833", "#33405a"] } }); S.tick(60);
    expect(S.days.length).toBeGreaterThan(10); expect(S.days[S.days.length - 1]).toBeCloseTo(0.1 * 0.72, 3); /* night keeps a moon: 0.1, not black */ expect(S.tints[S.tints.length - 1]).toEqual(["#101833", "#33405a"]);
    h.dispose(); expect(S.days[S.days.length - 1]).toBeCloseTo(1, 3); expect(S.tints[S.tints.length - 1]).toEqual(["#3a7bd5", "#cfe3ff"]); });
  it("a sport car is the library hypercar; a car cannot drive through buildings or trees; people and foes never stand inside a building", async () => {
    const S = setup({ noPlay: true }), bp0 = { structures: [{ id: "s1", kind: "house", x: 10, z: 10, size: 8 }], vegetation: [{ family: "t", kind: "round", spots: [[12, -3, 1, 0], [60, 0, 1, 0]] }, { family: "b", kind: "bush", spots: [[13, -2, 1, 0]] }] };
    const h = await S.run({ vehicles: [{ id: "v", kind: "sport", x: 0, z: 0, yaw: 0 }], npcs: [{ id: "n", name: "Inside", role: "x", x: 10, z: 10, lines: ["hi"] }] }, bp0);
    expect(S.models.some((m) => /hypercar-split\.glb$/.test(m))).toBe(true); const p = h.npcs[0].body; expect(Math.hypot(p.x - 10, p.z - 10)).toBeGreaterThan(4.7);
    S.ctl.body.x = 0; S.ctl.body.z = 0; S.key("KeyE"); const so = [...S.carOpts[0].solids]; expect(so.some((q) => q.x === 10 && q.z === 10)).toBe(true); expect(so.some((q) => q.x === 12)).toBe(true); expect(so.some((q) => q.x === 13)).toBe(false); expect(so.some((q) => q.x === 60)).toBe(false); /* only the solids in the cells round the car are tested, not the far tree */ h.dispose(); });
  it("draws a truck and a jeep of their own", () => { const v = fs.readFileSync("engine/src/31-vehicles.js", "utf8"); expect(v).toMatch(/kind === "truck"/); expect(v).toMatch(/kind === "jeep"/); expect(v).toMatch(/VEHICLE_KINDS = \[[^\]]*"truck", "jeep"\]/); });
  it("first play shares its hearts", () => { const f = fs.readFileSync("engine/src/99991-first-play.js", "utf8"); expect(f).toMatch(/health: \{ get hearts\(\)/); expect(fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8")).toMatch(/progress: prog/); });

  it("round three: lava burns through the one set of hearts and throws the hero off, a spring heals, a lava sea glows", async () => {
    const S = setup(), U = { deep: { value: new THREE.Color("#123456") }, shallow: { value: new THREE.Color("#234567") } }, water = { material: { uniforms: U } };
    globalThis.bpwWet = () => true; const h = await S.run({ hazards: [{ id: "lava", kind: "lava", x: 20, z: 0, r: 4 }, { id: "spring", kind: "heal", x: -20, z: 0, r: 3 }, { id: "sea", kind: "lava", water: true }] }, { water: { kind: "lake", level: -0.5, x: 0, z: 0, r: 5 } }, undefined, { objects: new Map([["water", water]]) });
    expect(U.deep.value.getHexString()).not.toBe("123456"); S.ctl.body.x = 20; S.ctl.body.z = 1; S.ctl.body.y = 0; S.tick(1); expect(S.hurts.length).toBeGreaterThan(0); expect(Math.hypot(S.ctl.body.vx, S.ctl.body.vz)).toBeGreaterThan(1);
    const n = S.health.hearts; S.ctl.body.x = -20; S.ctl.body.z = 0; S.tick(2); expect(S.health.hearts).toBeGreaterThan(n); h.dispose(); expect(U.deep.value.getHexString()).toBe("123456"); globalThis.bpwWet = () => false; });
  it("round three: a blow from a foe throws the hero back from the foe", async () => {
    const S = setup({ noPlay: true }), h = await S.run({ foes: [{ id: "f", name: "crab", kind: "melee", count: 1, x: 5, z: 0, r: 1, hp: 20 }] }); S.ctl.body.x = 0; S.ctl.body.z = 0; S.ctl.body.vx = 0;
    S.foeOpts.o.onHurtHero(8, { x: 5, z: 0 }); expect(S.ctl.body.vx).toBeLessThan(-1); h.dispose(); });
  it("round three: coins from foes, a keeper's shop opens on talk, 1 buys, and a rebuild keeps what was bought", async () => {
    const S = setup(), life = { npcs: [{ id: "k", name: "Mags", role: "trader", x: 2, z: 0, lines: ["Buy something."] }], foes: [{ id: "f", name: "crab", kind: "melee", count: 1, x: 9, z: 9, r: 1, hp: 20 }],
      economy: { coin: "doubloons", start: 10, shops: [{ id: "s", keeper: "k", items: [{ name: "Sharp cutlass", price: 6, gives: "weapon" }, { name: "Rum", price: 3, gives: "heart" }, { name: "Brass key", price: 2, gives: "key" }] }] } };
    let h = await S.run(life); for (const f of S.getFoes()) f.hurt(99); expect(h.state.coins).toBe(13); S.ctl.body.x = 2; S.ctl.body.z = 0.5; S.key("KeyE"); S.key("Digit1"); expect(h.state.coins).toBe(7); expect(h.state.dmgK).toBeCloseTo(1.3); S.key("Digit2"); expect(S.health.max).toBe(6); S.key("Digit3"); expect(h.state.keys).toBe(1);
    const prog = h.progress(); h.dispose({ next: life }); h = await S.run(life, {}, prog); expect(h.state.coins).toBe(2); expect(h.state.dmgK).toBeCloseTo(1.3); expect(h.state.keys).toBe(1); h.dispose(); });
  it("round three: a horse is ridden with E and left with E, a glider is let go from a height and lands by itself", async () => {
    const S = setup(), h = await S.run({ rides: [{ id: "h", kind: "horse", x: 3, z: 0 }, { id: "g", kind: "glider", x: -30, z: 0 }] }); S.ctl.body.x = 3; S.ctl.body.z = 1; S.key("KeyE"); expect(h.more.riding && h.more.riding.r.id).toBe("h"); expect(S.carOpts.length).toBe(1); S.tick(2); S.key("KeyE"); expect(h.more.riding).toBeNull();
    S.ctl.body.x = -30; S.ctl.body.z = 1; S.key("KeyE"); expect(h.more.riding.r.id).toBe("g"); S.tick(1); expect(S.ctl.body.y).toBeGreaterThan(10); S.tick(800); expect(h.more.riding).toBeNull(); h.dispose(); });
  it("round three: E at a building's door goes into its room (its people inside), E at the exit comes back out by the door", async () => {
    const S = setup(), h = await S.run({ npcs: [{ id: "n", name: "Barkeep", role: "barkeep", x: -6, z: 0, lines: ["Ale?"] }], interiors: [{ id: "i", building: "s1", kind: "tavern", npcs: ["n"] }] }, { size: 400, structures: [{ id: "s1", kind: "hall", x: 10, z: 0, size: 8, yaw: 0 }] });
    const k = h.more.rooms[0]; S.ctl.body.x = k.door[0]; S.ctl.body.z = k.door[1]; S.key("KeyE"); await new Promise((r) => r()); for (let i = 0; i < 20 && !h.more.inside; i++) await Promise.resolve(); expect(h.more.inside).toBe(true); expect(S.ctl.body.x).toBeGreaterThan(900); expect(S.added.length).toBeGreaterThan(4); expect(h.npcs[0].body.x).toBeGreaterThan(900);
    const ex = k.room.exit; S.ctl.body.x = ex[0]; S.ctl.body.z = ex[1]; S.key("KeyE"); expect(h.more.inside).toBe(false); expect(Math.hypot(S.ctl.body.x - k.door[0], S.ctl.body.z - k.door[1])).toBeLessThan(4); h.dispose(); expect(S.added.length).toBe(0); });
});

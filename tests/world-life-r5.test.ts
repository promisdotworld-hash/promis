// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* Round five of a world's life: the hero sits in what it drives and rides, a made ride moves, a flyer cannot pass through the world, a phone gets
   a pad, rooms let their people out again, and the layer stays cheap with a big crowd. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

const harness = (o = {}) => {
  const el = () => { const e = { style: {}, children: [], innerHTML: "", textContent: "", appendChild(c) { this.children.push(c); }, remove() { this.removed = true; }, ls: {}, addEventListener(k, f) { (this.ls[k] ||= []).push(f); }, removeEventListener(k, f) { this.ls[k] = (this.ls[k] || []).filter((x) => x !== f); }, blur() {}, focus() {}, value: "", querySelector() { return el(); }, getBoundingClientRect: () => ({ left: 0, top: 0 }), getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|measure)/.test(k) ? () => ({ addColorStop() {}, width: 10 }) : () => {}), set: (t, k, v) => ((t[k] = v), true) }); }, width: 0, height: 0 }; return e; };
  const listeners = {}; globalThis.document = { createElement: el, body: el(), pointerLockElement: null }; globalThis.addEventListener = (k, f) => ((listeners[k] ||= []).push(f)); globalThis.removeEventListener = (k, f) => { listeners[k] = (listeners[k] || []).filter((x) => x !== f); };
  globalThis.THREE = THREE; globalThis.LIB_BASE = "https://promis.world/library/"; globalThis.PKCAM = { mode: "play" }; globalThis.bpwWet = () => false; globalThis.carFromModel = () => { throw new Error("no wheels"); }; globalThis.setTimeout = () => 0;
  globalThis.matchMedia = o.coarse ? () => ({ matches: true }) : undefined;
  const M = new Function(fs.readFileSync("engine/src/99999b-world-life.js", "utf8") + "\nreturn { pkWorldLife, pkwlRideLife, pkwlFlyHit, pkwlTouch, pkwlSeat, pkwlSitPose };")();
  const loops = [], scene = new THREE.Scene(), bodies = [], anim = { n: 0 };
  const stage = { scene, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), loop: (f) => { loops.push(f); return () => loops.splice(loops.indexOf(f), 1); } };
  const ctl = { body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, place(x, y, z) { Object.assign(this.body, { x, y, z }); }, tune() { return {}; } };
  const phys = { body: (x, y, z) => ({ x, y, z }), move() {}, add(m) { bodies.push(m); }, remove(m) { const i = bodies.indexOf(m); if (i >= 0) bodies.splice(i, 1); } };
  const foeList = [], foeOpts = []; const kit = { character: async () => ({ group: new THREE.Group(), animate() { anim.n++; }, act() {} }), model: async () => null, sfx() {},
    foes: () => ({ list: foeList, add(a) { const f = { ...a, alive: true, hp: a.hp, max: a.hp, home: [a.x, a.z], ch: a.character }; foeList.push(f); return f; }, update(dt, op) { foeOpts.push(op); } }),
    vehicle: () => ({ group: new THREE.Group(), wheels: [] }), car: (q) => ({ x: q.x, z: q.z, yaw: q.yaw, speed: 0, update() {}, place(x, z) { this.x = x; this.z = z; } }) };
  const api = { hero: { group: new THREE.Group(), act() {} }, play: null };
  return { M, loops, scene, bodies, ctl, phys, kit, api, stage, listeners, anim, foeOpts, tick: (n = 1, dt = 0.05) => { for (let i = 0; i < n; i++) for (const f of [...loops]) f(dt); }, key: (code) => (listeners.keydown || []).forEach((f) => f({ code })) };
};
const make = async (h, life, extra = {}) => h.M.pkWorldLife(h.kit, { bp: { spawn: { x: 0, z: 0, yaw: 0 }, style: { time: "day" }, size: 600, water: { kind: "sea", level: -0.6 }, structures: extra.structures || [], life }, life, stage: h.stage, scene: h.scene, camera: new THREE.PerspectiveCamera(), ctl: h.ctl, input: { down: () => false }, H: () => 0, phys: h.phys, build: null, api: h.api });

describe("round five of a world's life", () => {
  it("the hero sits in what it drives: seen in an open jeep, out of sight in a closed car, and hops off onto its feet", async () => {
    const h = harness(), L = await make(h, { vehicles: [{ id: "j", kind: "jeep", x: 0, z: 2, yaw: 0 }, { id: "c", kind: "car", x: 30, z: 0, yaw: 0 }] });
    h.ctl.body.x = 0; h.ctl.body.z = 2; h.key("KeyE"); h.tick(2); expect(h.ctl.seated).toBe(true); expect(h.api.hero.group.visible).toBe(true);
    h.key("KeyE"); expect(h.ctl.seated).toBe(false); expect(h.ctl.body.vy).toBeGreaterThan(0);
    h.ctl.body.x = 30; h.ctl.body.z = 0; h.key("KeyE"); expect(h.ctl.seated).toBe(true); expect(h.api.hero.group.visible).toBe(false); h.key("KeyE"); expect(h.api.hero.group.visible).toBe(true); L.dispose();
    expect(fs.readFileSync("engine/src/9-kit.js", "utf8")).toMatch(/if \(api\.seated\) \{[^}]*fig\.animate\(dt, 0, 0, 0, \{ drive: true/);
  });
  it("a figure with no seated clip sits on its own bones: thighs forward, shins down", () => { const h = harness(), g = new THREE.Group(), hip = new THREE.Bone(), tl = new THREE.Bone(), sl = new THREE.Bone(), ft = new THREE.Bone();
    hip.name = "hips"; tl.name = "L_Thigh"; sl.name = "L_Calf"; ft.name = "L_Foot"; g.add(hip); hip.add(tl); tl.add(sl); sl.add(ft); tl.position.set(0.1, 0, 0); sl.position.set(0, -0.45, 0); ft.position.set(0, -0.45, 0); g.updateMatrixWorld(true);
    const api = { hero: { group: g } }; h.M.pkwlSitPose(api, 0); g.updateMatrixWorld(true); const a = tl.getWorldPosition(new THREE.Vector3()), k = sl.getWorldPosition(new THREE.Vector3()), f = ft.getWorldPosition(new THREE.Vector3());
    expect(k.z - a.z).toBeGreaterThan(0.35); /* the thigh points forward (+z at yaw 0) */ expect(f.y).toBeLessThan(k.y - 0.35); /* the shin hangs down */ });
  it("a made one-piece ride comes alive: a dragon's wings flap and a horse's legs step in its shader, its body bobs with speed", () => { const h = harness(), m = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 2), new THREE.MeshStandardMaterial()), body = new THREE.Group(); body.add(m);
    const step = h.M.pkwlRideLife(m, "dragon", body); const sh = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>\n" }; m.material.onBeforeCompile(sh); expect(sh.vertexShader).toMatch(/pkWing/); expect(sh.uniforms.pkT).toBeTruthy(); step(0.1, 10); step(0.2, 10); expect(sh.uniforms.pkT.value).toBeGreaterThan(0); expect(Math.abs(body.position.y) + Math.abs(body.rotation.z)).toBeGreaterThan(0);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshStandardMaterial()); const s2 = h.M.pkwlRideLife(h2, "horse", new THREE.Group()), sh2 = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>\n" }; h2.material.onBeforeCompile(sh2); s2(0.1, 12); expect(sh2.uniforms.pkGait.value).toBeGreaterThan(0.5); });
  it("a flyer glances off a building and turns back at the world's edge", () => { const h = harness(), bp = { size: 200, structures: [{ id: "s", x: 0, z: 10, size: 10 }] };
    const fly = { x: 0, y: 2, z: 8, yaw: 0, speed: 20 }; h.M.pkwlFlyHit(fly, bp, () => 0, 0.05); expect(Math.hypot(fly.x, fly.z - 10)).toBeGreaterThanOrEqual(6.4); expect(fly.speed).toBeLessThan(20);
    const f2 = { x: 130, y: 30, z: 0, yaw: Math.PI / 2, speed: 20 }; for (let i = 0; i < 40; i++) h.M.pkwlFlyHit(f2, bp, () => 0, 0.05); expect(f2.x).toBeLessThanOrEqual(106); expect(Math.sin(f2.yaw)).toBeLessThan(0.9); });
  it("a phone gets a stick and buttons that press the same keys; the action button is named for what E does", async () => { const h = harness({ coarse: true }), T = h.M.pkwlTouch({ input: { down: () => false } }); expect(T.on).toBe(true); expect(T.buttons.act).toBeTruthy(); T.keys.add("KeyW"); expect(T.input.down("KeyW")).toBe(true);
    T.tick(null, {}, "E to talk to Old Salt"); expect(T.buttons.act.textContent).toBe("Talk to Old Salt"); T.tick({ riding: { r: { kind: "dragon" } } }, {}, ""); expect(T.buttons.up.style.display).toBe("flex"); expect(T.buttons.act.textContent).toBe("Land"); T.dispose(); expect(T.root.removed).toBe(true);
    expect(fs.readFileSync("engine/src/99999b-world-life.js", "utf8")).toMatch(/data-buy="\$\{i\}"/); });
  it("rooms let their people walk back out after the player leaves, and a dungeon's guards come back by the rules", () => { const s = fs.readFileSync("engine/src/99999b-world-life.js", "utf8"); expect(s).toMatch(/performance\.now\(\) - k\.leftAt > 30000/); expect(s).toMatch(/k\.foes && \(life\.rules \|\| \{\}\)\.respawn/); expect(s).toMatch(/k\.spawnGuards = async/); });
  it("stays cheap with a crowd: 40 people, 60 foes, 30 pickups, 10 vehicles in a 600 m world", async () => { const h = harness(), life = { npcs: [], foes: [], pickups: [], vehicles: [] };
    for (let i = 0; i < 40; i++) life.npcs.push({ id: "n" + i, name: "P" + i, role: "villager", x: (i % 10) * 30 - 150, z: Math.floor(i / 10) * 60 - 120, lines: ["Hi."], wander: 6 });
    for (let i = 0; i < 6; i++) life.foes.push({ id: "f" + i, name: "bandit", kind: "melee", count: 10, x: i * 40 - 120, z: 100, r: 10, hp: 20 });
    for (let i = 0; i < 3; i++) life.pickups.push({ id: "p" + i, name: "coin", count: 10, x: i * 50, z: -50, r: 12 });
    for (let i = 0; i < 10; i++) life.vehicles.push({ id: "v" + i, kind: "car", x: i * 12 - 60, z: 40, yaw: 0 });
    const L = await make(h, life); expect(L.npcs.length).toBe(40); expect(L.foes.length).toBe(60); expect(L.items.length).toBe(30);
    expect(h.scene.children.filter((o) => o.isInstancedMesh).length).toBe(6); /* thirty drawn pickups of three kinds: each kind one instanced shape and one instanced ground ring */
    h.tick(8); expect(h.foeOpts.at(-1)).toMatchObject({ near: 80, lose: 90 });
    h.anim.n = 0; h.tick(40); const perFrame = h.anim.n / 40; expect(perFrame).toBeLessThan(30); /* most of the 40 people are far: animated every fourth frame */
    const t0 = performance.now(); h.tick(200); const ms = (performance.now() - t0) / 200; expect(ms).toBeLessThan(4); L.dispose(); expect(h.loops.length).toBe(0); });
  it("names, not ids, in the quest tracker; pickup halos stay small and soft; a failed talk answer falls back at once", async () => { const h = harness(), L = await make(h, { npcs: [{ id: "cap", name: "Captain Vex", role: "captain", x: 5, z: 0, lines: ["Arr."] }], pickups: [{ id: "p", name: "ship clue", count: 3, x: 0, z: -5, r: 3 }], foes: [{ id: "cr", name: "wreck crab", kind: "swarm", count: 2, x: 0, z: 20, r: 3, hp: 10 }],
      quests: [{ id: "q", title: "Q", giver: "cap", steps: [{ kind: "talk", target: "cap" }, { kind: "defeat", target: "cr", count: 2 }, { kind: "collect", target: "p", count: 3 }] }] });
    expect(L.quests[0].steps[0].text).toBe("Talk to Captain Vex"); const pts = h.scene.children.find((o) => o.isPoints); expect(pts.material.size).toBeLessThanOrEqual(0.4); /* small twinkles, no glow ball */
    expect(fs.readFileSync("engine/src/99999b-world-life.js", "utf8")).toMatch(/if \(s\.kind === "talk"\) return `Talk to \$\{nameOf\(s\.target\)\}`/); expect(fs.readFileSync("engine/src/99999b-world-life.js", "utf8")).toMatch(/sayNow\(chat\.p, t0 \|\| ownLine\(chat\.p\)\)/); L.dispose(); });
});

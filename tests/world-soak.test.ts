// @ts-nocheck: stand-ins built by hand, as in world-life-r5
/* A long session must not grow: driving, fighting, rain, beacons and live rebuilds over many simulated minutes leave the scene, the loops and the listeners flat. */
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
    foes: () => ({ list: foeList, targets: () => foeList.filter((f) => f.alive), add(a) { const f = { ...a, alive: true, hp: a.hp, max: a.hp, h: 1.8, home: [a.x, a.z], ch: a.character, hurt(d) { this.hp -= d; if (this.hp <= 0) this.alive = false; } }; foeList.push(f); return f; }, update(dt, op) { foeOpts.push(op); } }),
    vehicle: () => ({ group: new THREE.Group(), wheels: [] }), car: (q) => ({ x: q.x, z: q.z, yaw: q.yaw, speed: 0, update() {}, place(x, z) { this.x = x; this.z = z; } }) };
  const api = { hero: { group: new THREE.Group(), act() {} }, play: null };
  return { M, loops, scene, bodies, ctl, phys, kit, api, stage, listeners, anim, foeOpts, tick: (n = 1, dt = 0.05) => { for (let i = 0; i < n; i++) for (const f of [...loops]) f(dt); }, key: (code) => (listeners.keydown || []).forEach((f) => f({ code })) };
};
const make = async (h, life, extra = {}) => h.M.pkWorldLife(h.kit, { bp: { spawn: { x: 0, z: 0, yaw: 0 }, style: { time: "day" }, size: 600, water: { kind: "sea", level: -0.6 }, structures: extra.structures || [], life }, life, stage: h.stage, scene: h.scene, camera: new THREE.PerspectiveCamera(), ctl: h.ctl, input: { down: () => false }, H: () => 0, phys: h.phys, build: null, api: h.api });

const LIFE = { npcs: [{ id: "cap", name: "Cap", role: "captain", x: 5, z: 5, lines: ["Ahoy"] }], foes: [{ id: "sk", name: "skeleton", kind: "melee", count: 4, x: 20, z: 20, r: 6, hp: 66 }], pickups: [{ id: "ch", name: "treasure chest", count: 6, x: 0, z: 25, r: 10 }], vehicles: [{ id: "j", kind: "jeep", x: 0, z: 2, yaw: 0 }], quests: [{ id: "q", title: "T", steps: [{ kind: "collect", target: "treasure chest", count: 6 }] }], env: { time: "night", weather: "storm" }, rules: { respawn: true, score: true } };
const count = (h) => { let n = 0; h.scene.traverse(() => n++); let geo = new Set(), mat = new Set(); h.scene.traverse((o) => { if (o.geometry) geo.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mat.add(m)); }); const ls = Object.values(h.listeners).reduce((t, a) => t + a.length, 0); return { n, geo: geo.size, mat: mat.size, loops: h.loops.length, ls }; };
describe("a long session stays flat", () => {
  it("five simulated minutes of driving, fighting and storm, then ten live rebuilds, do not grow the scene, loops or listeners", async () => {
    const h = harness(); let L = await make(h, LIFE); h.tick(20); const base = count(h);
    h.ctl.body.x = 0; h.ctl.body.z = 2; h.key("KeyE"); /* in the jeep */
    for (let s = 0; s < 300; s++) { h.tick(20); if (s % 10 === 5) { h.key("KeyE"); h.key("KeyF"); h.key("KeyE"); } }
    const mid = count(h); expect(mid.n).toBeLessThanOrEqual(base.n + 40); expect(mid.loops).toBeLessThanOrEqual(base.loops + 2); expect(mid.ls).toBeLessThanOrEqual(base.ls + 2);
    for (let r = 0; r < 10; r++) { L.dispose(); L = await make(h, LIFE); h.tick(20); }
    const end = count(h); expect(end.n).toBeLessThanOrEqual(base.n + 40); expect(end.loops).toBeLessThanOrEqual(base.loops + 2); expect(end.ls).toBeLessThanOrEqual(base.ls + 2); expect(end.geo).toBeLessThanOrEqual(base.geo + 20);
  }, 60000);
});

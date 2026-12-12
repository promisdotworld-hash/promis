// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* One panel per corner: in a kart world with hearts, the race panel owns the top right, so the world's hearts panel moves down under it
   and comes back when the race is over. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

describe("hearts and the race panel do not overlap", () => {
  it("moves the world's panel under the race panel while a race runs, and back after", async () => {
    const el = () => ({ style: {}, children: [], innerHTML: "", textContent: "", appendChild(c) { this.children.push(c); }, remove() {}, addEventListener() {}, removeEventListener() {}, blur() {}, focus() {}, value: "", querySelector() { return el(); }, getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|measure)/.test(k) ? () => ({ addColorStop() {}, width: 10 }) : () => {}), set: (t, k, v) => ((t[k] = v), true) }); }, width: 0, height: 0 });
    let racePanel = null;
    globalThis.document = { createElement: el, body: el(), pointerLockElement: null, querySelector: (q) => (q === ".pk-kart-hud" ? racePanel : null) };
    globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
    globalThis.THREE = THREE; globalThis.LIB_BASE = "https://promis.world/library/"; globalThis.PKCAM = { mode: "play" }; globalThis.bpwWet = () => false; globalThis.carFromModel = () => { throw new Error("no wheels"); }; globalThis.setTimeout = () => 0;
    globalThis.__pkRaceHud = false;
    const pkWorldLife = new Function(fs.readFileSync("engine/src/99999b-world-life.js", "utf8") + "\nreturn pkWorldLife;")();
    const loops = [], scene = new THREE.Scene();
    const stage = { scene, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), loop: (f) => { loops.push(f); return () => loops.splice(loops.indexOf(f), 1); } };
    const ctl = { body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, place(x, y, z) { Object.assign(this.body, { x, y, z }); }, tune() { return {}; } };
    const phys = { body: (x, y, z) => ({ x, y, z }), move() {}, add() {}, remove() {} };
    const kit = { character: async () => ({ group: new THREE.Group(), animate() {}, act() {} }), model: async () => null, sfx() {}, foes: () => { const list = []; return { list, targets: () => list.filter((f) => f.alive), add(a) { const f = { ...a, alive: true, hp: a.hp, max: a.hp, ch: a.character, hurt() {} }; list.push(f); return f; }, update() {} }; }, vehicle: () => ({ group: new THREE.Group(), wheels: [] }) };
    const bp = { spawn: { x: 0, z: 0, yaw: 0 }, style: {}, life: { foes: [{ id: "f1", name: "rival", kind: "swarm", count: 1, x: 30, z: 30, r: 1, hp: 10 }], hero: { hearts: 3 }, rules: { score: true } } };
    const h = await pkWorldLife(kit, { bp, life: bp.life, stage, scene, camera: new THREE.PerspectiveCamera(), ctl, input: { down: () => false }, H: () => 0, phys, build: { event() {}, reveal() {} }, api: { hero: { group: new THREE.Group(), act() {} } } });
    const tick = (n) => { for (let i = 0; i < n; i++) for (const f of [...loops]) f(0.05); };
    const hud = document.body.children.find((c) => /\b84px\b/.test(c.style.cssText || "") && /right:16px/.test(c.style.cssText || ""));
    expect(hud).toBeTruthy(); tick(8);
    expect(hud.innerHTML).toMatch(/♥/); expect(hud.style.top).toMatch(/84px/); /* no race: top right as before */
    globalThis.__pkRaceHud = true; racePanel = { getBoundingClientRect: () => ({ top: 76, bottom: 196 }) }; tick(8);
    expect(hud.style.top).toBe("206px"); /* under the race panel's bottom edge, never on it */
    racePanel = { getBoundingClientRect: () => ({ top: 0, bottom: 0 }) }; tick(8);
    expect(hud.style.top).toMatch(/240px/); /* no layout yet: a safe slot well below the race panel */
    globalThis.__pkRaceHud = false; racePanel = null; tick(8);
    expect(hud.style.top).toMatch(/84px/); /* race over: back home */
    h.dispose(); delete globalThis.__pkRaceHud;
  });
});

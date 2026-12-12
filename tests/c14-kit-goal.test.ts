// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* C14: a game kit owns the goal. The first-play game the world wrote for itself ("Race the clock past the candy lamps", it carries the way on)
   does not run beside a kart race; a world with no kit, or a game the creator asked for, still runs its rules. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

async function run(kitId, things) {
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
    const started = []; const noop = new Proxy({}, { get: (t, k) => (k === "save" ? () => ({}) : k === "then" ? undefined : () => noop) });
    globalThis.pkRulesWorld = (k, o) => { started.push(o.script.title); return noop; };
    const script = { title: "The race round Sugar Peak", zones: [{ id: "cp1", x: 10, z: 0, r: 5 }, { id: "cp2", x: 20, z: 0, r: 5 }], things, rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Race the clock past the candy lamps" }] }] };
    const bp = { spawn: { x: 0, z: 0, yaw: 0 }, style: {}, ...(kitId ? { kit: kitId } : {}), life: { hero: { hearts: 3 }, rules: { script } } };
    const h = await pkWorldLife(kit, { bp, life: bp.life, stage, scene, camera: new THREE.PerspectiveCamera(), ctl, input: { down: () => false }, H: () => 0, phys, build: { event() {}, reveal() {} }, api: { hero: { group: new THREE.Group(), act() {} } } });
    try { h.dispose(); } catch (e) {} delete globalThis.pkRulesWorld; return started;
}

describe("a kit owns the goal: no rules race beside it", () => {
  const wayon = [{ id: "wayon", kind: "door", tag: "wayon", x: 5, z: 5, name: "The way on" }];
  it("a kart world does not run the world's own first-play race", async () => { expect(await run("kart", wayon)).toEqual([]); });
  it("an obby and an arena do not either", async () => { expect(await run("obby", wayon)).toEqual([]); expect(await run("anime-arena", wayon)).toEqual([]); });
  it("a world with no kit, an adventure, and a game the creator wrote still run", async () => {
    expect((await run(null, wayon)).length).toBe(1);
    expect((await run("adventure", wayon)).length).toBe(1);
    expect((await run("kart", [{ id: "flag", kind: "marker", x: 1, z: 1 }])).length).toBe(1);
  });
});

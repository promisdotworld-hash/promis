// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* Talking with the world's people: their own line at once, then a real answer asked of the Lab (promis-talk / promis-talk-reply), a box to
   type back in that keeps every key from the hero, an 8 s fallback to their own lines, and nothing left behind. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

describe("people who answer", () => {
  it("say their own line, ask the Lab, show the answer, take typed words, fall back after 8 s, close when you walk off", async () => {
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
    const posted = []; globalThis.parent = { postMessage: (m) => posted.push(m) };
    const kids = () => document.body.children, bubble = () => kids().find((e) => /^Old Salt: /.test(e.textContent || ""));
    const box = () => kids().find((e) => e.children && e.children.some((c) => c.placeholder)), field = () => box().children.find((c) => c.placeholder);
    const reply = (d) => (listeners.message || []).forEach((f) => f({ data: { type: "promis-talk-reply", npc: "n1", ...d } }));
    ctl.body.x = 2; ctl.body.z = 0.5; key("KeyE");
    expect(bubble().textContent).toBe("Old Salt: Ahoy."); expect(posted[0]).toMatchObject({ type: "promis-talk", npc: "n1", text: "hello" }); expect(box().style.display).toBe("flex");
    reply({ id: "nope", text: "wrong" }); expect(bubble().textContent).toBe("Old Salt: Ahoy."); /* an answer to another question is ignored */
    reply({ id: posted[0].id, text: "Fair winds \u2014 friend." }); expect(bubble().textContent).toBe("Old Salt: Fair winds, friend."); /* no long dash ever shown */
    let stopped = 0; field().value = "where is the ship?"; field().ls.keydown.forEach((f) => f({ type: "keydown", code: "Enter", stopPropagation() { stopped++; }, preventDefault() {} }));
    expect(stopped).toBe(1); expect(posted[1]).toMatchObject({ type: "promis-talk", npc: "n1", text: "where is the ship?" }); expect(field().value).toBe("");
    field().ls.keydown.forEach((f) => f({ type: "keydown", code: "KeyW", stopPropagation() { stopped++; } })); expect(stopped).toBe(2); /* typed keys never reach the hero */
    tick(170); expect(bubble().textContent).toBe("Old Salt: The Gull sank last night."); /* no answer in 8 s: their next own line */
    reply({ id: posted[1].id, text: "late" }); expect(bubble().textContent).toBe("Old Salt: The Gull sank last night.");
    ctl.body.x = 30; tick(2); expect(box().style.display).toBe("none"); /* walked away: the talk ends */
    h.dispose(); expect((listeners.message || []).length).toBe(0); expect(box().removed).toBe(true);
  });
  it("a shop keeper opens the shop, and its Talk option talks instead", () => { const src = fs.readFileSync("engine/src/99999b-world-life.js", "utf8"); expect(src).toMatch(/onTalk\(p, talk\)/); expect(src).toMatch(/data-talk="1"/); expect(src).toMatch(/e\.code === "KeyT"\) \{ talkShop\(\)/); });
});

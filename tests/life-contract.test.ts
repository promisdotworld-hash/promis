// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* The contract between the world assistant and the engine: whatever the assistant writes into blueprint.life (its validated ops, applied) is
   exactly what the engine reads and builds. Each op goes through applyOps into a real planned world, then the real engine module
   (engine/src/99999b-world-life.js) builds it in node on three.js with a stand-in kit, stage and page. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { Op, applyOps, opsByRules } from "@/lib/creation/world-agent";

const world = (p = "a pirate harbour town on a tropical coast") => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };

async function build(bp) {
  const el = () => { const e = { style: {}, children: [], innerHTML: "", textContent: "", appendChild(c) { this.children.push(c); }, append() {}, remove() { this.removed = true; }, ls: {}, addEventListener(k, f) { (this.ls[k] ||= []).push(f); }, removeEventListener(k, f) { this.ls[k] = (this.ls[k] || []).filter((x) => x !== f); }, blur() {}, focus() {}, value: "", setAttribute() {}, querySelector() { return el(); }, querySelectorAll() { return []; }, getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|measure)/.test(k) ? () => ({ addColorStop() {}, width: 10 }) : () => {}), set: (t, k, v) => ((t[k] = v), true) }); }, width: 0, height: 0 }; return e; };
  const listeners = {}; globalThis.document = { createElement: el, body: el(), pointerLockElement: null, exitPointerLock() {} }; globalThis.addEventListener = (k, f) => ((listeners[k] ||= []).push(f)); globalThis.removeEventListener = (k, f) => { listeners[k] = (listeners[k] || []).filter((x) => x !== f); };
  globalThis.parent = { postMessage() {} }; globalThis.THREE = THREE; globalThis.LIB_BASE = "https://promis.world/library/"; globalThis.PKCAM = { mode: "play" }; globalThis.bpwWet = () => false; globalThis.carFromModel = () => { throw new Error("no wheels"); }; globalThis.setTimeout = () => 0; globalThis.clearTimeout = () => {};
  const pkWorldLife = new Function(fs.readFileSync("engine/src/99999b-world-life.js", "utf8") + "\nreturn pkWorldLife;")();
  const loops = [], scene = new THREE.Scene(); scene.fog = new THREE.FogExp2("#fff", 0.002);
  const stage = { scene, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), loop: (f) => { loops.push(f); return () => loops.splice(loops.indexOf(f), 1); } };
  const ctl = { body: { x: bp.spawn.x, y: 0, z: bp.spawn.z, vx: 0, vy: 0, vz: 0, onGround: true }, place(x, y, z) { Object.assign(this.body, { x, y, z }); }, tune(p) { this.t = { ...this.t, ...p }; return { speed: 8 }; } };
  const phys = { body: (x, y, z) => ({ x, y, z }), move() {}, add() {}, remove() {} };
  const added = [], kinds = [], cars = [];
  const kit = { character: async (o) => ({ group: new THREE.Group(), animate() {}, act() {}, model: o.model }), model: async () => null, carModel: async () => null, sfx() {},
    foes: (o) => { const list = []; return { list, targets: () => list.filter((f) => f.alive), add(a) { added.push(a); const f = { ...a, alive: true, max: a.hp, h: a.height, ch: a.character, hurt(n) { f.hp -= n; if (f.hp <= 0) { f.alive = false; o.onDeath && o.onDeath(f); } } }; list.push(f); return f; }, update() {}, remove() {}, dispose() {} }; },
    vehicle: (kind) => { kinds.push(kind); return { group: new THREE.Group(), wheels: [] }; }, car: (o) => { cars.push(o); return { x: o.x, z: o.z, yaw: o.yaw, update() {}, place(x, z) { this.x = x; this.z = z; } }; } };
  const events = [], B = { event: (t, id, d) => events.push([t, id, d]), reveal() {} };
  const objects = new Map([["water", new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#3388cc" }))]]);
  const h = await pkWorldLife(kit, { bp, life: bp.life, stage, scene, camera: new THREE.PerspectiveCamera(), ctl, input: { down: () => false }, H: () => 1, phys, build: B, api: { hero: { group: new THREE.Group(), act() {} }, play: null }, objects });
  for (let i = 0; i < 3; i++) for (const f of [...loops]) f(0.05);
  return { h, added, kinds, cars, events, objects, loops, scene, listeners };
}

describe("what the assistant writes is what the engine builds", () => {
  const OPS = [
    { op: "npc_add", name: "Captain Vela", role: "quest giver", near: "water", lines: ["Find my lost map."] },
    { op: "foe_add", name: "Dock pirates", kind: "melee", count: 3, near: "water", hp: 3, damage: 1 },
    { op: "foe_add", name: "The Kraken", kind: "boss", near: "hill", hp: 20, damage: 2 },
    { op: "quest_add", title: "The lost map", giver: "Captain Vela", steps: [{ kind: "collect", target: "treasure chests", count: 5 }, { kind: "defeat", target: "skeletons", count: 3 }, { kind: "talk", target: "The old hermit" }, { kind: "reach", target: "lighthouse" }], reward: "a ship" },
    { op: "vehicle_add", kind: "jeep", count: 2, near: "player" }, { op: "vehicle_add", kind: "boat", near: "water" },
    { op: "pickup_add", name: "gold coins", count: 10, near: "village", heals: false },
    { op: "env_set", time: "night", weather: "storm", fogDensity: 0.01, particles: "not a particle" },
    { op: "hero_set", doubleJump: true, glide: true, speed: 11, hearts: 6 },
    { op: "rules_set", timeLimit: 300, score: true },
    { op: "hazard_add", kind: "lava", water: true }, { op: "hazard_add", kind: "spikes", near: "player", radius: 5 },
    { op: "shop_add", keeper: "Old Pete", coin: "doubloons", items: [{ name: "Heart", price: 10, gives: "heart" }, { name: "Key", price: 30, gives: "key" }] },
    { op: "ride_add", kind: "dragon", near: "player" }, { op: "ride_add", kind: "horse", near: "village" },
    { op: "interior_add", target: "tavern", kind: "tavern" },
  ];
  it("every op validates, applies into life, and the engine builds each thing in it", async () => {
    const ops = OPS.map((o) => Op.parse(o)), a = applyOps(world(), [], ops), L = a.bp.life;
    const { h, added, kinds, cars, events, objects } = await build(a.bp);
    expect(h.npcs.length).toBe(L.npcs.length);
    expect(h.foes.length).toBe(L.foes.reduce((t, f) => t + f.count, 0));
    expect(h.items.length).toBe(L.pickups.reduce((t, p) => t + p.count, 0));
    expect(h.cars.length).toBe(L.vehicles.length); expect(kinds.filter((k) => k === "jeep").length).toBe(2);
    expect(h.quests.length).toBe(1); expect(h.more.rides.length).toBe(2); expect(h.more.rooms.length).toBe(1); expect(h.more.haz.length).toBe(2); expect(h.more.shops.length).toBe(1);
    /* units: hp is blows of the hero (22 each in the engine), a heavy blow takes two hearts */
    const boss = added.find((f) => f.kind === "boss"), pirate = added.find((f) => f.name === "Dock pirates");
    expect(boss.hp).toBe(20 * 22); expect(boss.dmg).toBe(14); expect(pirate.hp).toBe(66); expect(pirate.dmg).toBe(8);
    /* only real particles reach the sky; the lava sea glows */
    expect(L.env.particles).toBeUndefined(); expect(objects.get("water").material.color.getHexString()).not.toBe("3388cc");
    /* the shop is kept by the npc it names */
    const keeper = L.npcs.find((n) => n.id === L.economy.shops[0].keeper); expect(keeper.name).toBe("Old Pete");
    /* the room is the tavern's: a building of the world */
    expect(a.bp.structures.some((s) => s.id === L.interiors[0].building)).toBe(true);
    expect(events.some((e) => e[0] === "PLACE_VEHICLE")).toBe(true); expect(events.some((e) => e[0] === "SPAWN_NPC")).toBe(true);
  });
  it("every quest can end: what a step names exists in the world (made if missing), every place to reach has a point", () => {
    const a = applyOps(world(), [], OPS.map((o) => Op.parse(o))), L = a.bp.life, q = L.quests[0];
    const collect = q.steps.find((s) => s.kind === "collect"); expect(L.pickups.some((p) => p.name === collect.target && p.count >= 5)).toBe(true);
    const defeat = q.steps.find((s) => s.kind === "defeat"); expect(L.foes.some((f) => f.name.toLowerCase().includes("skeleton") && f.count >= 3)).toBe(true); expect(defeat.target).toBe("skeletons");
    expect(L.npcs.some((n) => n.name === "The old hermit")).toBe(true);
    const reach = q.steps.find((s) => s.kind === "reach"); expect(typeof reach.x).toBe("number"); expect(typeof reach.z).toBe("number");
  });
  it("a quest that names a pickup a little differently still finds it", () => {
    const a = applyOps(world(), [], [Op.parse({ op: "pickup_add", name: "Ship clue", count: 4 }), Op.parse({ op: "quest_add", title: "Clues", steps: [{ kind: "collect", target: "ship clues", count: 4 }] })]);
    expect(a.bp.life.quests[0].steps[0].target).toBe("Ship clue"); expect(a.bp.life.pickups).toHaveLength(1);
  });
  it("the rules fallback's asks also build in the engine", async () => {
    for (const m of ["add a car and a boat I can drive", "make it night with a storm", "make the sea lava", "I want to fly", "add a shop", "let me go inside the tavern", "add enemies and a boss on the hill"]) {
      const r = opsByRules(m), a = applyOps(world(), [], r.ops), L = a.bp.life ?? {}; const { h } = await build(a.bp);
      expect(h.npcs.length).toBe((L.npcs ?? []).length); expect(h.cars.length).toBe((L.vehicles ?? []).length); expect(h.foes.length).toBe((L.foes ?? []).reduce((t, f) => t + f.count, 0));
      if (h.more) { expect(h.more.rides.length).toBe((L.rides ?? []).length); expect(h.more.rooms.length).toBe((L.interiors ?? []).length); }
      h.dispose(); } });
});

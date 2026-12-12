// @ts-nocheck: the page, the stage and the kit are stand-ins built by hand here
/* LF6: what the live test of checkpoint 19 found, held fixed.
   Names: "First: Station Kestrel-9, Dead Ring", "Dragon: The Spire Wastes", projects called "First", "Dragon", "Steampunk".
   Fight: a night moon for "a wasteland of rock spires" (its craters read as the moon), villagers in the ring, no spires.
   Tower: grey asphalt with road stripes on the brass tower's floor, and "Light the 4 signal fires" instead of the climb to the boss.
   Shooter: the pointer was locked by the world itself, and a full-page damage layer stood over the game at all times. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
import { placeTitle, titleLead, nameAfterVision, cleanVision } from "@/lib/creation/vision";
import { autoNamed } from "@/lib/creation/coder";
import { nameFrom } from "@/lib/fallback";
import { arenaBackdrop, arenaStage } from "@/lib/stage/arena";
import { applyStage } from "@/lib/stage";
import { specOf } from "@/lib/stage/spec";

const FIGHT = "a dragon ball style fight where two super warriors fly, charge their energy and fire huge ki blasts at each other above a wasteland of rock spires";
const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const FPS = "a first person shooter in an abandoned space station overrun by rogue security robots";
const base = () => ({ size: 400, style: { art: "toon", time: "night", sky: ["#000", "#111"], fog: "#000", fogDensity: 0.002, sun: { az: 0, el: 30, color: "#fff", strength: 1 }, bloom: 0, exposure: 1, saturation: 1, outline: false }, palette: {}, terrain: { form: "hills", relief: 0.3, ring: 0, seed: 1, colors: { low: "#888", high: "#999", rock: "#777", path: "#666" }, surface: { ground: "asphalt", street: "asphalt", plants: "street-trees" }, format: { kind: "plains", script: { v: 1, size: 400, seed: 1, look: { ground: "asphalt", street: "asphalt", plants: "street-trees", density: 0.6 }, masses: [], ops: [], settle: [{ kind: "grid", x: 0, z: 0, r: 60 }], zones: [] } } }, water: null, regions: [], paths: [], vegetation: [], structures: [], props: [], landmarks: [], families: [], effects: {}, spawn: { x: 0, z: 0 }, life: { npcs: [{ id: "v1", name: "Old Kenzo", role: "villager", x: 2, z: 2, lines: [] }, { id: "v2", name: "Mira", role: "villager", x: 3, z: 1, lines: [] }], env: { time: "night" } } });

async function run(kitId, things, extra = {}) {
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
    const bp = { spawn: { x: 0, z: 0, yaw: 0 }, style: {}, ...(kitId ? { kit: kitId } : {}), life: { hero: { hearts: 3 }, rules: { script } }, ...extra };
    const h = await pkWorldLife(kit, { bp, life: bp.life, stage, scene, camera: new THREE.PerspectiveCamera(), ctl, input: { down: () => false }, H: () => 0, phys, build: { event() {}, reveal() {} }, api: { hero: { group: new THREE.Group(), act() {} } } });
    try { h.dispose(); } catch (e) {} delete globalThis.pkRulesWorld; return started;
}


describe("LF6: names are the game's own, never the prompt's first word", () => {
  it("a one-word lead before a colon is dropped from the vision title", () => {
    expect(titleLead("First: Station Kestrel-9, Dead Ring")).toBe("Station Kestrel-9, Dead Ring");
    expect(placeTitle("Dragon: The Spire Wastes", [{ name: "Crater Floor" }])).toBe("The Spire Wastes");
    expect(placeTitle("The Tower of Brasswick", [{ name: "Ground floor" }])).toBe("The Tower of Brasswick");
    expect(placeTitle("Anime", [{ name: "The Cracked Ring" }])).toBe("The Cracked Ring");
    expect(cleanVision({ title: "Steampunk: The Tower of Brasswick", places: [{ name: "Gear Hall", what: "x" }] } as never, "model").title).toBe("The Tower of Brasswick");
  });
  it("a project named from the prompt's first word takes the vision's title; a name the creator gave stays", () => {
    const p1 = FPS, n1 = nameFrom(p1); expect(n1).toBe("First");
    expect(nameAfterVision(n1, autoNamed(n1, p1), "First: Station Kestrel-9, Dead Ring")).toBe("Station Kestrel-9, Dead Ring");
    const p2 = "a racing game called Neon Drift on a rooftop circuit", n2 = nameFrom(p2);
    expect(nameAfterVision(n2, autoNamed(n2, p2), "Rooftop Rush")).toBeNull();
  });
  it("the creation route hands no auto name to the vision model and renames the project after the vision", () => {
    const src = fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8");
    expect(src).toMatch(/name: auto \? undefined : project\.name/); expect(src).toMatch(/nameAfterVision\(project\.name, auto, j\.vision\.title\)/);
  });
});

describe("LF6: a ki fight above a wasteland of rock spires", () => {
  it("battle craters in a wasteland are not the moon", () => {
    expect(arenaBackdrop(`${FIGHT} Crater Floor, a wide dry basin full of old blast holes`)).not.toBe("moon");
    expect(arenaBackdrop("a duel on the moon among craters")).toBe("moon");
  });
  it("the spires stand round the ring", () => {
    /* LOOK-F: the spires are carved rock columns the engine builds from stage.spireRing (land cones read as flat pale triangles) */
    const r = arenaStage(specOf(FIGHT), FIGHT, 7), ring = ((r.parts.stage as { spireRing?: unknown[] }).spireRing || []);
    expect(ring.length).toBeGreaterThanOrEqual(15); expect(r.provides).toContain("rock spires");
  });
  it("no villagers in the ring and a day sky unless asked", () => {
    const { bp } = applyStage(base() as never, specOf(FIGHT), FIGHT, 7) as never;
    expect(bp.life.npcs).toEqual([]); expect(bp.life.env.time).toBe("day"); expect(bp.style.time).toBe("day");
    const night = `${FIGHT} at night with a crowd watching`, { bp: b2 } = applyStage(base() as never, specOf(night), night, 7) as never;
    expect(b2.life.npcs.length).toBe(2); expect(b2.life.env.time).toBe("night");
  });
});

describe("LF6: the clock tower is the game", () => {
  it("the tower's floor is brass, with no street, plants or plazas of the planner's land", () => {
    const { bp } = applyStage(base() as never, specOf(TOWER), TOWER, 7) as never;
    expect(bp.terrain.surface.ground).toBe("brass"); expect(bp.terrain.surface.street).toBeUndefined(); expect(bp.terrain.surface.plants).toBe("none");
    expect(bp.terrain.format.script.look.ground).toBe("brass"); expect(bp.stage.goal).toBeTruthy();
  });
  it("a block that owns its goal runs no first-play game of the world's own", async () => {
    expect(await run(null, [], { stage: { kind: "tower", goal: { y: 40, name: "the top floor" } } })).toEqual([]);
    expect(await run(null, [], { stage: { kind: "level" } })).toEqual([]);
    expect((await run(null, [], { stage: { kind: "interior" } })).length).toBe(1);
    expect((await run(null, [])).length).toBe(1);
  });
});

describe("LF6: the shooter never covers or grabs the page by itself", () => {
  it("the world locks the pointer only right after the player's own act", () => {
    const loop = fs.readFileSync("engine/src/7-loop.js", "utf8");
    for (const m of loop.matchAll(/if \(first && !touch && cv\.requestPointerLock[^{]*\{/g)) expect(m[0]).toMatch(/userActivation/);
  });
  it("the full-page damage flash is not on the page while it does not show", () => {
    const f = fs.readFileSync("engine/src/99989f-fps.js", "utf8");
    expect(f).toMatch(/pk-fps-red/); expect(f).toMatch(/inset:0;z-index:29;pointer-events:none;opacity:0;display:none;/); expect(f).toMatch(/red\.style\.display = o > 0\.01 \? "block" : "none"/);
  });
});

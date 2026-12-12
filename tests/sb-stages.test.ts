// @ts-nocheck
/* STAGE-B: a shooter level and the inside of a place are their own worlds, not the open island. The level is rooms and corridors joined by
   doors, with cover, patrols, a start and an objective, played in first person with a gun in hand; a shot hits the first foe before the wall.
   The interior is a hall with rooms off it, furnished by what each room is, on floors joined by a lift. Every test fails on the files before
   STAGE-B (there was no level or interior stage, no bp.fps and no first person play). */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildLevel, levelTheme } from "@/lib/stage/level";
import { buildInterior, placeKind } from "@/lib/stage/interior";
import { applyStage } from "@/lib/stage/index";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const spec = (stage, place, camera = "first") => ({ genre: stage === "level" ? "first person shooter" : "haunted house", stage, camera, move: "walk", verbs: ["shoot"], place, style: null, styleNotes: [], feel: [], never: [], kit: null, by: "rules", sources: [] });
/* every room reaches every other through the doors */
const connected = (I, deck = 0) => { const rooms = I.rooms.filter((r) => (r.deck || 0) === deck), doors = I.doors.filter((d) => (d.deck || 0) === deck), touch = (d, r) => Math.abs(d.x - r.x) <= r.w / 2 + 0.05 && Math.abs(d.z - r.z) <= r.d / 2 + 0.05; const seen = new Set([rooms[0].id]), todo = [rooms[0]];
  while (todo.length) { const r = todo.pop(); for (const d of doors) if (touch(d, r)) for (const q of rooms) if (q !== r && touch(d, q) && !seen.has(q.id)) { seen.add(q.id); todo.push(q); } } return seen.size === rooms.length; };

describe("the level stage: a shooter's world", () => {
  it("reads the theme off the place words", () => {
    expect(levelTheme("a shooter on a derelict space station")).toBe("station"); expect(levelTheme("storm the castle")).toBe("castle"); expect(levelTheme("raid a jungle base")).toBe("jungle"); expect(levelTheme("a firefight in a city office block")).toBe("city"); expect(levelTheme("a fight in an old warehouse")).toBe("warehouse"); });
  for (const place of ["a derelict space station", "an old warehouse", "a castle under siege", "a jungle base", "a city block"]) it(`lays rooms, corridors, cover and patrols for ${place}`, () => {
    const r = buildLevel(spec("level", place), `a first person shooter in ${place}`, 7), I = r.parts.interior, F = r.parts.fps;
    expect(r.stage).toBe("level"); expect(r.parts.mode).toBe("interior"); expect(r.parts.playMode.camera).toBe("first");
    expect(r.parts.structures).toEqual([]); expect(r.parts.props).toEqual([]); expect(r.parts.water).toBeNull(); /* no island, no village, no sea */
    const rooms = I.rooms.filter((q) => q.role !== "corridor"), cors = I.rooms.filter((q) => q.role === "corridor"); expect(rooms.length).toBeGreaterThanOrEqual(7); expect(cors.length).toBeGreaterThanOrEqual(6); expect(I.height).toBeGreaterThan(3.5);
    expect(connected(I)).toBe(true); expect(F.enemies.length).toBeGreaterThanOrEqual(6); expect(F.cover.length).toBeGreaterThanOrEqual(10);
    for (const c of F.cover) for (const d of I.doors) expect(Math.hypot(c.x - d.x, c.z - d.z)).toBeGreaterThan(3); /* the way through a door is never blocked */
    const s = r.spawn, sRoom = I.rooms.find((q) => Math.abs(s.x - q.x) < q.w / 2 && Math.abs(s.z - q.z) < q.d / 2); expect(sRoom && sRoom.name).toBe("spawn room"); expect(s.y).toBe(0);
    for (const e of F.enemies) expect(Math.hypot(e.x - s.x, e.z - s.z)).toBeGreaterThan(6); /* nobody stands in the start */
    const o = F.objective; expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(20); expect(F.weapon.mag).toBeGreaterThan(0); });
  it("put into a planned world, it replaces the island: inside mode, no buildings, no water, the fps play on", () => {
    const base = planFor("a first person shooter on a space station").bp, { bp, result } = applyStage(base, spec("level", "a space station"), "a first person shooter on a space station", 3);
    expect(result).not.toBeNull(); expect(bp.mode).toBe("interior"); expect(bp.structures.length).toBe(0); expect(bp.water).toBeNull(); expect(bp.fps.enemies.length).toBeGreaterThan(0); expect(bp.playMode.camera).toBe("first"); expect(bp.stage.kind).toBe("level"); });
});

describe("the interior stage: inside one place", () => {
  it("reads the kind of place", () => { expect(placeKind("a haunted hospital")).toBe("hospital"); expect(placeKind("a cosy family house")).toBe("house"); expect(placeKind("a pirate ship")).toBe("ship"); expect(placeKind("a castle throne room")).toBe("castle"); expect(placeKind("a spaceship")).toBe("spaceship"); });
  it("a house: a hall with a kitchen, a bedroom and a living room off it, on one floor, every room reached", () => {
    const r = buildInterior(spec("interior", "a cosy family house", "third"), "explore a cosy family house", 5), I = r.parts.interior, roles = I.rooms.map((q) => q.role);
    expect(r.parts.mode).toBe("interior"); expect(r.parts.structures).toEqual([]); expect(r.parts.water).toBeNull(); expect(I.kind).toBe("house");
    for (const k of ["kitchen", "bedroom", "living"]) expect(roles).toContain(k); expect(connected(I)).toBe(true); expect(I.lifts).toBeUndefined();
    const hall = I.rooms.find((q) => q.id === "hall-0"); expect(Math.abs(r.spawn.x - hall.x)).toBeLessThan(hall.w / 2); expect(Math.abs(r.spawn.z - hall.z)).toBeLessThan(hall.d / 2); });
  it("a hospital has two floors joined by a lift, wards and an operating room", () => {
    const r = buildInterior(spec("interior", "a haunted hospital", "third"), "escape a haunted hospital at night", 9), I = r.parts.interior;
    expect(I.rooms.some((q) => q.deck === 1)).toBe(true); expect(I.lifts.length).toBe(1); expect(connected(I, 0)).toBe(true); expect(connected(I, 1)).toBe(true);
    expect(I.rooms.some((q) => /ward|operating/.test(q.name))).toBe(true); const l = I.lifts[0], hall = I.rooms.find((q) => q.id === "hall-0"); expect(Math.abs(l.x - hall.x)).toBeLessThan(hall.w / 2); });
});

describe("first person play", () => {
  it("the cores: a shot meets the head before the body behind it, stops at the wall, and the magazine runs dry and reloads", async () => {
    const src = readFileSync("engine/src/99989f-fps.js", "utf8"), M = new Function(`${src}; return { pkFpsRay, pkFpsGun, pkFpsCoverFor };`)();
    const foes = [{ x: 0, z: 10, y: 0 }, { x: 0, z: 20, y: 0 }]; const h = M.pkFpsRay(0, 1.62, 0, 0, 0, 1, foes, 100); expect(h.i).toBe(0); expect(h.head).toBe(true); expect(M.pkFpsRay(0, 1.62, 0, 0, 0, 1, foes, 5)).toBeNull(); /* a wall at 5 m */
    foes[0].dead = true; expect(M.pkFpsRay(0, 1.15, 0, 0, 0, 1, foes, 100).i).toBe(1);
    const g = M.pkFpsGun({ mag: 3, reserve: 3, rpm: 600, reload: 1 }); let n = 0; for (let i = 0; i < 40; i++) { if (g.fire()) n++; g.step(0.05); } expect(n).toBe(6); expect(g.mag + g.reserve).toBe(0);
    const c = M.pkFpsCoverFor(0, 0, 0, 20, [{ x: 0, z: 3, w: 2, d: 0.6, h: 1.1 }]); expect(c.z).toBeLessThan(3); /* behind the wall, away from the threat */ });
  it("in the engine: the level is played in first person, a held trigger empties into the guard ahead and downs him", async () => {
    const base = planFor("a first person shooter on a space station").bp, { bp } = applyStage(base, spec("level", "a space station"), "a first person shooter on a space station", 3);
    const { w } = await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(20); return { w }; });
    const W = w.fps; expect(W).toBeTruthy(); expect(w.ctl.view).toBe("third"); /* 12 Dec 2026: shooters too are played from behind the hero */ expect(W.foes.length).toBe(bp.fps.enemies.length);
    const f = W.foes[0]; f.state = "patrol"; f.patrol = [[f.x, f.z]]; /* hold him still */ const V3 = w.camera.position.constructor; let px = f.x, pz = f.z; for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832, cx = f.x + Math.sin(a) * 3, cz = f.z + Math.cos(a) * 3, d = new V3(f.x - cx, 0, f.z - cz).normalize(); if (w.phys.rayHit(new V3(cx, 1.4, cz), d, 3) >= 2.9 && w.phys.rayHit(new V3(f.x, 1.4, f.z), d.clone().negate(), 3.2) >= 3.1) { px = cx; pz = cz; break; } } /* a spot with a clear line to him (rooms have furniture) */
    for (const c of W.cover) if (c.box && w.phys.remove) try { w.phys.remove(c.box); } catch (e) {} W.fps.cover = []; /* a clear line for the test */ w.ctl.place(px, 0.3, pz); await tick(4);
    w.camera.position.set(px, 1.62, pz); w.camera.lookAt(f.x, 1.3, f.z); w.camera.updateMatrixWorld(true);
    const step0 = W.step; W.step = () => {}; /* aim held: the frame loop does not move the camera between shots */
    for (let i = 0; i < 40 && !f.dead; i++) { W.gun.cool = 0; W.gun.reloading = 0; if (W.gun.mag <= 0) W.gun.mag = W.gun.size; W.fire(); }
    W.step = step0; expect(W.hits).toBeGreaterThan(0); expect(f.dead).toBe(true); expect(W.kills).toBe(1);
    await tick(10); expect(W.feed.some((x) => /Down|Headshot/.test(x.t))).toBe(true); });
});

describe("the blocks: a game's own code combines them freely", () => {
  it("the browser's plans are the server's presets, word for word (regenerate engine/src/99989a-stage-plans.js when they change)", async () => {
    await quiet(async () => { await loadEngine(); }); const P = globalThis.Promis;
    for (const [place, seed] of [["a derelict space station", 7], ["a castle under siege", 2], ["a city block", 11]]) { const a = P.level.plan({ place, seed }), b = buildLevel({ place, genre: "shooter" }, place, seed); expect(JSON.stringify(a.interior)).toBe(JSON.stringify(b.parts.interior)); expect(JSON.stringify(a.fps)).toBe(JSON.stringify(b.parts.fps)); }
    for (const [place, seed] of [["a haunted hospital", 9], ["a pirate ship", 4]]) { const a = P.interior.plan({ place, seed }), b = buildInterior({ place }, place, seed); expect(JSON.stringify(a.interior)).toBe(JSON.stringify(b.parts.interior)); } });
  it("a stealth shooter in a museum on an open world: first person on, the museum drawn solid at an offset, a dart gun, a guard spawned by hand and downed", async () => {
    const base = planFor("a quiet desert planet at dusk").bp;
    const { w } = await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(base, {}); await tick(10); return { w }; }); const P = globalThis.Promis;
    expect(P.camera.firstPerson(w)).toBe("third"); const plan = P.interior.plan({ place: "a museum", seed: 3 }), at = { x: 30, y: 0, z: 30 };
    const g = P.interior.draw({ world: w, interior: plan.interior, at }); expect(g.userData.walls.length).toBeGreaterThan(8); expect(w.scene.children).toContain(g);
    const shooter = P.fps.enable({ world: w, weapon: { name: "dart gun", mag: 6, reserve: 12, damage: 100 } }); expect(shooter.foes.length).toBe(0); expect(shooter.gun.mag).toBe(6);
    const b = w.ctl.body, f = P.enemy.spawn(shooter, { x: b.x, z: b.z + 6, y: b.y, culture: "city" }); expect(shooter.foes.length).toBe(1); f.patrol = [[f.x, f.z]];
    w.camera.position.set(b.x, b.y + 1.62, b.z); w.camera.lookAt(f.x, b.y + 1.3, f.z); w.camera.updateMatrixWorld(true);
    for (let i = 0; i < 6 && !f.dead; i++) { shooter.gun.cool = 0; shooter.fire(); } expect(f.dead).toBe(true); expect(shooter.kills).toBe(1); expect(shooter.won).toBe(false); /* no objective: the game ends its own way */ });
});

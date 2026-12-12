// @ts-nocheck
/* STAGE-D: blocks stack, the tower is a climb with a boss, rails and a floor counter, insides have stairs, shooter foes find their way, a
   shooter carries two weapons and finds ammo, an arena's surroundings are set pieces. Owner: "never templates, quality and creativity".
   These fail on the files before STAGE-D: a later block replaced the earlier one's land (src/lib/stage/stack.ts did not exist), the tower
   had no deck, boss, rail or counter, interiors had lifts only, foes walked straight lines (no pkFpsNav), one gun, no pickups, and the arena
   drew statues and crates as bare boxes with nothing round the ring. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { applyBlocks } from "@/lib/stage/index";
import { specOf, blocksFromWords } from "@/lib/stage/spec";
import { towerStage } from "@/lib/stage/tower";
import { buildInterior } from "@/lib/stage/interior";
import { buildLevel } from "@/lib/stage/level";
import { loadEngine, advance, now, holdReal, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";

const RACE = "a kart race inside a giant clock tower";
const SHOOT = "a first person shooter on mars";
const KI = "an anime ki fight on a red planet";
const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, each) => { const R = FakeRenderer.last; holdReal(true); for (let i = 0; i < n; i++) { advance(1000 / 60); R.loopFn(now()); if (each) each(i); if (i % 30 === 29) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error, i0 = console.info; console.warn = () => {}; console.error = () => {}; console.info = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; console.info = i0; } };
const composed = (words, seed = 7) => { const spec = specOf(words); return { spec, ...applyBlocks(planFor(words, seed).bp, spec, words, seed) }; };
const settled = (bp) => [...(bp.structures || []), ...(bp.props || []), ...(bp.landmarks || [])].filter((t) => /house|home|cottage|hut|inn|stall|pier|dock|quay|harbou?r|shrine|lantern|torii|barn|market/i.test(`${t.kind} ${t.family}`)).length;
const scriptOf = (bp) => bp.terrain.format.script;

describe("STAGE-D: blocks stack on the earlier block's ground", () => {
  it("the three combos are read as two blocks each, place first", () => {
    expect(blocksFromWords(RACE)).toEqual(["tower", "track"]);
    expect(blocksFromWords(SHOOT)).toEqual(["planet", "level"]);
    expect(blocksFromWords(KI)).toEqual(["planet", "arena"]);
  });
  it("a kart race inside a giant clock tower: the tower is the world, made wide, and the road runs round its ground floor inside it", () => {
    const { bp, built } = composed(RACE); const h = scriptOf(bp).hollow, pts = bp.playMode.course.points;
    expect(built.map((b) => b.stage)).toEqual(["tower", "track"]);
    expect(h.kind).toBe("tower"); expect(h.r).toBe(50); expect(bp.kit).toBe("kart"); expect(settled(bp)).toBe(0); expect(bp.water).toBe(null);
    for (const q of pts) { const r = Math.hypot(q.x, q.z); expect(r - 5.5, "the road keeps off the gear spiral in the middle").toBeGreaterThan(12); expect(r + 5.5, "and inside the lifts and vents at the wall").toBeLessThan(h.r - 7.4 - 1.2); }
    expect(Math.hypot(bp.spawn.x, bp.spawn.z)).toBeLessThan(h.r - 8); expect(bp.stage.kind).toBe("tower"); expect(bp.stage.provides).toEqual(expect.arrayContaining(["clock tower", "track", "race inside the tower"]));
  });
  it("a first person shooter on mars: the level stands on the planet's levelled ground, the planet's sky and colours stay, played in first person", () => {
    const { bp } = composed(SHOOT); const s = scriptOf(bp);
    expect(bp.mode).not.toBe("interior"); expect(bp.frame.planet).toBe(true); expect(bp.stage.ground).toBe("dunes"); expect(bp.stage.placed.interior.rooms.length).toBeGreaterThan(4);
    const flat = s.ops.filter((o) => o.op === "flat" && o.h === 0); expect(flat.length).toBe(1); for (const r of bp.stage.placed.interior.rooms) expect(Math.hypot(r.x - flat[0].x, r.z - flat[0].z) + Math.max(r.w, r.d) / 2, "every room on the level ground").toBeLessThan(flat[0].r * 0.6 + 0.01);
    expect(bp.fps.enemies.length).toBeGreaterThan(2); expect(bp.playMode.camera).toBe("first"); expect(bp.stage.provides).toEqual(expect.arrayContaining(["planet", "first person view"]));
  });
  it("an anime ki fight on a red planet: the ring is at the centre of the dunes, levelled, the fight kit on, the planet's frame kept", () => {
    const { bp } = composed(KI); expect(bp.kit).toBe("anime-arena"); expect(bp.arena.kind).toBe("plateau"); expect(bp.frame.planet).toBe(true); expect(bp.stage.kind).toBe("arena"); expect(bp.stage.backdrop).toBe("planet");
    const flat = scriptOf(bp).ops.find((o) => o.op === "flat" && o.x === 0 && o.z === 0); expect(flat.r * 0.6).toBeGreaterThan(bp.arena.r + 10); expect(scriptOf(bp).void).not.toBe(true);
  });
  it("in the engine: the shooter on mars draws its rooms solid on the planet, the hero stands on the ground, foes find their way", async () => {
    const { bp } = composed(SHOOT, 3); const { w } = await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); await flush(); return { w }; });
    expect(w.placedRooms, "the rooms are drawn on the open land").toBeTruthy(); expect((w.placedRooms.userData.walls || []).length).toBeGreaterThan(8);
    const b = w.ctl.body; let low = 1e9; await tick(240, () => { low = Math.min(low, b.y); }); expect(low).toBeGreaterThan(-0.6); expect(b.y).toBeLessThan(1.5);
    const W = w.fps; expect(W.guns.length).toBe(2); expect(W.navOf(), "a grid over the level").toBeTruthy(); expect(W.nav.blocked, "walls and cover are in it").toBeGreaterThan(40);
  }, 170000);
});

describe("STAGE-D: the tower is a climb to a boss", () => {
  it("the top floor is a deck with bridges to the galleries, clear of the last lift and vent; the boss stands on it", () => {
    const r = towerStage({ genre: "tower", stage: "tower", camera: "third", move: "walk", verbs: [], place: "a clock tower", style: null, styleNotes: [], feel: [], never: [], kit: null, by: "rules", sources: [] }, TOWER, 7), h = r.parts.script.hollow, top = r.parts.stage.top;
    expect(h.deck.y).toBe(top); expect(h.deck.r).toBe(h.r - 10); const dbr = h.bridges.filter((q) => q.y === top); expect(dbr.length).toBe(3);
    for (const v of h.vents) expect(Math.hypot(v.x, v.z), "a vent comes up through the gap round the deck").toBeGreaterThan(h.deck.r + 0.5);
    expect(r.parts.foes[0]).toMatchObject({ kind: "boss", floor: top, fixed: true }); expect(r.parts.foes[0].name).toMatch(/pirate/i);
  });
  it("in the engine: a floor counter, a rail that keeps a walking hero on the gallery, the deck solid at the top, the boss on the top floor", async () => {
    const words = TOWER, spec = specOf(words); const { bp } = applyBlocks(planFor(words, 7).bp, spec, words, 7);
    expect((bp.life.foes || []).some((f) => f.kind === "boss" && f.floor === bp.stage.top)).toBe(true);
    const { w } = await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); await flush(); return { w }; });
    const H = w.towerHud; expect(H).toBeTruthy(); expect(H.el.textContent).toMatch(/Ground floor/); const b = w.ctl.body, h = scriptOf(bp).hollow;
    /* on floor 2, near the gallery's inner edge, walking toward the shaft where nothing leads on */
    const lv = 16, edge = h.r - 5; let a = 0; for (; a < 6.28; a += 0.05) { const x = Math.cos(a) * (edge + 1.3), z = Math.sin(a) * (edge + 1.3), bridge = h.bridges.some((q) => Math.abs(q.y - lv) < 0.6 && Math.hypot((q.a[0] + q.b[0]) / 2 - x, (q.a[1] + q.b[1]) / 2 - z) < 14), gear = h.gears.some((q) => Math.abs(q.y - lv) < 0.6 && Math.hypot(q.x - x, q.z - z) < q.r + 4); if (!bridge && !gear && h.vents.every((q) => Math.hypot(q.x - x, q.z - z) > 6)) break; }
    w.ctl.place(Math.cos(a) * (edge + 1.3), lv + 0.3, Math.sin(a) * (edge + 1.3)); await tick(20); expect(H.el.textContent).toMatch(/Floor 2 of/);
    for (let i = 0; i < 60; i++) { b.x -= Math.cos(a) * 0.08; b.z -= Math.sin(a) * 0.08; await tick(1); } expect(b.y, "the rail kept him on floor 2").toBeGreaterThan(lv - 0.6);
    w.ctl.place(0, bp.stage.top + 0.4, 0); let low = 1e9; await tick(60, () => { low = Math.min(low, b.y); }); expect(low, "the deck holds at the top").toBeGreaterThan(bp.stage.top - 0.6); expect(H.el.textContent).toMatch(/Top floor/);
  }, 170000);
  it("a foe with a floor of its own stands on it (the boss is not dropped to the ground)", () => {
    const src = readFileSync("engine/src/997-foes.js", "utf8"); expect(src).toMatch(/a\.floor != null \? \+a\.floor : gnd\(/); expect((src.match(/f\.floor != null \? f\.floor : gnd\(f\.x, f\.z\)/g) || []).length).toBeGreaterThanOrEqual(6);
    expect(readFileSync("engine/src/99999b-world-life.js", "utf8")).toMatch(/if \(d\.fixed\) return \[/);
  });
});

describe("STAGE-D: stairs and ridden lifts inside", () => {
  it("a hospital has stairs in its hall, clear of every door on its side and of the start", () => {
    for (const seed of [1, 5, 9, 33]) { const r = buildInterior({ place: "a haunted hospital" }, "a haunted hospital", seed), I = r.parts.interior; expect(I.stairs.length).toBe(1); const t = I.stairs[0];
      const room = I.rooms.find((q) => (q.deck || 0) === 0 && Math.abs(q.x - (t.x0 + t.x1) / 2) < q.w / 2 && Math.abs(q.z - t.z) < q.d / 2); expect(room.name).toBe("stairwell");
      expect(t.x0).toBeGreaterThan(room.x - room.w / 2); expect(t.x1).toBeLessThan(room.x + room.w / 2); /* the flight runs along the far wall: the room's door is on the hall wall, away from it */
      for (const d of I.doors.filter((d) => (d.deck || 0) === 0 && d.along === "x" && Math.abs(d.x - room.x) < room.w / 2)) expect(Math.abs(d.z - t.z)).toBeGreaterThan(t.w / 2 + 1);
      expect(I.rooms.some((q) => q.deck === 1 && q.name === "stairwell upstairs")).toBe(true); expect(r.provides).toContain("stairs"); }
  });
  it("in the engine the controller walks up the stairs to the upper floor", async () => {
    const { w, I } = await quiet(async () => { const E = await loadEngine(), base = planFor("a haunted hospital").bp, r = buildInterior({ place: "a haunted hospital" }, "a haunted hospital", 5), bp = { ...base, mode: "interior", interior: r.parts.interior, structures: [], props: [], landmarks: [], paths: [], water: null, spawn: { ...base.spawn, ...r.spawn } };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return { w, I: r.parts.interior }; });
    const t = I.stairs[0], b = w.ctl.body, gap = I.height + 0.4; w.ctl.place(t.x0 - 1.2, 0.3, t.z); await tick(20);
    const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, key: code, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} });
    let top = -1; key("KeyW"); await tick(360, () => { w.ctl.yaw = Math.PI / 2; b.z += (t.z - b.z) * 0.2; top = Math.max(top, b.y); if (b.x > t.x1 + 1) w.ctl.yaw = Math.PI / 2; }); key("KeyW", false);
    if (top < gap - 0.4) { /* the controller's own heading may differ: walk by turning to the stair's end each frame */ let best = -1; for (const yaw of [-Math.PI / 2, 0, Math.PI]) { w.ctl.place(t.x0 - 1.2, 0.3, t.z); await tick(10); key("KeyW"); await tick(300, () => { w.ctl.yaw = yaw; b.z += (t.z - b.z) * 0.2; best = Math.max(best, b.y); }); key("KeyW", false); top = Math.max(top, best); if (top > gap - 0.4) break; } }
    expect(top, "the hero reaches the upper floor on foot").toBeGreaterThan(gap - 0.4);
  }, 170000);
});

describe("STAGE-D: shooter foes find their way, two weapons, ammo", () => {
  it("the grid's path goes round a wall through its door, never through it, and never cuts a corner", () => {
    const src = readFileSync("engine/src/99989f-fps.js", "utf8"), M = new Function(`${src}; return { pkFpsNav, pkFpsBounds };`)();
    const wall = (x, z) => Math.abs(x) < 0.3 && !(z > 3 && z < 5); /* a wall along x = 0 with a door from z 3 to 5 */
    const N = M.pkFpsNav(wall, { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, 0.5), p = N.path(-6, -6, 6, -6); expect(p).toBeTruthy();
    let px = -6, pz = -6; for (const [x, z] of p) { const n = Math.ceil(Math.hypot(x - px, z - pz) / 0.2); for (let i = 1; i <= n; i++) { const qx = px + ((x - px) * i) / n, qz = pz + ((z - pz) * i) / n; expect(wall(qx, qz), `the way crosses the wall at ${qx.toFixed(1)}, ${qz.toFixed(1)}`).toBe(false); } px = x; pz = z; }
    expect(p.some(([x, z]) => z > 2.5 && z < 5.5), "through the door").toBe(true); expect(p[p.length - 1]).toEqual([6, -6]);
  });
  it("a level carries a sidearm, ammo in the rooms and its rooms for the grid", () => {
    const r = buildLevel({ place: "an abandoned warehouse" }, "a first person shooter in an abandoned warehouse", 4), F = r.parts.fps; expect(F.weapons[0].name).toBe("shotgun"); expect(F.pickups.length).toBeGreaterThan(3); expect(F.nav.rooms.length).toBe(r.parts.interior.rooms.length);
  });
  it("in the engine: 2 swaps, walking over ammo fills both reserves, foes path round furniture to their patrol points", async () => {
    const words = "a first person shooter in an abandoned warehouse", spec = specOf(words); const { bp } = applyBlocks(planFor(words, 4).bp, spec, words, 4);
    const { w } = await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); await flush(); return { w }; });
    const W = w.fps; expect(W.guns.length).toBe(2); expect(W.gun.name).toBe(bp.fps.weapon.name); const key = (code) => globalThis.dispatchEvent({ type: "keydown", code, key: code, target: globalThis.document.body, preventDefault() {} });
    key("Digit2"); expect(W.gun.name).toBe("shotgun"); key("KeyQ"); expect(W.slot).toBe(0);
    const p = W.pickups[0], r0 = W.guns.map((g) => g.reserve); w.ctl.place(p.x, 0.3, p.z); await tick(8); expect(W.picked).toBe(1); W.guns.forEach((g, i) => expect(g.reserve).toBeGreaterThan(r0[i])); expect(p.mesh.visible).toBe(false);
    w.ctl.place(bp.spawn.x, 0.3, bp.spawn.z); await tick(240); const moved = W.foes.filter((f) => (f.paths || 0) > 0); expect(moved.length, "foes walk by the grid").toBeGreaterThan(0);
    for (const f of W.foes) { const q = w.phys.pushOut(f.x, f.z, 0.3, 0.2, 1.5); expect(Math.hypot(q.x - f.x, q.z - f.z), `foe ${f.id} stands clear of furniture and walls`).toBeLessThan(0.35); }
  }, 170000);
});

describe("STAGE-D: an arena's surroundings are set pieces in style", () => {
  it("temple, city and wasteland rings get their own pieces; statues and crates are never bare boxes", async () => {
    const res = {}; for (const [kind, words] of [["temple", "an anime duel in a ruined temple court"], ["city", "an anime fight on a city rooftop at night"], ["plateau", "an anime duel in a wasteland of mesas"]]) {
      const spec = specOf(words); const { bp } = applyBlocks(planFor(words, 9).bp, spec, words, 9); expect(bp.arena.kind).toBe(kind);
      const { w } = await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(6); return { w }; });
      const S = w.arenaFight.setPieces; expect(S, kind).toBeTruthy(); expect(S.count).toBeGreaterThan(10); res[kind] = Object.keys(S.kinds);
      for (const p of bp.arena.props.filter((q) => q.kind === "statue" || q.kind === "crate")) expect(w.arenaFight.meshes.props.get(p.id).children.length, `${p.kind} has parts`).toBeGreaterThan(1); }
    expect(res.temple).toEqual(expect.arrayContaining(["column", "brazier", "gate lintel"])); expect(res.city).toEqual(expect.arrayContaining(["water tower", "billboard", "vent unit"])); expect(res.plateau).toEqual(expect.arrayContaining(["rock spire", "fallen lintel"]));
  }, 170000);
});

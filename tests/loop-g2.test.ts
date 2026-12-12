// @ts-nocheck
/* Loop round 2, front G: one first game per world, rule things as art, a question that stops the world, a game kept over a reload. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { shapeFor } from "@/lib/creation/shapes";
import { withFirstShape } from "@/lib/creation/director";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";

const plan = (prompt, env = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const VALLEY = { terrain: "valley", water: "lake" };
const withPlay = (bp, words) => { bp.play = playForBlueprint(playByRules(words), "tripo"); return bp; };

describe("one first game per world", () => {
  it("the written game replaces gather-and-beat in the plan: the first play is marked, and its goal is the game's own", () => {
    const words = "repair the broken machine in the valley", bp = withFirstShape(withPlay(plan(words, VALLEY), words), words);
    expect(bp.play.shaped).toBe(true); expect(bp.play.goal).toMatch(/spare parts/i); expect(bp.life.rules.script.genre).toBe("repair"); });
  it("in the world nothing else is gathered or beaten; a scripted player wins the game, the way on opens at the game's own door, and walking through finishes the place", async () => { const E = await loadEngine(), done = quiet();
    try { const words = "repair the broken machine in the valley", bp = withFirstShape(withPlay(plan(words, VALLEY), words), words), w = await E.kit.blueprintWorld(bp, {}); await tick(30); const H = (x, z) => w.land.heightAt(x, z), go = async (x, z, n = 3) => { w.ctl.place(x, H(x, z) + 0.6, z, 0); await tick(n); };
      const p = w.play, g = w.life.game; expect(p.shaped).toBe(true); expect(p.state()).toMatchObject({ of: 0, foes: 0, open: false, finished: false }); expect(p.targets().length).toBe(0); expect(g).toBeTruthy();
      await tick(40); expect(p.state().open, "no way on before the game is won").toBe(false);
      for (const e of g.entities().filter((q) => q.kind === "pickup").slice()) await go(e.x, e.z); const z = g.core.zones.get("machine"); await go(z.x, z.z, 6);
      expect(g.over).toBe("won"); await tick(4); expect(p.state().open).toBe(true); const door = g.entities().find((e) => e.id === "wayon"); expect(door.open).toBe(true);
      await go(door.x, door.z, 6); expect(p.state().finished).toBe(true);
    } finally { done(); } }, 120000);
});

describe("what rules own is drawn as things of the place", () => {
  it("a door stands in a frame with wall on both sides and swings open; a beacon lights; a cage drops its bars; a flag moves; every thing glows or moves", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", VALLEY), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20);
      const script = { title: "art", state: {}, zones: [{ id: "pad", x: s0.x + 14, z: s0.z, r: 3 }], things: [{ id: "gate", kind: "door", tag: "gate", x: s0.x + 8, z: s0.z + 8, name: "Gate" }, { id: "beacon1", kind: "switch", tag: "beacon", x: s0.x - 8, z: s0.z + 6, name: "Beacon" }, { id: "cage1", kind: "switch", tag: "cage", x: s0.x - 6, z: s0.z - 8, name: "Cage" }, { id: "lever1", kind: "switch", tag: "lever", x: s0.x + 6, z: s0.z - 8, name: "Lever" }, { id: "f1", kind: "flag", tag: "flag", x: s0.x + 10, z: s0.z - 4, name: "Flag" }, { id: "b1", kind: "base", at: "pad", name: "Pad" }, { id: "p1", kind: "pickup", tag: "part", x: s0.x + 30, z: s0.z + 30, name: "Spare part" }, { id: "m1", kind: "marker", tag: "m", x: s0.x - 12, z: s0.z - 12, name: "Mark" }],
        rules: [{ on: { t: "interact", tag: "beacon" }, do: [{ a: "open", tag: "beacon" }, { a: "open", tag: "gate" }, { a: "open", tag: "cage" }] }] };
      await w.applyLife({ rules: { script } }); await tick(4); const g = w.life.game, ent = (id) => g.entities().find((e) => e.id === id), meshes = (o) => { let n = 0; o.traverse((q) => { if (q.isMesh) n++; }); return n; };
      const door = ent("gate").g; expect(meshes(door), "frame, wall, lintel, two leaves").toBeGreaterThanOrEqual(12); expect(door.userData.leaves.length).toBe(2); expect(door.userData.slab.material.visible).toBe(false); let wide = 0; door.traverse((q) => { if (q.isMesh) wide = Math.max(wide, Math.abs(q.position.x)); }); expect(wide, "wall beyond the posts").toBeGreaterThan(2.5);
      expect(Math.abs(door.userData.leaves[0].rotation.y)).toBeLessThan(0.01);
      for (const id of ["gate", "beacon1", "cage1", "lever1", "f1", "b1", "p1", "m1"]) { const o = ent(id).g; expect(meshes(o), id).toBeGreaterThanOrEqual(2); expect(typeof o.userData.tick, `${id} moves`).toBe("function"); }
      const cloth = ent("f1").g.children.find((c) => c.geometry && c.geometry.type === "PlaneGeometry"), z0 = cloth.geometry.attributes.position.getZ(8); await tick(7); expect(cloth.geometry.attributes.position.getZ(8)).not.toBe(z0);
      const flame = ent("beacon1").g.children.find((c) => c.geometry && c.geometry.type === "ConeGeometry"); expect(flame.visible).toBe(false);
      w.ctl.place(ent("beacon1").x + 0.8, w.land.heightAt(ent("beacon1").x, ent("beacon1").z) + 0.6, ent("beacon1").z, 0); await tick(2); g.interact(); await tick(4);
      const mid = Math.abs(door.userData.leaves[0].rotation.y); expect(mid, "the door is swinging, not gone at once").toBeGreaterThan(0.05); expect(mid).toBeLessThan(1.8); await tick(30);
      expect(Math.abs(door.userData.leaves[0].rotation.y)).toBeGreaterThan(1.7); expect(flame.visible).toBe(true); expect(ent("cage1").g.userData.k()).toBe(1);
    } finally { done(); } }, 120000);
});

describe("a question stops the world, and a reload keeps the game", () => {
  it("while a question stands, the clock of the rules does not run; it runs again when answered", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", VALLEY), w = await E.kit.blueprintWorld(bp, {}); await tick(20);
      await w.applyLife({ rules: { script: { title: "q", state: { n: 0, a: 0 }, rules: [{ on: { t: "start" }, do: [{ a: "ask", name: "q", text: "Which way?", opt1: "Left", opt2: "Right" }] }, { on: { t: "every", s: 0.5 }, do: [{ a: "add", name: "n", v: 1 }] }, { on: { t: "event", name: "q:2" }, do: [{ a: "set", name: "a", v: 2 }] }] } } }); await tick(2);
      const g = w.life.game; expect(g.asking.text).toBe("Which way?"); await tick(60); expect(g.state.n, "three seconds passed, none counted").toBe(0); g.choose(1); await tick(30); expect(g.state.a).toBe(2); expect(g.state.n).toBeGreaterThanOrEqual(2);
    } finally { done(); } }, 120000);
  it("a game half played is there again after the page is loaded anew, and a game won starts fresh", async () => { const E = await loadEngine(), done = quiet();
    try { const words = "repair the broken machine in the valley", mk = () => { const b = withFirstShape(withPlay(plan(words, VALLEY), words), words); b.name = "Reload Valley " + words.length; return b; };
      let w = await E.kit.blueprintWorld(mk(), {}); await tick(30); let g = w.life.game; const H = (x, z) => w.land.heightAt(x, z);
      const parts = g.entities().filter((q) => q.kind === "pickup").slice(0, 2); for (const e of parts) { w.ctl.place(e.x, H(e.x, e.z) + 0.6, e.z, 0); await tick(3); } expect(g.state.parts).toBe(2); await tick(60);
      w = await E.kit.blueprintWorld(mk(), {}); await tick(30); g = w.life.game; expect(g.state.parts, "kept on this device").toBe(2); expect(g.entities().filter((q) => q.kind === "pickup").length).toBe(3);
      for (const e of g.entities().filter((q) => q.kind === "pickup").slice()) { w.ctl.place(e.x, w.land.heightAt(e.x, e.z) + 0.6, e.z, 0); await tick(3); } const z = g.core.zones.get("machine"); w.ctl.place(z.x, w.land.heightAt(z.x, z.z) + 0.6, z.z, 0); await tick(60); expect(g.over).toBe("won");
      w = await E.kit.blueprintWorld(mk(), {}); await tick(30); expect(w.life.game.state.parts).toBe(0);
    } finally { done(); } }, 120000);
});

describe("how a fight feels", () => {
  it("a roll carries the hero away untouched for its time and no longer, and cannot be chained; a guard holds the front, a late one is a block, an early one a parry", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", VALLEY), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const at = { x: s0.x + 30, z: s0.z + 30 };
      await w.applyLife({ foes: [{ id: "g", name: "Ghouls", kind: "melee", count: 1, ...at }] }); await tick(10); const feel = w.life.feel, T = feel.times, b = w.ctl.body; expect(feel).toBeTruthy();
      const x0 = b.x, z0 = b.z; expect(feel.roll()).toBe(true); expect(feel.roll(), "not twice at once").toBe(false); expect(feel.absorb({ x: b.x + 1, z: b.z }), "untouchable").toBe(true);
      await tick(Math.round((T.safe * 1000) / 50) + 1); expect(feel.rolling).toBe(false); expect(feel.absorb({ x: b.x + 1, z: b.z }), "the moment is over").toBe(false); expect(Math.hypot(b.x - x0, b.z - z0), "a roll covers ground").toBeGreaterThan(2);
      expect(feel.roll(), "not again at once").toBe(false); await tick(Math.round(((T.again - T.safe) * 1000) / 50) + 2); expect(feel.roll()).toBe(true); await tick(20);
      const yaw = feel.facing(), front = { x: b.x + Math.sin(yaw) * 2, z: b.z + Math.cos(yaw) * 2, hurt() { this.hit = (this.hit || 0) + 1; }, stun: 0, alive: true }, back = { x: b.x - Math.sin(yaw) * 2, z: b.z - Math.cos(yaw) * 2 };
      feel.block(true); expect(feel.absorb(back), "a guard covers the front only").toBe(false); expect(feel.absorb(front)).toBe(true); expect(front.hit, "raised just in time: the striker is thrown off").toBe(1); expect(front.stun).toBeGreaterThan(0.5); expect(feel.stats().parries).toBe(1);
      await tick(Math.round((T.parry * 1000) / 50) + 8); /* the parry itself holds the world for a breath */ { const y2 = feel.facing(); front.x = b.x + Math.sin(y2) * 2; front.z = b.z + Math.cos(y2) * 2; } expect(feel.absorb(front)).toBe(true); expect(front.hit, "held longer it only blocks").toBe(1); feel.block(false); expect(feel.absorb(front)).toBe(false);
    } finally { done(); } }, 120000);
  it("a boss fights in three parts: marked ground at two thirds, faster at one third, and once only a last ring that hurts those who stand in it and not those who roll", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = withPlay(plan("a quiet village in a green valley", VALLEY), "a quiet village"), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const at = { x: s0.x + 12, z: s0.z + 12 };
      await w.applyLife({ foes: [{ id: "b", name: "Ember Dragon", kind: "boss", count: 1, ...at }] }); await tick(10); const feel = w.life.feel, T = feel.times, boss = w.life.foes.find((f) => f.isBoss); expect(boss).toBeTruthy(); const b = w.ctl.body, H = (x, z) => w.land.heightAt(x, z);
      w.ctl.place(boss.x + 6, H(boss.x + 6, boss.z) + 0.6, boss.z, 0); await tick(2); expect(feel.phaseOf(boss)).toBe(1); boss.hp = boss.max * 0.62; boss.hurt(1); await tick(2); expect(feel.phaseOf(boss)).toBe(2); await tick(12); expect(feel.marks, "ground is marked before it bursts").toBeGreaterThan(0);
      boss.hp = boss.max * 0.3; boss.hurt(1); await tick(2); expect(feel.phaseOf(boss)).toBe(3); expect(feel.lastUsed(boss)).toBe(false);
      boss.hp = boss.max * 0.1; boss.hurt(1); await tick(1); const bx = boss.x, bz = boss.z; expect(feel.lastUsed(boss)).toBe(true);
      const ax = s0.x - (bx - s0.x) * 0.8, az = s0.z - (bz - s0.z) * 0.8; w.ctl.place(ax, H(ax, az) + 0.6, az, 0); await tick(Math.round((T.last * 1000) / 50) - 5); const before = w.play.health.hearts; /* far from the boss: nothing new is marked on the hero, and what was marked has burst where it lay */
      w.ctl.place(bx + 2, H(bx + 2, bz) + 0.6, bz, 0); await tick(9); expect(w.play.health.hearts, "the last ring lands on one who stands in it when it has filled").toBeLessThan(before);
      boss.hurt(1); await tick(2); const m0 = feel.stats(); boss.hp = boss.max * 0.05; boss.hurt(1); await tick(1); expect(feel.lastUsed(boss)).toBe(true); expect(feel.stats()).toEqual(m0);
    } finally { done(); } }, 120000);
  it("out of hearts the hero is down for a moment, then stands at the start with all hearts and cannot be hit at once", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = withPlay(plan("a quiet village in a green valley", VALLEY), "a quiet village"), w = await E.kit.blueprintWorld(bp, {}); await tick(20); const h = w.play.health, max = h.max; let downs = 0; h.onDown(() => downs++);
      for (let i = 0; i < max; i++) { h.hurt(1); await tick(i < max - 1 ? 26 : 2); } expect(w.play.down).toBe(true); expect(h.hearts).toBe(0); expect(h.hurt(1), "nothing more lands on one who is down").toBe(false);
      await tick(26); expect(w.play.down).toBe(false); expect(h.hearts).toBe(max); expect(downs).toBe(1); expect(h.hurt(1), "a moment of safety on waking").toBe(false); await tick(45); expect(h.hurt(1)).toBe(true);
    } finally { done(); } }, 120000);
});

import { libraryRules } from "@/lib/creation/rule-library";
import { validateRules, reachable as canHappen, ACTIONS as ALL_ACTIONS } from "@/lib/creation/rules";
const RSRC = fs.readFileSync("engine/src/99999g-rules.js", "utf8"), RE = new Function("THREE", `${RSRC}; return { pkRulesCore, pkrRoute };`)({});

describe("things the player sets down, sides, and ways round", () => {
  it("the language knows place and team; a placed-thing event is only reachable when a rule lets the player place it; base{team} is not taken for a missing zone", () => {
    expect(ALL_ACTIONS).toContain("place"); expect(ALL_ACTIONS).toContain("team");
    const v = validateRules({ state: {}, zones: [{ id: "base1", x: 5, z: 0, r: 3 }, { id: "base2", x: -5, z: 0, r: 3 }], templates: [{ id: "tower", kind: "tower" }, { id: "spike", kind: "trap" }], rules: [{ on: { t: "start" }, do: [{ a: "team", of: 2 }, { a: "teleport", to: "base{team}" }] }, { on: { t: "event", name: "placed:tower" }, do: [{ a: "win" }] }, { on: { t: "event", name: "placed:spike" }, do: [{ a: "say", text: "never" }] }, { on: { t: "interact", tag: "tower" }, do: [{ a: "place", template: "tower" }] }, { on: { t: "state", name: "team", op: "==", v: 2 }, do: [{ a: "say", text: "blue" }] }] }, { spawn: { x: 0, z: 0 }, size: 300 }).script;
    expect(v.zones.map((z) => z.id).sort()).toEqual(["base1", "base2"]); expect(v.templates.map((t) => t.kind)).toEqual(["tower", "trap"]); expect(v.rules.some((r) => r.on.name === "placed:spike"), "nothing places a spike").toBe(false); expect(v.rules.some((r) => r.on.name === "placed:tower")).toBe(true); expect(v.rules.some((r) => r.on.t === "state" && r.on.name === "team")).toBe(true); expect(v.state.team).toBe(0); });
  it("a team is the same for one player every time, differs between players, and base{team} sends each to their own base", () => {
    const run = (team) => { const pos = { x: 0, z: 0 }, host = { hero: () => pos, team: () => team, teleport: (x, z) => { pos.x = x; pos.z = z; } }, core = RE.pkRulesCore({ state: {}, zones: [{ id: "base1", x: 50, z: 0, r: 3 }, { id: "base2", x: -50, z: 0, r: 3 }], rules: [{ on: { t: "start" }, do: [{ a: "team", of: 2 }, { a: "teleport", to: "base{team}" }] }] }, host); core.start(); return [core.state.team, pos.x]; };
    expect(run(1)).toEqual([1, 50]); expect(run(2)).toEqual([2, -50]); expect(run(7), "never beyond the sides there are").toEqual([2, -50]); });
  it("a way is found round a wall, is null where the line is free, and gives up inside its budget when there is none", () => {
    const wall = (x, z) => Math.abs(x - 10) < 1.5 && Math.abs(z) < 12, way = RE.pkrRoute(wall, 0, 0, 20, 0); expect(way, "round the wall").toBeTruthy(); for (const [x, z] of way.slice(0, -1)) expect(wall(x, z)).toBe(false); expect(way[way.length - 1]).toEqual([20, 0]); expect(Math.max(...way.map((p) => Math.abs(p[1])))).toBeGreaterThan(11);
    expect(RE.pkrRoute(() => false, 0, 0, 20, 0)).toBeNull(); const t0 = Date.now(); expect(RE.pkrRoute((x) => Math.abs(x - 10) < 1.5, 0, 0, 20, 0), "a wall with no end").toBeNull(); expect(Date.now() - t0).toBeLessThan(400);
    const pos = { x: 0, z: 0 }, core = RE.pkRulesCore({ state: {}, zones: [{ id: "far", x: 20, z: 0, r: 2 }], things: [{ id: "cart", kind: "marker", tag: "cart", x: 0, z: 0 }], rules: [{ on: { t: "start" }, do: [{ a: "move", tag: "cart", to: "far", speed: 6 }] }] }, { hero: () => pos, route: (a, b, c, d) => RE.pkrRoute(wall, a, b, c, d) }); core.start(); const cart = core.entities().find((e) => e.id === "cart"); let touched = false; for (let i = 0; i < 200; i++) { core.update(0.1); if (wall(cart.x, cart.z)) touched = true; } expect(touched, "the cart never goes through the wall").toBe(false); expect(Math.hypot(cart.x - 20, cart.z)).toBeLessThan(1); });
  it("what a fallen foe leaves behind has no home: a rule that sends it back does nothing and does not throw", () => {
    const core = RE.pkRulesCore({ state: {}, zones: [], rules: [{ on: { t: "defeat" }, do: [{ a: "return", tag: "$it" }, { a: "add", name: "n", v: 1 }] }] }, { hero: () => ({ x: 0, z: 0 }) }); core.start(); expect(() => core.emit("defeat", { tags: ["foe"] })).not.toThrow(); expect(core.state.n).toBe(1); });
  it("in a real world: the plans show a pale tower before it stands, it can be put away, two towers stand as art, the wave comes and the towers fell it", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", VALLEY), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const script = libraryRules("let me build towers at the gate", { spawn: { x: s0.x, z: s0.z }, size: bp.size }); expect(script.genre).toBe("build-and-defend");
      await w.applyLife({ rules: { script } }); await tick(6); const g = w.life.game, H = (x, z) => w.land.heightAt(x, z), plans = g.entities().find((e) => e.id === "plans"); w.ctl.place(plans.x + 0.8, H(plans.x, plans.z) + 0.6, plans.z, 0); await tick(3);
      g.interact(); await tick(3); expect(g.placing, "a pale tower is shown first").toMatchObject({ template: "tower" }); expect(g.state.built).toBe(0); expect(g.cancelPlace()).toBe(true); expect(g.placing).toBeNull(); expect(g.entities().filter((e) => e.kind === "tower").length).toBe(0);
      const gate = g.core.zones.get("gate"); for (let i = 0; i < 2; i++) { g.interact(); await tick(2); expect(g.placing).toBeTruthy(); expect(g.confirmPlace(gate.x + (i ? 5 : -5), gate.z + 7)).toBe(true); await tick(2); } expect(g.state.built).toBe(2); const towers = g.entities().filter((e) => e.kind === "tower"); expect(towers.length).toBe(2); let n = 0; towers[0].g.traverse((q) => { if (q.isMesh) n++; }); expect(n, "a tower is built of parts, not a block").toBeGreaterThanOrEqual(8);
      g.interact(); await tick(2); expect(g.placing, "no third tower").toBeNull();
      await tick(30); expect(w.life.foes.filter((f) => f.rule).length, "the wave came").toBeGreaterThan(0); w.ctl.place(s0.x - 60, H(s0.x - 60, s0.z - 60) + 0.6, s0.z - 60, 0); for (let i = 0; i < 40 && !g.over; i++) await tick(10); expect(towers[0].shots + towers[1].shots, "the towers struck").toBeGreaterThan(0); expect(g.over, "the towers alone hold the gate").toBe("won");
    } finally { done(); } }, 120000);
});

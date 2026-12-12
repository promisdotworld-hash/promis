// @ts-nocheck
/* STAGE-C: the arena, planet and tower stages, and the toolbox blocks (Promis.tower, Promis.planet, Promis.flight, Promis.blast, Promis.aura).
   Live, the owner's "steampunk city built inside a giant clock tower" became the open island with a village, and the obby course hung 260 m
   away in the sky; he fell through the land. These tests fail on the old files: there was no tower hollow (the schema took only "tree" and the
   engine drew a tree), the arena stood 260 m off the land, there were no arena/planet/tower stages and no Promis blocks. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, holdReal, FakeRenderer } from "./harness/engine-env.mjs";
import { applyStage } from "@/lib/stage/index";
import { towerStage, towerPlan } from "@/lib/stage/tower";
import { arenaStage } from "@/lib/stage/arena";
import { planetStage } from "@/lib/stage/planet";
import { WorldScript } from "@/lib/visual/worldscript";

const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const ARENA_W = "an anime fighting game where two martial artists with energy blasts duel in a ruined arena on a floating rock above the clouds";
const PLANET_W = "explore a red alien planet with dunes and craters in low gravity";
const spec = (stage, place, extra = {}) => ({ genre: stage, stage, camera: "third", move: "walk", verbs: [], place, style: null, styleNotes: [], feel: [], never: [], kit: null, by: "rules", sources: [], ...extra });
const quiet = () => { const w = console.warn, e = console.error, i = console.info; console.warn = () => {}; console.error = () => {}; console.info = () => {}; return () => { console.warn = w; console.error = e; console.info = i; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, each) => { const R = FakeRenderer.last; holdReal(true); for (let i = 0; i < n; i++) { advance(1000 / 60); R.loopFn(now()); if (each) each(i); if (i % 30 === 29) await flush(); } };
const staged = (words, sp, seed = 7) => applyStage(planFor(words, seed).bp, sp, words, seed).bp;
const settled = (bp) => [...(bp.structures || []), ...(bp.props || []), ...(bp.landmarks || [])].filter((t) => /house|home|cottage|hut|inn|stall|pier|dock|quay|harbou?r|shrine|lantern|torii|barn|market/i.test(`${t.kind} ${t.family}`)).length;

describe("STAGE-C: the tower stage", () => {
  it("the owner's clock tower is a brass tower with floors, a clock, a gear spiral, bridges and vents: no island, sea or village", () => {
    const r = towerStage(spec("tower", "a steampunk city inside a giant clock tower"), TOWER, 7), h = r.parts.script.hollow;
    expect(h.kind).toBe("tower"); expect(h.mat).toBe("brass"); expect(h.clock).toBe(true); expect(h.levels).toBeGreaterThanOrEqual(5);
    expect(h.gears.length).toBeGreaterThanOrEqual(12); expect(h.gears.some((g) => g.spin)).toBe(true); expect(h.bridges.length).toBeGreaterThanOrEqual(3); expect(h.vents.length).toBeGreaterThanOrEqual(4);
    expect(r.parts.script.masses).toEqual([]); expect(r.parts.script.settle).toEqual([]); expect(r.parts.water).toBe(null); expect(r.parts.frame.kind).toBe("interior");
    expect(r.parts.stage.goal.boss).toBe(true); expect(r.provides).toEqual(expect.arrayContaining(["clock tower", "gear platforms", "steam vents", "brass bridges"]));
    expect(WorldScript.safeParse({ v: 1, size: 160, ...r.parts.script }).success, "the script schema takes a tower hollow").toBe(true);
    const bp = staged(TOWER, spec("tower", "a clock tower")); expect(bp.terrain.format.script.hollow.kind).toBe("tower"); expect(settled(bp)).toBe(0); expect(bp.water).toBe(null); expect(bp.stage.kind).toBe("tower");
  });
  it("every step of the gear spiral is a jump (2 m up, overlapping or touching), every vent stands clear of the gallery above it", () => {
    for (const seed of [1, 7, 99, 1234]) { const T = towerPlan(TOWER, seed), sp = T.gears.filter((g) => g.r > 2.5).sort((a, b) => a.y - b.y);
      for (let i = 1; i < sp.length; i++) { expect(sp[i].y - sp[i - 1].y).toBe(2); expect(Math.hypot(sp[i].x - sp[i - 1].x, sp[i].z - sp[i - 1].z) - sp[i].r - sp[i - 1].r).toBeLessThan(0.6); }
      for (const v of T.vents) expect(Math.hypot(v.x, v.z) + 0.6, "the hero rises past the gallery's inner edge").toBeLessThan(T.R - 5); }
  });
  it("in the engine the hero stands on the floor for 15 s (never falls through), a vent throws him up past the next floor, a turning gear carries him, the wall holds", async () => {
    const done = quiet(); try { const E = await loadEngine(), bp = staged(TOWER, spec("tower", "a clock tower")), w = await E.kit.blueprintWorld(bp, {}); await tick(10); await flush();
      const b = w.ctl.body, T = w.scene ? null : null; let low = 1e9; await tick(900, () => { low = Math.min(low, b.y); });
      expect(low, "never below the floor").toBeGreaterThan(-0.6); expect(b.onGround).toBe(true); expect(Math.hypot(b.x, b.z)).toBeLessThan(26);
      const lifts = w.lifts || (globalThis.__bp && globalThis.__bp.lifts) || []; const vent = lifts.find((l) => l.vent), gear = lifts.find((l) => l.spin); expect(!!vent && !!gear).toBe(true);
      w.ctl.place(vent.x, vent.y0 + 0.4, vent.z); let top = -1e9; await tick(150, () => { top = Math.max(top, b.y); }); expect(top, "the vent throws the hero up past the floor above").toBeGreaterThan(vent.y1 + 0.5); expect(vent.puffs).toBeGreaterThan(0);
      w.ctl.place(gear.x + gear.r * 0.6, gear.y0 + 0.3, gear.z); await tick(30); const a0 = Math.atan2(b.z - gear.z, b.x - gear.x); await tick(60); const a1 = Math.atan2(b.z - gear.z, b.x - gear.x); expect(Math.abs(a1 - a0), "the gear carries its rider round").toBeGreaterThan(0.2);
      w.ctl.place(0, 0.3, 0); await tick(20); const ph = w.phys || w.physics; if (ph && ph.solidsAt) expect(ph.solidsAt(bp.terrain.format.script.hollow.r + 1, 0, 0.5).length, "the wall is solid").toBeGreaterThan(0);
    } finally { done(); }
  }, 170000);
});

describe("STAGE-C: the arena stage", () => {
  it("the fight is the world: a sky ring over the void with no village, the anime fighter flies when jump is held in the air", async () => {
    const r = arenaStage(spec("arena", "a ruined arena on a floating rock above the clouds"), ARENA_W, 7); expect(r.parts.kit).toBe("anime-arena"); expect(r.parts.arena.kind).toBe("sky"); expect(r.parts.script.void).toBe(true); expect(r.parts.frame.kind).toBe("void");
    const bp = staged(ARENA_W, spec("arena", "a floating rock")); expect(settled(bp)).toBe(0); expect(bp.kit).toBe("anime-arena"); expect(bp.stage.kind).toBe("arena");
    const moon = arenaStage(spec("arena", "on the moon"), "a duel on the moon", 3); expect(moon.parts.frame.planet).toBe(true); expect(moon.parts.stage.terrainColors.low).toBe("#8d8f94");
    const done = quiet(); try { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); await flush(); const F = w.arenaFight; expect(!!F).toBe(true);
      expect(Math.hypot(F.origin.x, F.origin.z), "the ring stands at the world's centre, not 260 m away").toBeLessThan(1);
      const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, key: code, target: {}, preventDefault() {} });
      key("Space"); await tick(40); expect(F.a.flying, "holding jump in the air takes off").toBe(true); const y0 = F.a.y; await tick(30); expect(F.a.y).toBeGreaterThan(y0); key("Space", false); expect(F.tookOff).toBeGreaterThan(0);
    } finally { done(); }
  }, 120000);
});

describe("STAGE-C: the planet stage", () => {
  it("red dunes and craters to the horizon, a planet in the sky, low gravity; no houses, no sea, never the green island", async () => {
    const r = planetStage(spec("planet", "a red alien planet"), PLANET_W, 7); expect(r.parts.frame.kind).toBe("regolith"); expect(r.parts.frame.planet).toBe(true); expect(r.parts.physics.gravity).toBeLessThan(20); expect(r.parts.script.settle).toEqual([]);
    const bp = staged(PLANET_W, spec("planet", "a red alien planet")); expect(settled(bp)).toBe(0); expect(bp.water).toBe(null); expect(bp.stage.terrainColors.low, "red ground, not the planner's green").toBe("#c4673f"); expect(bp.stage.sky[1]).toBe("#e6c59c");
    const done = quiet(); try { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); await flush(); const b = w.ctl.body; let low = 1e9; await tick(600, () => { low = Math.min(low, b.y); });
      expect(b.onGround).toBe(true); expect(low).toBeGreaterThan(-30); expect((w.phys || w.physics || {}).gravity, "low gravity reaches the physics").toBeLessThan(20);
    } finally { done(); }
  }, 120000);
});

describe("STAGE-C: toolbox blocks an AI game coder combines freely", () => {
  it("Promis.tower, planet, flight, blast and aura build, move and hit", async () => {
    const done = quiet(); try { const E = await loadEngine(), THREE = E.THREE || globalThis.THREE, P = globalThis.Promis; expect(!!(P && P.tower && P.planet && P.flight && P.blast && P.aura)).toBe(true);
      const scene = new THREE.Scene(), added = [], phys = { add: (...a) => added.push(a) };
      const t = P.tower.build({ scene, phys, floors: 6, radius: 22, style: "iron", clock: true }); expect(t.stats.floors).toBe(6); expect(t.stats.clock).toBe(true); expect(added.length).toBeGreaterThan(50); expect(t.floorOf(17)).toBe(2);
      const pl = P.planet.build({ scene, ground: "crystal", seed: 3, sky: { planet: true, moons: 2, stars: true } }); expect(pl.spires).toBeGreaterThan(20); expect(typeof pl.heightAt(10, 10)).toBe("number"); expect(pl.sky.children.length).toBeGreaterThanOrEqual(4);
      let got = 0; const tgt = { x: 0, y: 1, z: 20, r: 1, hit: (d) => { got += d; } }; P.blast.fire({ scene, from: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: 0, z: 1 }, targets: [tgt], charge: 1 }); for (let i = 0; i < 60; i++) P.blast.step(1 / 60); expect(got).toBeGreaterThan(40); expect(P.blast.count()).toBe(0);
      got = 0; P.blast.beam({ scene, from: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: 0, z: 1 }, length: 30, targets: [tgt], duration: 1 }); for (let i = 0; i < 70; i++) P.blast.step(1 / 60); expect(got).toBeGreaterThan(80);
      const held = new Set(), body = { x: 0, y: 3, z: 0, vy: 0, onGround: false }, ctl = { body, input: { down: (k) => held.has(k) } }, f = P.flight.enable({ ctl }); held.add("Space");
      for (let i = 0; i < 60; i++) { body.vy -= 26 / 60; f.step(1 / 60); body.y += body.vy / 60; } expect(f.state.flying).toBe(true); expect(body.vy).toBeGreaterThan(4);
      const fig = new THREE.Group(), au = P.aura.charge({ target: fig }); au.on(true); for (let i = 0; i < 60; i++) au.step(1 / 60); expect(au.level).toBeGreaterThan(0.5); expect(fig.children.length).toBe(1);
    } finally { done(); }
  }, 120000);
});

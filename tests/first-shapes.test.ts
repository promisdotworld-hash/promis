// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* The first minute is a game of its own: twelve first-play shapes, chosen by the words, set at the world's named places, each one
   played to its end by a scripted player in a real world built in node, each ending in a change all can see (the way on opens, the weather clears). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { SHAPES, shapeOf, shapeFor, gameReachable } from "@/lib/creation/shapes";
import { reachable, ACTIONS } from "@/lib/creation/rules";
import { withFirstShape, withFirstCast } from "@/lib/creation/director";

const plan = (prompt, env = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const W = { spawn: { x: 0, z: 0 }, size: 400 };
const WORDS = { delivery: "a courier town where you deliver parcels", escort: "escort the caravan across the dunes", rescue: "rescue the captives from the raiders", hunt: "hunt down the warlord and his lieutenants", repair: "repair the broken machine in the valley", beacons: "light the beacons along the coast", race: "a race around the lake", heist: "a heist: sneak into the vault", defend: "defend the village against waves of foes", explore: "explore and map the uncharted isles", trade: "run a trade route between two markets", ritual: "a puzzle temple with switches" };

describe("first-play shapes", () => {
  it("there are a dozen, the words choose one in English and Swedish, and words that name none still get one of the world's own", () => {
    expect(SHAPES.length).toBeGreaterThanOrEqual(12); for (const s of SHAPES) expect(shapeOf(WORDS[s]), s).toBe(s);
    expect(shapeOf("rädda fångarna i bergen")).toBe("rescue"); expect(shapeOf("tänd fyrarna")).toBe("beacons"); expect(shapeOf("laga maskinen")).toBe("repair"); expect(shapeOf("utforska öarna")).toBe("explore");
    expect(shapeOf("a quiet village in a green valley")).toBeNull(); const got = new Set(["a quiet village in a green valley", "a neon city in the rain", "a snowy mountain monastery", "floating islands at dawn", "a desert of glass", "an old forest", "a harbour town", "a crystal cave"].map((t) => shapeFor(t, W).shape)); expect(got.size, "different words, different first minutes").toBeGreaterThanOrEqual(3); });
  it("each is a whole game in the rules language: a win that can be reached, and before the win the way on opens and the weather clears", () => {
    for (const s of SHAPES) { const { shape, script } = shapeFor(WORDS[s], W); expect(shape).toBe(s); const winRule = script.rules.find((r) => r.do.some((a) => a.a === "win")); expect(winRule, s).toBeTruthy(); expect(reachable(script, winRule), s).toBe(true); const i = winRule.do.findIndex((a) => a.a === "win"), before = winRule.do.slice(0, i).map((a) => a.a); expect(before, s).toContain("open"); expect(before, s).toContain("weather"); expect(script.things.some((t) => t.id === "wayon" && t.kind === "door"), s).toBe(true); for (const r of script.rules) for (const a of r.do) expect(ACTIONS).toContain(a.a); } });
  it("is set at the world's own named places, nearest first, and says their names", () => {
    const { script } = shapeFor("light the beacons", W, [{ name: "Gull Rock", x: 80, z: 10 }, { name: "The Salt Pier", x: 30, z: -20 }, { name: "Too Close", x: 2, z: 2 }]); const b1 = script.things.find((t) => t.id === "beacon1"), b2 = script.things.find((t) => t.id === "beacon2"); expect([b1.x, b1.z]).toEqual([30, -20]); expect([b2.x, b2.z]).toEqual([80, 10]); expect(JSON.stringify(script.rules[0])).toContain("The Salt Pier"); });
  it("a first world with no game of its own gets a shape; one that has a game keeps it", () => {
    const bp = plan("escort the caravan across the dunes"); bp.terrain.format = { ...(bp.terrain.format ?? {}), script: { ...(bp.terrain.format?.script ?? {}), zones: [{ id: "z1", name: "Red Well", x: bp.spawn.x + 40, z: bp.spawn.z, r: 10 }] } };
    const a = withFirstShape(bp, "escort the caravan across the dunes"); expect(a.life.rules.script.genre).toBe("escort"); expect(JSON.stringify(a.life.rules.script)).toContain("Red Well"); const b = withFirstShape(a, "light the beacons"); expect(b.life.rules.script.genre).toBe("escort"); });
  it("a named place a long walk away is not used, the reviewer can ask whether the game can be won, and an empty first world gets people who tell the task", () => {
    const { script } = shapeFor("light the beacons", W, [{ name: "Far Peak", x: 240, z: 0 }, { name: "The Salt Pier", x: 30, z: -20 }]); expect(JSON.stringify(script)).not.toContain("Far Peak"); for (const t of script.things) expect(Math.hypot(t.x, t.z)).toBeLessThanOrEqual(125);
    const bp = withFirstShape(plan("rescue the captives from the raiders"), "rescue the captives from the raiders"); expect(gameReachable(bp)).toMatchObject({ has: true, ok: true }); expect(gameReachable({})).toMatchObject({ has: false, ok: true });
    const broken = JSON.parse(JSON.stringify(bp)); broken.life.rules.script.rules = broken.life.rules.script.rules.filter((r) => !r.do.some((a) => a.a === "win")); expect(gameReachable(broken)).toMatchObject({ has: true, ok: false });
    const peopled = withFirstCast(bp, "rescue the captives from the raiders in a pirate village"); expect(peopled.life.npcs.length).toBeGreaterThanOrEqual(2); expect(peopled.life.npcs[0].lines[0]).toMatch(/Free the captives/); /* L1: a figure that fits the place, or the engine's plain person of the place, never none */ expect(peopled.life.npcs.every((n) => (n.asset?.route === "library" && n.asset.ref) || (n.asset?.route === "procedural" && /^person:harbour$/.test(n.asset.builder)))).toBe(true); expect(withFirstCast(peopled, "x").life.npcs.length).toBe(peopled.life.npcs.length); });
  it("a scripted player finishes every shape written new, in a real world, and the world changes when they do", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const H = (x, z) => w.land.heightAt(x, z), WP = { spawn: { x: s0.x, z: s0.z }, size: bp.size };
      const go = async (x, z, n = 3) => { w.ctl.place(x, H(x, z) + 0.6, z, 0); await tick(n); };
      for (const shape of ["escort", "rescue", "hunt", "repair", "beacons", "explore", "trade"]) { const { script } = shapeFor(WORDS[shape], WP); await go(s0.x, s0.z); await w.applyLife({ rules: { script } }); await tick(4); const g = w.life.game; expect(g, shape).toBeTruthy(); const seen = []; const hw = g.host.weather; g.host.weather = (k) => { seen.push(k); return hw && hw(k); };
        const gate = () => g.entities().find((e) => e.id === "wayon"); expect(gate().open, `${shape}: the way on starts shut`).toBeFalsy();
        for (let round = 0; round < 14 && !g.over; round++) {
          for (const f of w.life.foes.filter((q) => q.rule && q.alive)) f.hurt(99999); await tick(4);
          for (const e of g.entities().filter((q) => q.kind === "pickup" && q.alive !== false).slice()) { if (g.over) break; await go(e.x, e.z); }
          for (const e of g.entities().filter((q) => q.kind === "switch" && !q.open).slice()) { if (g.over) break; await go(e.x + 0.8, e.z); g.interact(); await tick(2); }
          for (const [, z] of g.core.zones) { if (g.over) break; await go(z.x, z.z); for (const f of w.life.foes.filter((q) => q.rule && q.alive)) f.hurt(99999); await tick(4); await go(s0.x + 60, s0.z + 60, 1); } }
        expect(g.over, `${shape} is won`).toBe("won"); expect(gate().open, `${shape}: the way on stands open`).toBe(true); expect(seen, `${shape}: the weather clears`).toContain("clear"); for (const v of Object.values(g.state)) expect(Number.isFinite(v)).toBe(true);
        await w.applyLife({ rules: {} }); await tick(3); }
    } finally { done(); } }, 120000);
});

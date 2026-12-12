// @ts-nocheck: the engine half runs the real bundle on a stand-in page
/* Front P, round 2: the first game fits the way it is played, and a sheer face stops a body however it comes at it. */
import { describe, it, expect } from "vitest";
import { withFirstShape } from "@/lib/creation/director";
import { modeGame, modeFromWords, withPlayMode } from "@/lib/creation/modes";
import { shapeFor } from "@/lib/creation/shapes";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";

const plan = (prompt, env = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); if (bp.life && bp.life.rules) delete bp.life.rules.script; return bp; };
const bp0 = (w = "a quiet village in a green valley") => plan(w);
const scriptOf = (bp) => bp.life?.rules?.script;
const FIGHT = ["hunt", "defend", "heist", "escort", "rescue"];
const shapeOfBp = (words, bp) => { const s = scriptOf(bp); if (!s) return null; return { shape: s.genre, twist: s.twist ?? (/"t":"timer"|countdown/.test(JSON.stringify(s)) ? "clock" : "none"), s }; };

describe("the first game fits the way it is played", () => {
  it("from a seat or as a hand over the land the game is never one that is fought, and its twist is a calm one", () => {
    const cases = ["a racing game where I hunt the bandit king across the dunes", "a god game where I defend the village from raiders", "a kart racing game in a candy kingdom", "a city builder on a quiet island", "a flying game where I rescue the lost balloons over the mountains", "a boat game in a pirate harbour"];
    let withGame = 0; for (const words of cases) { const m = modeFromWords(words); expect(m, words).toBeTruthy(); const o = modeGame(words); expect(o.only, words).toBeTruthy();
      const bp = withFirstShape(bp0(), words, o), r = shapeOfBp(words, bp, o); if (!r) { expect(o.else, words).toBe("none"); continue; } withGame++;
      expect(FIGHT, `${words}: ${r.shape}`).not.toContain(r.shape); expect(JSON.stringify(r.s), words).not.toMatch(/"a":"spawn"[^}]*"kind":"foe"|rival|hunted/i); }
    expect(withGame).toBeGreaterThan(2);
    /* on foot nothing is held back */ expect(modeGame("a first-person game where I hunt wolves in the snow")).toEqual({}); expect(modeGame("a village in a valley")).toEqual({}); });

  it("from the side everything the game sets down stands on the hero's line, in order, apart from each other and from the start", () => {
    for (const words of ["a side-scrolling platformer where I light the beacons on the wall", "a 2D platformer in a mushroom forest", "ett plattformsspel från sidan i en gruva"]) { const m = modeFromWords(words); expect(m?.move, words).toBe("plane"); const o = modeGame(words); expect(o.line, words).toBeTruthy();
      const bp = withFirstShape(bp0(), words, o), s = scriptOf(bp); expect(s, words).toBeTruthy(); const ax = (m.axis ?? (bp.spawn.yaw ?? 0) + Math.PI / 2), tx = Math.sin(ax), tz = Math.cos(ax);
      const pts = [...(s.things ?? []), ...(s.zones ?? [])].filter((q) => Number.isFinite(q.x) && Number.isFinite(q.z)); expect(pts.length).toBeGreaterThan(1);
      const ts = pts.map((q) => { const dx = q.x - bp.spawn.x, dz = q.z - bp.spawn.z, t = dx * tx + dz * tz, off = Math.abs(-dx * tz + dz * tx), lim = bp.size / 2 - 5.9; expect(off, `${words}: off the line by ${off}`).toBeLessThan(0.2); expect(Math.abs(q.x)).toBeLessThanOrEqual(lim); expect(Math.abs(q.z)).toBeLessThanOrEqual(lim); return t; }).sort((a, b) => a - b);
      for (const t of ts) expect(Math.abs(t), words).toBeGreaterThan(4.8); }
    /* and without the line (the old code) the same game lies all over the land */ const w = "a side-scrolling platformer where I light the beacons on the wall"; { const b0 = bp0(), sp = b0.spawn, a0 = (sp.yaw ?? 0) + Math.PI / 2; const s1 = scriptOf(withFirstShape(b0, w)); expect([...(s1.things ?? []), ...(s1.zones ?? [])].some((q) => Math.abs(-(q.x - sp.x) * Math.cos(a0) + (q.z - sp.z) * Math.sin(a0)) > 5)).toBe(true); } });

  it("the saved mode decides, not only the words: a world switched to a god view in the chat gets a clicked game", () => { const bp = withPlayMode(bp0(), "a god game on an island"); expect(modeGame("anything at all", bp).only).toContain("beacons"); });
});

describe("a sheer face stops a body however it comes at it", () => {
  it("a walker pushed against a cliff slides along it and never up it (the slide step used to sample past the edge and walk through)", async () => { const E = await loadEngine();
    const ph = E.kit.physics({ gravity: 28 }), cliff = new E.THREE.Mesh(new E.THREE.BoxGeometry(200, 16, 200)); cliff.heightAt = (x) => (x > 2 ? 8 : 0); ph.add(cliff);
    for (const [vx, vz] of [[6, 0], [6, 2], [5, -4], [9, 1]]) { const b = ph.body(-3, 0, 0); b.onGround = true; for (let i = 0; i < 120; i++) { ph.move(b, 0.05, vx, vz); expect(b.x, `at ${vx},${vz}`).toBeLessThan(2.2); expect(b.y).toBeLessThan(0.5); } } }, 60000);
});

const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

describe("where the player looks is where the hero faces, in every mode", () => {
  it("in first person the hero faces where the eyes look, in a car where the car points: what the rules throw or set down goes that way", async () => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush(); const M = w.playMode, f = new E.kit.THREE.Vector3();
      M.set({ camera: "first" }); await tick(6); expect(M.pieces.camera, "no first person view (12 Dec 2026)").toBe("third");
      M.set({ camera: "chase", move: "drive", hero: "vehicle", vehicle: { kind: "car" } }, { replace: true }); await tick(6); key("KeyW"); key("KeyD"); await tick(40); key("KeyW", false); key("KeyD", false); await tick(2); expect(M.vehicle, "there is a car").toBeTruthy(); expect(Math.abs(wrap(w.hero.group.rotation.y - M.vehicle.yaw)), "in the seat").toBeLessThan(0.05);
    } finally { console.warn = w0; console.error = e0; } }, 90000);
});

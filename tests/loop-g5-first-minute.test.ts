// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 5, front G: the first minute, played in five different worlds laid out from words (a walled town, a neon city, a space station,
   a desert, a land shaped as a creature). In each: the hero stands on the ground at the start, the game says what it asks, every place the
   game sends the player to can be walked to from the start (a route round what stands in the way), a scripted player wins it, the way on
   opens, and no number of the game is ever not a number. What was found is written to node_modules/.promis-harness/g5/first-minute.json. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planFor } from "./harness/see-world";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { withFirstShape, withFirstCast } from "@/lib/creation/director";
import { gameReachable } from "@/lib/creation/shapes";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const WORLDS = ["a medieval walled town where you deliver parcels", "a neon city in the rain: hunt down the gang boss", "a space station: repair the broken reactor", "a desert camp among the dunes: escort the caravan", "a village on the back of a giant turtle: light the beacons"];

describe("the first minute in five different worlds", () => {
  it("the hero stands, the game says what it asks, every place it names can be walked to, a scripted player wins, the way on opens", async () => { const done = quiet(), report = [];
    try { for (const words of WORLDS) { const E = await loadEngine(), { bp: bp0 } = planFor(words); bp0.play = playForBlueprint(playByRules(words), "tripo"); const bp = withFirstCast(withFirstShape(bp0, words), words), row = { words, mode: bp.mode, problems: [] }; report.push(row);
        const reach = gameReachable(bp); row.reachable = reach; if (reach.has && !reach.ok) row.problems.push("plan: " + reach.why);
        const w = await E.kit.blueprintWorld(bp, {}); await tick(40); await flush(); const H = (x, z) => w.land.heightAt(x, z), b = w.ctl.body, s0 = { x: b.x, z: b.z };
        /* the hero stands on the ground, not under it and not falling */ const dy = b.y - H(b.x, b.z); row.heroDy = +dy.toFixed(2); if (!(dy > -0.4 && dy < 6)) row.problems.push(`the hero is ${dy.toFixed(1)} m off the ground at the start`);
        const g = w.life && w.life.game; row.game = !!g; if (!g) { row.problems.push("no game"); continue; }
        row.objective = g.core.objective || (bp.play && bp.play.goal) || ""; if (!row.objective) row.problems.push("the game does not say what it asks");
        /* every place the game sends the player to can be walked to */ const targets = [...g.entities().filter((e) => e.alive !== false && ["pickup", "switch", "lever", "pad", "flag", "marker", "door"].includes(e.kind)).map((e) => ({ id: e.id, x: e.x, z: e.z })), ...[...g.core.zones.values()].map((z) => ({ id: "zone:" + z.id, x: z.x, z: z.z }))]; row.targets = targets.length; let cut = 0;
        /* a walk on a three metre grid from the start, round whatever stands in the way: what it never comes near cannot be reached */ const cell = 3, key = (x, z) => Math.round((x - s0.x) / cell) + "," + Math.round((z - s0.z) / cell), seen = new Set([key(s0.x, s0.z)]), q = [[0, 0]]; const lim = Math.ceil((bp.size || 400) / cell);
        for (let qi = 0; qi < q.length && seen.size < 60000; qi++) { const [cx, cz] = q[qi]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, nz = cz + dz, k = nx + "," + nz; if (seen.has(k) || Math.abs(nx) > lim || Math.abs(nz) > lim) continue; if (bp.mode !== "interior" && w.life.blocked(s0.x + nx * cell, s0.z + nz * cell)) continue; seen.add(k); q.push([nx, nz]); } }
        for (const t of targets) { if (bp.mode === "interior") break; const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dz]) => seen.has(key(t.x + dx * cell, t.z + dz * cell))); if (!near) { cut++; row.problems.push(`${t.id} cannot be reached`); } } row.cut = cut;
        /* inside, the game's places are rooms: each stands within a room, and none is named after the outdoors */ if (bp.mode === "interior" && bp.interior) { const inRoom = (t) => bp.interior.rooms.some((r) => Math.abs(t.x - r.x) <= r.w / 2 && Math.abs(t.z - r.z) <= r.d / 2); const out = targets.filter((t) => !inRoom(t)); row.outside = out.length; if (out.length) row.problems.push(`${out.length} of the game's places are not in any room (${out[0].id})`); if (/\b(well|stones|crossing|lookout|hollow)\b/i.test(row.objective)) row.problems.push("the goal names a place of the outdoors: " + row.objective); }
        /* a scripted player plays it */ const go = async (x, z, n = 3) => { w.ctl.place(x, H(x, z) + 0.6, z, 0); await tick(n); }, gate = () => g.entities().find((e) => e.id === "wayon"); let bad = 0;
        for (let round = 0; round < 16 && !g.over; round++) {
          for (const f of w.life.foes.filter((q) => q.alive)) f.hurt(99999); await tick(4);
          for (const e of g.entities().filter((q) => q.kind === "pickup" && q.alive !== false).slice()) { if (g.over) break; await go(e.x, e.z); }
          for (const e of g.entities().filter((q) => (q.kind === "switch" || q.kind === "lever") && !q.open).slice()) { if (g.over) break; await go(e.x + 0.8, e.z); g.interact(); await tick(2); }
          for (const [, z] of g.core.zones) { if (g.over) break; await go(z.x, z.z); for (const f of w.life.foes.filter((q) => q.alive)) f.hurt(99999); await tick(4); await go(s0.x, s0.z, 1); }
          for (const v of Object.values(g.state)) if (!Number.isFinite(v)) bad++; }
        row.over = g.over; row.wayOn = !!(gate() && gate().open); row.badNumbers = bad; if (g.over !== "won") row.problems.push("a scripted player could not win it: " + (g.core.objective || "")); else if (gate() && !gate().open) row.problems.push("won, but the way on did not open"); if (bad) row.problems.push("a number of the game was not a number");
        row.people = (w.life.npcs || []).length; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; }
      fs.mkdirSync("node_modules/.promis-harness/g5", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/g5/first-minute.json", JSON.stringify(report, null, 1));
      for (const r of report) expect(r.problems, r.words).toEqual([]);
    } finally { done(); } }, 170000);
});

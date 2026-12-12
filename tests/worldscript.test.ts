// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* The world script: land written as data, composed for each world from its words, run by one evaluator on both sides. Ten very different
   ideas give ten very different lands, each builds in the real engine, each is what its words ask for, and every named place is reached. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { WS_SOURCE, evalScript, repairScript, scriptStats, scriptMap, unreached, lotsOf, walkableOf } from "@/lib/visual/worldscript";
import { scriptByRules, scriptFromWords, recipeOf, RECIPES } from "@/lib/visual/worldscript-plan";
import { planWithScript, planWorldFromText } from "@/lib/visual/world";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { landAt } from "@/lib/visual/format";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const IDEAS = ["a medieval village in a valley", "a neon city in rain", "a space station", "an underwater dome city", "a desert canyon with a river", "the inside of a giant tree", "a volcano island with lava", "a frozen lake town", "floating ruins", "a crater colony"];
const ana = () => VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")));
const sig = (s) => { const t = scriptStats(s); return [t.layout, t.water, t.pieces > 3 ? "many" : t.pieces > 1 ? "few" : "one", t.land > 0.8 ? "full" : t.land > 0.35 ? "half" : "small", t.relief > 60 ? "high" : t.relief > 20 ? "mid" : "low"].join("|"); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const tick = async (n) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(50); R.loopFn(now()); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0)); } };
const forget = () => { for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; };

describe("the world script", () => {
  it("one evaluator: the engine file is the same text Promis plans with", () => { expect(fs.readFileSync("engine/src/99997-worldscript.js", "utf8")).toBe(WS_SOURCE); expect(fs.readFileSync("engine/promis-game.js", "utf8")).toContain("function pkWorldScript(S)"); });
  it("at least twenty word-driven recipes, each a composition that differs by seed", () => { expect(RECIPES.length).toBeGreaterThanOrEqual(20);
    for (const r of RECIPES) { const words = { subject: "a village on the back of a giant dragon", station: "a space station", dome: "an underwater dome city", tree: "inside a giant tree", back: "on the back of a whale", volcano: "a volcano", crater: "a crater colony", lake: "a lake town", floating: "floating islands", canyon: "a canyon", city: "a neon city", valley: "a valley", archipelago: "an archipelago", coast: "a pirate harbour", mountain: "a mountain monastery", desert: "a desert oasis", mesa: "a mesa", swamp: "a swamp", castle: "a castle", terraces: "rice terraces", wreck: "a crashed ship", arena: "an arena", river: "a canal town", cave: "a cave", plains: "a farm on the plains", frontier: "a wild west main street", jungle: "a jungle temple" }[r.id]; expect(words, r.id).toBeTruthy(); expect(recipeOf(words), words).toBe(r.id);
      const a = scriptByRules(words, 11), b = scriptByRules(words, 12); expect(unreached(a), r.id).toEqual([]); if (!a.rooms) { const ok = walkableOf(a); expect(ok(a.spawn.x, a.spawn.z), r.id + " start").toBe(true); expect(JSON.stringify(a.masses) + JSON.stringify(a.ops)).not.toBe(JSON.stringify(b.masses) + JSON.stringify(b.ops)); } } });
  it("ten ideas, ten lands: they differ strongly, each is what its words ask for, and their maps are written out", () => { fs.mkdirSync("node_modules/.promis-harness/maps", { recursive: true }); const S = IDEAS.map((w, k) => scriptByRules(w, 100 + k)), sigs = S.map(sig), names = new Set();
    S.forEach((s, k) => { fs.writeFileSync(`node_modules/.promis-harness/maps/${String(k).padStart(2, "0")}-${IDEAS[k].replace(/[^a-z]+/g, "-")}.txt`, `${IDEAS[k]}\n${JSON.stringify(scriptStats(s))}\n\n${scriptMap(s)}\n`); for (const z of s.zones) names.add(z.name); expect(s.zones.length, IDEAS[k]).toBeGreaterThanOrEqual(2); });
    expect(new Set(sigs).size, sigs.join("  ")).toBe(10); expect(names.size).toBeGreaterThanOrEqual(24);
    const [valley, city, station, dome, canyon, tree, volcano, lake, ruins, crater] = S, H = (s, x, z) => evalScript(s).height(x, z);
    expect(station.rooms.length).toBeGreaterThanOrEqual(5); expect(scriptStats(station).layout).toBe("rooms");
    expect(city.settle[0].kind).toBe("grid"); expect(lotsOf(city, 30).lots.length).toBeGreaterThanOrEqual(20); expect(lotsOf(city).streets.length).toBeGreaterThanOrEqual(6);
    expect(dome.overhead).toBe(true); expect(dome.sea).toBeGreaterThan(H(dome, 0, 0) + 20); expect(evalScript(dome).wet(0, 0)).toBe(false);
    { const o = crater.ops.find((q) => q.op === "crater"); expect(H(crater, o.r, 0.01) - H(crater, 0, 0)).toBeGreaterThan(10); expect(H(crater, 0, o.r) - H(crater, 0, 0)).toBeGreaterThan(10); }
    expect(scriptStats(ruins).water).toBe("void"); expect(scriptStats(ruins).pieces).toBeGreaterThanOrEqual(3); expect(ruins.links.length).toBeGreaterThanOrEqual(3);
    expect(volcano.water[0].kind).toBe("lava"); expect(scriptStats(volcano).relief).toBeGreaterThan(50); expect(scriptStats(canyon).water).toBe("river"); expect(scriptStats(lake).water).toBe("lake");
    { const o = tree.ops.find((q) => q.op === "crater"); expect(H(tree, o.r, 0.01)).toBeGreaterThan(H(tree, 0, 0) + 40); /* the trunk's wall stands round the hollow */ }
    expect(scriptStats(valley).relief).toBeGreaterThan(30); });
  it("a script is repaired: a start that can be stood on, a forgotten link laid, sizes clamped", () => { const s = repairScript({ size: 5000, void: true, masses: [{ shape: "blob", x: 0, z: 0, r: 40, y: 0 }, { shape: "blob", x: 150, z: 0, r: 30, y: 6 }], zones: [{ id: "far", name: "the far rock", x: 150, z: 0, r: 20 }], spawn: { x: -400, z: 0 } });
    expect(s.size).toBe(900); expect(walkableOf(s)(s.spawn.x, s.spawn.z)).toBe(true); expect(s.links.length).toBe(1); expect(unreached(s)).toEqual([]); });
  it("the planner model writes the script; one that cannot be used falls to the rules", async () => { const good = { size: 300, sea: 0, base: -6, masses: [{ shape: "ellipse", x: 0, z: 0, rx: 110, rz: 60, y: 4 }], ops: [{ op: "peak", x: 40, z: 0, r: 40, h: 30 }], settle: [{ kind: "harbour", x: -40, z: 0, r: 30 }], zones: [{ id: "light", name: "the lighthouse rock", x: 40, z: 0, r: 16 }], spawn: { x: -40, z: 0 } };
    const a = await scriptFromWords("an island with a lighthouse", { call: async () => ({ input: good }), env: {} }); expect(a.by).toBe("model"); expect(a.script.zones[0].name).toBe("the lighthouse rock");
    const b = await scriptFromWords("a crater colony", { call: async () => ({ input: { size: 300, void: true, masses: [] , spawn: { x: 0, z: 0 }, ops: [{ op: "clamp", max: -90 }] } }), env: {} }); expect(b.by).toBe("rules"); expect(b.script.name).toBe("crater");
    const c = await scriptFromWords("a swamp", { env: {} }); expect(c.by).toBe("rules"); });
  it("planning from words goes by the script, old blueprints keep their old form, and the old planner is still there", async () => { const a = ana();
    const p = await planWorldFromText("a neon city in rain", { prompt: "a neon city in rain", tier: "standard", gameplay: true }, { sink: [], analyze: async () => a, env: {} }); expect(p.blueprint.terrain.format.script.settle[0].kind).toBe("grid"); expect(p.blueprint.paths.filter((q) => /^p-st/.test(q.id)).length).toBeGreaterThanOrEqual(6);
    for (const b of p.blueprint.structures) expect(landAt(p.blueprint.terrain.format, p.blueprint.size / 2, b.x, b.z), b.id).toBe(true);
    const old = await planWorldFromText("a quiet valley", { prompt: "a quiet valley", tier: "standard", gameplay: true }, { sink: [], analyze: async () => a, env: { PROMIS_WORLD_SCRIPT: "off" } }); expect(old.blueprint.terrain.format.script).toBeUndefined(); expect(old.blueprint.terrain.format.kind).toBeTruthy();
    const lock = lockFrom(a, { prompt: "x" }); expect(blueprintFrom(a, lock, { prompt: "a village", tier: "standard" }).terrain.format.script).toBeUndefined(); });
  for (const part of [0, 1]) it(`the ten worlds build in the real engine, part ${part + 1}: nothing thrown, all finite, the hero on walkable ground, nothing placed off the land`, async () => { const done = quiet();
    try { for (let k = part * 5; k < part * 5 + 5; k++) { const E = await loadEngine(), a = ana(), words = IDEAS[k], lock = lockFrom(a, { prompt: words }), script = scriptByRules(words, 100 + k), bp = planWithScript(a, lock, { prompt: words, tier: "standard", gameplay: true }, script);
        if (script.rooms) { expect(bp.mode, words).toBe("interior"); expect(bp.interior.rooms.length).toBe(script.rooms.length); expect(bp.interior.doors.length + (bp.interior.lifts || []).length).toBeGreaterThanOrEqual(script.rooms.length - 1); /* rooms are joined by doors on a deck and by a lift between decks */ expect(bp.effects.grass).toBe(false); }
        else { const ok = walkableOf(script); for (const b of bp.structures) if (b.kind !== "bridge") expect(ok(b.x, b.z), words + " " + b.id).toBe(true); for (const v of bp.vegetation) for (const [x, z] of v.spots) expect(ok(x, z), words + " plant").toBe(true); expect(ok(bp.spawn.x, bp.spawn.z), words + " start").toBe(true); }
        const w = await E.kit.blueprintWorld(bp, {}); await tick(30); const bad = []; w.scene.traverse((q) => { if (![q.position.x, q.position.y, q.position.z, q.scale.x].every(Number.isFinite)) bad.push(q.name || q.type); }); expect(bad, words).toEqual([]);
        const b = w.ctl.body; expect([b.x, b.y, b.z].every(Number.isFinite), words).toBe(true); if (!script.rooms) { const ev = evalScript(script); const W0 = bp.water, dry = (x, z) => !W0 || (W0.kind === "river" ? W0.points.every(([px, pz], i, P) => { if (!i) return Math.hypot(px - x, pz - z) > 30; const [ax, az] = P[i - 1], dx = px - ax, dz = pz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) > W0.r * 2.2; }) : W0.kind === "sea" ? true : Math.hypot(x - W0.x, z - W0.z) > W0.r * 1.5), probes = bp.structures.filter((q) => q.kind !== "bridge" && dry(q.x, q.z)).slice(0, 6); expect(probes.length, words + " has buildings on dry land").toBeGreaterThan(0);
          for (const q of probes) expect(Math.abs(w.land.heightAt(q.x, q.z) - ev.height(q.x, q.z)), words + ": the engine's land is the script's (the engine only digs the water's bed)").toBeLessThan(0.35); expect(b.y, words + " stands on the land").toBeGreaterThan(ev.height(b.x, b.z) - 3); expect(b.y).toBeLessThan(ev.height(b.x, b.z) + 6); }
        forget(); } } finally { done(); } }, 170000);
});

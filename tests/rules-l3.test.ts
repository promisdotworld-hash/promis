// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* What the rules language gained in the loop: arithmetic, and the actions that used to reach nothing (weather, time, camera, quest) now change the world. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { validateRules, reachable } from "@/lib/creation/rules";

const src = fs.readFileSync("engine/src/99999g-rules.js", "utf8"), E0 = new Function("THREE", `${src}; return { pkRulesCore };`)({});
const fake = (o = {}) => { const h = { pos: { x: 0, z: 0 }, hero: () => h.pos, make: () => {}, unmake: () => {}, say: () => {}, over: () => {}, ...o }; return h; };
const plan = (prompt, env = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0)); } };

describe("rules: arithmetic", () => {
  it("multiplies, rolls a whole number in a range, and clamps with min and max; numbers stay finite", () => {
    const seq = [0, 0.999, 0.5], h = fake({ random: () => seq.shift() ?? 0.5 }), core = E0.pkRulesCore({ state: { a: 3, lo: 0, hi: 0, mid: 0, cap: 50, floor: -5, big: 1e300 }, rules: [{ on: { t: "start" }, do: [{ a: "mul", name: "a", v: 4 }, { a: "rand", name: "lo", lo: 2, hi: 6 }, { a: "rand", name: "hi", lo: 2, hi: 6 }, { a: "rand", name: "mid", lo: 2, hi: 6 }, { a: "min", name: "cap", v: 10 }, { a: "max", name: "floor", v: 0 }, { a: "mul", name: "big", v: 1e300 }] }] }, h); core.start();
    expect(core.state.a).toBe(12); expect(core.state.lo).toBe(2); expect(core.state.hi).toBe(6); expect(core.state.mid).toBe(4); expect(core.state.cap).toBe(10); expect(core.state.floor).toBe(0); expect(Number.isFinite(core.state.big)).toBe(true); });
  it("the server keeps the new actions and counts them as writing state, so a win that waits on a roll is reachable", () => {
    const s = validateRules({ state: { roll: 0 }, rules: [{ on: { t: "start" }, do: [{ a: "rand", name: "roll", lo: 1, hi: 6 }, { a: "mul", name: "roll", v: 2 }] }, { on: { t: "state", name: "roll", op: ">=", v: 2 }, do: [{ a: "win", text: "Rolled" }] }] }, { spawn: { x: 0, z: 0 }, size: 400 }).script;
    expect(s.rules[0].do.map((a) => a.a)).toEqual(["rand", "mul"]); expect(reachable(s, s.rules[1])).toBe(true); });
});
describe("rules: counters on things, turns, questions, and a game that survives a rebuild", () => {
  it("a blow is counted on the thing that took it, not on the world; the third blow on one thing wins", () => {
    const h = fake(), core = E0.pkRulesCore({ things: [{ id: "a", kind: "marker", tag: "post", x: 0, z: 0 }, { id: "b", kind: "marker", tag: "post", x: 5, z: 0 }], rules: [{ on: { t: "hit", tag: "post" }, do: [{ a: "count", name: "blows" }] }, { on: { t: "hit", tag: "post" }, if: [{ c: "counter", name: "blows", op: ">=", v: 3 }], do: [{ a: "win", text: "Broken" }] }] }, h); core.start(); const [a, b] = core.entities(), hit = (e) => core.emit("hit", { tags: e.tags, ent: e });
    hit(a); hit(b); hit(a); hit(b); expect(core.over).toBeNull(); expect(a.n.blows).toBe(2); expect(b.n.blows).toBe(2); hit(a); expect(core.over).toBe("won"); });
  it("turns go round with mod, and a question's answer comes back as an event", () => {
    const asked = [], h = fake({ ask: (q, opts, cb) => asked.push({ q, opts, cb }) }), core = E0.pkRulesCore({ state: { turn: 0, gold: 0 }, rules: [{ on: { t: "event", name: "next" }, do: [{ a: "add", name: "turn", v: 1 }, { a: "mod", name: "turn", v: 3 }] }, { on: { t: "start" }, do: [{ a: "ask", name: "deal", text: "Sell the map?", opt1: "Sell it", opt2: "Keep it" }] }, { on: { t: "event", name: "deal:1" }, do: [{ a: "add", name: "gold", v: 50 }] }, { on: { t: "event", name: "deal:2" }, do: [{ a: "lose", text: "Kept" }] }] }, h); core.start();
    for (const want of [1, 2, 0, 1]) { core.emit("event", { name: "next" }); expect(core.state.turn).toBe(want); } expect(asked[0].q).toBe("Sell the map?"); expect(asked[0].opts).toEqual(["Sell it", "Keep it"]); asked[0].cb(7); expect(core.state.gold).toBe(0); asked[0].cb(0); expect(core.state.gold).toBe(50); expect(core.over).toBeNull(); });
  it("save and load carry the numbers, the rules that ran, what stands open and what was taken; another script's save is refused", () => {
    const S = () => ({ state: { got: 0 }, zones: [{ id: "z", x: 20, z: 0, r: 3 }], things: [{ id: "door", kind: "door", tag: "door", x: 9, z: 9 }, { id: "gem", kind: "pickup", tag: "gem", x: 5, z: 0 }], rules: [{ on: { t: "collect", tag: "gem" }, do: [{ a: "add", name: "got", v: 1 }, { a: "open", tag: "door" }] }, { on: { t: "enter", zone: "z" }, once: true, do: [{ a: "add", name: "got", v: 10 }] }] });
    const h = fake(), a = E0.pkRulesCore(S(), h); a.start(); h.pos = { x: 5, z: 0 }; a.update(0.05); h.pos = { x: 20, z: 0 }; a.update(0.05); expect(a.state.got).toBe(11); const snap = JSON.parse(JSON.stringify(a.save()));
    const h2 = fake(), b = E0.pkRulesCore(S(), h2); b.start(); expect(b.load(snap)).toBe(true); expect(b.state.got).toBe(11); expect(b.entities().find((e) => e.id === "door").open).toBe(true); expect(b.entities().some((e) => e.id === "gem")).toBe(false); h2.pos = { x: 20, z: 0 }; b.update(0.05); expect(b.state.got, "a once rule that ran does not run again").toBe(11);
    const other = E0.pkRulesCore({ rules: [{ on: { t: "start" }, do: [] }] }, fake()); other.start(); expect(other.load(snap)).toBe(false); });
});
describe("rules: the world answers", () => {
  it("weather, time, camera and quest actions change the running world, also from a start rule", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20);
      const script = { zones: [{ id: "far", x: s0.x + 30, z: s0.z, r: 4 }, { id: "farther", x: s0.x + 60, z: s0.z, r: 4 }], rules: [{ on: { t: "start" }, do: [{ a: "weather", is: "snow" }, { a: "camera", at: "far" }] }, { on: { t: "enter", zone: "far" }, once: true, do: [{ a: "weather", is: "rain" }, { a: "time", is: "dusk" }, { a: "quest" }] }, { on: { t: "enter", zone: "farther" }, once: true, do: [{ a: "weather", is: "clear" }] }] };
      await w.applyLife({ rules: { script }, quests: [{ id: "q1", title: "Two steps", steps: [{ kind: "reach", target: "nowhere", x: s0.x - 500, z: s0.z - 500 }, { kind: "reach", target: "nowhere", x: s0.x - 500, z: s0.z - 500 }] }] }); await tick(6); const L = w.life;
      expect(L.weather, "a start rule made it snow").toBe("snow"); expect(L.cue, "the eye is pointed at the place").toEqual({ x: s0.x + 30, z: s0.z }); expect(L.questAt).toEqual({ quest: 0, step: 0 });
      const lines = () => { let n = 0; w.scene.traverse((o) => { if (o.isLineSegments && o.material && o.material.color && o.material.color.getHexString && o.material.color.getHexString() === "b8cce0") n++; }); return n; };
      expect(lines()).toBe(0); w.ctl.place(s0.x + 30, w.land.heightAt(s0.x + 30, s0.z) + 0.6, s0.z, 0); await tick(4);
      expect(L.weather).toBe("rain"); expect(lines(), "rain really falls in the scene").toBe(1); expect(L.questAt, "the quest moved on a step").toEqual({ quest: 0, step: 1 });
      w.ctl.place(s0.x + 60, w.land.heightAt(s0.x + 60, s0.z) + 0.6, s0.z, 0); await tick(4); expect(L.weather).toBe("clear"); expect(lines(), "and the sky is clear again").toBe(0); await tick(140); expect(L.cue, "the eye is let go").toBeNull();
      /* a foe of the world takes blows: the hit trigger hears each, counts on the foe, and the game is kept when the world is rebuilt round it */
      const s2 = { state: { hits: 0 }, zones: [{ id: "pit", x: s0.x + 12, z: s0.z, r: 5 }], templates: [{ id: "brute", kind: "foe", name: "Brute", hp: 4000, damage: 1 }], rules: [{ on: { t: "start" }, do: [{ a: "spawn", template: "brute", at: "pit", n: 1, tag: "brute" }] }, { on: { t: "hit", tag: "brute" }, do: [{ a: "add", name: "hits", v: 1 }, { a: "count", name: "blows" }] }, { on: { t: "hit", tag: "brute" }, if: [{ c: "counter", name: "blows", op: ">=", v: 5 }], do: [{ a: "win", text: "Worn down" }] }] };
      await w.applyLife({ rules: { script: s2 } }); await tick(30); let g = w.life.game; const brute = () => w.life.foes.find((f) => f.rule && f.alive); expect(brute(), "the brute stands").toBeTruthy(); for (let i = 0; i < 3; i++) { brute().hurt(5); await tick(2); } expect(g.state.hits, "each blow was heard").toBe(3); expect(g.over).toBeNull();
      await w.applyLife({ rules: { script: s2 }, env: { weather: "snow" } }); await tick(30); g = w.life.game; expect(g.state.hits, "the count came through the rebuild").toBe(3); for (let i = 0; i < 5; i++) { brute().hurt(5); await tick(2); } expect(g.over, "five blows on the one brute win").toBe("won");
    } finally { done(); } }, 60000);
});

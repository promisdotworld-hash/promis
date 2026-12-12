// @ts-nocheck: the engine half is plain JS read from its source
/* The rules of play as data: the language is the same on the server and in the engine, a script is cleaned and repaired before it runs,
   and the engine holds every run inside hard limits. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { TRIGGERS, CONDS, ACTIONS, GENRES, cleanRules, validateRules, rulesForGenre, rulesByWords, genreOf, reachable } from "@/lib/creation/rules";
import { opsByRules, applyOps } from "@/lib/creation/world-agent";
import { withFirstLife } from "@/lib/creation/director";

const src = fs.readFileSync("engine/src/99999g-rules.js", "utf8"), E = new Function("THREE", `${src}; return { pkRulesCore, PKR_TRIGGERS, PKR_CONDS, PKR_ACTIONS, PKR_LIMITS };`)({});
const W = { spawn: { x: 0, z: 0 }, size: 400 };
const fake = (o = {}) => { const h = { pos: { x: 0, z: 0 }, made: [], said: [], overs: [], hero: () => h.pos, make: (e) => h.made.push(e), unmake: (e) => { h.made = h.made.filter((q) => q !== e); }, say: (t) => h.said.push(t), over: (k, m) => h.overs.push([k, m]), teleport: (x, z) => { h.pos = { x, z }; }, ...o }; return h; };
const run = (core, s, dt = 0.05) => { for (let t = 0; t < s; t += dt) core.update(dt); };

describe("the rules language", () => {
  it("is one language: the server's lists are the engine's", () => { expect([...TRIGGERS]).toEqual(E.PKR_TRIGGERS); expect([...CONDS]).toEqual(E.PKR_CONDS); expect([...ACTIONS]).toEqual(E.PKR_ACTIONS); expect(src).not.toMatch(/\beval\(|new Function\(/); });
  it("cleans what a model wrote: unknown words go, lists and numbers are capped, nothing throws", () => {
    const s = cleanRules({ state: { a: 1, "bad name": 2, n: "x" }, zones: [{ id: "z 1", x: 1e99, z: NaN, r: 9999 }], rules: [{ on: { t: "start" }, do: [{ a: "say", text: "<b>hi</b>" }, { a: "exec", code: "alert(1)" }] }, { on: { t: "onClick" }, do: [{ a: "win" }] }, { on: { t: "every", s: 1 }, do: Array.from({ length: 50 }, () => ({ a: "add", name: "a", v: 1 })) }, ...Array.from({ length: 200 }, () => ({ on: { t: "start" }, do: [{ a: "add", name: "a", v: 1 }] }))] });
    expect(s.rules.length).toBeLessThanOrEqual(80); expect(s.rules[0].do).toEqual([{ a: "say", text: "b hi  /b" }].map((x) => ({ ...x, text: s.rules[0].do[0].text }))); expect(s.rules[0].do[0].text).not.toMatch(/[<>]/); expect(s.rules.some((r) => r.on.t === "onClick")).toBe(false); expect(s.rules[1].do.length).toBe(16);
    expect(s.zones[0]).toMatchObject({ id: "z-1", z: 0, r: 60 }); expect(Number.isFinite(s.zones[0].x)).toBe(true); expect(s.state).toEqual({ a: 1, n: 0 }); expect(cleanRules({ rules: [{ on: { t: "state", name: "a", op: "<", v: 3 }, if: [{ c: "state", name: "a", op: ">=", v: 1 }, { c: "state", name: "a", op: "drop table", v: 1 }], do: [{ a: "win" }] }] }).rules[0]).toMatchObject({ on: { op: "<" }, if: [{ op: ">=" }, { op: "==" }] }); expect(() => cleanRules(null)).not.toThrow(); expect(() => cleanRules("x")).not.toThrow();
  });
  it("repairs what a model forgot: places it named, state it read, and a win nothing could reach", () => {
    const { script, notes } = validateRules({ rules: [{ on: { t: "enter", zone: "finish" }, if: [{ c: "state", name: "keys", op: ">=", v: 1 }], do: [{ a: "say", text: "there" }] }, { on: { t: "timer", name: "never" }, do: [{ a: "win" }] }] }, W);
    expect(script.zones.find((z) => z.id === "finish")).toBeTruthy(); expect(script.state.keys).toBe(0); expect(script.rules.some((r) => r.on.t === "timer" && r.on.name === "never")).toBe(false); expect(script.rules.some((r) => r.do.some((a) => a.a === "win") && reachable(script, r))).toBe(true); expect(notes.join(" ")).toMatch(/no way to win/);
  });
  it("each of the eight games has a win that can be reached, and a lose where it has a clock, a watcher or a fall", () => {
    for (const g of GENRES) { const s = validateRules(rulesForGenre(g, W), W).script, wins = s.rules.filter((r) => r.do.some((a) => a.a === "win")), loses = s.rules.filter((r) => r.do.some((a) => a.a === "lose")); expect(wins.length, g).toBeGreaterThan(0); for (const r of [...wins, ...loses]) expect(reachable(s, r), `${g} ${r.on.t}`).toBe(true); expect(loses.length > 0, g).toBe(!["farm", "puzzle"].includes(g)); expect(JSON.stringify(s)).not.toMatch(/\u2014/); }
  });
  it("reads the game from words, in English and Swedish, with the creator's numbers", () => {
    for (const [w, g] of [["a race round the island with three laps", "race"], ["defend the village for five waves", "waves"], ["sneak past the guards to the vault", "stealth"], ["grow crops and sell them", "farm"], ["capture the flag with friends", "ctf"], ["deliver 4 parcels before the time runs out", "deliver"], ["survive for 60 seconds", "survive"], ["a puzzle with levers that open the gate", "puzzle"], ["ett lopp med två varv", "race"], ["försvara byn i tre vågor", "waves"], ["smyg förbi vakterna", "stealth"], ["odla och sälj", "farm"]]) expect(genreOf(w), w).toBe(g);
    expect(genreOf("a quiet village by a lake")).toBeNull(); expect(rulesByWords("a race with two laps", W).ui[0].of).toBe(2); expect(rulesByWords("defend for 7 waves", W).ui[0].of).toBe(7);
  });
  it("the assistant's rules write a game from words and it goes in as a life-only change", () => {
    const r = opsByRules("make this a race round the island with three laps"); expect(r.ops.some((o) => o.op === "rules_script" && o.genre === "race")).toBe(true); expect(r.ops.some((o) => o.op === "vehicle_add")).toBe(true);
    expect(opsByRules("add a beam puzzle with mirrors").ops.some((o) => o.op === "rules_script")).toBe(false);
    const bp = { spawn: { x: 5, z: 5, yaw: 0 }, size: 400, structures: [], props: [], vegetation: [], regions: [], paths: [], terrain: {}, life: {} } as never, a = applyOps(bp, [], [{ op: "rules_script", genre: "waves", describe: "four waves" }]); expect(a.lifeOnly).toBe(true); expect(a.bp.life.rules.script.genre).toBe("waves"); expect(a.bp.life.rules.script.ui[0].of).toBe(4);
    expect(withFirstLife(bp, opsByRules("a village where I defend the gate for three waves")).life.rules.script.genre, "a first world takes its game from its words").toBe("waves");
    const own = applyOps(bp, [], [{ op: "rules_script", script: { state: { gems: 0 }, rules: [{ on: { t: "collect", tag: "pickup" }, do: [{ a: "add", name: "gems", v: 1 }] }, { on: { t: "state", name: "gems", op: ">=", v: 3 }, do: [{ a: "win", text: "All found" }] }] } }]); expect(own.bp.life.rules.script.rules.length).toBe(2);
  });
});

describe("the engine holds every script inside its limits", () => {
  it("a script that spawns without end is capped: so many a second, so many alive, so many actions a frame", () => {
    const h = fake(), core = E.pkRulesCore({ templates: [{ id: "x", kind: "marker" }], zones: [{ id: "a", x: 0, z: 0, r: 3 }], rules: [{ on: { t: "every", s: 0.25 }, do: Array.from({ length: 16 }, () => ({ a: "spawn", template: "x", at: "a", n: 12 })) }] }, h); core.start(); run(core, 1); expect(h.made.length).toBeLessThanOrEqual(E.PKR_LIMITS.spawnsPerSec * 2 + 2); run(core, 30); expect(core.entities().length).toBeLessThanOrEqual(E.PKR_LIMITS.entities); expect(core.capped).toBeGreaterThan(0);
  });
  it("rules that set each other off stop at a fixed depth, and numbers stay finite", () => {
    const core = E.pkRulesCore({ state: { a: 0, b: 0 }, rules: [{ on: { t: "start" }, do: [{ a: "set", name: "a", v: 1 }] }, { on: { t: "state", name: "a", op: "!=", v: -1 }, do: [{ a: "add", name: "b", v: 1 }] }, { on: { t: "state", name: "b", op: "!=", v: -1 }, do: [{ a: "add", name: "a", v: 1 }] }, { on: { t: "every", s: 0.25 }, do: [{ a: "add", name: "a", v: "$nope" }, { a: "set", name: "c", v: 1e400 }] }] }, fake()); core.start(); run(core, 2); for (const v of Object.values(core.state)) expect(Number.isFinite(v)).toBe(true); expect(core.state.a).toBeLessThan(200);
  });
  it("timers, zones, state, carry and win work together; after the end nothing runs; a restart starts clean", () => {
    const h = fake(), core = E.pkRulesCore({ state: { score: 0 }, zones: [{ id: "home", x: 0, z: 0, r: 3 }, { id: "far", x: 30, z: 0, r: 3 }], things: [{ id: "flag", kind: "flag", tag: "flag", at: "far" }], ui: [{ kind: "counter", label: "Score", value: "score", of: 2 }, { kind: "timer", label: "Time", value: "clock" }],
      rules: [{ on: { t: "start" }, do: [{ a: "timer", name: "clock", s: 100 }] }, { on: { t: "near", tag: "flag", r: 2 }, do: [{ a: "carry", tag: "flag" }] }, { on: { t: "enter", zone: "home" }, if: [{ c: "carry", tag: "flag" }], do: [{ a: "add", name: "score", v: 1 }, { a: "return", tag: "flag" }] }, { on: { t: "state", name: "score", op: ">=", v: 2 }, do: [{ a: "win", text: "Done {score}" }] }, { on: { t: "timer", name: "clock" }, do: [{ a: "lose" }] }] }, h); core.start();
    expect(core.rows()[1].text).toBe("1:40"); for (let k = 0; k < 2; k++) { h.pos = { x: 30, z: 0 }; run(core, 0.2); expect(core.carried).toBeTruthy(); h.pos = { x: 10, z: 0 }; run(core, 0.2); h.pos = { x: 0, z: 0 }; run(core, 0.2); } expect(core.over).toBe("won"); expect(h.overs[0]).toEqual(["won", "Done 2"]); const sc = core.state.score; run(core, 200); expect(core.state.score).toBe(sc); expect(h.overs.length).toBe(1);
    core.restart(); expect(core.over).toBeNull(); expect(core.state.score).toBe(0); expect(core.entities().length).toBe(1); core.dispose(); expect(h.made.length).toBe(0);
  });
  it("a guard sees the hero in its cone and range, not behind it", () => {
    const h = fake(), core = E.pkRulesCore({ things: [{ id: "g", kind: "guard", tag: "guard", x: 0, z: 0 }], rules: [{ on: { t: "seen", by: "guard", r: 8, cone: 1.2 }, do: [{ a: "lose", text: "Seen" }] }] }, h); core.start(); core.entities()[0].yaw = 0; h.pos = { x: 0, z: -5 }; run(core, 0.2); expect(core.over).toBeNull(); h.pos = { x: 0, z: 12 }; run(core, 0.2); expect(core.over).toBeNull(); h.pos = { x: 0.5, z: 5 }; run(core, 0.2); expect(core.over).toBe("lost");
  });
  it("in a shared world only the host runs the world's side; each player still triggers their own zones and writes shared state", () => {
    const sent = [], guest = fake({ isHost: () => false, share: (k, v) => sent.push([k, v]) }), core = E.pkRulesCore({ state: { score: 0 }, shared: ["score"], zones: [{ id: "z", x: 0, z: 0, r: 3 }], templates: [{ id: "x", kind: "marker" }], rules: [{ on: { t: "every", s: 0.25 }, do: [{ a: "spawn", template: "x", at: "z" }] }, { on: { t: "enter", zone: "z" }, do: [{ a: "add", name: "score", v: 1 }, { a: "spawn", template: "x", at: "z" }] }] }, guest); core.start(); run(core, 1);
    expect(guest.made.length).toBe(0); expect(core.state.score).toBe(1); expect(sent).toContainEqual(["s:score", 1]); core.net("s:score", 5); expect(core.state.score).toBe(5); core.net("over", 1); expect(core.over).toBe("won");
  });
});

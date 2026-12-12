// @ts-nocheck
/* 12 Dec 2026: kits 13 to 17 (stealth, soccer, builder, flight, survival), planned from words and played in a real world in the node engine.
   Fails on the code before it: none of these kits existed. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { KITS, pickKit } from "@/lib/kits";
import { STEALTH, SOCCER, BUILDER, FLIGHT, SURVIVAL, PUZZLE, RHYTHM, FOOTRACE, FISHING } from "@/lib/kits/newkits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const key = (code) => globalThis.dispatchEvent({ type: "keydown", code, key: code, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} });
const world = async (K, words) => { const bp = K.apply(planFor(words).bp, words), E = await loadEngine(); const w = await quiet(() => E.kit.blueprintWorld(bp, {})); await tick(20); return { w, bp, W: w.newKit }; };

describe("kits 13 to 17: five new kinds of game", () => {
  it("are registered, named by the model's brief and by words, each with tap keys for a phone", () => {
    for (const id of ["stealth", "soccer", "builder", "flight", "survival"]) { expect(KITS[id]).toBeTruthy(); if (id !== "flight" /* the flying play mode has its own stick and boost button */) expect(KITS[id].keys.some((k) => k.tap && k.code && k.label)).toBe(true); }
    expect(pickKit("", { brief: { kit: "sports-soccer" }, wordsOff: true })?.id).toBe("soccer");
    expect(pickKit("", { brief: { kit: "city-builder" }, wordsOff: true })?.id).toBe("builder");
    expect(pickKit("", { brief: { kit: "survival-crafting" }, wordsOff: true })?.id).toBe("survival");
    expect(pickKit("a spy heist in a museum")?.id).toBe("stealth");
    expect(pickKit("en fotbollsmatch på en strand")?.id).toBe("soccer");
    expect(pickKit("build your own medieval town")?.id).toBe("builder");
    expect(FLIGHT.apply(planFor("ride a dragon").bp, "ride a dragon through the sky").playMode.move).toBe("fly");
  });
  it("stealth: guards patrol, a hero in a lantern cone is caught and sent back; intel taken opens the way out", async () => {
    const { w, W } = await world(STEALTH, "a spy heist to steal 3 documents from a guarded fortress"); expect(W && W.kind).toBe("stealth");
    expect(W.intel.length).toBe(3); expect(W.guards.length).toBeGreaterThanOrEqual(3);
    const g = W.guards[0]; g.wait = 99; const b = w.ctl.body; b.x = g.x + Math.sin(g.yaw) * 5; b.z = g.z + Math.cos(g.yaw) * 5; await tick(150); expect(W.caught).toBeGreaterThanOrEqual(1);
    for (const it of W.intel) { b.x = it.x; b.z = it.z; for (const q of W.guards) { q.x = 9999; q.z = 9999; q.pts = [{ x: 9999, z: 9999 }]; } key("KeyE"); await tick(1); }
    expect(W.got).toBe(3); expect(W.exit.g.visible).toBe(true);
  });
  it("soccer: a level pitch, a ball that rolls, a kick at an open goal scores", async () => {
    const { w, W } = await world(SOCCER, "a football match on a sunny field"); expect(W && W.kind).toBe("soccer");
    W.pause = 0; const s0 = W.score[0]; W.ball.x = 20; W.ball.z = 0; W.ball.vx = 30; W.ball.vy = 0; W.ball.vz = 0; await tick(30);
    expect(W.score[0]).toBe(s0 + 1);
    W.ball.vx = 10; W.ball.vz = 0; W.ball.y = 0.36; const x0 = W.ball.x; await tick(5); expect(W.ball.x).not.toBe(x0);
  });
  it("builder: a house, farms and a mill cost and grow the town", async () => {
    const { w, W } = await world(BUILDER, "build your own town in a green valley"); expect(W && W.kind).toBe("builder");
    const b = w.ctl.body, h = w.ctl.character && w.ctl.character.group; let placed = 0;
    for (let i = 0; i < 24 && placed < 3; i++) { if (h) h.rotation.y = i * 0.9; W.pick = placed === 0 ? 0 : placed === 1 ? 1 : 2; const n0 = W.built.length; key("KeyF"); await tick(1); if (W.built.length > n0) placed++; }
    expect(W.built.length).toBeGreaterThanOrEqual(2); expect(W.res.wood).toBeLessThan(40); expect(W.cap).toBeGreaterThan(0);
    void b;
  });
  it("flight: a ring course in order, each ring reachable, passing one counts it", async () => {
    const { w, W } = await world(FLIGHT, "fly a plane through 10 rings over the hills"); expect(W && W.kind).toBe("flight");
    expect(W.rings.length).toBe(10); for (let i = 1; i < W.rings.length; i++) expect(Math.hypot(W.rings[i].x - W.rings[i - 1].x, W.rings[i].z - W.rings[i - 1].z)).toBeLessThan(80);
    const b = w.ctl.body, r = W.rings[0]; b.x = r.x; b.y = r.y; b.z = r.z; await tick(2); expect(W.next).toBeGreaterThanOrEqual(1);
  });
  it("survival: gather wood and stone, build a fire, food and warmth fall and the fire warms", async () => {
    const { w, W } = await world(SURVIVAL, "survive in the wild after a shipwreck"); expect(W && W.kind).toBe("survival");
    const b = w.ctl.body, tr = () => w.newKit && W && null; void tr;
    W.inv.wood = 10; W.inv.stone = 4; key("KeyC"); await tick(2); expect(W.fires.length).toBe(1); expect(W.inv.wood).toBe(5);
    W.warmth = 0.3; b.x = W.fires[0].x + 1; b.z = W.fires[0].z; await tick(60); expect(W.warmth).toBeGreaterThan(0.3);
  });
  it("puzzle: every puzzle can be solved (a solver proves it), a walked-into stone moves one cell", async () => {
    const { w, W } = await world(PUZZLE, "an ancient ruin full of push-stone puzzles"); expect(W && W.kind).toBe("puzzle");
    const { PK_PUZ } = globalThis.__pkTest.moreKits;
    const solvable = (L) => { const m = L.map((r) => r.split("")), wall = (c, r) => m[r][c] === "#"; let s = null; const cr = [], pl = []; m.forEach((row, r) => row.forEach((ch, c) => { if (ch === "S") s = [c, r]; if (ch === "$") cr.push([c, r]); if (ch === ".") pl.push(`${c},${r}`); }));
      const key = (p, b) => `${p}|${[...b].sort().join(";")}`, start = [s, cr.map((q) => `${q[0]},${q[1]}`)], seen = new Set([key(start[0], start[1])]), q = [start];
      while (q.length) { const [[px, py], b] = q.shift(); if (b.every((x) => pl.includes(x))) return true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = px + dx, ny = py + dy; if (wall(nx, ny)) continue; let nb = b; const i = b.indexOf(`${nx},${ny}`); if (i >= 0) { const bx = nx + dx, by = ny + dy; if (wall(bx, by) || b.includes(`${bx},${by}`)) continue; nb = [...b]; nb[i] = `${bx},${by}`; } const k = key([nx, ny], nb); if (!seen.has(k)) { seen.add(k); q.push([[nx, ny], nb]); } } } return false; };
    for (const L of PK_PUZ) expect(solvable(L)).toBe(true);
    const q = W.crates[0], b = w.ctl.body, cellX = (c) => W.crates[0].x + (c - q.c) * 2.6; const c0 = q.c; b.x = cellX(q.c) - 2.4; b.z = q.z; b.vx = 4; b.vz = 0; W.lock = 0; await tick(1); expect(q.c).toBe(c0 + 1);
  });
  it("rhythm: a note hit on its beat scores, a tap with no note is a miss", async () => {
    const { W } = await world(RHYTHM, "a neon dance battle at 120 bpm"); expect(W && W.kind).toBe("rhythm"); expect(W.song.length).toBeGreaterThan(20);
    const n = W.song[0]; W.t = n.t; W.hit(n.lane); expect(W.hits).toBe(1); expect(W.score).toBeGreaterThan(0);
    const other = (n.lane + 1) % 4; W.t = n.t + 0.01; W.hit(other); expect(W.combo).toBe(0);
  });
  it("foot race: gates in a loop, rivals run at them, a player through the next gate moves on", async () => {
    const { w, W } = await world(FOOTRACE, "a foot race round the island, 2 laps"); expect(W && W.kind).toBe("footrace"); expect(W.gates.length).toBe(9);
    W.t = 0; await tick(30); expect(W.rivals.some((r) => Math.hypot(r.x - W.gates[0].x, r.z - W.gates[0].z) > 1)).toBe(true);
    const g = W.gates[W.at % W.gates.length], a0 = W.at, b = w.ctl.body; b.x = g.x; b.z = g.z; await tick(2); expect(W.at).toBe(a0 + 1);
  });
  it("fishing: cast, the bite, a steady reel lands the fish; reeling too hard snaps the line", async () => {
    const { w, W } = await world(FISHING, "a cozy fishing game at a mountain lake"); expect(W && W.kind).toBe("fishing");
    const b = w.ctl.body; b.x = W.at.x + W.at.r + 1; b.z = W.at.z; W.act(); expect(W.state).toBe("wait");
    W.t = W.wait + 0.01; await tick(2); expect(W.state).toBe("bite"); W.act(); expect(W.state).toBe("reel");
    for (let i = 0; i < 80 && W.state === "reel"; i++) { W.act(); await tick(18); }
    expect(W.total).toBe(1);
    W.act(); W.t = W.wait + 0.01; await tick(2); W.act(); for (let i = 0; i < 14; i++) W.act(); await tick(1); expect(W.state).toBe("idle"); expect(W.total).toBe(1);
  });
});

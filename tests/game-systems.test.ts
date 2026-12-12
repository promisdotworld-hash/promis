import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* The rules behind whole kinds of game (engine/src/91-systems.js) are pure, so they are run here for real. */
const src = fs.readFileSync("engine/src/91-systems.js", "utf8");
const { fighterSystem, creatureSystem } = new Function(`${src}; return { fighterSystem, creatureSystem };`)() as {
  fighterSystem: (o?: unknown) => any; creatureSystem: (o?: unknown) => any;
};
const run = (s: any, secs: number, inputs: (t: number) => Record<string, unknown> = () => ({})) => { for (let t = 0; t < secs; t += 1 / 60) s.step(1 / 60, inputs(t)); };

describe("platform fighter", () => {
  it("fighters land on the stage and stand there", () => {
    const s = fighterSystem(); const a = s.add({ id: "a" }); run(s, 2);
    expect(a.onGround).toBe(true); expect(a.y).toBeCloseTo(0, 3);
  });
  it("the same hit launches a fighter farther the more damage it has taken", () => {
    const dist = (pct: number) => { const s = fighterSystem(); const a = s.add({ id: "a" }), b = s.add({ id: "b" }); run(s, 2.5); b.x = a.x + 1; b.y = a.y; b.percent = pct; b.invuln = 0; a.facing = 1;
      const x0 = b.x; run(s, 0.6, (t) => ({ a: { attack: t < 0.02 ? "smash" : null } })); return b.x - x0; };
    const low = dist(0), high = dist(120); expect(low).toBeGreaterThan(0); expect(high).toBeGreaterThan(low * 2);
  });
  it("flying past a blast zone costs a stock and the last fighter standing wins", () => {
    const s = fighterSystem(); const a = s.add({ id: "a", stocks: 1 }), b = s.add({ id: "b", stocks: 1 }); run(s, 1);
    b.x = 60; s.step(1 / 60, {}); expect(b.stocks).toBe(0); expect(s.over).toBe(true); expect(s.winner).toBe("a"); void a;
  });
  it("a fighter falling beside the stage grabs the ledge and can climb back", () => {
    const s = fighterSystem({ platforms: [{ x: 0, y: 0, w: 20 }] }); const a = s.add({ id: "a" }); run(s, 1);
    a.x = 10.5; a.y = -0.5; a.vy = -2; a.onGround = false; s.step(1 / 60, {}); expect(a.ledge).not.toBeNull();
    s.step(1 / 60, { a: { x: -1 } }); expect(a.ledge).toBeNull(); expect(a.onGround).toBe(true); expect(a.y).toBe(0);
  });
  it("two jumps, then none until landing", () => {
    const s = fighterSystem(); const a = s.add({ id: "a" }); run(s, 1.5);
    s.step(1 / 60, { a: { jump: true } }); s.step(1 / 60, { a: { jump: true } }); expect(a.jumps).toBe(0); const vy = a.vy; s.step(1 / 60, { a: { jump: true } }); expect(a.vy).toBeLessThan(vy);
  });
  it("computer fighters fight each other to a finish", () => {
    const s = fighterSystem(); s.add({ id: "a", cpu: true, stocks: 1 }); s.add({ id: "b", cpu: true, stocks: 1 }); run(s, 240);
    expect(s.fighters.some((f: any) => f.percent > 0 || f.stocks < 1)).toBe(true);
  });
  it("the side camera keeps every fighter in view", () => {
    const s = fighterSystem(); const a = s.add({ id: "a" }), b = s.add({ id: "b" }); a.x = -15; b.x = 15; const f = s.frame(); expect(f.x).toBeCloseTo(0, 5); expect(f.dist).toBeGreaterThan(30);
  });
});

describe("creature collector", () => {
  const species = { emberkit: { type: "flame", hp: 39, atk: 12, def: 9, spd: 13, moves: [{ name: "Ember", type: "flame", power: 40 }] },
    sproutle: { type: "leaf", hp: 45, atk: 10, def: 10, spd: 9, moves: [{ name: "Vine", type: "leaf", power: 40 }], catchRate: 0.9 } };
  it("types decide how hard a move lands", () => {
    const c = creatureSystem({ species, seed: 7 }); expect(c.mult("flame", "leaf")).toBe(2); expect(c.mult("leaf", "flame")).toBe(0.5); expect(c.mult("plain", "leaf")).toBe(1);
  });
  it("a weakened creature is easier to catch, and a party holds six", () => {
    const c = creatureSystem({ species, seed: 7 }); const w = c.make("sproutle", 4); const full = c.catchChance(w); w.hp = 1; expect(c.catchChance(w)).toBeGreaterThan(full);
    for (let i = 0; i < 6; i++) expect(c.add(c.make("emberkit"))).toBe(true); expect(c.add(c.make("emberkit"))).toBe(false);
  });
  it("a battle is played turn by turn to a win, and the winner gains levels", () => {
    const c = creatureSystem({ species, seed: 3 }); const me = c.make("emberkit", 8); c.add(me); const b = c.battle(c.make("sproutle", 3));
    let turns = 0; while (!b.over && turns < 30) { b.act(0); turns++; } expect(b.result).toBe("won"); expect(me.level).toBeGreaterThanOrEqual(8);
  });
  it("catching in battle adds the creature to the party", () => {
    const c = creatureSystem({ species, seed: 11 }); c.add(c.make("emberkit", 10)); const wild = c.make("sproutle", 2); wild.hp = 1;
    const b = c.battle(wild, { ball: 3 }); let n = 0; while (!b.over && n < 20) { b.act("catch"); n++; } expect(b.result).toBe("caught"); expect(c.party).toContain(wild);
  });
});

describe("the kit offers them", () => {
  it("as kit.fighters and kit.creatures, and the controller has a platformer feel", () => {
    const kit = fs.readFileSync("engine/src/9-kit.js", "utf8"); expect(kit).toContain("fighters: (opts) => fighterSystem(opts)"); expect(kit).toContain("creatures: (opts) => creatureSystem(opts)"); expect(kit).toContain('o.feel === "platformer"');
  });
});

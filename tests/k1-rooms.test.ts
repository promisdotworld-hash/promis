// @ts-nocheck
/* Front K, round 1: puzzle rooms, one idea each (plates, beams, burn, chain, platforms). Every room the server makes is proved solvable by
   the solver, the engine's solver agrees, and a scripted player solves it in the engine's own room rules. Fails on the code before it:
   src/lib/kits/rooms.ts and pkRoomSolve did not exist. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { makeRoom, solve } from "@/lib/kits/rooms";

const eng = () => new Function(fs.readFileSync("engine/src/99996a-adventure.js", "utf8") + "; return { pkRoomNew, pkRoomSolve, pkRoomStep };")();
const MECHS = ["plates", "beams", "burn", "chain", "platforms"];

describe("front K: puzzle rooms", () => {
  it("makes a solvable room of every idea for many seeds, and the engine's solver agrees with the server's", () => {
    const { pkRoomSolve } = eng(); let made = 0;
    for (const m of MECHS) for (let seed = 1; seed <= 12; seed++) { const r = makeRoom(m, seed); expect(r, `${m} ${seed}`).toBeTruthy(); made++; const a = solve(r), b = pkRoomSolve(r); expect(a, `${m} ${seed}`).toBeTruthy(); expect(!!b, `engine ${m} ${seed}`).toBe(true); if (m !== "platforms") expect(a.length).toBeGreaterThan(0); }
    expect(made).toBe(60);
  });
  it("a room that cannot be solved is found out: a plate walled in, a crystal behind a wall, a platform that never reaches the far ledge", () => {
    const p = makeRoom("plates", 3); p.walls = [...p.walls, ...[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dz]) => [p.plates[0][0] + dx, p.plates[0][1] + dz])]; expect(solve(p)).toBeNull();
    const b = makeRoom("beams", 3); b.walls = [[b.crystal[0], b.crystal[1] - 1], [b.crystal[0] - 1, b.crystal[1]], [b.crystal[0] + 1, b.crystal[1]]]; expect(solve(b)).toBeNull();
    const f = makeRoom("platforms", 3); f.platform.ends = [2, 4]; expect(solve(f)).toBeNull();
  });
  it("a scripted player solves every room in the engine's own rules and the chest opens; nothing opens before", () => {
    const { pkRoomNew, pkRoomSolve, pkRoomStep } = eng();
    for (const m of MECHS) for (let seed = 1; seed <= 6; seed++) { const def = makeRoom(m, seed), r = pkRoomNew(def); pkRoomStep(r, 0.016); expect(r.solved, `${m} ${seed} solved at the start`).toBe(false);
      const moves = pkRoomSolve(def);
      for (const mv of moves) { if (mv.ride) { let t = 0; while (r.phase > 0.01 && t < 20) { pkRoomStep(r, 0.05); t += 0.05; } /* wait at the near ledge */ while (r.phase < 1 && t < 40) { pkRoomStep(r, 0.05, { ride: true }); t += 0.05; } pkRoomStep(r, 0.05, { ride: true }); } else pkRoomStep(r, 0.3, mv); }
      expect(r.solved, `${m} ${seed}`).toBe(true); expect(r.events).toContain("solved"); }
  });
});

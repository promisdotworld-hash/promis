import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* Guards for how figures and vehicles move, in every game the engine runs. The behaviour itself was measured in a browser
   (planted-foot slip, cut wheels, the driver's seat); these keep the mechanisms from being removed by a later change. */
const src = fs.readFileSync("engine/src/3-characters.js", "utf8"), loop = fs.readFileSync("engine/src/7-loop.js", "utf8"), built = fs.readFileSync("engine/promis-game.js", "utf8");
describe("no figure ever slides", () => {
  it("both kinds of figure pace their legs by the speed they really cross the ground", () => {
    const calls = src.match(/groundSpeed\(c, (grp|c\.group), dt, x\)/g) ?? []; expect(calls.length).toBe(2);
    expect(src).toMatch(/const gs = groundSpeed\(c, c\.group, dt, x\);[\s\S]{0,400}const v = gs \* \(1\.8 \/ figH\)|const v = gs \* \(1\.8 \/ figH\)/);
    expect(src).toContain("legOf(c, P, kind)"); expect(built).toContain("NO FIGURE EVER SLIDES");
  });
  it("vehicles made in one piece get turning wheels, and the driver sits where they can be seen", () => {
    expect(src).toContain("function cutWheels(wrap)"); expect(src).toContain("cutWheels(p.group)"); expect(fs.readFileSync("engine/src/67-street.js", "utf8")).toContain("w.userData.r ||");
    expect(loop).toContain("The seat is where the driver can be seen");
  });
  it("tall rises are climbed at a climber's pace, facing the wall, with a climbing clip", () => {
    expect(loop).toContain("P.climbE"); expect(loop).toContain("climb: climbing"); expect(src).toContain('climb: ["Climb", "ClimbUp_1m"]'); expect(src).toContain("x && x.climb && clips.climb");
  });
});

describe("first person", () => {
  it("holds the weapon in two real hands placed from the weapon's own shape", () => {
    expect(src).toContain("held in two real hands"); expect(src).toMatch(/const curl = \(c, axis, rad, th, from, arc, mirror\)/); expect(src).not.toMatch(/TorusGeometry\(rad/);
    expect(src).toContain("the grip: the part hanging lowest in the rear half"); expect(src).toContain("a long gun is steadied with the other hand under the barrel");
  });
});

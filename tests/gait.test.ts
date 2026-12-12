import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* No foot slides. Measured in a headless browser on a library figure 1.8 m tall (scripts/_pt: the speed of the ball of the planted foot
   over the ground): before, 2.66 m/s at a 3 m/s jog and 4.77 at 5.4 m/s, because the jog and sprint clips were paced as if they covered
   3 and 5.5 m/s when they cover 5.7 and 8.5. After: 0.08 at a 1.4 m/s walk, 0.11 at 3, 0.14 at 5 (forwards, sideways and backwards alike),
   0.25 at a 7.8 m/s sprint. These guards keep the measured paces and the rules that made sideways and backwards movement the same. */
const ch = fs.readFileSync("engine/src/3-characters.js", "utf8"), kit = fs.readFileSync("engine/src/9-kit.js", "utf8"), actor = fs.readFileSync("engine/src/93-actor.js", "utf8");
describe("gaits keep pace with the ground", () => {
  it("each library gait is played at the speed it really covers", () => {
    expect(ch).toContain("const GAIT = { walk: 1.0, jog: 5.7, sprint: 8.5, toJog: 2.4, toSprint: 7.4 };");
    expect(ch).toContain("v / GAIT.walk)"); expect(ch).toContain("v / GAIT.jog)"); expect(ch).toContain("v / GAIT.sprint)"); expect(ch).not.toMatch(/ts = v \/ (1\.25|3|5\.5);/);
  });
  it("the legs go where the body moves and the chest is twisted onto the aim, for the player and for every brain", () => {
    expect(kit).toContain("function stride(st, g, moveYaw, aimYaw, speed, dt)"); expect(kit.match(/stride\(/g)!.length).toBeGreaterThanOrEqual(3);
    expect(ch).toContain("const twistPose = (ang) =>"); expect(ch).toContain("if (libAim) twistPose(");
  });
  it("a gun is never aimed through the body, the support hand lands on the barrel, and a shot is a kick that fades", () => {
    expect(ch).toContain("behind = bl > 0.5 &&"); expect(ch).toContain("as far along the barrel as the arm really reaches"); expect(kit).toContain("a._swing = Math.max(0, (a._swing || 0) - dt * 5)");
  });
  it("an armed player is seen over the shoulder, so the crosshair is never on their own back", () => {
    expect(kit).toContain("sh = o.shoulder || 0"); expect(kit).toContain("if (o.aim && !first)"); expect(fs.readFileSync("engine/kit-demos/ridgeline.js", "utf8")).toContain("aim: true, shoulder: 0.75");
  });
  it("legs never freeze after a quick stop and go (the cause of every slide when keys were changed fast)", () => {
    /* Measured in the real game, holding each key combination for 2.4 s after a stop: before, the run clip stood at time 0 and a planted foot
       moved at the body's full 5.0 m/s for W+D, W+fire, S, D and every other combination after the first; after, 0.20 to 0.23 m/s for all of them. */
    expect(ch).toContain("const i = LY.old.findIndex((q) => q.clip === clip); if (i >= 0) { LY.base = LY.old.splice(i, 1)[0];");
    expect(ch).toContain("if (!LY.base.lo.isRunning() || !LY.base.up.isRunning())"); expect(ch).toContain("gives the legs back the moment the body moves");
    expect(ch).toContain("c._airT > 0.09"); expect(kit).toMatch(/\(b\.onGround && ny - gr < (\(o2\.step \|\| 0\.45\)|snapD)\)/); /* fixer 2 widened the snap for running downhill (snapD is at least the step) */
  });
  it("every play-test watches the feet and reports frozen legs as an error", () => {
    const pt = fs.readFileSync("src/lib/playtest.ts", "utf8"); expect(ch).toContain("globalThis.__PROMIS_SLIP && FEET"); expect(pt).toContain("globalThis.__PROMIS_SLIP={d:0,t:0,m:0,s:0};"); expect(pt).toContain("their legs did not move");
  });
  it("the brains move at paces the gaits cover", () => {
    for (const m of actor.matchAll(/walk: ([\d.]+), run: ([\d.]+)/g)) { expect(+m[1]).toBeLessThanOrEqual(2.3); expect(+m[2]).toBeGreaterThanOrEqual(2); }
  });
});

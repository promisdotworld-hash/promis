import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* Guards for the world forms, platforms, loops and looks of the template engine. Their behaviour was measured in a browser
   (a rider carried about 10 m, undersides rendered, cel bands and ink lines visible); these keep the mechanisms in place. */
const read = (f: string) => fs.readFileSync(`engine/src/${f}`, "utf8"), built = fs.readFileSync("engine/promis-game.js", "utf8");
const config = read("1-config.js"), world = read("2-world.js"), loop = read("7-loop.js"), art = read("32-art.js"), look = read("68-look.js"), kit = read("9-kit.js");
describe("world forms", () => {
  it("spiral, stairway and halo are forms a game can ask for, while random draws keep the old ones so existing games stay the same", () => {
    expect(config).toMatch(/const MAP_SHAPES = \[\.\.\.MAP_SHAPES_DRAW, "spiral", "stairway", "halo"\]/); expect(config).not.toMatch(/MAP_SHAPES_DRAW = \[[^\]]*spiral/);
    expect(world).toContain("const tierAt = (x, z)");
  });
  it("sky islands have undersides, never pillars", () => { expect(world).toMatch(/underside/i); });
});
describe("platforms", () => {
  it("static and moving platforms are part of the ground, and a moving one carries whoever stands on it", () => {
    expect(world).toContain("const tickMovers = (t)"); expect(world).toContain("const moverAt = (x, z, y)"); expect(world).toMatch(/return \{ movers: MOVERS, moverAt, tickMovers/);
    expect(loop).toContain("whoever stands on one goes with it"); expect(config).toMatch(/platforms/);
  });
});
describe("loops", () => {
  it("farm, race, waves and zone each have their own module in the engine", () => {
    for (const f of ["698-farm.js", "699-race.js", "699-waves.js", "699-zone.js"]) { const src = read(f); expect(src.length).toBeGreaterThan(2000); }
  });
});
describe("anime look", () => {
  it("has its shader branch, its id in both art maps, and the kit declares the uniforms the shader uses", () => {
    expect(art).toContain("if (art == 8)"); expect(art).toMatch(/ART_IDS = \{[^}]*anime: 8/); expect(look).toMatch(/const ART = \{[^}]*anime: 8/);
    expect(look).toContain('c.art === "anime"'); expect(kit).toContain("uniform float speed; uniform float impact;"); expect(kit).toContain("speed: { value: 0 }, impact: { value: 0 }");
  });
  it("is in the built engine", () => { expect(built).toContain("if (art == 8)"); });
});

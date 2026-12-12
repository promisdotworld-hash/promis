import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* The cinematic look and the character upgrades. Their pictures were checked in headless screenshots; these keep the mechanisms in place. */
const read = (f: string) => fs.readFileSync(`engine/src/${f}`, "utf8"), cine = read("33-cinema.js"), kit = read("9-kit.js"), game = read("5-game.js"), world = read("2-world.js"), look = read("68-look.js"), ch = read("3-characters.js"), cfg = read("1-config.js");
describe("cinematic look", () => {
  it("is an art style in both engines", () => {
    expect(cfg).toMatch(/"anime", "cinematic"\]\.includes\(raw\.art\)/); expect(read("32-art.js")).toMatch(/ART_IDS = \{[^}]*cinematic: 9/); expect(look).toMatch(/cinematic: 9 \}\[c\.art\]/);
    expect(game).toContain('c.art === "cinematic" && !top ? cinema('); expect(kit).toContain('o.art === "cinematic" || (o.art === "anime" && o.world !== "plain") ? cinema(');
  });
  it("lights the world from its sky, tones with AgX and draws light shafts toward the sun in both post pipelines", () => {
    expect(cine).toContain("pm.fromScene(s, 0.02);"); expect(cine).toContain("scene.environment = rt.texture"); expect(cine).toContain("THREE.AgXToneMapping");
    expect(look).toContain('CINE_RAYS_GLSL("b1")'); expect(look).toContain("c += cineRays(uv);"); expect(kit).toContain('CINE_RAYS_GLSL("bl")'); expect(kit).toContain("+ cineRays(uv);");
  });
  it("grows wind-blown grass whose blades bend the same way in the world, are lit on both faces and part around the player", () => {
    expect(cine).toContain("transpose(im3) * wo"); expect(cine).toContain("normal = normalize(vNormal);"); expect(cine).toContain("near * t * 0.5"); expect(kit).toContain("grass(g) { return cine && g && g.heightAt ? cine.grass(g) : null; }");
  });
  it("gives template land smooth normals and blended colours, and kit land grain", () => {
    expect(world).toContain('const CINE_T = c.art === "cinematic" && !blocks;'); expect(world).toContain("flatShading: !CINE_T"); expect(kit).toContain("if (o.grain) {");
  });
});
describe("characters", () => {
  it("crouch, walk backwards and aim guns with library skeletons too", () => {
    expect(ch).toContain('crouch: ["Crouch", "Crouch_Idle_Loop"], crouchWalk: ["Crouch_Walk", "Crouch_Fwd_Loop"]'); expect(ch).toContain("x && x.back && st !== \"idle\""); expect(ch).toContain("arm_r: lb.upperarm_r, forearm_r: lb.lowerarm_r");
    expect(ch).toContain("(ownRig || libAim) && AIM && hand && c.weaponKind === \"gun\"");
  });
  it("are driven by their brains through kit.drive", () => { expect(kit).toContain("function drive(a, ch, dt, o = {})"); expect(kit).toContain("actors: (o) => actorSystem(o), drive,"); });
  it("the Ridgeline proof uses all of it", () => { const r = fs.readFileSync("engine/kit-demos/ridgeline.js", "utf8"); for (const k of ['art: "cinematic"', "kit.actors(", "kit.drive(", "stage.grass(", "grain: true"]) expect(r).toContain(k); });
});

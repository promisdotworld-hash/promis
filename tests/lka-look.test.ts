// @ts-nocheck
/* LOOK-A: the cinematic picture for every world. Owner, live: "dehär känns väldigt billigt". Before LOOK-A: no environment light outside the
   cinematic art, no ambient occlusion, one colour curve for every style, a two-colour sky with no sun, clouds or stars. These fail on the
   files before LOOK-A: engine/src/33c-look-pipe.js did not exist, the stage had no look, no depth target and no grade. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";

const src = fs.readFileSync("engine/src/33c-look-pipe.js", "utf8");
const L = new Function(src + "; return { PK_GRADE, pkGradeOf, pkPostPlan, PK_AO_FS, PK_AO_BLUR_FS, PK_SKY_FS, PK_GRADE_GLSL };")();

describe("LOOK-A: the passes a frame draws, by quality", () => {
  it("light draws the scene and the composite only; balanced adds a quarter-size AO and bloom; lush a half-size AO", () => {
    const g = L.pkGradeOf("cinematic", "realistic");
    expect(L.pkPostPlan("light", g).passes).toEqual(["scene", "composite"]);
    const b = L.pkPostPlan("balanced", g); expect(b.passes).toEqual(["scene", "ao", "ao-blur-h", "ao-blur-v", "bloom-h", "bloom-v", "composite"]); expect(b.aoScale).toBe(4);
    expect(L.pkPostPlan("lush", g).aoScale).toBe(2);
    for (const q of ["light", "balanced", "lush"]) expect(L.pkPostPlan(q, g).passes.length).toBeLessThanOrEqual(7); /* the frame budget: never more than seven passes */
  });
  it("pixel and PS1 looks keep their flat retro light: no occlusion at any quality", () => {
    for (const art of ["pixel", "psx"]) expect(L.pkPostPlan("lush", L.pkGradeOf(art)).ao).toBe(false);
  });
});

describe("LOOK-A: a grade per style", () => {
  it("every art has a grade; styles lean it their way and stay in range", () => {
    for (const art of ["toon", "anime", "clean", "cinematic", "painted", "ink", "noir", "synth", "pixel", "psx"]) { const g = L.pkGradeOf(art); for (const k of ["con", "sat", "warm", "lift", "gain", "ao", "rad", "env"]) expect(Number.isFinite(g[k]), `${art}.${k}`).toBe(true); expect(g.con).toBeGreaterThan(0.9); expect(g.con).toBeLessThan(1.3); }
    expect(L.pkGradeOf("toon", "candy").sat).toBeGreaterThan(L.pkGradeOf("toon").sat);
    expect(L.pkGradeOf("cinematic", "gothic").warm).toBeLessThan(0);
    expect(L.pkGradeOf("cinematic", "gothic").sat).toBeLessThan(1);
    expect(L.pkGradeOf("cinematic", "realistic").ao).toBeGreaterThan(L.pkGradeOf("anime").ao); /* realism takes rich contact shadow, anime stays clean */
    expect(L.pkGradeOf("clean", null, 9).sat).toBeLessThanOrEqual(1.4);
  });
  it("the shaders: occlusion from depth with view-space normals that never darkens the sky; a sky with sun, clouds and stars only at night", () => {
    expect(L.PK_AO_FS).toMatch(/dFdx/); expect(L.PK_AO_FS).toMatch(/d >= 0\.99999/); expect(L.PK_AO_FS).toMatch(/smoothstep\(140\.0, 60\.0/);
    expect(L.PK_AO_BLUR_FS).toMatch(/abs\(dd - d0\)/); /* the blur follows the depth: no halo over an edge */
    expect(L.PK_SKY_FS).toMatch(/pow\(sd, 900\.0\)/); expect(L.PK_SKY_FS).toMatch(/night > 0\.5/); expect(L.PK_SKY_FS).toMatch(/fbm/);
    expect(L.PK_GRADE_GLSL).toMatch(/vec3 pkGrade/);
  });
});

describe("LOOK-A: the art bible drives the look (LOOK-C's bp.art)", () => {
  const bible = (mood, accent, theme = "x") => ({ v: 1, theme, mood, palette: [{ role: "ground", hex: "#ffc6dc" }, { role: "accent", hex: accent }, { role: "sky", hex: "#6ec3ff" }], light: { sky: ["#6ec3ff", "#d8f1ff"], fog: "#ffe3ef", fogDensity: 0.002, sunColor: "#ffd98a", sunEl: 40, exposure: 1.1, saturation: 1.1 } });
  it("mood bends the grade: uneasy cools and deepens, warm lamplight warms, bright lifts the colour", () => {
    const base = L.pkGradeOf("cinematic"), dark = L.pkGradeOf("cinematic", null, null, bible("overcast, uneasy, quiet", "#ff0000")), warm = L.pkGradeOf("cinematic", null, null, bible("warm lamplight, drifting steam", "#ff0000"));
    expect(dark.warm).toBeLessThan(base.warm); expect(dark.sat).toBeLessThan(L.pkGradeOf("cinematic", null, null, bible("calm", "#ff0000")).sat); expect(warm.warm).toBeGreaterThan(base.warm);
    expect(L.pkGradeOf("toon", null, null, bible("bright, playful, saturated", "#ff0000")).sat).toBeGreaterThan(L.pkGradeOf("toon").sat);
  });
  it("the palette's accent tints the bloom, and the theme picks the style's leaning when the style is not named", () => {
    expect(L.pkGradeOf("toon", null, null, bible("x", "#ff5d8f")).bloomTint).toBe("#ff5d8f");
    expect(L.pkGradeOf("toon").bloomTint).toBe(null);
    expect(L.pkGradeOf("cinematic", null, null, bible("x", "#ff5d8f", "steampunk")).warm).toBeGreaterThan(L.pkGradeOf("cinematic").warm);
  });
  it("in the engine: the bible's sun colour lights the world and its ground colour is the hemisphere's bounce", async () => {
    const E = await loadEngine(), { bp } = planFor("a kart race through a candy kingdom"); bp.art = bible("bright, playful, saturated", "#ff5d8f", "candy");
    const w = await E.kit.blueprintWorld(bp, {}); await tick(4);
    expect(w.stage.look.grade.bloomTint).toBe("#ff5d8f");
    expect(w.stage.sun.color.getHexString()).toBe("ffd98a");
    expect(w.stage.hemi.groundColor.r).toBeGreaterThan(w.stage.hemi.groundColor.b); /* the pink ground's warm bounce, not a blue one */
  }, 120000);
});

describe("LOOK-A: in the engine", () => {
  it("every world's stage carries its style's grade, a depth target for the occlusion and the pass plan of its quality", async () => {
    const E = await loadEngine(), { bp } = planFor("a kart race through a candy kingdom"); bp.render = { ...(bp.render || {}), art: "toon", style: "candy" };
    const w = await E.kit.blueprintWorld(bp, {}); await tick(10);
    const look = w.stage.look; expect(look).toBeTruthy();
    expect(look.grade.sat).toBeCloseTo(L.pkGradeOf("toon", "candy", bp.style.saturation).sat, 5);
    const p = look.plan(); expect(p.passes[0]).toBe("scene"); expect(p.passes[p.passes.length - 1]).toBe("composite");
    expect(p.passes.length).toBeLessThanOrEqual(7);
  }, 120000);
});

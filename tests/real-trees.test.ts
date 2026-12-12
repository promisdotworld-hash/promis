// @ts-nocheck
/* 11 Dec 2026, the owner: a snow world's forest was drawn cones. A forest with no model of its own is Promis's own modelled nature, drawn
   trees only in a drawn look or when the model cannot load (the harness cannot load them: the drawing stands in, as the fallback must). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
describe("real trees", () => {
  it("pines, broadleaf trees, palms and bushes map to modelled nature; drawn looks keep drawn trees; a failed load falls back", () => {
    const s = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(s).toMatch(/pine: "cc0:tree-pine"/); expect(s).toMatch(/round: "cc0:tree-common"/); expect(s).toMatch(/palm: "cc0:island-tree-real"/); expect(s).toMatch(/bush: "cc0:bush-flowers"/);
    expect(s).toMatch(/drawnLook = \/anime\|toon/); expect(s).toMatch(/if \(sc && meshes\) \{ if \(bp\.motion[\s\S]{0,500}REAL_PLANT/);
    expect(s.indexOf("REAL_PLANT")).toBeLessThan(s.indexOf("const g = bpwTreeCells(kit.animeTrees("));
  });
});

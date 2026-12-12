// @ts-nocheck
/* Loop round 7, front W: the eyes draw the wild places from above (SEE=1 draws all sixty into node_modules/.promis-harness/see-wild; without it, three). */
import { describe, it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { planFor, draw, slug } from "./harness/see-world";
import { WILD } from "./harness/wild-places";
describe("the eyes see a free place", () => {
  it("draws each wild place with its forms", async () => { const dir = "node_modules/.promis-harness/see-wild"; mkdirSync(dir, { recursive: true }); const from = +(process.env.SEE_FROM || 0), list = process.env.SEE ? WILD.slice(from, from + 12) : [WILD[0], WILD[5], WILD[4]];
    for (const [w] of list) { const { bp } = planFor(w), script = bp.terrain.format.script, png = await draw(w, bp, script, 560); expect(png.length).toBeGreaterThan(8000); expect((script.forms || []).length).toBeGreaterThan(5); writeFileSync(`${dir}/${slug(w)}.png`, png); } }, 160000);
});

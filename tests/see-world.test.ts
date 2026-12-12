// @ts-nocheck
/* Runs the loop's eyes: SEE=1 npx vitest run tests/see-world.test.ts  (pictures and numbers under node_modules/.promis-harness/see/).
   Without SEE it only checks that the eyes work on one idea, so the suite stays fast. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { seeAll, IDEAS } from "./harness/see-world";

describe("the loop's eyes", () => {
  it("draws worlds from above and measures them", async () => { const ideas = process.env.SEE ? (process.env.SEE_IDEAS ? process.env.SEE_IDEAS.split("|") : IDEAS) : [IDEAS[0]];
    const rows = await seeAll(ideas, process.env.SEE ? "node_modules/.promis-harness/see" : "node_modules/.promis-harness/see-smoke", process.env.SEE_SEED ? Number(process.env.SEE_SEED) : undefined);
    expect(rows.length).toBe(ideas.length); if (!process.env.SEE) { expect(rows[0].error).toBeUndefined(); expect(rows[0].buildings).toBeGreaterThan(0); expect(fs.existsSync("node_modules/.promis-harness/see-smoke/sheet.jpg")).toBe(true); }
    console.log("SEE " + rows.map((r) => r.error ? `${r.words}: ERROR ${r.error.slice(0, 120)}` : `${r.words} | ${r.name} ${r.size}m | b${r.buildings} n60:${r.near60} models:${r.distinctModels} ov:${r.overlap} off:${r.offLand} wet:${r.wet} br:${r.bridges} | plants ${r.plants} props ${r.props} | ${r.look.ground}/${r.look.plants}/${r.look.grade}/${r.look.weather || "-"} | ${r.settle.join("+") || "-"} | ${r.review}`).join("\nSEE "));
  }, 170000);
});

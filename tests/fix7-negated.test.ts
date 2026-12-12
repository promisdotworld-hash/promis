/* Fixer F7 (third start): what the creator says a world must NOT have is never built. The live sci-fi colony ended
   "...under a pale orange sky, no island"; the reviewer's rules claimed "the land is archipelago" from it and the free fixes laid one. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { scriptByRules, recipeOf, withoutNegated } from "@/lib/visual/worldscript-plan";
import { claimsByRules } from "@/lib/review/index";

const scifi = JSON.parse(readFileSync("tests/fixtures/live-scifi-vision.json", "utf8"));

describe("fixer F7, words that say no", () => {
  it("the owner's sci-fi sentence makes no island claim and no island land", () => {
    expect(claimsByRules(scifi.message).map((c) => c.text).join(" ")).not.toMatch(/archipelago|island/);
    expect(recipeOf(scifi.message)).not.toMatch(/archipelago|island/);
  });
  it("a village with no river and no castle is neither", () => {
    const w = "a village with no river and no castle"; expect(recipeOf(w)).not.toBe("castle");
    expect(claimsByRules(w).map((c) => c.text).join(" ")).not.toMatch(/castle|river/);
    expect((scriptByRules(w, 1).water ?? []).some((x) => x.kind === "river")).toBe(false);
  });
  it("Swedish says no too, and plain words are kept", () => {
    expect(withoutNegated("en by utan flod")).not.toMatch(/flod/); expect(withoutNegated("a desert canyon with a river")).toBe("a desert canyon with a river");
    expect(withoutNegated("a town not on an island")).not.toMatch(/island/); expect(withoutNegated("noisy markets and a north gate")).toBe("noisy markets and a north gate");
  });
});

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { scriptByRules, rulingWords, againstWords, recipeOf, scriptFromWords } from "@/lib/visual/worldscript-plan";
import { worldBrief } from "@/lib/creation/vision";

const live = JSON.parse(readFileSync("tests/fixtures/live-canyon-vision.json", "utf8"));
const brief = worldBrief(live.message, live.vision);

describe("the creator's own sentence says what the place is (fixer F3, the owner's live canyon)", () => {
  it("the live brief: one phrase of the vision (a sun low in the sky) no longer makes floating ruins of a desert canyon", () => {
    expect(brief).toMatch(/low in the sky/);
    expect(rulingWords(brief)).toBe("a desert canyon with a river");
    expect(recipeOf(brief)).toBe("canyon");
    const s = scriptByRules(brief, 186802);
    expect(s.name).toBe("canyon"); expect(s.void).toBeFalsy();
    expect(s.water.some((w) => w.kind === "river")).toBe(true);
    expect(["sand", "dirt", "redrock", "dust", "rock"]).toContain(s.look!.ground);
    expect(["cacti", "palms", "none", "dead"]).toContain(s.look!.plants);
    expect(s.theme).toContain("desert"); expect(s.theme).not.toContain("snow"); expect(s.theme).not.toContain("underground");
    expect(againstWords(s, brief)).toEqual([]);
  });
  it("a sentence that names no place lets the vision say it, by what it speaks of most", () => {
    const b = worldBrief("a game about a girl who carries water", live.vision);
    expect(recipeOf(b)).toMatch(/^(canyon|river)$/);
  });
  it("a planner's land that says the opposite of the sentence is not used: the rules lay the place", async () => {
    const floating = { v: 1, size: 520, name: "floating", void: true, masses: [{ shape: "ellipse", x: 0, z: 0, rx: 70, rz: 48, y: 0 }], ops: [{ op: "noise", scale: 30, amp: 1 }], water: [], links: [], settle: [{ kind: "farms", x: 0, z: 0, r: 40 }], zones: [], spawn: { x: 0, z: 0 }, look: { ground: "moss", plants: "round", density: 0.5, grade: "sunny" } };
    expect(againstWords(floating as never, brief).length).toBeGreaterThan(1);
    const r = await scriptFromWords(brief, { seed: 7, call: (async () => ({ input: floating })) as never });
    expect(r.by).toBe("rules"); expect(r.why).toMatch(/against the creator's words/); expect(r.script.name).toBe("canyon");
  });
});

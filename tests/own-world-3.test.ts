// @ts-nocheck
/* Loop round 3, front W: near-synonyms are still two places; thin lands are filled. Each test fails on the round 2 code. */
import { describe, it, expect } from "vitest";
import { scriptByRules, landUse } from "@/lib/visual/worldscript-plan";
import { unreached } from "@/lib/visual/worldscript";

const names = (s) => s.zones.map((q) => q.name), kinds = (s) => s.settle.map((t) => t.kind);
describe("two ideas of one kind are two places", () => {
  it("a pirate cove is a hideout (short quay, shacks up the slope, no fort); a pirate harbour keeps its fort", () => { for (const seed of [2, 8]) { const cove = scriptByRules("a pirate cove with a lighthouse", seed), hb = scriptByRules("a pirate harbour", seed);
      expect(names(cove)).not.toContain("the fort"); expect(names(cove)).toContain("the smugglers' shacks"); expect(kinds(cove).slice(0, 2)).toEqual(["harbour", "ribbon"]); expect(cove.settle[0].r).toBeLessThan(hb.settle[0].r); expect(names(hb)).toContain("the fort"); expect(unreached(cove)).toEqual([]); } });
  it("a lunar mining outpost is a camp by one big pit, a moon base is rows of modules", () => { for (const seed of [2, 8]) { const out = scriptByRules("a lunar mining outpost", seed), base = scriptByRules("a moon base", seed);
      expect(kinds(out).slice(0, 2)).toEqual(["farms", "ribbon"]); expect(names(out)).toContain("the mining pit"); expect(names(out)).toContain("the crew huts"); expect(kinds(base)[0]).toBe("grid"); expect(out.ops.some((o) => o.op === "crater" && o.r >= 38)).toBe(true); expect(unreached(out)).toEqual([]); } });
  it("a market town has the river through it and a bridge; a walled town has the river past its wall", () => { for (const seed of [2, 8]) { const mk = scriptByRules("a medieval market town by a river", seed), wl = scriptByRules("a medieval walled town", seed);
      const rz = (s) => Math.hypot(...s.water.find((q) => q.kind === "river").pts[2]); expect(Math.abs(rz(mk))).toBeLessThan(45); expect(Math.abs(rz(wl))).toBeGreaterThan(90); expect(mk.links.length).toBeGreaterThan(0); expect(names(mk)).toContain("the town bridge"); expect(kinds(mk)[0]).toBe("radial"); expect(kinds(mk)).toContain("ribbon"); expect(kinds(wl)[0]).toBe("walled"); expect(unreached(mk)).toEqual([]); } });
  it("a ninja village in a bamboo forest grows bamboo and is small; a dwarven mine grows nothing", () => { const nj = scriptByRules("a ninja village in a bamboo forest", 3); expect(nj.look.plants).toBe("bamboo"); expect(nj.settle[0].r).toBeLessThanOrEqual(30); expect(scriptByRules("a dwarven mine under a mountain", 3).look.plants).toBe("none"); expect(scriptByRules("a cave of crystals", 3).look.plants).toBe("crystals"); });
  it("a cyber slum is laid tight under its road: no empty blocks round it", () => { for (const seed of [2, 8]) { const s = scriptByRules("a cyber slum under a highway", seed); expect(s.size).toBeLessThanOrEqual(300); expect(landUse(s)).toBeGreaterThanOrEqual(0.5); expect(s.decks?.length).toBe(1); expect(Math.abs(s.decks[0].a[0])).toBeLessThan(s.size / 2); expect(unreached(s)).toEqual([]); } });
});

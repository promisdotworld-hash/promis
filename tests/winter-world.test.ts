/* A snowy world is white on the ground, not only on its peaks: the creator's own words decide it, and frost powers or a frost giant alone do not. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom, winterWorld } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";

const plan = (prompt: string, env: Record<string, unknown> = { terrain: "coast", water: "sea" }) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3; };

describe("winter worlds", () => {
  it("knows a snowy world from its words, in English and Swedish, and not from frost powers or a frost giant", () => {
    for (const y of ["A viking kingdom on a snowy fjord coast", "winter village", "en snöig by i norr", "Vinterland med vargar", "arctic research base", "frozen lake town", "a blizzard on the peak"]) expect(winterWorld(y), y).toBe(true);
    for (const n of ["a desert with a frost giant boss", "my hero has frost and ice powers", "pirate harbour", "a tropical island with ice cream stands", "frostjätte i en grön dal"]) expect(winterWorld(n), n).toBe(false);
  });
  it("a snowy world: snow-white ground down to the shore, dark pines, falling snow, no grass blades and nothing pink", () => {
    const bp = plan("A viking kingdom on a snowy fjord coast: a longhouse village by the water, a frost giant on the mountain, snowstorm at night");
    expect(light(bp.palette.grass!)).toBeGreaterThan(215); expect(light(bp.terrain.colors.low)).toBeGreaterThan(215); expect(light(bp.palette.foliage!)).toBeLessThan(90);
    expect(bp.terrain.format?.snow).toBeLessThan(3); expect(bp.effects.grass).toBe(false); expect(bp.effects.particles).toBe("snow");
    expect(bp.vegetation.some((v) => v.family === "blossom")).toBe(false);
  });
  it("a green world is left as it was", () => {
    const bp = plan("a pirate harbour town where my hero has frost powers"), lock = bp.palette;
    expect(light(lock.grass!)).toBeLessThan(200); expect(bp.effects.grass).toBe(true); expect(bp.terrain.format!.snow).toBeGreaterThan(40);
  });
});

import { describe, expect, it } from "vitest";
import { modelsPrice } from "@/lib/game-models";

describe("3D models are priced with a 60% margin over what they cost to make", () => {
  it("never charges under the listed price", () => { expect(modelsPrice([{}], 1, 1)).toBe(1); expect(modelsPrice([], 2, 1)).toBe(2); });
  it("a full game of models with a hero costs at least 2.5 times what fal charges for it", () => {
    const models = [{ hero: true, kind: "character" }, ...Array.from({ length: 24 }, () => ({ kind: "prop" }))], cost = 0.415 + 24 * 0.06, credits = modelsPrice(models, 1, 1, {});
    expect(credits).toBeGreaterThanOrEqual(Math.ceil(cost * 2.5));
  });
  it("follows the credit's dollar value", () => { const m = [{ hero: true, kind: "character" }, ...Array.from({ length: 24 }, () => ({ kind: "prop" }))]; expect(modelsPrice(m, 1, 0.5, {})).toBeGreaterThanOrEqual(modelsPrice(m, 1, 1, {}) * 2 - 1); });
});

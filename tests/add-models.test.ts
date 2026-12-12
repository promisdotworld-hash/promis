import { describe, it, expect } from "vitest";
import { addModels, readManifest } from "@/lib/game-models";
const game = `/* PROMIS_3D {"style":{"world":"a sunny arena on a floating island"},"models":[{"id":"hero","kind":"character","subject":"a young runner in a red jacket","hero":true}]} */\nimport x from "y";`;
describe("a change adds new generated models", () => {
  it("appends them to the list, keeps the rest of the file and makes ids unique", () => {
    const r = addModels(game, [{ id: "Bitcoin Coin", kind: "prop", subject: "a thick gold coin with the orange Bitcoin B symbol" }, { id: "hero", kind: "prop", subject: "a red soda can with a white wave logo" }, { id: "x", kind: "nope", subject: "bad kind entry" }]);
    expect(r.added.map((m) => m.id)).toEqual(["bitcoin-coin", "hero-2"]);
    const man = readManifest(r.code)!; expect(man.models.map((m) => m.id)).toEqual(["hero", "bitcoin-coin", "hero-2"]); expect(man.models[0].hero).toBe(true);
    expect(r.code.endsWith('\nimport x from "y";')).toBe(true);
  });
  it("leaves a game without a list alone", () => { expect(addModels("let a = 1;", [{ id: "a", kind: "prop", subject: "a wooden crate" }]).added).toEqual([]); });
});

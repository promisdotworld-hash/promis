import { describe, expect, it } from "vitest";
import { specOf } from "@/lib/stage/spec";
describe("the model's \"level\" stands only for a shooter", () => {
  const W = "A bright low-poly fantasy adventure across several worlds joined by portals, with villages, quest lines and a boss in every world";
  it("an adventure with several worlds is the open world, whatever stage the model named", () => {
    expect(specOf(W, { stage: "level", genre: "fantasy adventure", camera: "first", verbs: ["explore", "quest"] }).stage).toBe("open");
    expect(specOf(W, { stage: "level", genre: "shooter", verbs: ["shoot"] }).stage).toBe("open"); // the words describe an adventure and name no shooting
  });
  it("a shooter keeps its level", () => {
    expect(specOf("a first person shooter in a castle", {}).stage).toBe("level");
    expect(specOf("defend the fort from raiders", { stage: "level", genre: "shooter", verbs: ["shoot"] }).stage).toBe("level");
  });
});

import { describe, it, expect } from "vitest";
import { afterBuild, type PhasePlan } from "@/lib/phases";

describe("the phase plan of a large change", () => {
  const plan: PhasePlan = { goal: "Make everything realistic", total: 3, done: 1, rest: ["Materials", "Weather"] };
  it("starts when the director splits a request", () => expect(afterBuild(null, null, ["Materials", "Weather"], "Make everything realistic", false)).toEqual(plan));
  it("moves on with each phase and ends after the last", () => {
    const two = afterBuild(plan, plan, undefined, "Materials", false); expect(two).toEqual({ ...plan, done: 2, rest: ["Weather"] });
    expect(afterBuild(two, two!, undefined, "Weather", false)).toBeNull();
  });
  it("survives automatic fixes and ends on any other request", () => {
    expect(afterBuild(plan, null, ["x"], "Fix these problems", true)).toBe(plan);
    expect(afterBuild(plan, null, undefined, "Make the hero red", false)).toBeNull();
  });
});

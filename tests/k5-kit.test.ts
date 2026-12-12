// @ts-nocheck
/* Front K5: the horde is kit 5 in the registry: the brief's "survivors" and plain words pick it, a place noun never does, and applying it
   lays the arena. Fails on the code before it: the registry had no horde. */
import { describe, it, expect } from "vitest";
import { KITS, pickKit, applyKit } from "@/lib/kits";
import { planFor } from "./harness/see-world";

describe("front K5: the horde in the kit registry", () => {
  it("is kit 5, picked by the brief and by its words, never by a place noun", () => {
    expect(KITS.horde.n).toBe(5); expect(pickKit("anything", { brief: { kit: "survivors" } })?.id).toBe("horde");
    expect(pickKit("survive the zombie night in a neon city")?.id).toBe("horde"); expect(pickKit("överlev zombienatten i en neonstad")?.id).toBe("horde");
    expect(pickKit("hold out against endless slime hordes in a crystal cave")?.id).toBe("horde");
    expect(pickKit("a neon city in the rain")?.id).not.toBe("horde"); expect(pickKit("a crystal cave deep underground")?.id).not.toBe("horde");
  });
  it("applying it lays the arena on the blueprint", () => {
    const w = "survive the zombie night in a neon city", bp = applyKit(planFor(w).bp, w);
    expect(bp.kit).toBe("horde"); expect(bp.horde.R).toBeGreaterThanOrEqual(30); expect(bp.horde.blocks.length).toBeGreaterThan(4); expect(bp.horde.foeWord).toBe("zombies");
  });
});

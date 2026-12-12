// @ts-nocheck
/* Front K7: the cozy farm is kit 7 in the registry, chosen from the brief ("cozy-farm") or from words that ask for farming, never from a place
   noun alone, and it does not take worlds that belong to the other kits. Fails on the code before it: there was no farm kit. */
import { describe, it, expect } from "vitest";
import { pickKit, applyKit, KITS } from "@/lib/kits";
import { planFor } from "./harness/see-world";

describe("front K7: the farm kit in the registry", () => {
  it("chosen from the brief, from farming words in English and Swedish, never from a place noun alone, and never over another kit's own words", () => {
    expect(KITS.farm.n).toBe(7); expect(pickKit("anything", { brief: { kit: "cozy-farm" } }).id).toBe("farm"); expect(pickKit("anything", { brief: { kit: "farm" } }).id).toBe("farm");
    for (const w of ["a cozy farm on a turtle's back", "en mysig gård på en sköldpaddas rygg", "grow magical pumpkins in a sleepy valley village", "odla grönsaker i en dal", "harvest crops by the sea"]) expect(pickKit(w)?.id).toBe("farm");
    for (const w of ["a quiet barn by the river", "a village with a mill", "a castle garden", "an old farmhouse museum", "a stable full of horses"]) expect(pickKit(w)?.id).not.toBe("farm");
    expect(pickKit("a kart race through a candy kingdom").id).toBe("kart"); expect(pickKit("a cowboy life on a ranch by the red mesas").id).toBe("western"); expect(pickKit("an adventure in a green valley with ruins to explore").id).toBe("adventure");
    const bp = applyKit(planFor("a cozy farm on a turtle's back").bp, "a cozy farm on a turtle's back"); expect(bp.kit).toBe("farm"); expect(bp.farm.plots.length).toBe(16);
  });
});

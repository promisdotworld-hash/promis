// @ts-nocheck
/* Front K, round 1: the kit framework. Fails on the code before it: src/lib/kits did not exist, a world had no kit and no feel checks. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { KITS, pickKit, applyKit, roomsSolvable } from "@/lib/kits";
import { planFor } from "./harness/see-world";

describe("front K: the kit framework", () => {
  it("has the kart as kit 1 and the adventure as kit 2, each with needs, a space, controller settings, a HUD and feel checks that point at real tests", () => {
    expect(KITS.kart.n).toBe(1); expect(KITS.adventure.n).toBe(2);
    for (const k of [KITS.kart, KITS.adventure]) { /* the kits this front made; others (kit 3 by front K3) carry their own tests */ expect(k.needs.length).toBeGreaterThan(2); expect(k.hud.length).toBeGreaterThan(0); expect(k.feel.length).toBeGreaterThan(2); for (const f of k.feel) expect(fs.existsSync(f.test), f.test).toBe(true); }
  });
  it("is chosen by the brief first, then the game plan, then words that ask for a kind of game, never by a place noun", () => {
    expect(pickKit("a quiet village", { brief: { kit: "adventure" } })?.id).toBe("adventure");
    expect(pickKit("a quiet village", { plan: { kit: "kart" } })?.id).toBe("kart");
    expect(pickKit("a floating island kingdom where I climb, glide and solve shrines")?.id).toBe("adventure");
    expect(pickKit("ett svävande ö-rike där jag klättrar, glidflyger och löser helgedomar")?.id).toBe("adventure");
    expect(pickKit("an adventure in a green valley with ruins to explore")?.id).toBe("adventure");
    expect(pickKit("a kart race through a candy kingdom")?.id).toBe("kart");
    for (const w of ["a medieval walled town", "a desert canyon with a river", "a sci-fi mining colony"]) expect(pickKit(w)).toBeNull();
  });
  it("lays the adventure kit into a planned world: points of interest and solvable puzzle rooms; the plain world is left as it is", () => {
    const w = "an adventure in a green valley with ruins to explore", bp = applyKit(planFor(w).bp, w);
    expect(bp.kit).toBe("adventure"); expect(bp.adventure.pois.length).toBeGreaterThan(2); expect(bp.adventure.rooms.length).toBeGreaterThan(0); expect(roomsSolvable(bp.adventure)).toBe(true);
    const plain = planFor("a medieval walled town").bp; expect(applyKit(plain, "a medieval walled town")).toBe(plain);
  });
});

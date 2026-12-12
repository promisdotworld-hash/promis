// @ts-nocheck
/* OWN-FIRST (11 Dec 2026, the owner): "the most important is that they get a character and a weapon of their own in a game like Shattermoon or
   Spellshot, and in a car game a really unique car of their own; after that our own assets for everything else, or the cheap maker for houses".
   So the hero and the main weapon (or, in a road race, the player's own car) are always made at full quality, outside the first world's money,
   and the target pays for what comes after. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planAssets } from "@/lib/assets/plan";
import { pricesOf } from "@/lib/visual/produce";
import { kitCast, OWN_FIRST } from "@/lib/kits/cast";
import { tripoKey, viewsFor } from "@/lib/assets/views";
import { pick } from "@/lib/assets/cache";

const ENV = { OPENAI_API_KEY: "o", TRIPO_API_KEY: "t", FAL_KEY: "f" };
const props = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w-thing-${i}`, kind3d: i % 3 ? "prop" : "building" }));
describe("OWN-FIRST: what is the player's own is always made first", () => {
  it("an adventure: the hero and the weapon are made whatever the target, and the target still buys cheap things after them", () => {
    const gens = [{ id: "w-hero", kind3d: "character", hero: true }, { id: "w-play-weapon", kind3d: "prop" }, { id: "w-villager", kind3d: "character" }, ...props(12)];
    const p = pricesOf(ENV), plan = planAssets(gens, p, { targetUsd: 0.5 }), ids = plan.lines.map((l) => l.id);
    expect(ids).toContain("w-hero"); expect(ids).toContain("w-play-weapon"); expect(plan.lines.find((l) => l.id === "w-hero")!.how).toBe("figure");
    expect(plan.sheet.length, "cheap houses and things after them, on the target's own money").toBeGreaterThan(0);
    const old = planAssets(gens, p, { targetUsd: 0.5, ownFirst: false }); expect(old.lines.map((l) => l.id)).not.toContain("w-hero"); /* the old way still there */
  });
  it("a road race: the player's own car is made by the best maker, first; the hero is not forced (the player drives)", () => {
    const words = "A road racing game round a mountain lake at sunset: sports cars, rivals who race back";
    const cast = kitCast("kart", {} as never, words); expect(cast.map((c) => c.id)).toEqual(["race-car"]); expect(cast[0].kind3d).toBe("vehicle"); expect(cast[0].forward).toBe("len-z"); expect(cast[0].first).toBe(true);
    expect(kitCast("kart", {} as never, "a candy kart race").map((c) => c.id)).toContain("kart-kart");
    const car = { id: "w-kit-race-car", kind3d: "vehicle" }; expect(OWN_FIRST.test(car.id)).toBe(true); expect(tripoKey(car)).toBe(true);
    const gens = [car, { id: "w-hero", kind3d: "character", hero: true }, ...props(10)], plan = planAssets(gens, pricesOf(ENV), { targetUsd: 0.4 }), ids = plan.lines.map((l) => l.id);
    expect(ids).toContain("w-kit-race-car"); expect(plan.lines.find((l) => l.id === "w-kit-race-car")!.how).toBe("tripo"); expect(ids).not.toContain("w-hero");
  });
  it("the engine wears the made car over Promis's GT, its length along the road", () => {
    const pm = fs.readFileSync("engine/src/99998m-play-mode.js", "utf8"), km = fs.readFileSync("engine/src/99990k-kit-models.js", "utf8");
    expect(pm).toContain('g.userData.kitCast = "race-car"'); expect(km).toContain('c.forward === "len-z"');
  });
  it("a figure is drawn alone; the views stay for the car", () => { expect(viewsFor({ id: "w-hero", hero: true, kind3d: "character" }, ENV)).toBe(1); expect(viewsFor({ id: "w-kit-race-car", kind3d: "vehicle" }, ENV)).toBe(4); });
  it("CHAR-Q: a figure is taken from the cache only when Tripo made it; a thing from any maker", () => {
    const e = (o: object) => ({ key: "k", kind: "model", project: "p", id: "w-x", owner: "me", shared: false, at: "", ...o });
    expect(pick({ k: [e({ rigged: true })] } as never, "k", "me")).toBeNull(); expect(pick({ k: [e({ rigged: true, maker: "trellis" })] } as never, "k", "me")).toBeNull();
    expect(pick({ k: [e({ rigged: true, maker: "tripoV31" })] } as never, "k", "me")).toBeTruthy(); expect(pick({ k: [e({ rigged: false })] } as never, "k", "me")).toBeTruthy();
  });
});

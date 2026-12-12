// @ts-nocheck
/* Loop round 6, front W: the sentence's own ground, light, names and size. Seven new grounds and four new lights are asked for by the words, a
   named place is named by its theme, a cove or a crash site is small, and palms stand round the water of an oasis. Each test fails on the round 5 code. */
import { describe, it, expect } from "vitest";
import { scriptByRules } from "../src/lib/visual/worldscript-plan";
import { SURFACES, GRADES, WorldScript } from "../src/lib/visual/worldscript";
import { planFor, firstView, IDEAS } from "./harness/see-world";
const S = (w, seed = 5) => scriptByRules(w, seed), names = (s) => [...s.zones.map((q) => q.name), ...(s.marks || []).map((m) => m.name)];

describe("the sentence picks its own ground and light", () => {
  it("pasture, heath, red rock, trail dust, paddy, gingerbread and shell sand; tropic, dusty, crisp and Mars light", () => {
    const want = [["a farm valley with a windmill", "meadow", null], ["a harbour below a castle hill", "heath", "crisp"], ["a mesa pueblo", "redrock", null], ["a wild west main street", "dust", "dusty"], ["rice terraces with a shrine", "paddy", null], ["a gingerbread village", "biscuit", null], ["a pirate harbour", "shell", "tropic"], ["a frozen lake town", "ice", "crisp"], ["a martian mining colony", null, "mars"], ["a jungle temple", null, "tropic"], ["a mountain monastery", null, "crisp"], ["a desert oasis town", "sand", "dusty"], ["a crater colony", "dust", null]];
    for (const [w, ground, grade] of want) { const L = S(w).look; if (ground) expect(L.ground, w).toBe(ground); if (grade) expect(L.grade, w).toBe(grade); expect(WorldScript.safeParse(S(w)).success, w).toBe(true); }
    for (const g of ["meadow", "heath", "redrock", "dust", "paddy", "biscuit", "shell"]) { expect(SURFACES[g]).toBeTruthy(); expect(SURFACES[g].low).toMatch(/^#[0-9a-f]{6}$/); } for (const g of ["tropic", "dusty", "crisp", "mars"]) { expect(GRADES[g].sky.length).toBe(2); expect(GRADES[g].sun).toBeGreaterThan(1); /* day in every light */ }
    /* the old pairs are apart: the walled town keeps its grass, the cove its rock and golden light, the viking snow its overcast */ expect(S("a medieval walled town").look.ground).toBe("grass"); expect(S("a pirate cove with a lighthouse").look.ground).toBe("rock"); expect(S("a viking village in the snow").look.grade).toBe("overcast"); expect(S("a desert oasis town").look.plants).toBe("palms");
    /* the blueprint wears the colours */ const bp = planFor("a mesa pueblo").bp; expect(bp.terrain.surface.ground).toBe("redrock"); expect(bp.terrain.colors.low).not.toBe(planFor("a desert oasis town").bp.terrain.colors.low); expect(bp.terrain.colors.low).toMatch(/^#[0-9a-f]{6}$/); const m = planFor("a martian mining colony").bp; expect(m.style.sky).toEqual(GRADES.mars.sky); expect(m.style.time).toBe("day"); });
  it("names come from the theme: a pirate cove has sea names and its own marks, a crash site no caravanserai, Mars its own works", () => {
    const cove = names(S("a pirate cove with a lighthouse")), hb = names(S("a pirate harbour")), ship = names(S("a crashed starship in the dunes")), oasis = names(S("a desert oasis town")), mars = names(S("a martian mining colony")), crater = names(S("a crater colony"));
    expect(cove.some((n) => /pylon|tanks|works|dig\b|depot|array/.test(n))).toBe(false); expect(cove).toContain("the lighthouse"); expect(cove).not.toContain("the gallows point"); expect(hb).toContain("the gallows point");
    expect(ship).not.toContain("the caravanserai"); expect(oasis).toContain("the caravanserai"); expect(ship.some((n) => /beacon|crane/.test(n))).toBe(true); expect(mars).not.toContain("the antenna farm"); expect(mars).not.toContain("the drill tower"); expect(crater).toContain("the drill tower");
    const shared = (a, b) => a.filter((n) => b.includes(n)).length; expect(shared(ship, oasis)).toBeLessThanOrEqual(1); expect(shared(mars, crater)).toBeLessThanOrEqual(1); });
  it("a cove, a temple, a mining camp and a crash site are small; a town is as big as its streets", () => { const n = (w) => planFor(w).bp.structures.filter((q) => q.kind !== "bridge").length;
    expect(S("a pirate cove with a lighthouse").houses).toBe(26); expect(S("a crashed starship in the dunes").houses).toBe(14); expect(S("a jungle temple").houses).toBe(16); expect(S("a martian mining colony").houses).toBe(30); expect(S("a medieval walled town").houses).toBeUndefined();
    expect(n("a pirate cove with a lighthouse")).toBeLessThanOrEqual(31); expect(n("a crashed starship in the dunes")).toBeLessThanOrEqual(18); expect(n("a jungle temple")).toBeLessThanOrEqual(22); /* C15: still its 16 houses; with no outlying hamlets its outlying places are named places, and one more of them stands as a landmark (21) */ expect(n("a pirate harbour")).toBeGreaterThan(36); expect(n("a medieval walled town")).toBeGreaterThan(34); }, 60000);
});

describe("the first view is not hemmed in", () => {
  it("in a ring of houses the start steps aside to open ground, nothing stands in the way of the view, and the place is still before it", () => {
    for (const w of ["rice terraces with a shrine", "a lunar mining outpost", "a samurai castle town on terraces", "a viking fjord"]) { const bp = planFor(w).bp, sp = bp.spawn, fx = Math.sin(sp.yaw), fz = Math.cos(sp.yaw), B = bp.structures.filter((q) => q.kind !== "bridge");
      expect(B.filter((q) => Math.hypot(q.x - sp.x, q.z - sp.z) < 15).length, w + ": houses round the start").toBeLessThan(3);
      const inWay = B.filter((q) => { const dx = q.x - sp.x, dz = q.z - sp.z, al = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx), rad = (q.size || 6) * 0.5; return al > 0 && al - rad < 13 && off < rad + 2; }); expect(inWay.length, w + ": a house in the way").toBe(0);
      const v = firstView(bp); expect(v.builds + v.marks * 3, w).toBeGreaterThanOrEqual(5); expect(v.crowd, w).toBe(0); }
    /* the start stays near its place: never more than fifty metres from where the script set it */ for (const w of IDEAS.slice(0, 12)) { const { bp, script } = planFor(w); if (script.rooms?.length) continue; expect(Math.hypot(bp.spawn.x - script.spawn.x, bp.spawn.z - script.spawn.z), w).toBeLessThan(50); } }, 60000);
});

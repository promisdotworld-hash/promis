// @ts-nocheck
/* Front K8: kit 8, tower defence: the plan. The kit is picked by its words and the brief, never by a place noun alone; the place and what is
   defended come from the words; the lanes walk over dry walkable ground from gates out on the land to the core (no point of a lane in water or
   off the walkable ground), 50 to 195 m long; the build spots stand beside the lanes, never on them; the lanes are readable from the angled
   camera (nothing stands, grows or lies on a lane, a spot or the core, and the camera is the iso play mode). Fails on the code before it: there
   was no tower defence kit. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { TOWERS, makeTowers, towersPlace, coreName, laneD, coverOf } from "@/lib/kits/towers";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";

const SENTENCES = ["defend the crystal from goblins in a canyon", "försvara kristallen mot troll i en kanjon", "hold the castle gate against waves of skeletons", "a tower defense game with two lanes", "försvara byn mot vargar"];

describe("front K8: the tower defence plan", () => {
  it("is asked for by its words, never by a place noun alone; place and core from the words", () => {
    for (const w of [...SENTENCES, "tower defence on a space station", "tornförsvar i en snöig skog", "protect the well from raiders"]) expect(TOWERS.words.test(w), w).toBe(true);
    for (const w of ["a castle on a hill", "a canyon with a river", "a crystal cave deep underground", "a lighthouse by the sea", "a tower in the clouds", "survive the zombie night in a neon city"]) expect(TOWERS.words.test(w), w).toBe(false);
    expect(towersPlace(SENTENCES[0])).toBe("canyon"); expect(towersPlace(SENTENCES[2])).toBe("castle"); expect(towersPlace("defend the reactor from drones on a space station")).toBe("scifi");
    expect(coreName(SENTENCES[0], "canyon")).toBe("the crystal"); expect(coreName(SENTENCES[1], "canyon")).toBe("the crystal"); expect(coreName(SENTENCES[2], "castle")).toBe("the castle gate"); expect(coreName("a tower defense game", "field")).toBe("the crystal");
  });

  it("lays lanes over dry walkable ground to the core, spots beside them, and clears them so they read from above", () => {
    for (const w of SENTENCES) {
      const p = planFor(w).bp, { towers: T, bp } = makeTowers(p, w), F = fieldOf(scriptOf(p)), sp = p.spawn;
      expect(T.lanes.length, w).toBeGreaterThan(0); expect(T.core.x).toBe(sp.x); expect(T.core.z).toBe(sp.z);
      for (const L of T.lanes) {
        expect(L.len, w).toBeGreaterThanOrEqual(50); expect(L.len, w).toBeLessThanOrEqual(195);
        const last = L.pts[L.pts.length - 1]; expect(Math.hypot(last[0] - T.core.x, last[1] - T.core.z)).toBeLessThan(1);
        for (const [x, z] of L.pts) { const q = F.at(x, z); expect(F.wet[q], `${w}: lane in water at ${x},${z}`).toBe(0); expect(F.walk[q] || Math.hypot(x - T.core.x, z - T.core.z) < 6, `${w}: off the ground at ${x},${z}`).toBeTruthy(); }
        for (let i = 1; i < L.pts.length; i++) expect(Math.hypot(L.pts[i][0] - L.pts[i - 1][0], L.pts[i][1] - L.pts[i - 1][1])).toBeLessThanOrEqual(4.5);
      }
      expect(T.spots.length, w).toBeGreaterThanOrEqual(10);
      for (const q of T.spots) { for (const L of T.lanes) expect(laneD(L.pts, q.x, q.z), w).toBeGreaterThan(T.width / 2 + 1.5); expect(q.cover).toBe(coverOf(T.lanes, q.x, q.z, 11)); }
      for (const a of T.spots) for (const b of T.spots) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(4.9);
      /* readable from above: nothing stands, grows or lies on a lane, a spot or the core */
      const on = (x, z, pad) => T.lanes.some((L) => laneD(L.pts, x, z) < T.width / 2 + pad) || T.spots.some((q) => Math.hypot(q.x - x, q.z - z) < 2.2 + pad);
      for (const q of bp.structures) expect(on(q.x, q.z, (q.size || 6) / 2), `${w}: ${q.kind} on a lane`).toBe(false);
      for (const v of bp.vegetation || []) for (const s of v.spots || []) expect(on(s[0], s[1], 0.5), `${w}: a plant on a lane`).toBe(false);
      for (const q of bp.props) expect(on(q.x, q.z, 0.5)).toBe(false);
      expect((bp.life?.foes || []).length).toBe(0);
    }
  }, 120000);

  it("the kit lays itself in with the angled camera, and the words' own foes name the waves", () => {
    const w = SENTENCES[0], bp = TOWERS.apply(planFor(w).bp, w);
    expect(bp.kit).toBe("towers"); expect(bp.towers.foeWord).toBe("goblins"); expect(bp.playMode.camera).toBe("iso"); expect(bp.playMode.move).toBe("walk");
    expect(makeTowers(planFor(SENTENCES[1]).bp, SENTENCES[1]).towers.foeWord).toBe("trolls"); expect(makeTowers(planFor(SENTENCES[2]).bp, SENTENCES[2]).towers.foeWord).toBe("skeletons");
    expect(makeTowers(planFor(SENTENCES[3]).bp, SENTENCES[3]).towers.lanes.length).toBe(2);
  }, 60000);

  it("is registered: picked by its words and by the brief's kit, never takes another kit's sentences", async () => {
    const { pickKit, KITS } = await import("@/lib/kits");
    expect(KITS.towers.id).toBe("towers");
    for (const w of ["defend the crystal from goblins in a canyon", "försvara kristallen mot troll i en kanjon", "hold the castle gate against waves of skeletons", "a tower defense game with two lanes"]) expect(pickKit(w).id).toBe("towers");
    expect(pickKit("a quiet meadow", { brief: { kit: "tower-defence" } }).id).toBe("towers");
    const others = { "survive the zombie night in a neon city": "horde", "a mini battle royale on an island": "royale", "a cozy farm by the river": "farm", "race karts round a volcano": "kart" };
    for (const [w, k] of Object.entries(others)) expect(pickKit(w)?.id).not.toBe("towers");
    for (const w of ["a canyon at sunset", "a castle on a hill", "a crystal cave"]) expect(pickKit(w)?.id).not.toBe("towers");
  });
});

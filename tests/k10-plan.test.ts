// @ts-nocheck
/* Front K10: kit 10, the mini MOBA: the plan. The kit is picked by its words and the brief, never by a place noun alone; one lane for a duel,
   three lanes with a jungle between them otherwise; two bases with a core, towers along each lane, camps in the jungle; the place's look comes
   from the words (jungle temple, sky citadel, neon arena); the lanes lie on dry walkable ground, nothing stands on them, and the camera is the
   angled click-to-move play mode. Fails on the code before it: there was no MOBA kit. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { MOBA, makeMoba, mobaTheme, mobaTeam, mobaDifficulty, laneD } from "@/lib/kits/moba";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";

const SENTENCES = ["a three-lane battle of mages in a jungle temple", "en trefilig magikerstrid i ett djungeltempel", "a 1v1 lane duel in a sky citadel", "a moba in a neon arena", "push the lanes and destroy their core in the desert"];

describe("front K10: the MOBA plan", () => {
  it("is asked for by its words, never by a place noun alone; lanes, theme and difficulty from the words", () => {
    for (const w of [...SENTENCES, "a MOBA with towers and minions", "three-lane hero battle on a snowy mountain", "en moba med minioner och torn"]) expect(MOBA.words.test(w), w).toBe(true);
    for (const w of ["a jungle temple", "a sky citadel above the clouds", "a neon arena at night", "a castle with towers on a hill", "a quiet lane through the village", "a 1v1 duel in an arena", "defend the crystal from goblins"]) expect(MOBA.words.test(w), w).toBe(false);
    expect(mobaTheme(SENTENCES[0])).toBe("jungle"); expect(mobaTheme(SENTENCES[1])).toBe("jungle"); expect(mobaTheme(SENTENCES[2])).toBe("sky"); expect(mobaTheme(SENTENCES[3])).toBe("neon");
    expect(mobaTeam(SENTENCES[0])).toBe(3); expect(mobaTeam(SENTENCES[1])).toBe(3); expect(mobaTeam(SENTENCES[2])).toBe(1); expect(mobaTeam("en mot en i en moba")).toBe(1);
    expect(mobaDifficulty("an easy moba")).toBe("easy"); expect(mobaDifficulty("a brutal moba")).toBe("hard"); expect(mobaDifficulty(SENTENCES[0])).toBe("normal");
  });

  it("lays bases, lanes, towers and camps on dry walkable ground and clears them so they read from above", () => {
    for (const w of SENTENCES) {
      const p = planFor(w).bp, { moba: M, bp } = makeMoba(p, w), s = scriptOf(p), F = s && !s.rooms?.length ? fieldOf(s) : null;
      expect(M.bases.length).toBe(2); expect(M.lanes.length, w).toBe(mobaTeam(w) === 1 ? 1 : 3); expect(M.towers.length).toBe(M.lanes.length * 4);
      expect(M.camps.length, w).toBe(mobaTeam(w) === 1 ? 0 : 6); expect(M.walkable, w).toBeGreaterThanOrEqual(0.9);
      for (const L of M.lanes) { const a = L.pts[0], b = L.pts[L.pts.length - 1]; expect(Math.hypot(a[0] - M.bases[0].x, a[1] - M.bases[0].z)).toBeLessThan(0.5); expect(Math.hypot(b[0] - M.bases[1].x, b[1] - M.bases[1].z)).toBeLessThan(0.5); expect(L.len).toBeGreaterThan(60);
        for (let i = 1; i < L.pts.length; i++) expect(Math.hypot(L.pts[i][0] - L.pts[i - 1][0], L.pts[i][1] - L.pts[i - 1][1])).toBeLessThanOrEqual(4.5);
        let ok = 0; for (const [x, z] of L.pts) { const q = F ? F.at(x, z) : 0; if (!F || (F.walk[q] && !F.wet[q])) ok++; } expect(ok / L.pts.length, w).toBeGreaterThanOrEqual(0.85); }
      for (const t of M.towers) expect(Math.min(...M.lanes.map((L) => laneD(L.pts, t.x, t.z)))).toBeLessThan(0.5);
      for (const team of [0, 1]) for (let li = 0; li < M.lanes.length; li++) expect(M.towers.filter((t) => t.team === team && t.lane === li).map((t) => t.tier).sort()).toEqual([1, 2]);
      for (const c of M.camps) for (const L of M.lanes) expect(laneD(L.pts, c.x, c.z), `${w}: camp on a lane`).toBeGreaterThan(6);
      expect(new Set(M.camps.map((c) => c.kind))).toEqual(new Set(M.camps.length ? ["red", "blue", "gold"] : []));
      const box = M.half + 6; for (const q of bp.structures) expect(Math.abs(q.x - M.cx) < box && Math.abs(q.z - M.cz) < box, `${w}: ${q.kind} inside the map`).toBe(false);
      for (const v of bp.vegetation || []) for (const sp of v.spots || []) for (const L of M.lanes) expect(laneD(L.pts, sp[0], sp[1]), `${w}: a plant on a lane`).toBeGreaterThan(3);
      expect((bp.life?.foes || []).length).toBe(0);
    }
  }, 120000);

  it("the kit lays itself in: the start in the first base, the angled click-to-move camera, the place named by the words", () => {
    const w = SENTENCES[0], bp = MOBA.apply(planFor(w).bp, w);
    expect(bp.kit).toBe("moba"); expect(bp.playMode.camera).toBe("iso"); expect(bp.playMode.move).toBe("click"); expect(bp.moba.name).toMatch(/Vines/);
    expect(Math.hypot(bp.spawn.x - bp.moba.bases[0].x, bp.spawn.z - bp.moba.bases[0].z)).toBeLessThan(0.01);
    expect(MOBA.apply(planFor(SENTENCES[2]).bp, SENTENCES[2]).moba.name).toMatch(/Sky Citadel/); expect(MOBA.feel.map((f) => f.id)).toEqual(["skillshot", "waves", "length", "skill"]);
  }, 60000);

  it("is registered: picked by its words and by the brief's kit, never takes another kit's sentences", async () => {
    const { pickKit, KITS } = await import("@/lib/kits");
    expect(KITS.moba.id).toBe("moba");
    for (const w of SENTENCES) expect(pickKit(w)?.id, w).toBe("moba");
    expect(pickKit("a quiet meadow", { brief: { kit: "moba" } })?.id).toBe("moba");
    const others = { "defend the crystal from goblins in a canyon": "towers", "a mini battle royale on an island": "royale", "survive the zombie night in a neon city": "horde", "race karts round a volcano": "kart", "an anime fight in a dojo": "anime-arena", "a 1v1 duel in an arena": "anime-arena" };
    for (const [w, k] of Object.entries(others)) { expect(pickKit(w)?.id, w).not.toBe("moba"); expect(pickKit(w)?.id, w).toBe(k); }
    for (const w of ["a jungle temple", "a sky citadel", "a neon arena", "a castle with towers"]) expect(pickKit(w)?.id).not.toBe("moba");
  });
});

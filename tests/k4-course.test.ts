// @ts-nocheck
/* Front K4: kit 4, the obby course on paper. The generator lays sections that rise in difficulty with a checkpoint each, a start and a finish
   arch and gems off the path, themed by the words; the solver proves every jump with the controller's own jump (gravity 26, hang and fall boost
   as engine/src/9-kit.js); the margins shrink along the course; the kit is picked from the brief or words that ask for an obstacle course or a
   platformer, never from a place noun. Fails on the code before it: there was no obby kit, no course and no solver. */
import { describe, it, expect } from "vitest";
import { makeCourse, solveCourse, repair, reach, apex, jumpMargin, marginAt, themeOf, JUMP, OBBY } from "@/lib/kits/obby";
import { pickKit, applyKit, KITS } from "@/lib/kits";

const SENTENCES = ["a rainbow obstacle course in the clouds", "en regnbågsbana bland molnen", "a lava parkour tower with moving platforms", "an obby through a candy factory"];

describe("front K4: the obby course", () => {
  it("lays a course for each sentence that the solver proves, with a checkpoint per section, a start, a finish arch and gems off the path", () => {
    for (const w of SENTENCES) {
      const c = makeCourse(w), r = solveCourse(c);
      expect(r.fails, w).toEqual([]); expect(r.ok).toBe(true);
      expect(c.sections.length).toBeGreaterThanOrEqual(8);
      expect(c.pieces.filter((p) => p.kind === "start")).toHaveLength(1); expect(c.pieces.filter((p) => p.kind === "finish")).toHaveLength(1);
      expect(c.pieces.filter((p) => p.kind === "check")).toHaveLength(c.sections.length);
      for (const e of c.edges) if (e.kind === "jump" || e.kind === "ride" || e.kind === "bounce") expect(e.margin, `${w} ${e.from}->${e.to}`).toBeGreaterThanOrEqual(0);
      /* gems are off the path: none sits on a piece's top */
      expect(c.gems.length).toBeGreaterThan(0);
      for (const g of c.gems) expect(c.pieces.some((p) => p.kind !== "lava" && Math.abs(g.x - p.x) < p.w / 2 - 0.2 && Math.abs(g.z - p.z) < p.d / 2 - 0.2 && Math.abs(g.y - p.y) < 1.2), g.id).toBe(false);
      expect(c.par).toBeGreaterThan(20); expect(c.stars[0]).toBeLessThan(c.stars[1]);
    }
  });

  it("themes and sections follow the words", () => {
    expect(themeOf("a rainbow obstacle course in the clouds")).toBe("clouds"); expect(themeOf("a lava parkour tower")).toBe("lava"); expect(themeOf("an obby through a candy factory")).toBe("candy"); expect(themeOf("a neon platformer")).toBe("neon"); expect(themeOf("a jungle obby")).toBe("jungle"); expect(themeOf("an obstacle course")).toBe("rainbow");
    expect(makeCourse("a lava parkour tower with moving platforms").sections.map((s) => s.kind)).toEqual(expect.arrayContaining(["mover", "lava"]));
    expect(makeCourse("an obby through a candy factory").sections.map((s) => s.kind)).toContain("belt");
    /* every kind of piece the brief lists appears across the four courses */
    const kinds = new Set(SENTENCES.flatMap((w) => makeCourse(w).sections.map((s) => s.kind)));
    for (const k of ["steps", "beam", "mover", "vanish", "belt", "bounce", "spinner", "hammer", "wall", "lava"]) expect(kinds.has(k), k).toBe(true);
  });

  it("the difficulty ramps: the margin a section is built to shrinks, and so do the measured jump margins", () => {
    expect(marginAt(0)).toBeGreaterThan(marginAt(0.5)); expect(marginAt(0.5)).toBeGreaterThan(marginAt(1)); expect(marginAt(1)).toBeGreaterThan(0.3);
    for (const w of SENTENCES) { const c = makeCourse(w), m = c.sections.map((s) => s.margin); for (let i = 1; i < m.length; i++) expect(m[i]).toBeLessThanOrEqual(m[i - 1]);
      const jumps = c.edges.filter((e) => e.kind === "jump"), n = Math.floor(jumps.length / 3), mean = (a) => a.reduce((s, e) => s + e.margin, 0) / a.length;
      expect(mean(jumps.slice(0, n)), w).toBeGreaterThan(mean(jumps.slice(-n))); }
  });

  it("the jump model is the controller's and the solver refuses what it cannot jump, then repair makes it jumpable", () => {
    expect(JUMP).toMatchObject({ speed: 8, jump: 11, g: 28 }); expect(apex()).toBeGreaterThan(2); expect(apex()).toBeLessThan(2.6);
    expect(reach(0)).toBeGreaterThan(reach(1.5)); expect(reach(apex() + 0.1)).toBe(0); expect(jumpMargin(reach(0), 0)).toBeLessThan(0);
    const c = makeCourse("a rainbow obstacle course in the clouds"), e = c.edges.find((q) => q.kind === "jump" && q.rise === 0), b = c.pieces.find((p) => p.id === e.to), a = c.pieces.find((p) => p.id === e.from);
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); for (const p of c.pieces.slice(c.pieces.indexOf(b))) { p.x += (dx / L) * 4; p.z += (dz / L) * 4; } /* a gap 4 m too wide */
    expect(solveCourse(c).ok).toBe(false); const r = repair(c); expect(r.ok, r.fails.join("; ")).toBe(true);
  });

  it("is asked for by words for an obstacle course or a platformer, never by a place noun, and lays its course into a world", () => {
    expect(OBBY.id).toBe("obby"); expect(OBBY.n).toBe(4);
    for (const w of SENTENCES) expect(OBBY.words.test(w), w).toBe(true);
    for (const w of ["a village in the clouds", "a candy kingdom", "a lava volcano island", "a kart race through a candy kingdom", "en by bland molnen"]) expect(OBBY.words.test(w), w).toBe(false);
    const bp = OBBY.apply({ structures: [], props: [], vegetation: [], spawn: { x: 0, z: 0 } }, "a rainbow obstacle course in the clouds"); expect(bp.kit).toBe("obby"); expect(bp.obby.pieces.length).toBeGreaterThan(20);
  });
  it("is registered as kit 4: picked from the brief (\"platformer\") or the words, never from a place noun, and laid by applyKit", () => {
    expect(KITS.obby.n).toBe(4);
    for (const w of ["a rainbow obstacle course in the clouds", "en regnbågsbana bland molnen", "a lava parkour tower with moving platforms", "an obby through a candy factory"]) expect(pickKit(w)?.id, w).toBe("obby");
    expect(pickKit("a village in the clouds")?.id).not.toBe("obby"); expect(pickKit("a kart race through a candy kingdom")?.id).toBe("kart");
    expect(pickKit("anything", { brief: { kit: "platformer" } })?.id).toBe("obby");
    const bp = applyKit({ structures: [], props: [], vegetation: [], spawn: { x: 0, z: 0 } }, "a lava parkour tower with moving platforms"); expect(bp.kit).toBe("obby"); expect(bp.obby.theme).toBe("lava");
  });
});

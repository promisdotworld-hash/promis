import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom, crossings, nearPath } from "@/lib/visual/blueprint";
import { generationsOf } from "@/lib/visual/world";
import { VisualAnalysis } from "@/lib/visual/schema";

const base = () => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); a.environment.water = "river"; a.environment.architecture.push("wooden arched bridge over the river"); return a; };
const plan = (a: unknown, art?: string, tier: "standard" | "budget" = "standard") => { const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt: "a village by a river with a bridge" }); if (art) lock.engineArt = art as typeof lock.engineArt; return blueprintFrom(v, lock, { prompt: "a village by a river with a bridge", tier }); };

describe("bridges go over the river", () => {
  it("every bridge sits on the river, laid along a path that crosses it, long enough to reach both banks", () => {
    const bp = plan(base()), w = bp.water!, br = bp.structures.filter((s) => s.kind === "bridge");
    expect(br.length).toBeGreaterThan(0);
    for (const b of br) { expect(nearPath(w.points!, b.x, b.z)).toBeLessThan(w.r * 0.5); expect(b.span!).toBeGreaterThan(w.r * 2.4); /* the river as drawn is 2.4 r wide */
      const along = bp.paths.some((p) => p.points.some((q, i) => i > 0 && (() => { const [ax, az] = p.points[i - 1], [bx, bz] = q, yaw = Math.atan2(-(bz - az), bx - ax); return Math.abs(Math.sin(yaw - (b.yaw ?? 0))) < 0.05 && nearPath([p.points[i - 1], q], b.x, b.z) < 0.5; })()));
      expect(along).toBe(true); }
  });
  it("a bridge is never left among the houses away from the water", () => {
    const bp = plan(base()); for (const b of bp.structures.filter((s) => s.kind === "bridge")) expect(nearPath(bp.water!.points!, b.x, b.z)).toBeLessThan(bp.water!.r);
  });
  it("finds crossings and lays the yaw along the path", () => {
    const c = crossings([{ points: [[0, -10], [0, 10]] }], [[-10, 0], [10, 0]]); expect(c.length).toBe(1); expect(c[0].x).toBeCloseTo(0); expect(c[0].z).toBeCloseTo(0); expect(Math.abs(Math.cos(c[0].yaw))).toBeLessThan(1e-6);
  });
});

describe("villagers in every look", () => {
  it("an anime village gets its own villager made too (Promis's cast stands in until it is)", () => { const bp = plan(base(), "anime"); expect(bp.families.some((f) => f.id === "f-villager")).toBe(true); });
  it("a village in another look gets one villager made in its style, rigged by Tripo when made", () => {
    const bp = plan(base(), "realistic"), v = bp.families.find((f) => f.id === "f-villager"); expect(v?.kind).toBe("character");
    const g = generationsOf(bp).find((x) => x.id.includes("villager")); expect(g?.kind3d).toBe("character");
  });
  it("the Budget tier makes nothing, so no villager either", () => { const bp = plan(base(), "realistic", "budget"); expect(bp.families.some((f) => f.id === "f-villager")).toBe(false); });
});

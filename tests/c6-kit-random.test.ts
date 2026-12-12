// @ts-nocheck
/* Closer 6: the adventure kit's seeded random spreads things out. Before, placePois and addCrags drew from ((seed*A + k*B) >>> 0) / 2^32:
   in placePois B was 40503, so every index gave almost the same number (every camp got the same name), and in addCrags the distance and the
   bearing came from linked draws, so the crags of a world lined up. Fails on the old code: seedRand did not exist and the camp names never varied. */
import { describe, it, expect } from "vitest";
import { addCrags, placePois, seedRand } from "@/lib/kits";
import { planFor } from "./harness/see-world";

const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };

describe("closer 6: the kit random gives unrelated values per index", () => {
  it("seedRand spreads over 0..1 for neighbouring indices and differs by seed", () => {
    for (const seed of [1, 7, 12345, 4000000000]) { const R = seedRand(seed, 0), v = Array.from({ length: 200 }, (_, k) => R(k));
      expect(Math.min(...v)).toBeLessThan(0.05); expect(Math.max(...v)).toBeGreaterThan(0.95); expect(sd(v)).toBeGreaterThan(0.25);
      const steps = v.slice(1).map((x, i) => Math.abs(x - v[i])); expect(steps.filter((d) => d < 0.01).length).toBeLessThan(10); }
    expect(seedRand(1, 0)(3)).not.toBe(seedRand(2, 0)(3));
  });
  it("names of the places to find vary between places of one kind", () => {
    const { bp } = planFor("an adventure in a green valley with ruins to explore"); let varied = 0, kinds = 0;
    for (const seed of [3, 11, 29, 47, 101]) { const pois = placePois(bp, seed), by = {};
      for (const p of pois) (by[p.kind] = by[p.kind] || new Set()).add(p.name);
      for (const [k, set] of Object.entries(by)) { const n = pois.filter((p) => p.kind === k).length; if (n >= 2) { kinds++; if (set.size > 1) varied++; } } }
    expect(kinds).toBeGreaterThan(2); expect(varied).toBeGreaterThanOrEqual(Math.ceil(kinds / 2));
  });
  it("crags of one world stand in different directions from the start, and move with the seed", () => {
    const firsts = []; let spread = 0, worlds = 0;
    for (const seed of [5, 17, 99, 2024, 777777]) { const { bp } = planFor("an adventure in a green valley with ruins to explore"), sp = bp.spawn ?? { x: 0, z: 0 }, c = addCrags(bp, seed);
      if (c.length) firsts.push(`${c[0].x},${c[0].z}`);
      if (c.length >= 2) { worlds++; const b = c.map((q) => Math.atan2(q.z - sp.z, q.x - sp.x)); let best = 0;
        for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { let d = Math.abs(b[i] - b[j]) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; best = Math.max(best, d); }
        if (best > Math.PI / 6) spread++; } }
    expect(worlds).toBeGreaterThan(0); expect(spread).toBeGreaterThanOrEqual(worlds - 1); /* open ground decides where a crag fits, so one world may have them on one side */ expect(new Set(firsts).size).toBeGreaterThan(2);
  });
});

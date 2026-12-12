// @ts-nocheck
/* Loop round 10, front W: a way up a rise is found over the land itself and laid into it along its whole length (a switchback with its own height at
   every point), drawn as a path; the planner's `wet` knows the river and the lake; the canyon's village has a shelf of its own beside the water.
   Each test fails on the round 9 code (straight two-point ramps, wet = the sea only, the canyon's row laid along the water). */
import { describe, it, expect } from "vitest";
import { planFor, IDEAS } from "./harness/see-world";
import { evalScript, strictWalk } from "../src/lib/visual/worldscript";
import { enclosureOf } from "../src/lib/visual/worldscript-traits";
import { coherence } from "../src/lib/visual/coherence";

const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const STEEP = ["a desert canyon with a river", "a mountain monastery", "a martian mining colony", "rice terraces with a shrine", "a medieval walled town", "a mesa pueblo"];

describe("a way up a rise", () => {
  it("is a line of points with its own height at each, no steeper than a hero runs, and the land under it is the way", () => { let ways = 0;
    for (const words of STEEP) { const { script: s } = planFor(words), ev = evalScript(s), R = s.ops.filter((o) => o.op === "ramp"); expect(R.length, words).toBeGreaterThanOrEqual(1);
      expect(R.filter((o) => !o.hs).length, words).toBeLessThanOrEqual(2); /* C15: the canyon's rim now has a named place of its own beyond it (no hamlets where nobody asked), reached by one more straight cut; both cuts are under 0.45 grade */ /* one straight cut may remain where no graded line was found (the canyon's far rim: told in W10.md) */ for (const o of R.filter((q) => q.hs)) { expect(o.hs.length).toBe(o.pts.length); ways++;
        for (let i = 0; i + 1 < o.pts.length; i++) { const a = o.pts[i], b = o.pts[i + 1], len = Math.hypot(a[0] - b[0], a[1] - b[1]); expect(Math.abs(o.hs[i + 1] - o.hs[i]) / (len || 1), words).toBeLessThan(0.52); /* the way's own grade */
          /* the land along the middle of the leg is the way: within 1.3 m of the way's height (the first and last metres blend into the ground they meet) */ for (let t = 0.25; t <= 0.75; t += 0.25) { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, want = o.hs[i] + (o.hs[i + 1] - o.hs[i]) * t; if (i > 0 && i + 2 < o.pts.length) expect(Math.abs(ev.height(x, z) - want), `${words} leg ${i}`).toBeLessThan(1.3); } } } }
    expect(ways).toBeGreaterThan(10); }, 170000);
  it("never crosses another way at another height, and is drawn as a path of the place", () => {
    for (const words of STEEP) { const { bp, script: s } = planFor(words), R = s.ops.filter((o) => o.op === "ramp" && o.hs);
      for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) for (let i = 0; i + 1 < R[a].pts.length; i++) for (let k = 0; k < R[b].pts.length; k++) { const p = R[b].pts[k], d = seg(p[0], p[1], R[a].pts[i], R[a].pts[i + 1]); if (d < 3) { const la = Math.hypot(R[a].pts[i + 1][0] - R[a].pts[i][0], R[a].pts[i + 1][1] - R[a].pts[i][1]) || 1, t = Math.max(0, Math.min(1, ((p[0] - R[a].pts[i][0]) * (R[a].pts[i + 1][0] - R[a].pts[i][0]) + (p[1] - R[a].pts[i][1]) * (R[a].pts[i + 1][1] - R[a].pts[i][1])) / (la * la))), ha = R[a].hs[i] + (R[a].hs[i + 1] - R[a].hs[i]) * t; expect(Math.abs(ha - R[b].hs[k]), `${words} ways ${a} and ${b}`).toBeLessThan(1.6); } }
      expect(bp.paths.filter((p) => /^p-way/.test(p.id)).length, words).toBe(R.length);
      /* no house, no plant on a way */ for (const o of R) { for (const q of bp.structures) if (q.kind !== "bridge" && !/^lm-|wall|pier|quay|dock|lift|mast|sign/.test(`${q.id} ${q.kind}`)) for (let i = 0; i + 1 < o.pts.length; i++) expect(seg(q.x, q.z, o.pts[i], o.pts[i + 1]), `${words} ${q.id}`).toBeGreaterThan(3.5); for (const v of bp.vegetation) for (const sp of v.spots ?? []) for (let i = 0; i + 1 < o.pts.length; i++) expect(seg(sp[0], sp[1], o.pts[i], o.pts[i + 1])).toBeGreaterThan(3.4); } } }, 170000);
});

describe("the planner's water", () => {
  it("wet knows the river and the lake, and the land has a bed and a shore there", () => {
    for (const words of ["a desert canyon with a river", "a medieval market town by a river", "a frozen lake town", "a farm valley with a windmill"]) { const { script: s } = planFor(words), ev = evalScript(s), w = s.water[0]; expect(w, words).toBeTruthy();
      if (w.kind === "river") { const m = w.pts[Math.floor(w.pts.length / 2)]; expect(ev.wet(m[0], m[1]), words).toBe(true); expect(ev.height(m[0], m[1])).toBeLessThan(w.level - 0.5); /* the bed lies under the water */ }
      else { expect(ev.wet(w.x, w.z), words).toBe(true); expect(ev.height(w.x, w.z)).toBeLessThan(w.level - 0.5); } } }, 120000);
  it("the canyon keeps its walls, and its village stands on a shelf of its own beside the river: fourteen houses or more, none in the bed, all level, all walked to", () => {
    for (const seed of [undefined, 104, 103]) { const { bp, script: s } = seed ? planFor("a desert canyon with a river", seed) : planFor("a desert canyon with a river"), ev = evalScript(s), W = strictWalk(s), w = s.water[0], v = s.settle[0];
      const low = bp.structures.filter((b) => b.kind !== "bridge" && Math.hypot(b.x - v.x, b.z - v.z) < v.r * 1.3 && ev.height(b.x, b.z) < (w.level ?? -7) + 4); /* fixer F4: the shelf is found by the river, not at -12 m: a lot beside water now stands a metre over it (it lay 4.7 m under the river live) */ for (const b of low) expect(ev.height(b.x, b.z), b.id + " over the water").toBeGreaterThan((w.level ?? -1e9) + 0.5); expect(low.length, String(seed)).toBeGreaterThanOrEqual(11); expect(bp.structures.filter((b) => b.kind !== "bridge").length).toBeGreaterThanOrEqual(14); /* C15: "a desert canyon with a river" asks for no people: the village by the river stays, the outlying hamlets that brought it to 18 do not */
      for (const b of low) { let d = 1e9; for (let i = 0; i + 1 < w.pts.length; i++) d = Math.min(d, seg(b.x, b.z, w.pts[i], w.pts[i + 1])); expect(d, b.id).toBeGreaterThan(w.w * 1.6); expect(W.near(b.x, b.z, 9, W.seen), b.id).toBeGreaterThanOrEqual(0); const r = Math.max(1.2, (b.size || 6) * 0.42), h = ev.height(b.x, b.z); for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) expect(Math.abs(ev.height(b.x + dx, b.z + dz) - h), b.id).toBeLessThan(1.2); }
      /* a wall still stands over the river somewhere: the land 45 m from the water is twenty metres over it */ let wall = 0; for (let i = 0; i + 1 < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; for (const sg of [1, -1]) if (ev.height(mx + nx * 45 * sg, mz + nz * 45 * sg) - w.level > 20) wall++; } expect(wall).toBeGreaterThanOrEqual(4); } }, 120000);
});

describe("found on the way", () => {
  it("a pond's dip is not a cave's hollow: only a great basin encloses a cavern", () => { const base = { size: 300, masses: [], ops: [{ op: "basin", x: -30, z: 25, r: 14, depth: 2 }], look: { grade: "cavern" } }; expect(enclosureOf(base)).toBeNull(); expect(enclosureOf({ ...base, ops: [...base.ops, { op: "basin", x: 0, z: 0, r: 90, depth: 6 }] })).toMatchObject({ x: 0, z: 0, r: 72 }); });
  it("a house halfway along a straight lane belongs to the place", () => { for (const words of ["a viking village in the snow"]) { const { bp } = planFor(words); expect(coherence(bp).orphans).toEqual([]); } }, 60000);
});

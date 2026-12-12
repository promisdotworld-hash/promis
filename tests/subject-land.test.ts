// @ts-nocheck
/* Loop round 3, front W: a world that is a thing. The land takes the outline of whatever creature or object the words name. Fails on the round 2 code (no such recipe). */
import { describe, it, expect } from "vitest";
import { scriptByRules, recipeOf, landUse } from "@/lib/visual/worldscript-plan";
import { subjectOf } from "@/lib/visual/worldscript-subject";
import { unreached, evalScript, walkableOf } from "@/lib/visual/worldscript";
import { planFor } from "./harness/see-world";

const IDEAS = [["a village on the back of a giant dragon", "dragon", "the dragon's head"], ["a guitar-shaped island", "guitar", "the neck"], ["a pirate town built on a colossal ship", "ship", "the bowsprit"], ["a city on a giant stone hand", "hand", "the thumb"], ["a village on the back of a giant spider", "spider", "the abdomen"], ["an island shaped like a teapot", "teapot", "the spout"], ["a town on a sleeping titan", "giant", "the giant's head"], ["a village on the back of a flying serpent", "serpent", "the coils"], ["a market on the back of a giant armadillo", "creature", "the tail"], ["a kingdom in the shape of a star", "star", "the north point"]];
/* the shape of the land, turned so its long axis lies one way: a 16 by 16 mask round the land's middle */
const mask = (s) => { const ev = evalScript(s), ok = walkableOf(s, ev), pts = []; for (let x = -s.size / 2; x < s.size / 2; x += 4) for (let z = -s.size / 2; z < s.size / 2; z += 4) if (ok(x, z)) pts.push([x, z]); return pts; };
const radial = (pts) => { const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cz = pts.reduce((n, p) => n + p[1], 0) / pts.length, h = new Array(12).fill(0); let far = 0; for (const p of pts) { const d = Math.hypot(p[0] - cx, p[1] - cz); far = Math.max(far, d); h[Math.min(11, Math.floor(d / 12))] += 1 / pts.length; } h.push((pts.length * 16) / (Math.PI * far * far) /* how much of its own circle the land fills: a star fills little, a teapot much */); return h; };
describe("subjects as land", () => {
  it("reads the subject out of the sentence, and leaves ordinary places alone", () => { for (const [w, o] of IDEAS) { expect(subjectOf(w)?.outline, w).toBe(o); expect(recipeOf(w)).toBe("subject"); }
    for (const w of ["a village on the back of a sky-whale", "a town on a hill", "a harbour below a castle hill", "a neon city in the rain", "a cabin on the shore of a lake", "a village on stilts", "a medieval walled town", "a temple on a mountain", "a camp on the moon", "a town on the back of a turtle"]) expect(subjectOf(w), w).toBeNull(); });
  it("every subject is land in its own outline: its parts are named places, all of it can be walked, a lane is built along the body", () => { const sigs = [];
    for (const [w, o, part] of IDEAS) for (const seed of [3, 11]) { const s = scriptByRules(w, seed); expect(s.name, w).toBe("subject:" + o); expect(s.masses.length, w).toBeGreaterThanOrEqual(3); expect(s.zones.map((q) => q.name), w).toContain(part); expect(unreached(s), w).toEqual([]); expect(s.settle[0].kind).toBe("ribbon"); expect(landUse(s), w).toBeGreaterThanOrEqual(0.5);
      const ev = evalScript(s), ok = walkableOf(s, ev); for (const q of s.zones.filter((z) => /^part/.test(z.id))) { let near = false; for (let a = 0; a < 6.3 && !near; a += 0.4) for (let d = 0; d <= 16 && !near; d += 4) if (ok(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d)) near = true; expect(near, `${w}: ${q.name}`).toBe(true); }
      if (seed === 3) sigs.push(radial(mask(s))); }
    /* ten subjects, ten outlines: no two lands have the same shape */
    for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) { const d = sigs[i].reduce((n, v, k) => n + Math.abs(v - sigs[j][k]), 0) / 2; expect(d, `${IDEAS[i][0]} / ${IDEAS[j][0]}`).toBeGreaterThan(0.05); } });
  it("in the sky a subject is floating land (a fall off the edge); otherwise an island in the sea; the planned world has houses on it", () => { expect(scriptByRules("a village on the back of a flying serpent", 3).void).toBe(true); const s = scriptByRules("a guitar-shaped island", 3); expect(s.void).toBeFalsy(); expect(s.sea).toBe(0); expect(s.water.some((q) => q.kind === "pool")).toBe(true);
    const { bp } = planFor("a village on the back of a giant dragon"), b = bp.structures.filter((q) => q.kind !== "bridge"); expect(b.length).toBeGreaterThanOrEqual(10); });
  it("when the planner model draws a plain island for a subject, the outline is drawn by the vocabulary instead", async () => { const { scriptFromWords } = await import("@/lib/visual/worldscript-plan");
    const plain = { size: 300, sea: 0, base: -8, masses: [{ shape: "blob", x: 0, z: 0, r: 90, y: 4 }], ops: [], settle: [{ kind: "radial", x: 0, z: 0, r: 40 }], zones: [{ id: "a", name: "the middle", x: 0, z: 0, r: 20 }], spawn: { x: 0, z: 10 } };
    const r = await scriptFromWords("a village on the back of a giant dragon", { seed: 3, call: async () => ({ input: plain }), env: {} }); expect(r.by).toBe("rules"); expect(r.script.name).toBe("subject:dragon");
    const r2 = await scriptFromWords("a quiet island", { seed: 3, call: async () => ({ input: plain }), env: {} }); expect(r2.by).toBe("model"); });
});

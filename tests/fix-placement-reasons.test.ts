// @ts-nocheck
/* The fixer, fault 1 (a village inside a giant hollow tree: "it just spawns things a bit everywhere").
   Everything a plan sets down has a reason by its kind: a bridge crosses water or a gap, a plant stands on ground that can be stood on and inside
   the place, a house stands on walkable ground inside the place, and a path does not run through the air. The sweep runs over all the eyes' ideas. */
import { describe, it, expect } from "vitest";
import { planFor, IDEAS } from "./harness/see-world";

import { faults } from "./fix-faults";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { planWithScript } from "@/lib/visual/world";
import { scriptFromWords } from "@/lib/visual/worldscript-plan";
/* what the planner model wrote for the owner's world prj_f52cb059f35621a5b2 (version 1): the inside of a tree as a stepped hill of rings under the open sky, four bridges 76 to 124 m long across it */
const MODEL_TREE = () => JSON.parse(fs.readFileSync("tests/fixtures/model-tree-script.json", "utf8"));
const planOf = (words, script) => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: words }); return planWithScript(v, lock, { prompt: words, tier: "standard", gameplay: true }, script); };

describe("the owner's hollow tree", () => {
  it("a planner that draws the inside of a tree as a hill gets the tree's own frame, with the planner's names for the places", async () => { const r = await scriptFromWords("a village inside a giant hollow tree", { call: async () => ({ input: MODEL_TREE() }), env: {}, seed: 474591 }), s = r.script;
    expect(s.hollow).toBeTruthy(); expect(s.hollow.kind).toBe("tree"); expect(r.why).toMatch(/inside world/); expect(s.zones.map((z) => z.name)).toContain("The Root Floor"); expect(s.look.grade).not.toBe("cavern");
    const bp = planOf("a village inside a giant hollow tree", s), f = faults(bp, s); expect(f).toMatchObject({ bridges: 0, plants: 0, houses: 0, paths: 0 }); for (const b of bp.structures) expect(Math.hypot(b.x, b.z)).toBeLessThan(s.hollow.r); });
  it("the same drawing under other words (no inside world asked) keeps no bridge over plain ground, no plant or house on a wall", async () => { const r = await scriptFromWords("a hill town", { call: async () => ({ input: MODEL_TREE() }), env: {}, seed: 474591 }), s = r.script; expect(r.by).toBe("model");
    const bp = planOf("a hill town", s), f = faults(bp, s); expect(f).toMatchObject({ bridges: 0, plants: 0, houses: 0, paths: 0 }); expect(bp.structures.filter((b) => b.kind === "bridge" && (b.span || 0) > 70).length).toBe(0); /* the four long bridges across the whole hill are gone; a bridge over the planner's own streams may stay */ expect(bp.structures.filter((b) => b.kind !== "bridge").length).toBeGreaterThanOrEqual(6); });
  it("a model's own station, cave or dome is kept when it is one", async () => { const cave = { size: 300, ops: [{ op: "basin", x: 0, z: 0, r: 90, depth: 6 }], settle: [{ kind: "radial", x: 0, z: 0, r: 40 }], zones: [{ id: "a", name: "the deep hall", x: 0, z: 0, r: 20 }], spawn: { x: 0, z: 0 }, look: { ground: "rock", street: "rock", plants: "crystals", density: 0.3, grade: "cavern" } };
    const r = await scriptFromWords("a crystal cave deep underground", { call: async () => ({ input: cave }), env: {} }); expect(r.by).toBe("model"); });
});

describe("everything set down has a reason", () => {
  it("the sweep over the eyes' ideas finds no bridge over nothing, no plant on a wall or outside, no house off its ground, no path in the air", () => { const rows = []; let tot = { bridges: 0, plants: 0, houses: 0, paths: 0 };
    for (const w of IDEAS) { const { bp, script } = planFor(w), f = faults(bp, script); for (const k of Object.keys(tot)) tot[k] += f[k]; if (f.bridges + f.plants + f.houses + f.paths) rows.push(`${w}: b${f.bridges} p${f.plants} h${f.houses} path${f.paths} | ${f.why.slice(0, 4).join("; ")}`); }
    console.log("SWEEP " + JSON.stringify(tot) + "\n" + rows.join("\n")); if (!process.env.FIX_REPORT) expect(tot).toEqual({ bridges: 0, plants: 0, houses: 0, paths: 0 }); }, 170000);
});

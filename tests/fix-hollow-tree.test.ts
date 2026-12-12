// @ts-nocheck
/* The fixer, fault 1: the owner's world "a village inside a giant hollow tree" (prj_f52cb059f35621a5b2). From outside and from above it must
   read as a tree (bark, roots, limbs, one closed canopy), and the air inside is clear enough to see across the hollow.
   The script is the owner's own (version 2 of the project), so the test does not depend on how the planner routes the sentence. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { lockFrom } from "@/lib/visual/style-lock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { planWithScript } from "@/lib/visual/world";
import { repairScript } from "@/lib/visual/worldscript";
import { placeMarks } from "@/lib/visual/worldscript-traits";
import { faults } from "./fix-faults";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a village inside a giant hollow tree";
const plan = () => { const s = placeMarks(repairScript(JSON.parse(fs.readFileSync("tests/fixtures/owner-tree-script.json", "utf8"))), WORDS), v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: WORDS }), bp = planWithScript(v, lock, { prompt: WORDS, tier: "standard", gameplay: true }, s); bp.life = { ...(bp.life || {}), env: { ...((bp.life || {}).env || {}), weather: "fog" } }; return { bp, s }; };

describe("the owner's hollow tree, in the engine", () => {
  it("the plan sets nothing outside the trunk, on its wall or over nothing", () => { const { bp, s } = plan(), f = faults(bp, s); expect(f).toMatchObject({ bridges: 0, plants: 0, houses: 0, paths: 0 }); for (const b of bp.structures) expect(Math.hypot(b.x, b.z)).toBeLessThan(s.hollow.r); for (const p of bp.props) expect(Math.hypot(p.x, p.z)).toBeLessThan(s.hollow.r); });
  it("from outside it is a tree: bark over the whole land with roots at the ground, great limbs, one closed canopy, and shafts of light inside", async () => { const { bp, s } = plan(); const E = await quiet(loadEngine), w = await quiet(() => E.kit.blueprintWorld(bp, {})); await tick(10); const api = globalThis.window.__bp; let out = null, inside = null; api.scene.traverse((o) => { if (o.name === "tree-outside") out = o; if (o.name === "hollow-tree") inside = o; });
    expect(inside).toBeTruthy(); expect(out).toBeTruthy(); const st = out.userData.stats; expect(st.limbs).toBeGreaterThanOrEqual(4); expect(st.shafts).toBeGreaterThanOrEqual(3); expect(st.Ro).toBeGreaterThan(s.masses[0].r * 1.1); /* the bark stands outside the land's own slope, so no brown hill is seen */
    const bark = out.children.find((c) => c.name === "bark"), canopy = out.children.find((c) => c.name === "canopy"); expect(bark && canopy).toBeTruthy();
    /* roots: the trunk is wider at the ground than at head height, and wider along a root than between two */ const pos = bark.geometry.attributes.position, rad = (y0, y1) => { let m = 0, lo = 1e9; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < y0 || y > y1) continue; const r = Math.hypot(pos.getX(i), pos.getZ(i)); m = Math.max(m, r); lo = Math.min(lo, r); } return [lo, m]; }; const ground = rad(-14, 2), high = rad(90, 110); expect(ground[1]).toBeGreaterThan(high[1] * 1.25); expect(ground[1]).toBeGreaterThan(ground[0] * 1.12);
    /* the canopy closes the top and is seen only from outside (faces look outward), so a camera inside still sees the inner crown */ expect(canopy.material.side).toBe(0); expect(canopy.position.y + canopy.scale.y).toBeGreaterThan(190); expect(canopy.scale.x).toBeGreaterThan(st.Ro * 1.8); out.traverse((m) => { if (m.isMesh) { expect(m.castShadow).toBe(false); expect(m.userData.noSolid).toBe(true); } });
    /* fog asked by the words does not hide the far wall: across 2 r of hollow at least a third of the scene shows through */ const fog = api.scene.fog; if (fog && fog.density != null) { expect(fog.density).toBeLessThanOrEqual(0.0045); expect(Math.exp(-Math.pow(fog.density * 2 * s.hollow.r, 2))).toBeGreaterThan(0.33); }
    /* the hero still stands on the floor of the hollow */ expect(Math.abs(w.ctl.body.y)).toBeLessThan(3); }, 170000);
});

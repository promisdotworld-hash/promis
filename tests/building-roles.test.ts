// @ts-nocheck
/* Front W, round 8: a place is not three house types cloned. Every house has a role of the place and a shape of its own by seed
   (storeys, roof form, one add-on), in form only: nothing is recoloured. The engine shapes its stand-in by them. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { rolesFor } from "@/lib/visual/building-roles";
import { loadEngine } from "./harness/engine-env.mjs";

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
describe("every house has a role and a shape of its own", () => {
  it("a town of twenty houses has at least eight roles of its era, the single ones named, and at least eight different shapes", () => {
    for (const [w, re, not] of [["a medieval walled town", /inn|smithy|bakery|cottage|barn/, /lab|hangar|office/], ["a neon city in the rain", /lab|hab module|hangar|canteen|tower block/, /smithy|barn|stable/], ["a moon base", /hab module|lab|depot|greenhouse/, /inn|bakery/]]) { const { bp } = planFor(w), hs = bp.structures.filter((b) => b.role);
      expect(hs.length, w).toBeGreaterThanOrEqual(10); const roles = new Set(hs.map((b) => b.role)); expect(roles.size, w).toBeGreaterThanOrEqual(8); expect([...roles].join(" "), w).toMatch(re); expect([...roles].join(" "), w).not.toMatch(not);
      const shapes = new Set(hs.map((b) => `${b.role}/${b.variant.storeys}/${b.variant.roof}/${b.variant.addon}`)); expect(shapes.size, w).toBeGreaterThanOrEqual(8); expect(bp.roles.length).toBeGreaterThanOrEqual(roles.size); /* a house left out for want of level ground may take its role with it */
      /* no role takes more than a third of the houses */ for (const r of roles) expect(hs.filter((b) => b.role === r).length / hs.length, `${w} ${r}`).toBeLessThanOrEqual(0.34);
      /* never recoloured: every house keeps the colours the plan gave its family */ const cols = new Set(hs.map((b) => JSON.stringify(b.colors))); expect(cols.size, w).toBeLessThanOrEqual(new Set(bp.structures.map((b) => b.family)).size); } });
  it("a role the sentence names comes first; the same world twice is the same", () => { expect(rolesFor("a town with a smithy and a stable")[0].role).toBe("smithy"); const a = planFor("a medieval walled town").bp, b = planFor("a medieval walled town").bp; expect(a.structures.map((s) => `${s.id}${s.role}${JSON.stringify(s.variant)}`)).toEqual(b.structures.map((s) => `${s.id}${s.role}${JSON.stringify(s.variant)}`)); });
  it("the engine shapes the stand-in by the variant: a three-storey house stands higher than a one-storey one, in the same materials", async () => { const done = quiet(); try { const E = await loadEngine(), { bp } = planFor("a medieval walled town"); for (const b of bp.structures) if (b.role) b.asset = { route: "procedural", builder: b.kind }; /* the stand-in: what stands until the world's own models are made */ const w = await E.kit.blueprintWorld(bp, {}); const THREE = E.THREE; const seen = new Map();
      w.scene.traverse((q) => { if (q.userData && q.userData.variant && q.userData.placeholder) { const box = new THREE.Box3().setFromObject(q); seen.set(q.userData.variant, box.max.y - box.min.y); } });
      expect(seen.size).toBeGreaterThanOrEqual(6); const by = (n) => [...seen.entries()].filter(([k]) => k.startsWith(n + "/")).map(([, h]) => h); const one = by(1), three = by(3).concat(by(2)); expect(one.length && three.length).toBeTruthy(); expect(Math.max(...three)).toBeGreaterThan(Math.min(...one) * 1.25); } finally { done(); } }, 60000);
});

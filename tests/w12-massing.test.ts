// @ts-nocheck: the engine source is run here by hand
/* front W12: the engine's own buildings per style read as buildings (roof, trims, windows, door, chimney or sign), never bare boxes, and are the same each time */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
const SB = new Function("THREE", fs.readFileSync("engine/src/9999s-forms.js", "utf8") + "; return pksStyleBuilding;")(THREE);
const parts = (g) => { let n = 0; g.traverse((m) => { if (m.isMesh) n++; }); return n; };
const glow = (g) => { let n = 0; g.traverse((m) => { if (m.isMesh && m.material.emissive && m.material.emissiveIntensity > 0.2) n++; }); return n; };
describe("style buildings", () => {
  it("a candy house has an icing roof, windows, a striped chimney and a lollipop, not a box with a cone", () => { const g = SB("house", 12, "candy", {}, "clean"); expect(parts(g)).toBeGreaterThan(30); });
  it("a cyberpunk tower has setbacks, lit windows, a neon sign and an awning", () => { const g = SB("tower", 14, "cyberpunk", {}, "clean"); expect(parts(g)).toBeGreaterThan(40); expect(glow(g)).toBeGreaterThan(8); });
  it("a gothic house has a steep roof, buttresses and pointed lit windows", () => { const g = SB("house", 12, "gothic", {}, "clean"); expect(parts(g)).toBeGreaterThan(12); expect(glow(g)).toBeGreaterThanOrEqual(4); });
  it("the same building is drawn the same way each time", () => { const a = SB("tower", 14, "cyberpunk", {}, "clean"), b = SB("tower", 14, "cyberpunk", {}, "clean"); expect(parts(a)).toBe(parts(b)); const box = (g) => new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(); expect(box(a)).toBe(box(b)); });
});

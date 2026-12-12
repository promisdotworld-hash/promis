/* front W12: no striped spiral disc at the start of every world, and no torii gates and shrines in places that did not ask for them */
// @ts-nocheck: the engine source is run here by hand
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
import { planFor } from "./harness/see-world";
import { landmarkAsked } from "@/lib/visual/blueprint";
const P = new Function("THREE", fs.readFileSync("engine/src/99997d-place-ground.js", "utf8") + "; return bpwPlazas;")(THREE);
const flat = () => 0;
describe("the start of a world", () => {
  it("a square is flagstones and a kerb, never a disc of rings in two tones", () => {
    const bp: any = { terrain: { colors: { path: "#9a8a72" }, surface: { plazas: [{ x: 0, z: 0, r: 9 }] } }, structures: [0, 2.1, 4.2].map((a, i) => ({ id: `h${i}`, kind: "house", x: Math.cos(a) * 14, z: Math.sin(a) * 14 })) };
    const m = P(bp, flat); expect(m).toBeTruthy(); expect(m.userData.stats.rings).toBe(0); expect(m.userData.stats.tiles).toBeGreaterThan(30);
    const c = m.geometry.attributes.color.array as Float32Array, tones = new Set<string>(); for (let i = 0; i < c.length; i += 3) tones.add([c[i], c[i + 1], c[i + 2]].map((v) => v.toFixed(3)).join(",")); expect(tones.size).toBeGreaterThan(12); /* many stones, not two bands */
  });
  it("a square with houses on one side only is not paved", () => {
    const bp: any = { terrain: { colors: { path: "#9a8a72" }, surface: { plazas: [{ x: 0, z: 0, r: 9 }] } }, structures: [0, 0.2, 0.4].map((a, i) => ({ id: `h${i}`, kind: "house", x: Math.cos(a) * 14, z: Math.sin(a) * 14 })) };
    expect(P(bp, flat)).toBeNull();
  });
});
describe("gates and shrines only where they belong", () => {
  const count = (w: string) => (planFor(w).bp as any).structures.filter((s: any) => /gate|shrine/.test(s.kind)).length;
  it("an alien colony, a neon city, a candy kingdom and a desert canyon stand no torii gates or shrines", () => {
    for (const w of ["a sci-fi mining colony on a red alien planet", "a cyberpunk city in the rain", "a kart race through a candy kingdom", "a desert canyon with a river"]) expect(count(w), w).toBe(0);
  });
  it("a landmark the analysis lists stands at most once, and only when the words or the culture ask for it", () => {
    expect(count("a samurai castle town on terraces")).toBeLessThanOrEqual(2);
    expect(landmarkAsked("shrine", "a cyberpunk city")).toBe(false); expect(landmarkAsked("shrine", "a samurai village")).toBe(true); expect(landmarkAsked("gate", "a medieval walled town")).toBe(true);
  });
  it("Promis's red torii gate model never stands in a village that is not Japanese", () => {
    const st = (planFor("a medieval walled town").bp as any).structures; expect(st.some((s: any) => /kaizen\/gate\.glb$/.test(s.asset?.ref || ""))).toBe(false);
  });
});

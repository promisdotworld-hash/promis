import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* FIX-RAIKO: Raiko, one of Promis's own cast, read as a known anime fighter (a tall spiky black crown, a red gi top).
   He keeps his id, name, model file and picture, but has his own look now, and is never picked on his own. */
const glbBounds = (f: string) => {
  const b = fs.readFileSync(f), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString());
  const a = j.accessors[j.meshes[0].primitives[0].attributes.POSITION]; return { min: a.min as number[], max: a.max as number[] };
};

describe("FIX-RAIKO", () => {
  it("Raiko stays in the cast but is never put on a request by itself", async () => {
    const { LIBRARY, libraryFor } = await import("@/lib/visual/blueprint");
    const r = LIBRARY.find((l) => l.ref.endsWith("/raiko.glb")) as { auto?: boolean; looks: readonly string[] } | undefined;
    expect(r).toBeTruthy(); expect(r!.auto).toBe(false); expect(r!.looks).not.toContain("shonen");
    expect(libraryFor("hero", ["anime", "martial", "fighter", "thunder"]) ?? "").not.toMatch(/raiko|kaito/);
    const { ownModelFor } = await import("@/lib/creation/director");
    expect(ownModelFor("a shonen martial fighter with thunder powers")?.ref ?? "").not.toMatch(/raiko|kaito/);
  });
  it("his crown is cropped: no tall spikes above a close cap", () => {
    const { max, min } = glbBounds("public/games/nextlevel/raiko.glb");
    expect(max[1]).toBeLessThan(0.92); /* the spiky crown reached 1.0 of the body height */
    expect(min[0]).toBeGreaterThan(-0.1); /* the back spikes reached -0.124 */
    expect(fs.existsSync("public/thumbs/raiko.webp")).toBe(true);
  });
});

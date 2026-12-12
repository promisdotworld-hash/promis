import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { rig, rerig, readGlb, writeGlb, RIG_VERSION } from "../scripts/rig-figure.mjs";
import { normalize } from "../scripts/norm-glb.mjs";
// @ts-expect-error a plain .mjs helper without types
import { figure } from "./fixtures/box-figure.mjs";

/* Bug B: Tripo's figures face +x, the world's producer did not turn them, so the rigger (which reads a figure from the front, +z)
   saw no legs apart and no arms: the hero walked sideways, leaned with its whole body and swung no arms. */
const front = normalize(figure(), { turn: 0 }) as Buffer, side = normalize(figure(), { turn: 1 }) as Buffer;
describe("a figure is rigged facing the front", () => {
  it("a figure that faces the front is rigged as it is", () => { const r = rig(front, "biped"); expect(r.info.turned).toBeUndefined(); expect(r.info.robe).toBe(false); expect(Math.min(...r.info.armAt!)).toBeGreaterThan(0.1); });
  it("a figure that came side-on is turned and rigged with legs apart and arms clear", () => { const r = rig(side, "biped"); expect(r.info.turned).toBe(3); expect(r.info.robe).toBe(false); expect(Math.min(...r.info.armAt!)).toBeGreaterThan(0.1); });
  it("a hero rigged side-on by the last rigger is rigged again when it is read", () => { expect(RIG_VERSION).toBe("promis rig-figure 9");
    const old = rig(side, "biped", { _turned: true }), { json, bin } = readGlb(old.glb) as { json: { asset: { generator: string } }; bin: Buffer }; json.asset.generator = "promis rig-figure 7"; const again = rerig(writeGlb(json, bin)) as Buffer;
    expect(again).toBeTruthy(); expect((readGlb(again).json as { asset: { generator: string } }).asset.generator).toBe(RIG_VERSION); });
  it("the world's producer turns Tripo's models to face +z and asks for a face that shows", () => { const p = fs.readFileSync("src/lib/visual/produce.ts", "utf8");
    expect(p).toContain('startsWith("tripo") ? 3 : 0'); expect(p).toContain("prepare(raw, g, { provider: s.provider })"); expect(p.match(/never hidden by a hood, a mask or shadow/g)!.length).toBe(2); });
});

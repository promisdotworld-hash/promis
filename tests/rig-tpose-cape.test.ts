// @ts-nocheck: the rigger is plain .mjs; this test reads its output by hand
/* A hero made standing with its arms straight out and a cape behind it: the cape fills the air under the arms, so the rigger saw no arms,
   skinned them to the chest and the hero stood in a T for good (the viking world's hero). Its arms are lowered and rigged as arms. */
import { describe, it, expect } from "vitest";
import { rig, readGlb } from "../scripts/rig-figure.mjs";
import { normalize } from "../scripts/norm-glb.mjs";
// @ts-expect-error a plain .mjs helper without types
import { figure } from "./fixtures/box-figure.mjs";

const armShare = (glb: Buffer) => { const { json, bin } = readGlb(glb) as { json: any; bin: Buffer }; const prim = json.meshes[0].primitives[0], skin = json.skins[0], names = skin.joints.map((j: number) => json.nodes[j].name);
  const acc = (i: number) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView]; return { a, o: (v.byteOffset || 0) + (a.byteOffset || 0), st: v.byteStride }; };
  const J = acc(prim.attributes.JOINTS_0), W = acc(prim.attributes.WEIGHTS_0), n = J.a.count; let arm = 0;
  for (let i = 0; i < n; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = bin.readFloatLE(W.o + i * (W.st || 16) + k * 4), j = J.a.componentType === 5121 ? bin.readUInt8(J.o + i * (J.st || 4) + k) : bin.readUInt16LE(J.o + i * (J.st || 8) + k * 2); if (w > bw) { bw = w; best = j; } } if (/arm|hand/.test(names[best])) arm++; }
  return arm / n; };

describe("a T-posed hero with a cape", () => {
  for (const cape of [false, true]) it(cape ? "with a cape: its arms are lowered and move as arms" : "without a cape: its arms are lowered and move as arms", () => {
    const r = rig(normalize(figure({ tpose: true, cape }), { turn: 0 }), "biped");
    expect(r.info.stiff).toBe(false); expect(armShare(Buffer.from(r.glb))).toBeGreaterThan(0.08);
  });
  it("an A-posed figure is rigged as before", () => { const r = rig(normalize(figure(), { turn: 0 }), "biped"); expect(r.info.stiff).toBe(false); expect(armShare(Buffer.from(r.glb))).toBeGreaterThan(0.08); });
});

describe("the arm check", () => {
  it("tells a figure whose arms follow nothing (all skinned to the body) from one whose arms move", async () => {
    const { armShare } = await import("../scripts/rig-figure.mjs"); const b = normalize(figure({ tpose: true, cape: true }), { turn: 0 });
    expect(armShare(rig(b, "biped", { noArms: true }).glb)).toBeLessThan(0.02); expect(armShare(rig(b, "biped").glb)).toBeGreaterThan(0.08);
  });
});

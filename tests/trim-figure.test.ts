// @ts-nocheck: reads the rigger's output by hand
/* The PATCH//ZERO hero came back standing on a round base with a magic circle and with red swirls hanging round it. A made figure loses its
   base and its loose pieces before it is rigged, and a figure made earlier loses them once when it is read. */
import { describe, it, expect } from "vitest";
import { trimFigure, trimmed } from "../scripts/trim-figure.mjs";
import { rig, readGlb, armShare } from "../scripts/rig-figure.mjs";
import { normalize } from "../scripts/norm-glb.mjs";
import { figure } from "./fixtures/box-figure.mjs";

const box = (glb) => { const { json } = readGlb(Buffer.from(glb)), a = json.accessors[json.meshes[0].primitives[0].attributes.POSITION]; return { min: a.min, max: a.max, tris: json.accessors[json.meshes[0].primitives[0].indices].count / 3 }; };
describe("a made figure without its base and loose pieces", () => {
  it("a plain figure is left exactly as it is", () => { expect(trimFigure(normalize(figure(), { turn: 0 }))).toBeNull(); });
  it("the round base goes and the figure stands on its feet again", () => { const raw = normalize(figure({ base: true }), { turn: 0 }), plain = box(normalize(figure(), { turn: 0 })), r = trimFigure(raw)!; expect(r).not.toBeNull();
    expect(r.info.baseTriangles).toBeGreaterThan(30); const b = box(r.glb), rb = box(raw), ratio = (q) => (q.max[0] - q.min[0]) / (q.max[1] - q.min[1]); expect(ratio(b)).toBeCloseTo(ratio(plain), 1); expect(b.max[1] - b.min[1]).toBeLessThan(rb.max[1] - rb.min[1] - 0.03); expect(b.min[1]).toBeCloseTo(rb.min[1], 2); /* back on its feet at the same ground */ expect(trimmed(r.glb)).toBe(true); });
  it("pieces hanging in the air go, the arms that touch the body stay", () => { const raw = normalize(figure({ swirl: true }), { turn: 0 }), r = trimFigure(raw)!; expect(r.info.loosePoints).toBeGreaterThan(100); expect(box(r.glb).tris).toBe(box(normalize(figure(), { turn: 0 })).tris);
    const rigged = rig(r.glb, "biped"); expect(armShare(rigged.glb)).toBeGreaterThan(0.08); });
  it("a figure already rigged loses them too and keeps its skeleton", () => { const rigged = rig(normalize(figure({ base: true, swirl: true }), { turn: 0 }), "biped").glb, r = trimFigure(rigged)!; expect(r).not.toBeNull(); const j = readGlb(Buffer.from(r.glb)).json; expect(j.skins.length).toBe(1); expect(r.info.baseTriangles).toBeGreaterThan(30); expect(box(r.glb).max[0] - box(r.glb).min[0]).toBeLessThan(0.75); });
});

// @ts-nocheck
/* 12 Dec 2026, the owner: "varför skapar den 3d assets när jag bara la till assets som fanns i biblioteket". A model from Promis's own
   library (the Asset panel's "From Promis") is placed as it is: never a new model made from its name. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom, libraryByName } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { generationsOf } from "@/lib/visual/world";
import { applyOps } from "@/lib/creation/world-agent";
const world = () => { const p = "a floating islands adventure", v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };
describe("library models are placed, not made", () => {
  it("the panel's names find the library model", () => {
    for (const n of ["Lantern", "the lantern", "Rocks", "Bloomtree", "bloomtree here"]) expect(libraryByName(n), n).toBeTruthy();
    expect(libraryByName("a giant robot")).toBeNull();
  });
  it("placing a Lantern, Rocks and a Bloomtree adds no model to make", () => {
    const bp = world(), before = generationsOf(bp).length;
    const a = applyOps(bp, [], [{ op: "make", subject: "Lantern" }, { op: "make", subject: "Rocks" }, { op: "make", subject: "Bloomtree" }] as never);
    expect(generationsOf(a.bp).length).toBe(before);
    const added = a.bp.props.filter((p) => String(p.family).startsWith("made-"));
    expect(added.length).toBe(3); for (const p of added) expect((p.asset as { route: string }).route).toBe("library");
  });
});

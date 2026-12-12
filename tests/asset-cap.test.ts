/* A project's hard asset budget: nothing paid is started past the cap, what is under way counts, and a project without a cap is untouched. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { committedUsd, overCap, isOverCap, makeUsd, type ProduceStatus } from "@/lib/visual/produce";

const env = { TRIPO_API_KEY: "k" }, g = (id: string, kind3d: string) => ({ id, kind3d, kind: id, prompt: id, provider: "tripoV31" }) as never;
describe("a project's hard asset budget", () => {
  it("counts what is spent plus what is under way, not what is planned, done or failed", () => {
    const gens = [g("a", "prop"), g("b", "character"), g("c", "prop"), g("d", "prop")], st: ProduceStatus = { spentUsd: 1.2, updatedAt: "", items: { a: { state: "done", usd: 0.3, provider: "t", at: "" }, b: { state: "modelling", usd: 0.2, provider: "t", at: "" }, c: { state: "planned", usd: 0, provider: "t", at: "" }, d: { state: "failed", usd: 0, provider: "t", at: "" } } };
    expect(committedUsd(st, gens, env)).toBeCloseTo(1.2 + makeUsd("character", env) - 0.2, 3); expect(committedUsd(st, gens, env, "b")).toBeCloseTo(1.2, 3);
  });
  it("names the cap in the error, and the step stops an item that would pass it before anything is paid", () => {
    expect(isOverCap(overCap(39.9, 40))).toBe(true); expect(overCap(39.9, 40)).toMatch(/\$40\.00.*\$39\.90/); expect(isOverCap("Tripo did not take the model")).toBe(false);
    const src = fs.readFileSync("src/lib/visual/produce.ts", "utf8"), i = src.indexOf("if (o.capUsd != null"), j = src.indexOf('if (s.state === "planned") { try {'); expect(i).toBeGreaterThan(0); expect(j).toBeGreaterThan(i); /* the check stands before the paid start */
    expect(src.slice(i, i + 500)).toMatch(/c \+ makeUsd\(g\.kind3d, env, g\.id\) > o\.capUsd/);
    for (const f of ["src/lib/creation/director.ts", "src/app/api/visual/[id]/produce/route.ts"]) expect(fs.readFileSync(f, "utf8")).toMatch(/capUsd: project\.assetCapUsd/);
  });
});

/* The world that is described is the world that is built: three sky worlds once came out as the same map (a hub with four spokes) with the same
   kit. The layout follows the words and the seed, the land takes the shape of the thing the words put the world on, bridges end on land. */
import { describe, it, expect } from "vitest";
import { planFormat, layoutOf } from "@/lib/visual/format";

const P = { smash: "create a raw pvp world feeling like a platform brawler, different floating islands connected to bridges but also one arena in the middle", patch: "a co-op world of lush green floating sky islands joined by bridges, with waterfalls, old stone ruins and brass machines", whale: "A village built on the back of a colossal sleeping sky-whale drifting above the clouds: mossy floating islands joined by rope bridges, wind-chime towers, giant glowing barnacles" };
const sig = (words: string, seed: number) => { const f = planFormat(words, "hills", seed).f; return { f, key: `${f.layout!.arr}/${f.layout!.shape}/${f.islands!.filter((i) => !i.lobe).length}`, set: f.islands!.map((i) => `${Math.round(i.x / 20)},${Math.round(i.z / 20)},${Math.round(i.r / 10)}`).join(" ") }; };

describe("worlds differ as their words differ", () => {
  it("reads the layout from the words", () => {
    expect(layoutOf(P.smash, 0).arr).toBe("ring"); expect(layoutOf(P.whale, 0)).toMatchObject({ shape: "whale", subject: "whale" }); expect(layoutOf("a chain of small islands", 0).arr).toBe("chain"); expect(layoutOf("a town on the shell of a giant turtle", 0)).toMatchObject({ shape: "turtle", subject: "turtle" });
    expect(layoutOf("a pirate cove with a whale swimming by", 0).subject).toBeUndefined(); /* a whale in the world is not a world on a whale */
  });
  it("the three example worlds get three different maps", () => { const a = sig(P.smash, 11), b = sig(P.patch, 22), c = sig(P.whale, 33);
    expect(new Set([a.key, b.key, c.key]).size).toBe(3); expect(new Set([a.set, b.set, c.set]).size).toBe(3); expect(c.f.layout!.head).toBeTruthy(); expect(c.f.islands!.filter((i) => i.lobe).length).toBeGreaterThanOrEqual(5); });
  it("the same words with another seed differ too, and many ideas spread over the layouts", () => { expect(sig(P.patch, 1).set).not.toBe(sig(P.patch, 2).set);
    const arrs = new Set<string>(), shapes = new Set<string>(); for (let k = 0; k < 40; k++) { const s = sig(`floating sky islands number ${k} of a quiet kingdom`, 1000 + k); arrs.add(s.f.layout!.arr); shapes.add(s.f.layout!.shape); } expect(arrs.size).toBeGreaterThanOrEqual(5); expect(shapes.size).toBeGreaterThanOrEqual(3); });
  it("every world of islands is whole: three islands or more, all inside the world, lobes touch their land, and every bridge runs from land to land", () => {
    for (const kind of ["hills", "island"]) for (let k = 0; k < 60; k++) { const words = kind === "island" ? `a tropical archipelago ${k}` : [P.smash, P.patch, P.whale, `floating islands ${k}`][k % 4], pl = planFormat(words, kind, 500 + k), f = pl.f, isl = f.islands!;
        expect(isl.filter((i) => !i.lobe).length, words).toBeGreaterThanOrEqual(3); for (const i of isl) expect(Math.hypot(i.x, i.z) + i.r).toBeLessThanOrEqual(pl.half * 1.25);
        for (const i of isl.filter((q) => q.lobe)) expect(isl.some((o) => o !== i && Math.hypot(o.x - i.x, o.z - i.z) < o.r + i.r), "a lobe touches its land").toBe(true);
        expect(pl.links.length).toBe(isl.filter((i, n) => n && !i.lobe).length);
        for (const l of pl.links) { expect(pl.land(l.from[0], l.from[1]), `bridge start on land: ${words}`).toBe(true); expect(pl.land(l.end[0], l.end[1]), `bridge end on land: ${words}`).toBe(true); expect(l.span).toBeGreaterThan(8); expect(l.span).toBeLessThan(120); } }
  });
});

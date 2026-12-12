// @ts-nocheck
/* Front W, round 8: coherence before freedom. The owner on a live world: "it just spawns things a bit everywhere."
   Every thing a plan sets down belongs to a named part of the place, the parts are joined, nothing floats, overlaps or stands outside;
   a house stands level and clear of a ramp; a void world draws no sheet where there is no land; the rules get the world's own places. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { IDEAS, planFor } from "./harness/see-world";
import { WILD } from "./harness/wild-places";
import { coherence, namedPlaces, withCoherence } from "@/lib/visual/coherence";
import { evalScript, reach, unreached } from "@/lib/visual/worldscript";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { loadEngine } from "./harness/engine-env.mjs";

const faults = (list) => { const bad = []; const tot = { orphans: 0, unjoined: 0, floating: 0, overlaps: 0, outside: 0 }; for (const w of list) { const c = coherence(planFor(w).bp); for (const k of Object.keys(tot)) tot[k] += c[k].length; if (c.total) bad.push(`${w}: ${JSON.stringify(c)}`.slice(0, 200)); } return { bad, tot }; };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };

describe("every thing set down belongs to the place", () => {
  it("the sixty wild places, first half: no thing that belongs to no named part, nothing unjoined, floating, overlapping or outside", () => { const r = faults(WILD.slice(0, 30).map((w) => w[0])); expect(r.bad).toEqual([]); }, 120000);
  it("the sixty wild places, second half", () => { const r = faults(WILD.slice(30).map((w) => w[0])); expect(r.bad).toEqual([]); }, 120000);
  it("the forty ideas of the eyes", () => { const r = faults(IDEAS); expect(r.bad).toEqual([]); fs.mkdirSync("node_modules/.promis-harness/w8", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/w8/coherence.json", JSON.stringify(r.tot)); }, 150000);
  it("the loose rocks of a plan are gathered into outcrops by the place's parts on natural ground, and left out on built ground", () => {
    const town = planFor("a viking village in the snow").bp, rocks = town.props.filter((p) => p.family === "rocks"), parts = namedPlaces(town); expect(rocks.length).toBeGreaterThan(0);
    expect(coherence(town).orphans).toEqual([]); expect(parts.length).toBeGreaterThan(2);
    const clock = planFor("a city inside a clock").bp; expect(clock.props.filter((p) => p.family === "rocks").length).toBe(0);
    /* the old plan: rocks anywhere on the land. Scattered again, the check counts them and the pass gathers them */ const again = planFor("a viking village in the snow").bp; const half = again.size / 2; again.props.push({ id: "r91", kind: "rocks", family: "rocks", x: half - 12, z: half - 12 }, { id: "r92", kind: "rocks", family: "rocks", x: -(half - 14), z: half - 10 }); const n0 = coherence(again).orphans.length; withCoherence(again); expect(coherence(again).orphans).toEqual([]); expect(n0 + (again.gathered?.out ?? 0)).toBeGreaterThan(0); });
});

describe("a house has ground of its own", () => {
  it("no house stands in a ramp's corridor or with a side of its footprint a metre off its middle", () => { const bad = [];
    for (const w of ["a desert canyon with a river", "rice terraces with a shrine", "a samurai castle town on terraces", "a medieval walled town", "a mountain monastery", "a martian mining colony"]) for (const seed of [undefined, 104]) { const { bp, script } = seed ? planFor(w, seed) : planFor(w), ev = evalScript(script), ramps = script.ops.filter((o) => o.op === "ramp" && o.pts);
      for (const b of bp.structures) { if (b.kind === "bridge" || /^lm-|wall|gate|tower|pier|quay|dock|lift|mast|sign/.test(`${b.id} ${b.kind}`)) continue; const r = Math.max(1.2, (b.size || 6) * 0.42), h = ev.height(b.x, b.z);
        for (const o of ramps) { const [a, c] = o.pts, dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((b.x - a[0]) * dx + (b.z - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(b.x - a[0] - dx * t, b.z - a[1] - dz * t) < (o.w || 7) / 2 + r) bad.push(`${w} ${b.id} on a ramp`); }
        for (const [ex, ez] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (Math.abs(ev.height(b.x + ex, b.z + ez) - h) > 1.25) { bad.push(`${w} ${b.id} tilted`); break; } } }
    expect(bad).toEqual([]); }, 120000);
  it("nothing stands in the bed of the river, lake or pond the engine digs (the planner's wet knew the sea only)", () => { const bad = [];
    for (const w of ["a desert canyon with a river", "a medieval market town by a river", "a canal town", "a frozen lake town", "a farm valley with a windmill", "a desert oasis town"]) for (const seed of [undefined, 104, 103]) { const { bp } = seed ? planFor(w, seed) : planFor(w), W = bp.water; if (!W || !W.r) continue;
      const wet = (x, z, g) => W.kind === "river" && W.points ? W.points.some((p, i) => { if (!i) return false; const [ax, az] = W.points[i - 1], dx = p[0] - ax, dz = p[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < W.r * 1.6 + g; }) : (W.kind === "lake" || W.kind === "pond") && Math.hypot(x - W.x, z - W.z) < W.r * 1.15 + g;
      for (const b of bp.structures) if (b.kind !== "bridge" && !/^lm-|wall|gate|tower|pier|quay|dock|lift|mast|sign/.test(`${b.id} ${b.kind}`) && wet(b.x, b.z, 1)) bad.push(`${w} ${seed} ${b.id}`); for (const v of bp.vegetation) for (const [x, z] of v.spots ?? []) if (wet(x, z, 0)) bad.push(`${w} ${seed} plant`); }
    expect(bad).toEqual([]); }, 120000);
  it("the engine moves nothing off a way onto a slope: in the canyon every house the engine holds stands level", async () => { const done = quiet(); try { const { bp, script } = planFor("a desert canyon with a river", 104), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}), ev = evalScript(script);
      const W = bp.water, bed = (x, z, g) => W && W.points && W.points.some((p, i) => { if (!i) return false; const [ax, az] = W.points[i - 1], dx = p[0] - ax, dz = p[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < W.r * 1.6 + g; }); void ev;
      for (const b of bp.structures) { if (b.kind === "bridge" || /^lm-|wall|gate|tower/.test(`${b.id} ${b.kind}`)) continue; const r = Math.max(1.2, (b.size || 6) * 0.42), h = w.land.heightAt(b.x, b.z); expect(bed(b.x, b.z, 0), b.id + " in the river's bed").toBeFalsy(); for (const [ex, ez] of [[r, 0], [-r, 0], [0, r], [0, -r]]) expect(Math.abs(w.land.heightAt(b.x + ex, b.z + ez) - h), b.id).toBeLessThan(1.6); } } finally { done(); } }, 60000);
});

describe("joined, and seen right from outside", () => {
  it("a thin horn of land whose cells touch at a corner is one piece: the archipelago's far isles are reached", () => { for (const seed of [71, 53]) { const s = scriptByRules("an archipelago", seed); expect(unreached(s), String(seed)).toEqual([]); const R = reach(s); for (const l of s.links) expect(R.near(l.a[0], l.a[1], 8, R.seen), "a bridge starts on reached land").toBeGreaterThanOrEqual(0); } });
  it("a land in the void draws no sheet where there is no land (no dark slabs at its corners)", async () => { const done = quiet(); try { const { bp, script } = planFor("floating ruins"), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); expect(script.void).toBe(true);
      const g = w.land.geometry, p = g.attributes.position, ix = g.index.array, lim = (Number.isFinite(+script.base) ? +script.base : -80) + 0.6; let flat = 0; for (let i = 0; i + 2 < ix.length; i += 3) if (p.getY(ix[i]) <= lim && p.getY(ix[i + 1]) <= lim && p.getY(ix[i + 2]) <= lim) flat++; expect(flat).toBe(0); expect(w.land.userData.voidTrim).toBeGreaterThan(100); expect(ix.length).toBeGreaterThan(300); } finally { done(); } }, 60000);
});

describe("the world's own places, for the rules", () => {
  it("a market town names its market, with where it is; a station names its rooms; the nearest to the start come first", () => {
    const town = planFor("a medieval market town by a river").bp, P = namedPlaces(town); expect(P.length).toBeGreaterThanOrEqual(5); expect(P.some((p) => /market|square/i.test(p.name))).toBe(true); for (const p of P) { expect(Number.isFinite(p.x) && Number.isFinite(p.z) && p.r >= 3).toBe(true); expect(Math.abs(p.x)).toBeLessThan(town.size / 2); }
    const d = (p) => Math.hypot(p.x - town.spawn.x, p.z - town.spawn.z); for (let i = 1; i < P.length; i++) expect(d(P[i])).toBeGreaterThanOrEqual(d(P[i - 1]) - 0.01);
    expect(town.named?.length).toBe(P.length); /* written on the blueprint for the engine and the rules */
    const st = planFor("a space station").bp, R = namedPlaces(st); expect(R.filter((p) => p.kind === "room").length).toBeGreaterThanOrEqual(5); expect(R.some((p) => /reactor|bridge|command|engine/i.test(p.name))).toBe(true); });
});

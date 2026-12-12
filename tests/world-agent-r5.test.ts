/* The world assistant, round 5: new land (an island in the sea with its bridge, a hill, a lake), things placed where they were asked and
   spread by size (never on one spot, never on paths, in buildings or the water), the hero's spells and attacks as powers on keys. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom, type Blueprint } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { landAt, editHeight, islandShore, type LandEdit } from "@/lib/visual/format";
import { agentOps, applyOps, opsByRules, resolver } from "@/lib/creation/world-agent";
import { applyAll } from "@/lib/creation/agent-plan";
import { liveOpsOf } from "@/lib/creation/live-translate";
import { opLine } from "@/lib/creation/director";
import type { ModelCall } from "@/lib/anthropic";

const world = (p = "a pirate harbour town on a tropical coast") => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };
const model = (input: unknown) => (async () => ({ input, usage: { inputTokens: 1, outputTokens: 1 } })) as never;
const extra = (bp: Blueprint): LandEdit[] => bp.terrain.edits ?? [];
const land = (bp: Blueprint) => resolver(bp, [], null).onLand;
const islandAsk = { answer: "En ö med bro, monster, skelett och en drake.", ops: [
  { op: "foe_add", name: "Skeletons", kind: "melee", count: 6, near: "island" }, { op: "foe_add", name: "Dragon", kind: "boss", near: "island", height: 6 },
  { op: "structure_add", kind: "bridge", near: "player" }, { op: "land_add", kind: "island", near: "water" }, { op: "foe_add", name: "Monsters", count: 8, near: "island" }, { op: "pickup_add", name: "Gold", near: "island" }] };

describe("an island in the sea with a bridge, and what was asked for on it", () => {
  const bp0 = world(), sink: ModelCall[] = [];
  it("the island is raised in the sea, the bridge spans the water from the shore to it, and nothing lands by the hero", async () => {
    expect(bp0.water?.kind).toBe("sea");
    const r = await agentOps("skapa en ny ö som man når via en bro, med massor av monster, skelett och en drake", bp0, [], null, { sink, env: { ANTHROPIC_API_KEY: "k" }, call: model(islandAsk) });
    const a = applyOps(bp0, [], r.ops), bp = a.bp, isl = extra(bp).find((e) => e.kind === "island")!, on = land(bp);
    expect(isl).toBeTruthy(); expect(extra(bp0)).toHaveLength(0); expect(landAt(bp0.terrain.format!, bp0.size / 2, isl.x, isl.z)).toBe(false); /* it was sea before */ expect(on(isl.x, isl.z)).toBe(true);
    const bridges = bp.structures.filter((s) => s.kind === "bridge" && !bp0.structures.some((o) => o.id === s.id)); expect(bridges).toHaveLength(1); /* the asked bridge in the meadow is not built */
    const b = bridges[0], c = Math.cos(b.yaw!), d = -Math.sin(b.yaw!), h = b.span! / 2, e1 = [b.x - c * (h - 4), b.z - d * (h - 4)], e2 = [b.x + c * (h - 4), b.z + d * (h - 4)];
    expect(on(e1[0], e1[1]) && on(e2[0], e2[1])).toBe(true); /* both ends on land */ expect(on(b.x, b.z)).toBe(false); /* it crosses water */
    expect(Math.min(Math.hypot(e1[0] - isl.x, e1[1] - isl.z), Math.hypot(e2[0] - isl.x, e2[1] - isl.z))).toBeLessThan(isl.r);
    for (const f of bp.life!.foes!) { expect(on(f.x, f.z)).toBe(true); expect(Math.hypot(f.x - isl.x, f.z - isl.z)).toBeLessThan(isl.r * islandShore(isl.h)); }
    const gold = bp.life!.pickups!.find((p) => p.name === "Gold")!; expect(Math.hypot(gold.x - isl.x, gold.z - isl.z)).toBeLessThan(isl.r);
    const spots = bp.life!.foes!.map((f) => `${f.x},${f.z}`); expect(new Set(spots).size).toBe(spots.length); /* not all on one spot */
    const dragon = bp.life!.foes!.find((f) => f.name === "Dragon")!; for (const f of bp.life!.foes!) if (f !== dragon) expect(Math.hypot(f.x - dragon.x, f.z - dragon.z)).toBeGreaterThan(8);
    const k = Math.cos(b.yaw!), q = -Math.sin(b.yaw!), along = (dragon.x - b.x) * k + (dragon.z - b.z) * q, side = Math.abs(-(dragon.x - b.x) * q + (dragon.z - b.z) * k);
    expect(Math.abs(along) > b.span! / 2 + 4 || side > 8).toBe(true); /* the dragon does not stand in the bridge */
    expect(a.lifeOnly).toBe(false); expect(a.touched.land).toHaveLength(1); expect(a.touched.paths.length).toBe(2);
    const live = liveOpsOf(a, bp0)!; expect(live[0]).toEqual({ op: "land", kind: "island", x: isl.x, z: isl.z, r: isl.r, h: isl.h }); expect(live.findIndex((o) => o.op === "structure_add")).toBeGreaterThan(0);
    expect(opLine({ op: "land_add", kind: "island" })).toMatch(/island/); });
  it("the same in steps (the planned job applies op by op): land still first, no meadow bridge", () => {
    const a = applyAll(bp0, [], islandAsk.ops as never, null), isl = extra(a.bp).find((e) => e.kind === "island")!;
    expect(a.bp.structures.filter((s) => s.kind === "bridge").length).toBe(bp0.structures.filter((s) => s.kind === "bridge").length + 1);
    for (const f of a.bp.life!.foes!) expect(Math.hypot(f.x - isl.x, f.z - isl.z)).toBeLessThan(isl.r); expect(a.touched.land).toHaveLength(1); });
  it("the engine's edit formula: the island top h above the water, its shore where it meets the water, nothing outside r", () => {
    const f: LandEdit = { kind: "island", x: 0, z: 0, r: 40, h: 6 }, lvl = -0.6, sh = islandShore(6) * 40;
    expect(editHeight(f, 0, 0, -5, lvl)).toBeCloseTo(lvl + 6); expect(editHeight(f, 41, 0, -5, lvl)).toBe(-5); expect(editHeight(f, sh - 0.5, 0, -5, lvl)).toBeGreaterThan(lvl); expect(editHeight(f, sh + 0.5, 0, -5, lvl)).toBeLessThan(lvl);
    const hill: LandEdit = { kind: "hill", x: 0, z: 0, r: 30, h: 10 }; expect(editHeight(hill, 0, 0, 1)).toBeCloseTo(11); expect(editHeight(hill, 31, 0, 1)).toBe(1);
    expect(editHeight({ kind: "lake", x: 0, z: 0, r: 20, h: 3 }, 0, 0, 1)).toBeCloseTo(-2); expect(editHeight({ kind: "flatten", x: 0, z: 0, r: 20, h: 4 }, 0, 0, 1)).toBeCloseTo(4); });
  it("a plateau is a flatten edit with h", () => { const a = applyOps(world(), [], [{ op: "land_add", kind: "plateau", h: 12 }]); expect(extra(a.bp)[0]).toMatchObject({ kind: "flatten", h: 12 }); });
  it("a world with no sea gets a lake round the island, and the bridge crosses the lake", () => {
    const bp1 = world("a quiet inland meadow village among hills"); if (bp1.water?.kind === "sea") return;
    const a = applyOps(bp1, [], [{ op: "land_add", kind: "island" }]), ex = extra(a.bp), on = land(a.bp);
    expect(ex.map((e) => e.kind)).toEqual(["lake", "island"]); const isl = ex[1]; expect(on(isl.x, isl.z)).toBe(true); expect(on(isl.x + isl.r * 1.2, isl.z)).toBe(false); expect(a.bp.structures.some((s) => s.kind === "bridge" && s.span! > 10)).toBe(true); });
});

describe("placement sense", () => {
  it("a boss, a dragon to ride and cars keep clear of buildings, bridges, paths and each other; boats go on the water", () => {
    const bp0 = world(), a = applyOps(bp0, [], [{ op: "foe_add", name: "Boss", kind: "boss", near: "village" }, { op: "ride_add", kind: "dragon", near: "village" }, { op: "vehicle_add", kind: "car", count: 3, near: "village" }, { op: "vehicle_add", kind: "boat", count: 2 }, { op: "npc_add", name: "A" }, { op: "npc_add", name: "B" }]), bp = a.bp, on = land(bp);
    const big = [...bp.life!.foes!, ...bp.life!.rides!, ...bp.life!.vehicles!.filter((v) => v.kind !== "boat")];
    for (const t of big) { for (const s of bp.structures) if (s.kind !== "bridge") expect(Math.hypot(s.x - t.x, s.z - t.z)).toBeGreaterThan(s.size * 0.6); expect(on(t.x, t.z)).toBe(true); }
    for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) expect(Math.hypot(big[i].x - big[j].x, big[i].z - big[j].z)).toBeGreaterThan(4);
    for (const v of bp.life!.vehicles!.filter((v) => v.kind === "boat")) expect(on(v.x, v.z)).toBe(false);
    const [n1, n2] = bp.life!.npcs!; expect(Math.hypot(n1.x - n2.x, n1.z - n2.z)).toBeGreaterThan(2); });
  it("a hill and a lake are new land; things given near them stand on them", () => {
    const a = applyOps(world(), [], [{ op: "land_add", kind: "hill", h: 20 }, { op: "land_add", kind: "lake" }, { op: "foe_add", name: "Boss", kind: "boss", near: "hill" }]), ex = extra(a.bp), hill = ex.find((e) => e.kind === "hill")!;
    expect(ex.find((e) => e.kind === "lake")).toBeTruthy(); const b = a.bp.life!.foes![0]; expect(Math.hypot(b.x - hill.x, b.z - hill.z)).toBeLessThan(hill.r * 0.6); expect(liveOpsOf(a, world())!.filter((o) => o.op === "land").map((o) => (o as { kind: string }).kind)).toEqual(["hill", "lake"]); });
});

describe("Swedish asks by rules", () => {
  it("en ny ö med bro, massor av monster, skelett och en drake: an island first, everything on it, the dragon a foe", () => {
    const r = opsByRules("Jag vill ha en ny ö som man når via en bro, med massor av monster, skelett och en drake"), ops = r.ops;
    expect(ops[0]).toMatchObject({ op: "land_add", kind: "island" }); expect(ops.some((o) => o.op === "structure_add")).toBe(false);
    const foes = ops.filter((o) => o.op === "foe_add") as { name?: string; near?: string; kind?: string }[];
    expect(foes.map((f) => f.name).sort()).toEqual(["Dragon", "Monsters", "Skeletons"]); expect(foes.every((f) => f.near === "island")).toBe(true); expect(foes.find((f) => f.name === "Dragon")!.kind).toBe("boss");
    expect(ops.some((o) => o.op === "ride_add")).toBe(false); expect(r.answer).not.toMatch(/[–—]/);
    const a = applyOps(world(), [], ops), isl = extra(a.bp).find((e) => e.kind === "island")!; for (const f of a.bp.life!.foes!) expect(Math.hypot(f.x - isl.x, f.z - isl.z)).toBeLessThan(isl.r); });
  it("en kulle, en sjö: land; 'på kullen' alone is no new hill", () => {
    expect(opsByRules("bygg en stor kulle").ops[0]).toMatchObject({ op: "land_add", kind: "hill" }); expect(opsByRules("gör en sjö här").ops[0]).toMatchObject({ op: "land_add", kind: "lake" });
    expect(opsByRules("sätt bossen på kullen").ops.some((o) => o.op === "land_add")).toBe(false); expect(opsByRules("I want a dragon to ride").ops.some((o) => o.op === "ride_add")).toBe(true); });
});

describe("the hero's spells and attacks", () => {
  it("ge min karaktär olika spells och attacker: powers on 1 to 4, Q and R, no props", () => {
    const r = opsByRules("ge min karaktär olika spells och attacker"); expect(r.ops.some((o) => o.op === "make")).toBe(false);
    const a = applyOps(world(), [], r.ops), p = a.bp.life!.hero!.powers!; expect(p.length).toBe(6); expect(p.map((x) => x.key)).toEqual(["1", "2", "3", "4", "Q", "R"]);
    expect(new Set(p.map((x) => x.kind)).size).toBe(6); expect(a.lifeOnly).toBe(true); expect(liveOpsOf(a, world())!.some((o) => o.op === "life")).toBe(true); });
  it("from the model: odd kinds mapped, keys never twice, remove by name, at most six", async () => {
    const bp = world(), sink: ModelCall[] = [];
    const r = await agentOps("give me fire and ice magic", bp, [], null, { sink, env: { ANTHROPIC_API_KEY: "k" }, call: model({ answer: "Fire and frost.", ops: [{ op: "hero_powers", powers: [{ name: "Flame burst", kind: "fire" }, { name: "Frost nova", kind: "frost", key: "1" }, { name: "Thunder", kind: "weird" }] }] }) });
    const a = applyOps(bp, [], r.ops), p = a.bp.life!.hero!.powers!; expect(p.map((x) => x.kind)).toEqual(["fireball", "ice", "lightning"]); expect(new Set(p.map((x) => x.key)).size).toBe(3);
    const b = applyOps(a.bp, [], [{ op: "hero_powers", mode: "remove", names: ["Frost nova"] }]); expect(b.bp.life!.hero!.powers!.map((x) => x.name)).toEqual(["Flame burst", "Thunder"]);
    expect(opLine({ op: "hero_powers", powers: [{ name: "Flame burst" }] })).toMatch(/Flame burst/); });
});

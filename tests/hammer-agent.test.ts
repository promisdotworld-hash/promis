/* The creator asks for a hammer, things to smash, shift and restore, a puzzle, the hammer's foes and multiplayer in words: the rules (no model)
   and the assistant's operations lay them into the world's life, and a first world takes them from its words. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { opsByRules, applyOps, Op } from "@/lib/creation/world-agent";
import { withFirstLife } from "@/lib/creation/director";
import { summaryOf } from "@/lib/creation/agent-plan";

const plan = (prompt = "a quiet village in a green valley") => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const ASK = "give my hero a giant hammer that can smash, shift and restore, add a broken bridge to restore and a beam puzzle";

describe("the hammer by words", () => {
  it("the creator's sentence becomes a hammer, a broken bridge and a beam puzzle tied to the bridge", () => {
    const r = opsByRules(ASK); expect(r.ops.map((o) => o.op)).toEqual(expect.arrayContaining(["hammer_set", "thing_add", "puzzle_add"])); for (const o of r.ops) expect(Op.safeParse(o).success, o.op).toBe(true);
    const a = applyOps(plan(), [], r.ops), L = a.bp.life!; expect(a.lifeOnly, "a change of life only: it goes in live").toBe(true); expect(L.hammer!.abilities).toEqual(["smash", "shift", "restore"]);
    const b = L.restorables!.find((q) => q.kind === "bridge")!; expect(Math.hypot(b.x2! - b.x, b.z2! - b.z)).toBeCloseTo(14, 0); const p = L.puzzles![0]; expect(p.kind).toBe("beam"); expect(p.target).toBe(b.id); if (p.kind === "beam") { expect(p.mirrors.length).toBe(1); expect(Math.hypot(p.receiver.x - p.x, p.receiver.z - p.z)).toBeGreaterThan(5); }
    expect(summaryOf(r.ops, [])).toMatch(/hammer/); });
  it("modules, a core, crates, plates and the hammer's foes are read from words in English and Swedish", () => {
    const ops = opsByRules("a fire and gravity hammer, a world core, crates, pressure plates, slimes, sentinels, stalkers and a colossus").ops; expect(ops.find((o) => o.op === "hammer_set")).toMatchObject({ modules: ["gravity", "fire"] });
    expect(ops.filter((o) => o.op === "foe_add").map((o) => (o as { archetype?: string }).archetype).sort()).toEqual(["colossus", "sentinel", "slime", "stalker"]);
    const L = applyOps(plan(), [], ops).bp.life!; expect(L.restorables!.some((q) => q.kind === "core")).toBe(true); expect(L.breakables!.length).toBe(6); const pl = L.puzzles!.find((q) => q.kind === "plates")!; expect(pl.target).toBeTruthy(); expect(L.shiftables!.some((q) => q.kind === "block"), "a block to hold the second plate alone").toBe(true); expect(L.foes!.find((f) => f.archetype === "colossus")!.kind).toBe("boss");
    const sv = opsByRules("ge min hjälte en slägga och en trasig bro").ops; expect(sv.map((o) => o.op)).toEqual(expect.arrayContaining(["hammer_set", "thing_add"])); });
  it("the assistant's own operations are laid in with safe numbers", () => {
    const a = applyOps(plan(), [], [{ op: "hammer_set", modules: ["ice"], scrap: 1e9 }, { op: "thing_add", type: "restorable", kind: "nonsense", cost: -5, near: "village" }, { op: "thing_add", type: "shiftable", kind: "lightbridge", length: 999, near: "village" }, { op: "puzzle_add", kind: "plates", near: "village" }] as Op[]), L = a.bp.life!;
    expect(L.hammer).toMatchObject({ modules: ["ice"], scrap: 9999 }); expect(L.restorables![0]).toMatchObject({ kind: "bridge", cost: 0 }); const lb = L.shiftables!.find((q) => q.kind === "lightbridge")!; expect(Math.hypot(lb.x2! - lb.x, lb.z2! - lb.z)).toBeLessThanOrEqual(30.01);
    for (const q of [...L.restorables!, ...L.shiftables!]) { expect(Number.isFinite(q.x)).toBe(true); expect(Number.isFinite(q.z)).toBe(true); } expect(applyOps(a.bp, [], [{ op: "hammer_set", remove: true }] as Op[]).bp.life!.hammer).toBeUndefined(); });
  it("a first world takes the hammer and its things from the words that made it", () => { const L = withFirstLife(plan(), opsByRules(`A broken sky kingdom. ${ASK}`)).life!; expect(L.hammer).toBeTruthy(); expect(L.restorables!.length).toBeGreaterThan(0); expect(L.puzzles!.length).toBe(1); });
});

describe("multiplayer by words", () => {
  it("multiplayer, co-op, with friends, med vänner and tillsammans turn the rule on, and rules_set can turn it off", () => {
    for (const w of ["make it multiplayer", "a co-op world", "coop please", "I want to play with friends", "jag vill spela med vänner", "vi ska spela tillsammans"]) { const r = opsByRules(w); expect(r.ops, w).toContainEqual({ op: "rules_set", multiplayer: true }); expect(r.answer).not.toMatch(/not possible/i); }
    const on = applyOps(plan(), [], opsByRules("multiplayer with wolves that attack me").ops).bp; expect(on.life!.rules!.multiplayer).toBe(true); expect(applyOps(on, [], [{ op: "rules_set", multiplayer: false }] as Op[]).bp.life!.rules!.multiplayer).toBeUndefined();
    const src = fs.readFileSync("src/lib/creation/world-agent.ts", "utf8"); expect(src).not.toMatch(/cannot be done in this world yet/); expect(src).toMatch(/Multiplayer is rules_set multiplayer true/); });
});

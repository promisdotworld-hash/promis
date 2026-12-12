// @ts-nocheck
/* Front P, round 3: a way of playing changed from the chat writes the world's own first game again so it fits, says so, and leaves a game the creator asked for alone. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { withFirstShape, refitGame } from "@/lib/creation/director";
import { applyModeOp, modeOpFromChat } from "@/lib/creation/modes";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); if (bp.life && bp.life.rules) delete bp.life.rules.script; return bp; };
const scr = (bp) => bp.life?.rules?.script, FIGHT = /"genre":"(waves|stealth|hunt|boss|arena|survive|escort|rescue)"|"kind":"foe"|rival|hunted/i;
describe("a mode changed from the chat refits the first game", () => {
  it("a fight on foot becomes a game that is driven, or is put away, when the world turns into a driving game; and the creator is told", () => {
    const words = "a village where I defend the gate from raiders", bp = withFirstShape(plan(words), words); expect(JSON.stringify(scr(bp))).toMatch(FIGHT);
    const op = modeOpFromChat("turn this into a kart racing game"); expect(op).toBeTruthy(); const moved = applyModeOp(bp, op), r = refitGame(moved, words);
    expect(r.note).toBeTruthy(); const s = scr(r.bp); if (s) { expect(JSON.stringify(s)).not.toMatch(FIGHT); expect(s.things.some((t) => t.id === "wayon")).toBe(true); expect(r.note).toContain(s.title); }
    /* the same call on the old code path (no refit) left the fight in a kart: the moved world still carries it */ expect(JSON.stringify(scr(moved))).toMatch(FIGHT); });
  it("as a hand over the land the game is one that is clicked through, with no foes", () => {
    const words = "a harbour where I hunt the sea raiders", bp = withFirstShape(plan(words), words), op = modeOpFromChat("make it a god game with no hero") ?? { op: "mode.set", mode: { camera: "god", move: "none", hero: "none" }, replace: true };
    const r = refitGame(applyModeOp(bp, op), words); expect(r.note).toBeTruthy(); expect(scr(r.bp)).toBeTruthy(); expect(JSON.stringify(scr(r.bp))).not.toMatch(FIGHT); });
  it("from the side everything the game sets down is moved onto the hero's line", () => {
    const words = "a village where I light the beacons", bp = withFirstShape(plan(words), words), op = modeOpFromChat("make it a side-scrolling platformer") ?? { op: "mode.set", mode: { camera: "side", move: "plane" }, replace: true };
    const mv = applyModeOp(bp, op), r = refitGame(mv, words), s = scr(r.bp), ax = (mv.playMode.axis ?? ((mv.spawn.yaw ?? 0) + Math.PI / 2)), nx = Math.cos(ax), nz = -Math.sin(ax);
    expect(r.note).toBeTruthy(); const off = [...(s.things ?? []), ...(s.zones ?? [])].filter((q) => Number.isFinite(q.x) && Number.isFinite(q.z)).map((q) => Math.abs((q.x - mv.spawn.x) * nx + (q.z - mv.spawn.z) * nz)); expect(off.length).toBeGreaterThan(2); expect(Math.max(...off)).toBeLessThan(1.5); });
  it("a game the creator asked for in their own words, a mode that takes any game, and a world with no game are left alone", () => {
    const words = "a village where I defend the gate from raiders", bp = withFirstShape(plan(words), words), kart = { op: "mode.set", mode: { camera: "chase", move: "drive", hero: "vehicle" }, replace: true };
    const own = JSON.parse(JSON.stringify(bp)); own.life.rules.script.things = own.life.rules.script.things.filter((t) => t.id !== "wayon"); const a = refitGame(applyModeOp(own, kart), words); expect(a.note).toBeUndefined(); expect(JSON.stringify(scr(a.bp))).toBe(JSON.stringify(scr(own)));
    const fp = refitGame(applyModeOp(bp, { op: "mode.set", mode: { camera: "first" } }), words); expect(fp.note).toBeUndefined();
    const none = refitGame(applyModeOp(plan(words), kart), words); expect(none.note).toBeUndefined(); });
});

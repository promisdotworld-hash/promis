// Front Q, round 1: the first-minute gate on the server, before version 1 is saved. Run on the owner's recorded live worlds: the canyon
// planned from the brief the live planner got, with what the live world really set down (fixer F4's read: a 30 m rope ladder, two bridges),
// and the hollow tree. Each fixture has faults before the gate and none after, or the fault is named in the note.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { worldBrief } from "@/lib/creation/vision";
import { serverChecks, firstMinuteGate, ambienceFor, bandOf } from "@/lib/quality/first-minute";
import { planFor } from "./harness/see-world";

type AnyBp = Record<string, any>;
const canyon = JSON.parse(readFileSync("tests/fixtures/live-canyon-vision.json", "utf8")), live2 = JSON.parse(readFileSync("tests/fixtures/live-canyon2-world.json", "utf8"));
const brief = worldBrief(canyon.message, canyon.vision);
const failing = (bp: AnyBp, words: string) => serverChecks(bp, words).filter((c) => !c.pass).map((c) => c.id);

/* the canyon as it stood live: the plan from the brief, with the things the live world set down */
function liveCanyon(): AnyBp { const bp = JSON.parse(JSON.stringify(planFor(brief).bp)) as AnyBp;
  bp.props = [...(bp.props ?? []), ...live2.props.map((p: AnyBp) => ({ provenance: "live", asset: { route: "library", ref: p.kit }, ...p }))];
  bp.life = { quests: [{ id: "quest-1", title: "The Dying River", giver: "Elder Odra", steps: [{ kind: "collect", target: "Water Bead", count: 8 }] }], rules: { script: { title: "Bring the caravan through", things: [], rules: [] } }, foes: [{ id: "f1", name: "Rockfall Colossus", kind: "boss", count: 1, x: (bp.spawn?.x ?? 0) + 6, z: bp.spawn?.z ?? 0, r: 4, hp: 300 }] };
  return bp; }

describe("front Q: the first-minute gate holds version 1 to the checks before the creator sees it", () => {
  it("the live canyon fails the gate's checks as it was shown: a 30 m ladder to nowhere, two games at once, a boss at the start, the plain day's sound", () => {
    const bp = liveCanyon(), f = failing(bp, brief);
    expect(f).toEqual(expect.arrayContaining(["purpose", "size", "one-game", "alive", "sound"]));
  });
  it("after the gate the live canyon passes every check the server can judge, and says what it did", () => {
    const g = firstMinuteGate(liveCanyon(), brief);
    expect(g.checks.filter((c) => !c.pass)).toEqual([]); expect(g.left).toEqual([]); expect(g.note).toBe("");
    expect(g.bp.props.some((p: AnyBp) => p.id === "f-spring-gate-1")).toBe(false);
    expect(g.bp.life.rules.script).toBeUndefined(); expect(g.bp.life.quests.length).toBe(1);
    const f = g.bp.life.foes[0], sp = g.bp.spawn ?? { x: 0, z: 0 }; expect(Math.hypot(f.x - sp.x, f.z - sp.z)).toBeGreaterThanOrEqual(20);
    expect(g.bp.ambience).toBe("river"); expect(g.fixed.length).toBeGreaterThanOrEqual(4); expect(g.ms).toBeLessThan(500);
  });
  it("the gate does not change the blueprint it is given", () => { const bp = liveCanyon(), copy = JSON.stringify(bp); firstMinuteGate(bp, brief); expect(JSON.stringify(bp)).toBe(copy); });
  it("a thing out of its kind's size is brought to it, never taken out: a stall four heroes high stands at 3.5 m", () => {
    const bp = JSON.parse(JSON.stringify(planFor("a medieval market town by a river").bp)) as AnyBp; bp.props.push({ id: "stall-x", kind: "prop", family: "fruit-stall", x: 10, z: 10, size: 7.2, provenance: "t", asset: { route: "library", ref: "x" } });
    expect(failing(bp, "a medieval market town by a river")).toContain("size");
    const g = firstMinuteGate(bp, "a medieval market town by a river"), st = g.bp.props.find((p: AnyBp) => p.id === "stall-x"); expect(st.size).toBe(3.5); expect(bandOf(st)).toEqual([2, 3.5]);
  });
  it("the owner's hollow tree keeps to its words and needs nothing taken out", () => {
    const words = "a village inside a giant hollow tree", bp = planFor(words).bp as AnyBp, g = firstMinuteGate(bp, words);
    expect(g.checks.find((c) => c.id === "words")!.pass).toBe(true); expect(g.checks.filter((c) => !c.pass)).toEqual([]); expect(g.bp.ambience).toBe("birds");
  });
  it("forty ideas come out of the gate with nothing left, each in under half a second", async () => {
    const { IDEAS } = await import("./harness/see-world"); let worst = 0;
    for (const w of IDEAS.slice(0, 40)) { const g = firstMinuteGate(planFor(w).bp as AnyBp, w); worst = Math.max(worst, g.ms); expect({ w, left: g.left }).toEqual({ w, left: [] }); }
    expect(worst).toBeLessThan(500);
  }, 160000);
  it("each place gets its own sound", () => {
    const s = (w: string) => ambienceFor(planFor(w).bp as AnyBp, w);
    expect(s("a pirate cove with a lighthouse")).toBe("sea"); expect(s("a desert canyon with a river")).toBe("river"); expect(s("a crystal cave deep underground")).toBe("cave"); expect(s("a mountain monastery")).toBe("wind"); expect(s("a space station")).toBe("hum");
  });
  it("the gate runs in creation before version 1 is saved, and a land against the words is planned once more", () => {
    const src = readFileSync("src/lib/creation/director.ts", "utf8"), gate = src.indexOf("firstMinuteGate(plan.blueprint"), save = src.indexOf('commit(project, files, "World built from your words"');
    expect(gate).toBeGreaterThan(0); expect(gate).toBeLessThan(save); expect(src.slice(gate, save)).toMatch(/planWorldFromText/);
  });
});

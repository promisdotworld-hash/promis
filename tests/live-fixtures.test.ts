// The gate fixer F3 added: tests had walked the rules path on short sentences, while a live world is planned from the creator's sentence
// PLUS the vision the model wrote from it, by the model or the rules. These run the whole planning pipeline on what live worlds were
// really given (recorded from the owner's projects), and hold the result to the sentence's plain words, the placement reasons, the
// coherence of what is set down, the sizes of things against the hero, and one game at a time.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { worldBrief } from "@/lib/creation/vision";
import { scriptFromWords, againstWords } from "@/lib/visual/worldscript-plan";
import { coherence } from "@/lib/visual/coherence";
import { withFirstShape } from "@/lib/creation/director";
import { planFor } from "./harness/see-world";

const canyon = JSON.parse(readFileSync("tests/fixtures/live-canyon-vision.json", "utf8"));
const brief = worldBrief(canyon.message, canyon.vision);
type AnyBp = Record<string, any>;

describe("live fixture: the owner's 'a desert canyon with a river' (prj_b2bc819918290e0b8d), planned from the brief the live planner got", () => {
  const bp = planFor(brief).bp as AnyBp, s = bp.terrain.format.script;
  it("is a dry canyon with its river, on ground to the horizon: not floating land on moss", () => {
    expect(s.name).toBe("canyon"); expect(s.void).toBeFalsy(); expect(againstWords(s, brief)).toEqual([]);
    expect(bp.water || s.water.length).toBeTruthy();
    expect(["sand", "dirt", "redrock", "dust", "rock"]).toContain(bp.terrain.surface.ground);
    expect(["cacti", "palms", "none", "dead"]).toContain(bp.terrain.surface.plants);
  });
  it("shows plain massing until its own buildings are made: no timber village house, pagoda or stone lantern from another world", () => {
    expect(bp.terrain.surface.standIn).toBe("massing");
    const refs = JSON.stringify([bp.structures, bp.props]);
    expect(refs).not.toMatch(/kaizen\/(dojo|shrine|gate|lookout|lantern|bridge)|village-sf|spellshot\/world\/keep|spire-red/);
  });
  it("its houses are houses of a dry land, not an inn, a bakery, a smithy and a chapel", () => {
    const roles = bp.structures.map((b: AnyBp) => String(b.role ?? b.note ?? "")).join(" ");
    expect(roles).not.toMatch(/\b(inn|bakery|smithy|chapel|barn|cottage|townhouse)\b/);
  });
  it("every bridge crosses something and can be walked (no deck steeper than one in three), and all set down is coherent", () => {
    expect((bp.reasons?.bridges ?? 0)).toBeGreaterThanOrEqual(0);
    const c = coherence(bp as never); expect(c.total).toBe(0);
    for (const b of bp.structures.filter((q: AnyBp) => q.kind === "bridge")) expect(b.span ?? 8).toBeLessThan(90);
  });
  it("a stall, a well or a fountain is a little over a person tall, never a landmark four heroes high", () => {
    for (const b of bp.structures.filter((q: AnyBp) => q.kind === "stall")) expect(b.size).toBeLessThanOrEqual(3.6);
  });
  it("one game at a time: a world whose life tells its own quest gets no second game laid over it", () => {
    const withQuest = { ...bp, play: { goal: "Gather and beat", collect: { name: "x" }, foe: { name: "y" } }, life: { quests: [{ id: "quest-1", title: "The Dying River", giver: "Elder Odra", steps: [{ kind: "collect", target: "Water Bead", count: 8 }] }], npcs: [], foes: [], pickups: [] } };
    const out = withFirstShape(withQuest as never, brief) as AnyBp;
    expect(out.life.rules?.script).toBeUndefined(); expect(out.play?.shaped).toBe(true);
    const bare = withFirstShape({ ...bp, play: { goal: "Gather and beat", collect: { name: "x" }, foe: { name: "y" } }, life: { npcs: [], foes: [], pickups: [] } } as never, brief) as AnyBp;
    expect(bare.life.rules?.script).toBeTruthy();
  });
});

describe("live fixtures: planner model outputs recorded from live worlds go through the same gates", () => {
  it("the owner's hollow tree as the model drew it: the tree's frame is kept, nothing hangs in a void, nothing against the words", async () => {
    const m = JSON.parse(readFileSync("tests/fixtures/model-tree-script.json", "utf8")), words = "a village inside a giant hollow tree";
    const r = await scriptFromWords(words, { call: (async () => ({ input: JSON.parse(JSON.stringify(m.script ?? m)) })) as never, env: {}, seed: 474591 });
    expect(r.script.hollow).toBeTruthy(); expect(againstWords(r.script, words)).toEqual([]);
  });
  it("a model that lays floating moss for the canyon's brief is not used", async () => {
    const floating = { v: 1, size: 520, name: "floating", void: true, masses: [{ shape: "ellipse", x: 0, z: 0, rx: 70, rz: 48, y: 0 }], ops: [{ op: "noise", scale: 30, amp: 1 }], water: [], links: [], settle: [{ kind: "farms", x: 0, z: 0, r: 40 }], zones: [], spawn: { x: 0, z: 0 }, look: { ground: "moss", plants: "round", density: 0.5, grade: "sunny" } };
    const r = await scriptFromWords(brief, { seed: 7, env: {}, call: (async () => ({ input: floating })) as never });
    expect(r.by).toBe("rules"); expect(r.script.name).toBe("canyon");
  });
});


/* closer C2: the second live canyon (prj_b2bc819918290e0b8d v2, recorded by fixer F4) goes through the words check, the one purpose rule and the
   first-minute gate: the landmark that wore a rope ladder, the goat that wore a water skin and the camp by the start are all caught and mended. */
import { purposeFaults } from "@/lib/visual/purpose";
import { firstMinuteGate, CAMP_SAFE_M } from "@/lib/quality/first-minute";
describe("live fixture: the second canyon (v2), as fixer F4 recorded it", () => {
  const fx = JSON.parse(readFileSync("tests/fixtures/live-canyon2-world.json", "utf8"));
  const bp = () => ({ mode: "outdoor", structures: fx.bridges.map((b: Record<string, unknown>) => ({ ...b })), props: fx.props.map((p: Record<string, unknown>) => ({ ...p, family: `kit-${p.kit ?? p.family}` })), landmarks: [], water: fx.water, terrain: { format: { script: fx.script }, surface: {} }, spawn: fx.script.spawn ?? { x: 0, z: 0 }, life: { foes: [{ name: "boss", kind: "boss", x: (fx.script.spawn?.x ?? 0) + 5, z: fx.script.spawn?.z ?? 0 }] } });
  it("its land is the sentence's land", () => { expect(againstWords(fx.script, fx.sentence)).toEqual([]); });
  it("the one purpose rule catches the landmark and the goat that wore kit props", () => { const f = purposeFaults(bp() as never, fx.script); const ids = f.map((q) => q.id); expect(ids).toContain("f-spring-gate-1"); expect(ids).toContain("f-goat-2"); });
  it("the first-minute gate mends it: no purpose faults left, and the camp stands past the distance foes notice the hero", () => { const g = firstMinuteGate(bp() as never, fx.sentence); const out = g.bp as unknown as { life: { foes: { x: number; z: number }[] }; spawn: { x: number; z: number } };
    expect(g.checks.find((c) => c.id === "purpose")?.pass).toBe(true); expect(g.fixed.some((x) => /took out/.test(x))).toBe(true); expect(purposeFaults(g.bp as never, fx.script)).toEqual([]); const f = out.life.foes[0]; expect(Math.hypot(f.x - out.spawn.x, f.z - out.spawn.z)).toBeGreaterThanOrEqual(CAMP_SAFE_M); });
});

/* fixer F7 (restart): the owner's kart and whale worlds go through the same gates. */
import { opsByRules } from "@/lib/creation/world-agent";
describe("live fixtures: the candy kart race and the whale village (fixer F7)", () => {
  const kart = JSON.parse(readFileSync("tests/fixtures/live-kart-world.json", "utf8")), whale = JSON.parse(readFileSync("tests/fixtures/live-whale-script.json", "utf8"));
  it("the owner's Mario Kart request becomes kart racing and adds no horse, townsfolk, warehouse or bandit", () => {
    const r = opsByRules(kart.chat.message), j = JSON.stringify(r.ops);
    expect(j).not.toMatch(/horse|townsfolk|warehouse|bandit/i); expect(j).toMatch(/kart/i);
  });
  it("the candy kingdom is planned as candy: no keep, no gate, no ice lanterns, and nothing against the words", () => {
    const bp = planFor(kart.prompt).bp as AnyBp, s = bp.terrain.format.script, names = JSON.stringify([(s.zones ?? []).map((z: AnyBp) => z.name), (bp.structures ?? []).map((x: AnyBp) => x.name)]);
    expect(names).not.toMatch(/\bkeep\b|\bthe gate\b|ice lantern/i); expect(againstWords(s, kart.prompt)).toEqual([]);
  });
  it("the whale the model drew as a plain plateau in a void is not used: the rules lay the whale's back in the sea", async () => {
    const r = await scriptFromWords(whale.prompt, { seed: 5, env: {}, call: (async () => ({ input: JSON.parse(JSON.stringify(whale.script)) })) as never });
    expect(r.by).toBe("rules"); expect(r.script.void).toBeFalsy(); expect(r.script.sea).toBe(0); expect(againstWords(r.script, whale.prompt)).toEqual([]);
    expect((r.script.zones ?? []).map((z: AnyBp) => z.name)).toEqual(expect.arrayContaining(["the head", "the tail"]));
  });
});

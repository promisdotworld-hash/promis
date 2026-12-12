/* Fixer F7: the owner asked the world assistant, in Swedish, "kan vi få det o kännas mycket mer som mario cart med bilarna, karaktärer, race
   och inte som gta som vi gjort det nu" (make it feel much more like Mario Kart, not like GTA). The live world (prj_d475daf40c0a5154d5,
   tests/fixtures/live-kart-world.json) got "A race with laps, a horse, 3 horses, a horse, Townsfolk, 3 warehouses, 5 Bandits, new rules":
   the keyword rules answered (no model was charged: $0), "gta" inside "inte som gta" brought the GTA set, and the cars became horses because a
   candy kingdom counted as an old world. A request about how the game FEELS changes how it is played, never adds things nobody named. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { opsByRules, fitRides, feelGuard, type Op } from "@/lib/creation/world-agent";
import { feelOf, UNASKED } from "@/lib/creation/feel";

const fx = JSON.parse(readFileSync("tests/fixtures/live-kart-world.json", "utf8"));
const kinds = (ops: { op: string }[]) => ops.map((o) => o.op);
const unasked = (ops: { op: string }[]) => ops.filter((o) => UNASKED.has(o.op));

describe("fixer F7, feel and style in the chat", () => {
  it("the owner's own message becomes arcade kart racing, with nothing added: no horses, townsfolk, warehouses or bandits", () => {
    const r = opsByRules(fx.chat.message);
    const mode = r.ops.find((o) => o.op === "mode_set") as { movement?: string; vehicle_kind?: string; hero_as?: string } | undefined;
    expect(mode).toMatchObject({ movement: "drive", vehicle_kind: "kart", hero_as: "vehicle" });
    expect(unasked(r.ops)).toEqual([]);
    expect(r.answer).not.toMatch(/bandit|warehouse|truck|townsfolk|horse/i);
    expect(r.answer).toMatch(/kart/i);
  });
  it("cars asked in a candy kingdom stay cars: a race or \"bilarna\" never becomes horses, and candy is not an old world", () => {
    const place = "castle old medieval candy the keep the gate the lollipop tower";
    expect(fitRides([{ op: "vehicle_add", kind: "car", count: 3, near: "village" } as Op], "lägg till fler bilarna", place)[0].op).toBe("vehicle_add");
    expect(fitRides([{ op: "vehicle_add", count: 2, near: "village" } as unknown as Op], "add some vehicles", "candy kingdom the cake hall")[0].op).toBe("vehicle_add");
    expect(fitRides([{ op: "vehicle_add", count: 2, near: "village" } as unknown as Op], "add some vehicles", "medieval walled town the keep")[0].op).toBe("ride_add");
  });
  it("the model's answer to a feel request keeps only feel and what was named: a GTA list given for \"not like GTA\" is cut away", () => {
    const fromModel = [{ op: "vehicle_add", kind: "car", count: 3, near: "village" }, { op: "vehicle_add", kind: "truck", count: 1, near: "village" }, { op: "npc_add", name: "Townsfolk", role: "villager", near: "village" }, { op: "structure_add", kind: "warehouse", count: 3, near: "village" }, { op: "foe_add", name: "Bandits", kind: "melee", count: 5, near: "edge" }] as Op[];
    const out = feelGuard(fromModel, fx.chat.message);
    expect(unasked(out)).toEqual([]);
    expect(out.find((o) => o.op === "mode_set")).toMatchObject({ vehicle_kind: "kart" });
    /* a thing the creator did name stays */
    const named = feelGuard([{ op: "npc_add", name: "Racers", role: "racer", near: "village" } as Op], "make it more like mario kart with racers");
    expect(kinds(named)).toContain("npc_add");
  });
  it("what follows not, less, inte, mindre is moved away from, never added", () => {
    expect(unasked(opsByRules("not like gta please").ops)).toEqual([]);
    expect(unasked(opsByRules("mindre gta").ops)).toEqual([]);
    expect(feelOf("inte som gta").away).toContain("realistic open-world driving");
  });
  it("a feel request that also asks for a thing gets both", () => {
    const r = opsByRules("make it more like mario kart and add a castle");
    expect(kinds(r.ops)).toContain("mode_set"); expect(kinds(r.ops).some((k) => k === "structure_add" || k === "make")).toBe(true);
  });
  it("when it is unclear what should change, it asks one short question and changes nothing", () => {
    const r = opsByRules("kan det kännas mer som min dröm");
    expect(r.ops).toEqual([]); expect(r.answer).toMatch(/\?/);
  });

  /* 42 requests about feel, style and references, in English and Swedish: the op kinds they must give, and nothing unasked */
  const CASES: [string, string[]][] = [
    ["make it feel more like mario kart", ["mode_set"]],
    ["mer som mario kart", ["mode_set"]],
    ["kan vi få det att kännas som mario cart", ["mode_set"]],
    ["like a kart racing game", ["mode_set"]],
    ["more like zelda", ["mode_set"]],
    ["gör det mer som zelda", ["mode_set"]],
    ["less dark", ["env_set"]],
    ["make it less dark please", ["env_set"]],
    ["mindre mörkt", ["env_set"]],
    ["gör det ljusare", ["env_set"]],
    ["make it brighter and happier", ["env_set"]],
    ["mer som minecraft", []],
    ["more like minecraft", []],
    ["gör det gulligare", ["env_set"]],
    ["make it cuter", ["env_set"]],
    ["mindre gta", []],
    ["less like gta, more arcade", ["mode_set"]],
    ["inte som gta", []],
    ["faster", ["hero_set"]],
    ["make it feel faster", ["hero_set"]],
    ["snabbare tack", ["hero_set"]],
    ["more chaotic", ["foe_add"]],
    ["gör det mer kaotiskt", ["foe_add"]],
    ["like a pixar film", ["env_set"]],
    ["som en pixar-film", ["env_set"]],
    ["make it look like a cartoon", ["env_set"]],
    ["darker mood", ["env_set"]],
    ["gör det mörkare", ["env_set"]],
    ["scarier", ["env_set"]],
    ["läskigare", ["env_set"]],
    ["more like animal crossing", ["env_set", "mode_set"]],
    ["mysigare, som stardew", ["env_set"]],
    ["more like sonic", ["hero_set"]],
    ["make it a platformer like super mario", ["mode_set"]],
    ["more like doom", ["mode_set"]],
    ["som call of duty", ["mode_set"]],
    ["more like sim city", ["mode_set"]],
    ["calmer", ["env_set"]],
    ["lugnare stämning", ["env_set"]],
    ["more epic", ["env_set"]],
    ["mer episkt", ["env_set"]],
    ["harder", ["foe_add"]],
  ];
  it(`${CASES.length} feel requests give their changes and never an unasked thing`, () => {
    const bad: string[] = [];
    for (const [ask, want] of CASES) { const r = opsByRules(ask), ks = kinds(r.ops), extra = unasked(r.ops).filter((o) => !(o.op === "foe_add" && /chaot|kaot|harder|svårare/.test(ask)));
      if (want.some((k) => !ks.includes(k))) bad.push(`${ask}: wanted ${want.join(",")} got ${ks.join(",") || "nothing"}`);
      if (extra.length) bad.push(`${ask}: added ${kinds(extra).join(",")}`);
      if (!r.answer) bad.push(`${ask}: no answer`); }
    expect(bad).toEqual([]);
    expect(CASES.length).toBeGreaterThanOrEqual(40);
  });
  /* 12 Dec 2026: block worlds can be made; an existing world is not turned into one, the chat says to start a new block world */
  it("a blocky voxel look on an existing world points to a new block world", () => { expect(opsByRules("more like minecraft").answer).toMatch(/new world.*block world/i); expect(opsByRules("mer som minecraft").answer).toMatch(/ny värld.*kubvärld/i); expect(opsByRules("more like minecraft").ops).toEqual([]); });
  it("plain requests are untouched: adding wolves is still wolves", () => { expect(opsByRules("add 5 wolves that attack me").ops[0]).toMatchObject({ op: "foe_add", name: "Wolves", count: 5 }); });
});

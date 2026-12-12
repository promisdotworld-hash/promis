/* A first world has the life its words ask for (the viking world came with only its quest): people, foes, a boss, a horse, a boat, the
   hero's powers and the weather; never land, buildings, new paid models, a night or a turning day. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { opsByRules } from "@/lib/creation/world-agent";
import { withFirstLife } from "@/lib/creation/director";

const WORDS = "A viking kingdom on a snowy fjord coast: a longhouse village by the water with villagers to talk to, an island with a bridge, wolves in the pine forest, a frost giant boss on the mountain, a horse to ride and a boat to sail, my hero has frost and lightning powers, snowstorm at night";
const plan = () => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "coast", water: "sea" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt: WORDS }); return blueprintFrom(v, lock, { prompt: WORDS, tier: "standard", gameplay: true }); };

describe("the first world's life", () => {
  it("takes people, foes, a boss, a ride, a boat, powers and weather from the words, in daylight", () => {
    const bp0 = plan(), n0 = bp0.structures.length, bp = withFirstLife(bp0, opsByRules(WORDS)), L = bp.life!;
    expect(L.npcs?.length ?? 0).toBeGreaterThan(0); expect(L.foes?.some((f) => f.kind === "boss")).toBe(true); expect(L.foes?.some((f) => /wol/i.test(f.name))).toBe(true);
    expect(L.rides?.some((r) => r.kind === "horse")).toBe(true); expect(L.vehicles?.some((v) => v.kind === "boat")).toBe(true);
    expect(L.hero?.powers?.length ?? 0).toBeGreaterThan(0); expect(L.env?.time).toBeUndefined(); expect(L.env?.cycle).toBeUndefined(); expect(bp.style.time).toBe("day");
    expect(bp.structures.length).toBe(n0);
  });
  it("keeps the land, the buildings and the price as they were: no structures, land or made models from the assistant", () => {
    const bp0 = plan(), bp = withFirstLife(bp0, { ops: [{ op: "structure_add", kind: "house" } as never, { op: "land_add", kind: "island" } as never, { op: "foe_add", name: "Troll", kind: "boss", make: "a huge troll" } as never, { op: "env_set", time: "night", cycle: 10 } as never] });
    expect(bp.structures.length).toBe(bp0.structures.length); expect((bp.life?.foes ?? []).every((f) => !f.asset || (f.asset as { route?: string }).route !== "generate")).toBe(true); expect(bp.life?.env?.time).toBeUndefined();
  });
});

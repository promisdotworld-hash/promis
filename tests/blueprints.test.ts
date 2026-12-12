// Every blueprint goes through the same machine as a Studio contract: rules, the real compiler, scenarios on the private chain.
import { describe, expect, it } from "vitest";
const { BLUEPRINTS, blueprint } = await import("@/lib/blueprints");
const { examine, ready, siteSurface } = await import("@/lib/studio");
await ready();

describe("blueprints", () => {
  for (const b of BLUEPRINTS) it(`${b.title}: follows the rules, compiles and passes all of its scenarios`, async () => {
    const { compiled, report } = await examine(b.authored);
    expect(report.rules).toEqual([]); expect(report.scenarios.filter((s) => !s.ok)).toEqual([]);
    expect(report.passed).toBe(true); expect(report.warnings).toEqual([]); expect(report.scenarios.length).toBeGreaterThanOrEqual(4);
    const s = siteSurface(compiled!.abi, b.authored.reads, b.authored.actions);
    expect(s.reads.map((r) => r.fn)).toEqual(b.authored.reads.map((r) => r.fn)); expect(s.actions.map((a) => a.fn)).toEqual(b.authored.actions.map((a) => a.fn)); // everything offered to a site exists and can be encoded
    const ctor = (compiled!.abi as any[]).find((x) => x.type === "constructor")?.inputs ?? [];
    expect(b.authored.args.map((a) => a.name)).toEqual(ctor.map((i: any) => i.name));
  });
  it("the access maps show what a stranger is refused", async () => {
    const access = async (id: string) => Object.fromEntries((await examine(blueprint(id)!.authored)).report.access.map((a) => [a.fn, a.stranger]));
    const c = await access("crowdfund"); expect(c.collect).toBe("refused: NotOwner"); expect(c.transferOwnership).toBe("refused: NotOwner");
    const r = await access("raffle"); expect(r.draw).toBe("refused: NotOwner"); expect(r.claimFee).toBe("refused: NotOwner"); expect(r.claimPrize).toBe("refused: NotDrawn");
    expect(blueprint("nope")).toBeNull();
  });
});

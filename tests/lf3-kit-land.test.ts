// LIVE-FIX 3: three live test worlds (a sky obby, a candy kart race, an anime duel on a floating rock) were all laid on the same island with a
// village, a harbour with piers and stone lanterns, and the sky obby was named "the Ember Tower" from its lava floors. A kit that is its own
// place keeps its own land: no village unless asked, and a course in the sky is the whole world.
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit, themeOf } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";

const OBBY = "a colourful obby parkour game in the sky with jumping platforms, moving blocks, lava floors and checkpoints";
const KART = "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style";
const ARENA = "an anime fighting game where two martial artists with energy blasts duel in a ruined arena on a floating rock above the clouds";
const SETTLED = /house|home|cottage|hut|inn|tavern|shop|stall|warehouse|pier|dock|jetty|quay|harbou?r|market|shrine|temple|pagoda|torii|lantern|banner/i;
type AnyBp = Record<string, any>;
/* the path the director runs: the plan, its frame, the kit, then the kit's own land */
const land = (words: string): AnyBp => { const { bp } = planFor(words); return kitLand(applyKit(applyFrame(bp as never, words) as never, words), words) as AnyBp; };
const settledOf = (bp: AnyBp) => [...(bp.structures ?? []), ...(bp.props ?? []), ...(bp.landmarks ?? [])].filter((t: AnyBp) => SETTLED.test(`${t.kind} ${t.family}`)).map((t: AnyBp) => t.kind);

describe("LIVE-FIX 3: the kit's own land wins over the generic island", () => {
  it("the sky obby is the whole world: no land things, no sea, a void frame, the course marked as the sky", () => {
    const bp = land(OBBY);
    expect(bp.kit).toBe("obby"); expect(bp.obby.sky).toBe(true);
    expect(bp.frame.edge).toBe("void"); expect(bp.water).toBeNull();
    expect(bp.structures).toEqual([]); expect(bp.props).toEqual([]); expect(bp.landmarks).toEqual([]);
    expect(bp.terrain.format?.script?.void ?? true).toBe(true); expect(bp.terrain.format?.script?.settle ?? []).toEqual([]);
    expect(bp.style.fogDensity).toBeLessThanOrEqual(0.0012);
  });
  it("the sky obby is not named after its lava floors", () => {
    expect(themeOf(OBBY)).toBe("clouds"); expect(themeOf("a lava parkour tower")).toBe("lava"); expect(themeOf("an obby up a volcano")).toBe("lava");
    expect(land(OBBY).obby.look.name).not.toMatch(/Ember/);
  });
  it("the kart race and the arena keep no village, harbour or shrine their words do not ask for", () => {
    for (const w of [KART, ARENA]) { const bp = land(w); expect(bp.kit).toBeTruthy(); expect(settledOf(bp)).toEqual([]); expect(bp.terrain.format?.script?.settle ?? []).toEqual([]); }
  });
  it("words that ask for a village keep it, and other kits are untouched", () => {
    const town = "a kart race through a seaside village with a harbour"; const { bp: b0 } = planFor(town); const k = applyKit(b0 as never, town) as AnyBp;
    expect(kitLand(k as never, town).structures.length).toBe((k.structures ?? []).length);
    const west = "a wild west town with a saloon and outlaws"; const { bp: w0 } = planFor(west); const wk = applyKit(w0 as never, west) as AnyBp;
    const homes = (b: AnyBp) => (b.structures ?? []).filter((t: AnyBp) => /^(house|home|cottage|hut|inn|tavern)$/.test(t.kind)).length; expect(homes(kitLand(wk as never, west) as AnyBp)).toBe(homes(wk)); /* LIVE-FIX 5: the western keeps its town (only shrines and piers it did not ask for go) */
  });
  it("a course in the sky asks for a void frame by its words", () => {
    const { bp } = planFor(OBBY); expect((applyFrame(bp as never, OBBY) as AnyBp).frame.edge).toBe("void");
  });
  it("the engine hides the land under a sky course and is passed the land", async () => {
    const { readFileSync } = await import("node:fs"); const ob = readFileSync("engine/src/99994a-obby.js", "utf8"), w = readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(ob).toMatch(/C0\.sky && o\.land\) \{ try \{ o\.land\.visible = false/); expect(w).toMatch(/pkObbyWorld\(\{[^}]*\bland \}\)/);
  });
  it("the director lays the kit's own land right after the kit", async () => {
    const { readFileSync } = await import("node:fs"); const d = readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d.indexOf("kitLand(plan.blueprint")).toBeGreaterThan(d.indexOf("applyKit(plan.blueprint")); expect(d.indexOf("kitLand(plan.blueprint")).toBeLessThan(d.indexOf("withKitCast(plan.blueprint"));
  });
});

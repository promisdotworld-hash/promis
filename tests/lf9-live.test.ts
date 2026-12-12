// @ts-nocheck
/* LF9 (live, checkpoint 27): "a cozy cooking game where you run a tiny noodle cart on the back of a giant walking turtle and serve forest
   spirits before sunset". The AI wrote a real cooking game, but (1) the turtle lay in a sea like an island, (2) the farm kit was picked
   (turnips, seed shop), (3) the kit's status line, key strip and a second score showed over the game's own HUD. */
import { describe, it, expect } from "vitest";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { checkBrief } from "@/lib/creation/understand";
import { pickKit, applyKit } from "@/lib/kits";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";

const TURTLE = "a cozy cooking game where you run a tiny noodle cart on the back of a giant walking turtle and serve forest spirits before sunset";

describe("LF9: a walking creature, no farm for cooking, the code owns the screen", () => {
  it("the back of a walking turtle is a raised shell over a forest floor, no sea, and it walks", () => {
    const s = scriptByRules(TURTLE, 7);
    expect(s.sea ?? null).toBe(null);
    expect(s.void).toBeFalsy();
    expect(s.walking && typeof s.walking.dir).toBe("number");
    expect(s.masses[0].y).toBeGreaterThan(15); /* the shell stands high over the floor below */
    const swim = scriptByRules("a village on the back of a giant whale swimming in the ocean", 7);
    expect(swim.sea).toBe(0); expect(swim.walking).toBeFalsy(); /* a sea creature still swims */
  });
  it("a cooking game is not a farm, even when a model names the farm kit", () => {
    const b = checkBrief({ by: "model", language: "en", intent: "world", kit: "cozy-farm", mode: {}, style: null, styleNotes: [], place: { kind: "a turtle's back", framing: "open", visible: [] }, game: { goal: "", stages: [] }, references: [], confidence: 0.8, sources: [], searches: 0, checked: [] }, TURTLE);
    expect(b.kit).not.toBe("cozy-farm");
    expect(pickKit(TURTLE, { plan: { kit: "cozy-farm" } })?.id ?? null).not.toBe("farm");
    expect(pickKit("a cozy farm where you plant crops and harvest pumpkins", {})?.id).toBe("farm");
  });
  it("the world below drifts past and wraps, never under the shell", async () => {
    expect(globalThis.pkWalkDrift).toBeUndefined; /* loaded with the engine below */
    const E = await loadEngine(); const bp = planFor(TURTLE).bp; const sc = bp.terrain?.format?.script;
    if (!sc?.walking) bp.terrain.format.script = { ...scriptByRules(TURTLE, 7) };
    const w = await E.kit.blueprintWorld(bp, {}); await tick(4);
    expect(w.walking).toBeTruthy(); expect(w.walking.stats.trees).toBeGreaterThan(40);
    const p0 = globalThis.pkWalkDrift(10, 10, 0, 2, 0, 100), p1 = globalThis.pkWalkDrift(10, 10, 0, 2, 5, 100), p2 = globalThis.pkWalkDrift(10, 10, 0, 2, 100, 100);
    expect(p1.x).toBeCloseTo(0); expect(Math.abs(p2.x)).toBeLessThanOrEqual(100);
    const t0 = w.walking.t; await tick(60); expect(w.walking.t).toBeGreaterThan(t0 + 0.5);
  }, 120000);
  it("when the game's own code runs, every built-in panel steps aside and the farm does not tick", async () => {
    const FW = "a cozy farm where you plant crops and harvest pumpkins", E = await loadEngine(), w = await E.kit.blueprintWorld(applyKit(planFor(FW).bp, FW), {}); await tick(4);
    const r = await globalThis.pkRunPlay(E.kit, w, "G.hud.text('s', 'Sunset');"); expect(r.ok).toBe(true);
    const de = globalThis.document.documentElement; expect(de.classList.contains("pk-code-owns")).toBe(true);

    for (const c of ["pk-kit-keys", "pk-kit-taps", "pk-kit-status", "pk-wl-hud", "pk-play", "pk-tower-floor"]) expect(globalThis.PK_PLAY_HIDES).toContain("." + c);
    const farm = w.farm; expect(farm && typeof farm.clock).toBe("number");
    const c0 = farm.clock; await tick(60); expect(farm.clock).toBe(c0); /* the farm under the code does not tick */
    const w2 = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    expect(de.classList.contains("pk-code-owns")).toBe(false); /* a new world without code gets its panels back */
  }, 120000);
});

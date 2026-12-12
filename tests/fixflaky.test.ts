// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* FIX-FLAKY: in a shared world whose own foes the host thinks for (life.foes over the session), the first play brings no foes of its own.
   Its foes ran on each player's machine alone: a guest standing still was hit (knocked back every 1.3 s) by a crab the others never saw. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { loadEngine } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); bp.play = playForBlueprint(playByRules(prompt), "tripoV31"); return bp; };
const words = "a quiet village in a green valley";

describe("first play in a shared world", () => {
  it("brings no unsynced foes of its own when the world's foes are shared, and keeps them in a world played alone", async () => {
    const warn = console.warn; console.warn = () => {};
    try {
      const E1 = await loadEngine(), bp1 = plan(words), s0 = bp1.spawn; bp1.life = { foes: [{ id: "f1", name: "crab", kind: "melee", count: 3, x: s0.x + 40, z: s0.z + 30, r: 4, hp: 60 }], rules: { multiplayer: true } };
      const w1 = await E1.kit.blueprintWorld(bp1, {}); expect(w1.play.state().foes, "shared world: the first play's own foes stay away").toBe(0);
      const E2 = await loadEngine(), bp2 = plan(words); const w2 = await E2.kit.blueprintWorld(bp2, {}); expect(w2.play.state().foes, "alone: the first play keeps its foes").toBeGreaterThan(0);
    } finally { console.warn = warn; }
  }, 120000);
});

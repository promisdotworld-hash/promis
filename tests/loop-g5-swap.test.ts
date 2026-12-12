// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 5, front G: a thing made after the world opened takes its model on in place. A rule thing and a ride stand as the engine's own
   shapes while their models are not there; when the page says the models are ready, each wears its model where it stands, under the same id,
   with the rules' numbers and what is carried untouched. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const flush = () => new Promise((r) => setTimeout(r, 0));
const LATE = "https://promis.world/api/models/g5/late-banner.glb", LATE2 = "https://promis.world/api/models/g5/late-ostrich.glb";

describe("a thing made after the world opened", () => {
  it("takes its model on where it stands: same id, same place, the rules' numbers and what is carried kept; a ride too", async () => {
    const warn = console.warn; console.warn = () => {};
    try { const E = await loadEngine(), fetch0 = globalThis.fetch; let ready = false; const bytes = fs.readFileSync("public/games/casino/world/palm.glb");
      globalThis.fetch = async (u) => { const s = String(u && u.url ? u.url : u); if (s === LATE || s === LATE2) { if (!ready) throw new Error("not made yet"); return new Response(bytes, { status: 200 }); } return fetch0(u); };
      const bp = plan("a quiet village in a green valley"), s0 = bp.spawn;
      const script = { state: { score: 0 }, things: [{ id: "banner", kind: "flag", tag: "flag", x: s0.x + 8, z: s0.z - 6, asset: { route: "library", ref: LATE } }, { id: "plain", kind: "flag", tag: "other", x: s0.x - 8, z: s0.z - 6 }],
        rules: [{ on: { t: "event", name: "point" }, do: [{ a: "add", name: "score", v: 1 }] }, { on: { t: "event", name: "grab" }, do: [{ a: "carry", tag: "flag" }] }] };
      bp.life = { foes: [], rides: [{ id: "r1", kind: "horse", mount: "ostrich", x: s0.x + 12, z: s0.z + 10, asset: { route: "library", ref: LATE2 } }], rules: { script } };
      const w = await E.kit.blueprintWorld(bp, {}), R = FakeRenderer.last, tick = async (n) => { for (let i = 0; i < n; i++) { advance(50); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
      await tick(20); const g = w.life.game, e = g.entities().find((q) => q.id === "banner"), ride = w.life.more.rides[0]; expect(e && e.g).toBeTruthy(); for (let i = 0; i < 120 && e.dressing; i++) await new Promise((r) => setTimeout(r, 100)); /* the engine asks three times before it gives a model up */ expect(e.model, "the engine's shape stands first").toBeFalsy(); expect(ride.made).toBe(false);
      g.emit("event", { name: "point" }); g.emit("event", { name: "point" }); g.emit("event", { name: "grab" }); await tick(4); expect(g.state.score).toBe(2); expect(g.core.carried && g.core.carried.id).toBe("banner");
      const grp = e.g, shapes0 = grp.children.filter((c) => !c.isSprite && c.visible).length, rg = ride.v.group, rp = rg.position.clone(); expect(shapes0).toBeGreaterThan(0);
      /* the page says the models are made */
      ready = true; globalThis.dispatchEvent({ type: "message", data: { type: "promis-models-ready", refs: [LATE, LATE2] } }); for (let i = 0; i < 200 && !(e.model && ride.made); i++) { await tick(2); await flush(); }
      expect(e.model, "the banner wears its model").toBe(LATE); expect(g.entities().find((q) => q.id === "banner")).toBe(e); expect(e.g, "inside the same group").toBe(grp); expect(grp.children.filter((c) => !c.isSprite && c.visible).length, "the stand-in shape is put away and the model shown").toBe(1);
      expect(g.state.score, "the rules' numbers are untouched").toBe(2); expect(g.core.carried && g.core.carried.id, "and it is still carried").toBe("banner");
      expect(g.entities().find((q) => q.id === "plain").model, "a thing with no model asked keeps its shape").toBeFalsy();
      expect(ride.made, "the ride wears its model").toBe(true); expect(ride.v.group).toBe(rg); expect(rg.position.distanceTo(rp)).toBeLessThan(0.01);
      /* said twice, nothing is done twice */
      await tick(4); expect(await w.life.swapLate([LATE, LATE2])).toBe(0); globalThis.fetch = fetch0;
    } finally { console.warn = warn; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 120000);
});

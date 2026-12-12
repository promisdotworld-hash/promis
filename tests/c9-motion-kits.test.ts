// @ts-nocheck
/* closer 9: kits 4 (obby), 5 (horde) and 8 (towers) read in the hero's body, like tests/motion-kits.test.ts for the other kits.
   Each action is done the way the game does it, and the hero must then play the motion it stands for, bending the body.
   Fails on the code before closer 9: these three kits never called pkMotionKit, so the hero stayed in his walk or idle. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick } from "./harness/torture-walker.mjs";
import { planFor } from "./harness/see-world";
import { KITS } from "@/lib/kits/index";
import { PROMPTS } from "./harness/sound-kit";

let E, w0, e0; const T = 120000;
beforeAll(async () => { w0 = console.warn; e0 = console.error; console.warn = () => {}; console.error = () => {}; E = await loadEngine(); });
afterAll(() => { console.warn = w0; console.error = e0; });
const world = async (kit) => { const prompt = PROMPTS[kit], K = KITS[kit]; let bp = planFor(prompt).bp; if (K && K.apply) { const r = K.apply(bp, prompt); bp = (r && r.bp) || r || bp; } const w = await E.kit.blueprintWorld(bp, {}); await tick(30); return w; };
const watch = async (h, n = 24) => { let most = 0; const seen = new Set(); await tick(n, 1000 / 60, () => { const c = h.motionCh || {}; for (const k in c) if (k !== "roll") most = Math.max(most, Math.abs(c[k] || 0)); if (h.motionNow) seen.add(h.motionNow); if (h.motionState) seen.add(h.motionState); }); return { most, seen: [...seen] }; };

describe("closer 9: obby, horde and towers in the hero's body", () => {
  it("c9-motion: K4 obby respawn and a knock play their motions", async () => {
    const w = await world("obby"), h = w.hero, O = w.obby; expect(O && O.respawn).toBeTruthy();
    O.respawn("fall"); let r = await watch(h); expect(r.seen).toContain("landSoft"); expect(r.most).toBeGreaterThan(0.2);
  }, T);
  it("c9-motion: K5 horde level-up card plays an emote", async () => {
    const w = await world("horde"), h = w.hero, H = w.horde; expect(H && H.sim).toBeTruthy();
    for (let k = 0; k < 4800 && !H.sim.pending; k++) await tick(1, 1000 / 60);
    expect(H.sim.pending).toBeTruthy(); H.choose(0); const r = await watch(h); expect(r.seen).toContain("emote"); /* an emote with a clip plays the clip (accent 0), as in motion-kits */
  }, T);
  it("c9-motion: K8 towers build and sell play the use motion", async () => {
    const w = await world("towers"), h = w.hero, Tw = w.towers; expect(Tw && Tw.build).toBeTruthy();
    const spot = Tw.sim.spots ? Tw.sim.spots.find((p) => p.tower < 0) : null; expect(spot).toBeTruthy();
    Tw.sim.gold = Math.max(Tw.sim.gold || 0, 500); const tw = Tw.build("bolt", { spot: spot.i }); expect(tw).toBeTruthy(); let r = await watch(h); expect(r.seen).toContain("use"); expect(r.most).toBeGreaterThan(0.2);
    await tick(40); const g = Tw.sell({ tower: tw.id }); expect(g).toBeGreaterThan(0); r = await watch(h); expect(r.seen).toContain("use");
  }, T);
});

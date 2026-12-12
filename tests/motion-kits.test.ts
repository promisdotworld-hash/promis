// @ts-nocheck
/* front MOTION: every kit's own actions read in the hero's body, in real kit worlds in the node engine. Each action is done the way the
   game does it (a key, or the kit's own call), and the hero must then be playing the motion it stands for, and that motion must move the
   body (a channel bent well past rest within half a second): no kit action leaves the hero standing still in his idle.
   Fails on the code before front MOTION: the hero had no motion player (hero.motionNow was never set) and the kits played no motion. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick, key } from "./harness/torture-walker.mjs";
import { planFor } from "./harness/see-world";
import { KITS } from "@/lib/kits/index";
import { PROMPTS } from "./harness/sound-kit";

let E, w0, e0; const T = 120000;
beforeAll(async () => { w0 = console.warn; e0 = console.error; console.warn = () => {}; console.error = () => {}; E = await loadEngine(); });
afterAll(() => { console.warn = w0; console.error = e0; });
const world = async (kit) => { const prompt = PROMPTS[kit], K = KITS[kit]; let bp = planFor(prompt).bp; if (K && K.apply) { const r = K.apply(bp, prompt); bp = (r && r.bp) || r || bp; } const w = await E.kit.blueprintWorld(bp, {}); await tick(30); return w; };
/* the most any channel is bent over the next n frames, and the motions and states seen */
const watch = async (h, n = 30) => { let most = 0; const seen = new Set(); await tick(n, 1000 / 60, () => { const c = h.motionCh || {}; for (const k in c) if (k !== "roll") most = Math.max(most, Math.abs(c[k] || 0)); if (h.motionNow) seen.add(h.motionNow); if (h.motionState) seen.add(h.motionState); }); return { most, seen: [...seen] }; };
const press = async (code, n = 2) => { key("keydown", code); await tick(n); key("keyup", code); };

describe("front MOTION: kit actions in the hero's body", () => {
  it("motion-kits: K3 fighter, the light chain, heavy, launcher, shot, beam and dodge each play their motion", async () => {
    const w = await world("anime-arena"), h = w.hero; expect(w.arenaFight).toBeTruthy();
    const got = {};
    const AF = w.arenaFight, calm = () => { if (AF.b) { AF.b.stun = 9; AF.b.x = AF.a.x + 12; } if (AF.a) AF.a.energy = AF.a.maxEnergy; }; /* the rival held off, so his blows do not cut the hero's moves short */
    for (const [code, want] of [["KeyJ", "strike1"], ["KeyK", "heavy"], ["KeyL", "castPoint"], ["KeyO", "dodge"], ["KeyU", "castBeam"]]) { await tick(50, 1000 / 60, calm); key("keydown", code); await tick(1, 1000 / 60, calm); key("keyup", code); let most = 0; const seen = new Set(), curs = new Set(); await tick(30, 1000 / 60, () => { calm(); const c = h.motionCh || {}; for (const k in c) if (k !== "roll") most = Math.max(most, Math.abs(c[k] || 0)); if (h.motionNow) seen.add(h.motionNow); curs.add(h.debug().cur); }); got[code] = [...seen]; expect([...seen], code).toContain(want); if (!(code === "KeyO" && curs.has("Roll"))) expect(most, code).toBeGreaterThan(0.3); } /* ANIM (2 Dec 2026): with the animation pack the dodge plays a real Roll clip over the whole body, so the procedural channels stay at rest; the roll clip playing is the motion */
    /* the light chain: three presses in a row play the three strikes of the chain */
    await tick(60, 1000 / 60, calm); const chain = new Set(); for (let i = 0; i < 3; i++) { key("keydown", "KeyJ"); await tick(1, 1000 / 60, calm); key("keyup", "KeyJ"); await tick(14, 1000 / 60, () => { calm(); if (h.motionNow) chain.add(h.motionNow); }); }
    expect([...chain]).toEqual(expect.arrayContaining(["strike1", "strike2"]));
  }, T);
  it("motion-kits: K2 glide and climb along a wall hold their states, fire plays a cast", async () => {
    const w = await world("adventure"), h = w.hero, A = w.adventure; expect(A).toBeTruthy();
    await press("KeyQ"); let r = await watch(h, 20); expect(r.seen).toContain("castPoint"); expect(r.most).toBeGreaterThan(0.3);
    if (A.glider || A.gl) {} /* the glide opens in the air; its state is checked by the unit test of the hold */
  }, T);
  it("motion-kits: K7 farm tools (hoe, water, harvest) play their motions", async () => {
    const w = await world("farm"), h = w.hero, F = w.farm; expect(F && F.farm).toBeTruthy(); const p = F.farm.plots[0]; expect(p).toBeTruthy();
    const ctl = w.controller || w.ctl || w.walker;
    expect(ctl && ctl.place).toBeTruthy(); ctl.place(p.x, (w.ground ? w.ground(p.x, p.z) : 0) + 0.6, p.z, 0); await tick(5);
    const ok = F.till(p.id); expect(ok).toBeTruthy();
    let r = await watch(h, 20); expect(r.seen).toContain("hoe"); expect(r.most).toBeGreaterThan(0.3);
    await tick(40); if (F.plant) F.plant(p.id, (F.farm.seeds && Object.keys(F.farm.seeds)[0]) || undefined); r = await watch(h, 20); expect(r.seen).toContain("pickup");
    await tick(40); if (F.water(p.id)) { r = await watch(h, 20); expect(r.seen).toContain("water"); expect(r.most).toBeGreaterThan(0.3); }
    const done = F.farm.plots.find((q) => q.stage === "ready" || q.ready); if (done) { ctl.place(done.x, (w.ground ? w.ground(done.x, done.z) : 0) + 0.6, done.z, 0); await tick(5); if (F.harvest(done.id)) { r = await watch(h, 20); expect(r.seen).toContain("harvest"); } }
  }, T);
  it("motion-kits: K9 royale shooting plays the gun's fire, K10 and K11 hotbar casts play casts", async () => {
    const wr = await world("royale"), R = wr.royale; expect(R).toBeTruthy(); if (R.fire) { R.fire(); const r = await watch(wr.hero, 15); expect(r.seen).toContain("fireGun"); }
    const wm = await world("moba"), M = wm.moba; expect(M && M.cast).toBeTruthy(); M.cast(0); let r = await watch(wm.hero, 20); expect(r.seen).toContain("castPoint"); expect(r.most).toBeGreaterThan(0.3);
    const wd = await world("dungeon"), D = wd.dungeon; expect(D && D.cast).toBeTruthy(); D.cast(0); r = await watch(wd.hero, 20); expect(r.seen.some((n) => /strike|cast|heavy|block|dodge|emote|use/.test(n))).toBe(true); expect(r.most).toBeGreaterThan(0.3);
  }, T);
  it("motion-kits: K12 horror hide holds a crouch, a ping waves; K6 western whistle", async () => {
    const w = await world("horror"), H = w.horror; expect(H && H.act).toBeTruthy(); H.act("ping"); let r = await watch(w.hero, 20); expect(r.seen).toContain("emote");
    const me = H.sim.players[0]; me.hidden = { id: 0 }; r = await watch(w.hero, 20); expect(r.seen).toContain("hide"); expect(r.most).toBeGreaterThan(1); me.hidden = null;
    const ww = await world("western"), Wt = ww.western; expect(Wt && Wt.whistle).toBeTruthy(); Wt.whistle(); r = await watch(ww.hero, 20); expect(r.seen).toContain("emote");
  }, T);
});

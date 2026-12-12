// @ts-nocheck
/* POLISH-C, horror: real stairs in a mansion (two flights and a turn landing, every rise under the 0.45 m step-up, the top landing at the upper
   floor; E no longer jumps floors there, a lift still does); relics and keys go through LOOK2's cast like the threats; the players' own noise is
   voiced through SOUND by what made it, at the building's place, and the house answers when a threat heard it. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { HORROR, makeHorror } from "@/lib/kits/horror";
import { kitCast } from "@/lib/kits/cast";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a haunted mansion where we collect relics before it finds us";
async function world(words = WORDS) { const bp = HORROR.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }

describe("POLISH-C: horror polish", () => {
  it("a mansion's stair is walked: rises under the step-up up to the turn and on to the upper floor; E does not jump floors there", async () => { await quiet(async () => {
    const w = await world(), W = w.horror, P = w.phys, O = W.origin, H = W.horror, FH = H.floorH; expect(H.floors).toBe(2); expect(W.stairs.length).toBe(1); const st = W.stairs[0], c = H.cells[st.low], hx = H.cell / 2;
    const g = (x, z, y = 20) => P.groundAt(O.x + x, O.z + z, O.y + y) - O.y;
    let prev = g(c.x - hx + 0.5, st.zS, 1), worst = 0; for (let x = c.x - hx + 0.6; x <= c.x + hx - 0.2; x += 0.1) { const y = g(x, st.zS, 3.5); worst = Math.max(worst, y - prev); prev = y; } expect(prev).toBeCloseTo(FH / 2, 1);
    for (let x = c.x + hx - 0.3; x >= c.x - hx + 1.6; x -= 0.1) { const y = g(x, st.zN, FH + 0.6); worst = Math.max(worst, y - prev); prev = y; }
    expect(worst).toBeLessThan(0.45); expect(prev).toBeGreaterThan(FH - 0.35); expect(g(c.x - hx + 0.7, c.z, FH + 1)).toBeCloseTo(FH, 1); /* the top landing is the upper floor */
    expect(g(c.x - hx + 0.7, c.z, 2)).toBeCloseTo(0, 1); /* under it, the way in on the ground floor */
    w.ctl.place(O.x + c.x - hx + 0.7, O.y + 0.05, O.z + c.z, 0); await tick(3); expect(W.useStair()).toBe(false);
  }); }, 160000);

  it("relics and keys are cast entries and their stand-ins carry the tag; the threats still do", async () => { await quiet(async () => {
    const ids = kitCast("horror", {} as never, WORDS).map((q) => q.id); for (const id of ["horror-stalker", "horror-relic", "horror-relic-heavy", "horror-key"]) expect(ids).toContain(id);
    const w = await world(), W = w.horror, tags = W.itemMeshes.map((m) => m.userData.kitCast); expect(tags.length).toBe(W.horror.items.length);
    for (let k = 0; k < tags.length; k++) { const q = W.horror.items[k]; expect(tags[k]).toBe(q.key ? "horror-key" : q.weight === 2 ? "horror-relic-heavy" : "horror-relic"); }
    expect(W.threatMeshes.every((g) => /^horror-/.test(g.userData.kitCast))).toBe(true);
  }); }, 160000);

  it("the players' noise is voiced by what made it, where it was, and a threat that heard it makes the house answer", () => {
    const { pkHorrorSim } = new Function(fs.readFileSync("engine/src/99990h-horror.js", "utf8") + "; return { pkHorrorSim };")();
    const L = new Function("THREE", fs.readFileSync("engine/src/99990s-sound.js", "utf8") + "; return { pkSndWorld };")(undefined);
    const M0 = makeHorror({}, WORDS, { seed: 3 }) as any, H = M0.cells ? M0 : M0.horror, S = pkHorrorSim({ horror: H, seed: 3, players: ["me", "friend"] }), origin = { x: -500, y: 40, z: 0 };
    const calls: [string, Record<string, unknown>][] = []; const eng = { started: true, ctx: null, buses: {}, random: Math.random, play: (n: string, o = {}) => { calls.push([n, o]); return true; }, hold: () => ({ set() {}, stop() {} }), listener() {} };
    const api = { bp: { kit: "horror", look: {} }, horror: { sim: S, origin } }; const snd = L.pkSndWorld(api, { engine: eng });
    const th = S.threats[0]; th.x = 500; th.z = 500; /* far: the heartbeat stays quiet */
    S.sound(2, 0, 3, 14, 0, "run"); S.sound(4, 0, 1, 7, 0, "drag"); S.sound(1, 0, 1, 18, 0, "drop"); S.sound(0, 0, 0, 2.5, 0, "walk"); S.sound(-3, 0, 1, 2.5, 1, "walk"); S.sound(5, 0, 5, 10, 0, "talk");
    S.events.push({ k: "heard", by: 0, who: 0, x: 6, y: 0, z: 2 }); calls.length = 0; snd.tick(0.016);
    const n = (k: string) => calls.filter((q) => q[0] === k);
    const run = n("step").find((q) => q[1].vol === 1); expect(run).toBeTruthy(); expect((run![1].at as { x: number }).x).toBeCloseTo(origin.x + 2, 5);
    expect(n("dig").length).toBe(1); expect(n("hit").some((q) => q[1].weight === 1.6)).toBe(true); expect(n("pluck").length).toBe(1);
    expect(n("step").filter((q) => q[1].vol === 0.35).length).toBe(1); /* the friend's walk only; my own is the hero's footstep */
    expect(n("creak").some((q) => q[1].vol === 1 && Math.abs((q[1].at as { x: number }).x - (origin.x + 6)) < 1e-6)).toBe(true);
  });
});

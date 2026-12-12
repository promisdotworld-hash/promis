// @ts-nocheck
/* Front K10: kit 10, the mini MOBA, in a real world in the node engine: the kit lays its lanes, bases and towers, the world starts the hero by
   his base under the angled click-to-move camera, Q W E R cast at the aim (and never walk the hero), Ctrl + key spends a point, number keys buy
   in the base, Tab shows the scoreboard, minions come and are drawn instanced (draw calls do not grow with them), the hero waits at the
   fountain while down, and Enter plays again after the end. Fails on the code before it: there was no MOBA kit. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { MOBA } from "@/lib/kits/moba";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
async function world(words) { const bp = MOBA.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const press = async (c, o = {}) => { for (const type of ["keydown", "keyup"]) globalThis.dispatchEvent({ type, code: c, key: c, ...o, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} }); await tick(1); };

describe("front K10: the MOBA kit in a world", () => {
  it("casts Q W E R at the aim without walking, spends points, buys in the base, shows the board; minions are drawn instanced", async () => { await quiet(async () => {
    const w = await world("a three-lane battle of mages in a jungle temple"), W = w.moba; expect(W).toBeTruthy(); expect(w.bp.kit).toBe("moba"); expect(w.bp.playMode.camera).toBe("iso"); expect(w.bp.playMode.move).toBe("click");
    const S = () => W.sim, c = w.ctl, me = () => S().heroes[0]; expect(me().human).toBe(true);
    const F = S().founts[0]; expect(Math.hypot(c.body.x - F.x, c.body.z - F.z)).toBeLessThan(30);
    await tick(5); expect(Math.hypot(me().x - c.body.x, me().z - c.body.z)).toBeLessThan(0.5); /* the hero is the player's own figure */
    /* the keyboard does not walk: W (an ability) leaves the hero where he stands */
    const x0 = c.body.x, z0 = c.body.z; key("keydown", "KeyW"); await tick(30, 1000 / 60); key("keyup", "KeyW"); await tick(2); expect(Math.hypot(c.body.x - x0, c.body.z - z0)).toBeLessThan(0.3);
    /* Ctrl + Q spends the point, Q casts at the aim */
    me().pts = 2; me().ranks = [0, 0, 0, 0]; await press("KeyQ", { ctrlKey: true }); expect(me().ranks[0]).toBe(1); expect(me().pts).toBe(1);
    W.aim = { x: c.body.x + 6, z: c.body.z }; me().mp = me().maxMp; me().cd[0] = 0; const n0 = S().log.shots.length; await press("KeyQ"); expect(S().log.shots.length).toBe(n0 + 1);
    const sh = S().log.shots[S().log.shots.length - 1]; expect(sh.dx).toBeGreaterThan(0.99); expect(me().cd[0]).toBeGreaterThan(0);
    await press("KeyW"); expect(me().ranks[1]).toBe(0); /* locked: nothing */
    /* the shop: in the base, keys 1 to 0, - and = */
    me().gold = 5000; c.place(F.x, c.body.y, F.z, 0); await tick(3); expect(W.hudText()).toMatch(/Quickstep Boots/); await press("Digit1"); expect(me().items).toContain("boots"); await press("Equal"); expect(me().items).toContain("greaves");
    await press("Tab"); expect(W.board).toBe(true); expect(W.boardText()).toMatch(/Ember Witch|Iron Warden|Gale Archer|Tidecaller|Shade Dancer|Grove Keeper/); await press("Tab"); expect(W.board).toBe(false);
    /* minions come every 30 s and are drawn instanced */
    let most = 0; const draws = new Set(); for (let k = 0; k < 60 && most === 0; k++) { await tick(10, 1000 / 20); most = Math.max(most, W.drawn.minions); if (W.drawn.minions > 0) draws.add(W.drawn.draws); }
    expect(most).toBeGreaterThan(0); S().spawnWave(); S().spawnWave(); await tick(2); expect(W.drawn.minions).toBeGreaterThan(40); draws.add(W.drawn.draws); expect(draws.size).toBe(1);
    expect(W.hudText()).toMatch(/Q Cinder Lance|Q Chain Hook|Q Piercing Arrow|Q Riptide|Q Shadow Dart|Q Thorn Lash/);
  }); }, 170000);

  it("down, the hero waits at the fountain; after the end Enter plays again", async () => { await quiet(async () => {
    const w = await world("a 1v1 lane duel in a sky citadel"), W = w.moba, S = () => W.sim, c = w.ctl; expect(S().lanes.length).toBe(1); expect(S().heroes.length).toBe(2);
    const h = S().heroes[0]; S()._heroHit(h, 1e5, null); expect(h.alive).toBe(false); await tick(3); const F = S().founts[0]; expect(Math.hypot(c.body.x - F.x, c.body.z - F.z)).toBeLessThan(2.5); expect(W.hudText()).toMatch(/back in/);
    S().cores[1].hp = 1; S().towers.filter((t) => t.team === 1).forEach((t) => (t.alive = false)); S()._heroHit; const core = S().cores[1]; core.hp = 0; core.alive = false; S().over = true; S().winner = 0; await tick(2);
    await press("Enter"); await tick(2); expect(S().over).toBe(false); expect(S().t).toBeLessThan(1); expect(S().cores[1].alive).toBe(true);
  }); }, 170000);
});

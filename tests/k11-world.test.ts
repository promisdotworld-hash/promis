// @ts-nocheck
/* Front K11: kit 11, the dungeon RPG / MMO-lite, in a real world in the node engine: the player starts by the quest board in the hub, F at a
   quest giver takes his quest (and hands it in when done), F at the vendor sells, E at the entrance takes the player into the dungeon (apart
   from the land, standing on its solid floor between solid walls), Tab targets the nearest foe, the number keys cast on it under the global
   cooldown, the bots of the other roles fight beside him, the foes are drawn instanced (draw calls do not grow with them), and E at the portal
   in the first room leads back out. Fails on the code before it: there was no dungeon kit. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { DUNGEON } from "@/lib/kits/dungeon";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
async function world(words) { const bp = DUNGEON.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const press = async (c, o = {}) => { for (const type of ["keydown", "keyup"]) globalThis.dispatchEvent({ type, code: c, key: c, ...o, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} }); await tick(1); };

describe("front K11: the dungeon kit in a world", () => {
  it("the hub: start by the board, F takes a giver's quest and sells at the vendor; E at the entrance goes in", async () => { await quiet(async () => {
    const w = await world("a dwarven dungeon raid with a healer and a tank"), W = w.dungeon, c = w.ctl; expect(W).toBeTruthy(); expect(w.bp.kit).toBe("dungeon");
    const D = W.dungeon, b = D.hub.places.find((p) => p.role === "board"); expect(Math.hypot(c.body.x - b.x, c.body.z - b.z)).toBeLessThan(6);
    expect(W.hudText()).toMatch(/Duskblade · lv 1/);
    /* a giver: F takes the quest */
    const g = D.hub.givers[0], q = W.sim.quest(g.quest); c.place(g.x + 1, W.yAt(g.x + 1, g.z + 1) + 0.5, g.z + 1, 0); await tick(4); expect(W.hudText()).toMatch(new RegExp(`F talk to ${g.name}`));
    await press("KeyF"); expect(q.accepted).toBe(true); expect(W.hudText()).toMatch(new RegExp(q.title.slice(0, 12)));
    /* done, F hands it in for its gold */
    q.have = q.n; q.done = true; const g0 = W.me().gold; await press("KeyF"); expect(q.turned).toBe(true); expect(W.me().gold).toBe(g0 + q.reward.gold);
    /* the vendor buys the bag */
    const v = D.hub.places.find((p) => p.role === "vendor"); W.sim.bag.push({ id: "j", name: "a bent spoon", slot: null, rarity: "junk", value: 9 }); c.place(v.x + 4, W.yAt(v.x + 4, v.z) + 0.5, v.z, 0); await tick(3);
    if (!D.hub.givers.some((x) => Math.hypot(x.x - c.body.x, x.z - c.body.z) < 3.6)) { const worth = () => W.me().gold + W.me().potions * 25, g1 = worth(); await press("KeyF"); expect(worth()).toBe(g1 + 9); expect(W.sim.bag.length).toBe(0); } /* sold, and a draught bought with it */
    /* E far from the entrance does nothing; at it, the player goes in */
    await press("KeyE"); expect(W.inside).toBe(false); const e = D.entrance; c.place(e.x + 1, W.yAt(e.x + 1, e.z + 1) + 0.5, e.z + 1, 0); await tick(3); expect(W.hudText() + ` @${c.body.x.toFixed(1)},${c.body.z.toFixed(1)} e ${e.x},${e.z}`).toMatch(/E enter/);
    await press("KeyE"); expect(W.inside).toBe(true); expect(c.body.x).toBeGreaterThan(D.origin.x - 100);
    await tick(60, 1000 / 30); expect(Math.abs(c.body.y - D.origin.y)).toBeLessThan(1.5); /* on the dungeon's floor */
  }); }, 170000);

  it("inside: Tab targets, number keys cast under the global cooldown, the bots fight, walls hold, foes are drawn instanced, E at the portal leaves", async () => { await quiet(async () => {
    const w = await world("a quest hub town at the edge of a cursed forest"), W = w.dungeon, c = w.ctl, S = () => W.sim, D = W.dungeon; W.enter(); await tick(20, 1000 / 30);
    expect(W.drawn.mobs).toBeGreaterThan(10); const d0 = W.drawn.draws;
    /* walls: walking west for two seconds from the start room meets the wall and stays on the floor */
    key("keydown", "KeyA"); await tick(60, 1000 / 30); key("keyup", "KeyA"); await tick(4); expect(Math.abs(c.body.y - D.origin.y)).toBeLessThan(1.5);
    const lx = c.body.x - D.origin.x, lz = c.body.z - D.origin.z; expect(D.floors.some((f) => Math.abs(lx - f.x) <= f.w / 2 + 0.6 && Math.abs(lz - f.z) <= f.d / 2 + 0.6)).toBe(true);
    /* a foe brought close: Tab targets it, 1 casts, 2 waits for the global cooldown */
    W.restart(); W.enter(); await tick(4); const me = W.me(), m = S().mobs.find((q) => !q.boss); m.x = me.x; m.z = me.z + 2; m.hx = m.x; m.hz = m.z; m.hp = m.maxHp = 1e6; await tick(2);
    await press("Tab"); expect(me.target).toBe(m.id); expect(W.hudText()).toMatch(/target: /);
    const n0 = S().log.casts.filter((x) => x.h === me.i).length; await press("Digit1"); expect(S().log.casts.filter((x) => x.h === me.i).length).toBe(n0 + 1); expect(me.gcd).toBeGreaterThan(0);
    await press("Digit4"); expect(S().log.casts.filter((x) => x.h === me.i).length).toBe(n0 + 1); await tick(40, 1000 / 30); await press("Digit4"); expect(S().log.casts.filter((x) => x.h === me.i).length).toBe(n0 + 2);
    expect(W.hudText()).toMatch(/1 Quick Cut/); expect(W.hudText()).toMatch(/Bulwark \d+%/);
    /* the bots of the other roles fight it */
    await tick(90, 1000 / 30); const others = S().log.casts.filter((x) => x.h !== me.i).map((x) => x.h); expect(new Set(others).has(0)).toBe(true); expect(m.threat[0]).toBeGreaterThan(0);
    expect(W.drawn.draws).toBe(d0);
    /* the portal: E leads back out under the entrance */
    m.hp = 1; S().kill(m, me); for (const q of S().mobs) if (q.engaged) { q.engaged = false; q.threat = {}; } c.place(W.exitAt.x, D.origin.y + 0.2, W.exitAt.z, 0); await tick(3); await press("KeyE"); expect(W.inside).toBe(false);
    expect(Math.hypot(c.body.x - D.entrance.x, c.body.z - D.entrance.z)).toBeLessThan(6);
  }); }, 170000);
});

// @ts-nocheck
/* Front POLISH-B: the western's leftovers from K6. An encounter puts real people and things in the world (a stranger by a wagon, three
   riders who close in, a lost calf, a duelist who faces you) and they leave when it is settled; the duel is a draw mini-game (a stare, the
   call, F to fire: before the call is a foul, too slow loses); the hero holds the engine's rifle and a shot shows a muzzle flash and plays
   SOUND's shot; honour feeds the townsfolk's lines (L1's own lines kept after the greeting); hoof prints and tracks are drawn on the ground.
   Fails on the code before it: encounters were a HUD line only, there was no duel game, no rifle or flash, no prints drawn, no honour in lines. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick, key } from "./harness/torture-walker.mjs";
import { kitSound } from "./harness/sound-kit";
import { planFor } from "./harness/see-world";
import { WESTERN } from "@/lib/kits/western";

const K = () => new Function(fs.readFileSync("engine/src/99992a-western.js", "utf8") + "; return { pkDuel, pkEncounterCast, pkEncounterChoices, pkTracks };")();
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };

describe("front POLISH-B: the western", () => {
  it("the draw: a shot in the stare is a foul, one after the call and before the opponent wins, too slow loses", () => {
    const { pkDuel } = K();
    let D = pkDuel({ seed: 3 }); D.step(0.5); expect(D.fire()).toBe("early");
    D = pkDuel({ seed: 3 }); expect(D.drawAt).toBeGreaterThanOrEqual(1.6); expect(D.drawAt).toBeLessThanOrEqual(3.6); while (D.phase === "stare") D.step(0.05); D.step(Math.min(0.2, D.react - 0.05)); expect(D.fire()).toBe("won"); expect(D.time).toBeLessThan(D.react);
    D = pkDuel({ seed: 9 }); for (let i = 0; i < 200 && D.phase !== "done"; i++) D.step(0.05); expect(D.result).toBe("lost");
  });

  it("each encounter's cast stands ahead of the rider and off the road's middle: a stranger and a wagon, three riders, a calf, a duelist facing you", () => {
    const { pkEncounterCast } = K(), hx = 10, hz = -4, fx = 0.6, fz = 0.8;
    const ahead = (p) => (p.x - hx) * fx + (p.z - hz) * fz, side = (p) => Math.abs((p.x - hx) * fz - (p.z - hz) * fx);
    const st = pkEncounterCast("stranger", hx, hz, fx, fz); expect(st.map((a) => a.role)).toEqual(["stranger", "wagon"]); for (const a of st) { expect(ahead(a)).toBeGreaterThan(6); expect(side(a)).toBeGreaterThan(2); }
    const am = pkEncounterCast("ambush", hx, hz, fx, fz); expect(am.length).toBe(3); expect(am.every((a) => a.role === "rider" && a.mounted)).toBe(true); expect(Math.min(...am.map(ahead))).toBeGreaterThan(15);
    const lo = pkEncounterCast("lost", hx, hz, fx, fz); expect(lo[0].role).toBe("lost"); expect(lo[0].animal).toBe("calf");
    const du = pkEncounterCast("duel", hx, hz, fx, fz)[0]; expect(du.role).toBe("duelist"); expect(ahead(du)).toBeGreaterThan(8); const fy = Math.atan2(hx - du.x, hz - du.z); expect(Math.abs(Math.sin(du.yaw - fy))).toBeLessThan(1e-6); expect(Math.cos(du.yaw - fy)).toBeGreaterThan(0);
  });

  it("in a world: the cast stands in the scene and leaves; riders close in; the duel is won by F after the call with a flash and the shot's sound; prints are drawn; honour is in the lines", async () => { await quiet(async () => {
    const E = await loadEngine(), S = await kitSound(E, "western"), w = S.w, W = w.western, C = K(); expect(W).toBeTruthy(); await tick(30);
    /* the rifle */
    expect(W.rifle).toBeTruthy(); if (w.hero && "weaponKind" in w.hero) expect(w.hero.weaponKind).toBe("gun");
    const start = (kind) => { W.enc.active = { kind, at: 0, choices: C.pkEncounterChoices(kind) }; W.enc.log.push(W.enc.active); };
    /* a stranger and a wagon, in the scene; help them and they go */
    start("stranger"); await tick(2); expect(W.actors.map((a) => a.role).sort()).toEqual(["stranger", "wagon"]); for (const a of W.actors) { expect(a.mesh).toBeTruthy(); expect(a.mesh.parent).toBeTruthy(); }
    const meshes = W.actors.map((a) => a.mesh); W.choose("help"); expect(W.enc.active).toBe(null); for (let i = 0; i < 12 * 6; i++) await tick(10, 1000 / 60);
    expect(W.actors.length).toBe(0); for (const m of meshes) expect(m.parent).toBeFalsy();
    /* riders close in */
    start("ambush"); await tick(2); const b = w.ctl.body, far = () => Math.min(...W.actors.map((a) => Math.hypot(a.x - b.x, a.z - b.z))), d0 = far(); await tick(60, 1000 / 60); expect(far()).toBeLessThan(d0 - 3); W.choose("flee"); await tick(2);
    /* the duel: wait for the call, then F */
    start("duel"); await tick(2); expect(W.actors[0].role).toBe("duelist"); const hon0 = W.honour.v, coin0 = W.coin; const r0 = W.choose("accept"); expect(r0.pending).toBe(true); expect(W.duel.phase).toBe("stare"); S.step();
    W.duel.react = 5; for (let i = 0; i < 400 && W.duel.phase === "stare"; i++) await tick(1, 1000 / 60); expect(W.duel.phase).toBe("draw");
    const heard = [], p0 = S.eng.play; S.eng.play = (n, o) => { heard.push(n); return p0(n, o); }; key("keydown", "KeyF"); key("keyup", "KeyF"); await tick(1); S.step(); S.eng.play = p0; expect(W.duel).toBe(null); expect(W.events.some((e) => e.kind === "duel-won")).toBe(true); expect(W.honour.v).toBeGreaterThan(hon0); expect(W.coin).toBeGreaterThan(coin0);
    expect(W.flash && W.flash.visible).toBe(true); expect(heard).toContain("shot"); await tick(10); expect(W.flash.visible).toBe(false);
    /* a shot during the stare is a foul */
    start("duel"); await tick(2); const hon1 = W.honour.v; W.choose("accept"); await tick(5); expect(W.duel.phase).toBe("stare"); key("keydown", "KeyF"); key("keyup", "KeyF"); await tick(1); expect(W.honour.v).toBeLessThan(hon1); expect(W.events.some((e) => e.kind === "duel-early")).toBe(true);
    /* prints on the ground: the animals' trails and a fresh set from a rider */
    for (let i = 0; i < 20; i++) W.tracks.leave({ x: b.x + i * 2.5, z: b.z, kind: "horse", yaw: 0 }, W.clock); await tick(30);
    expect(W.printsDrawn).toBeGreaterThan(19); expect(W.printMesh.count).toBe(W.printsDrawn);
    /* honour in the townsfolk's lines, with their own lines kept (a world with a sheriff and a townsman of L1's) */
    const words = "a frontier town in the wild west with my horse", bp = WESTERN.apply(planFor(words).bp, words), sp = bp.spawn || { x: 0, z: 0 }; bp.life = bp.life || {}; bp.life.npcs = [...(bp.life.npcs || []), { id: "pb-sheriff", name: "Ada Vance", role: "sheriff", x: sp.x + 4, z: sp.z + 3, lines: ["The river crossing washed out."] }, { id: "pb-folk", name: "Tom Reed", role: "farmer", x: sp.x - 4, z: sp.z + 3, lines: ["Corn is late this year."] }];
    const w2 = await E.kit.blueprintWorld(bp, {}), W2 = w2.western; for (let i = 0; i < 40 && !(w2.life && w2.life.npcs && w2.life.npcs.length); i++) await tick(15); await tick(2);
    const all = w2.life.npcs.map((q) => q.n), sh = all.find((n) => n.id === "pb-sheriff"), fo = all.find((n) => n.id === "pb-folk"); expect(sh && fo).toBeTruthy();
    expect(sh.lines[0]).toBe(W2.honour.greet("sheriff")); expect(fo.lines[0]).toBe(W2.honour.greet("townsfolk")); expect(sh.lines).toContain("The river crossing washed out."); expect(fo.lines).toContain("Corn is late this year.");
    const was = sh.lines[0]; W2.honour.add(-1); await tick(2); expect(W2.honour.tier).toBe("feared"); expect(sh.lines[0]).toBe(W2.honour.greet("sheriff")); expect(sh.lines[0]).not.toBe(was); expect(sh.lines).toContain("The river crossing washed out."); expect(sh.lines.length).toBe(2);
  }); }, 160000);
});

// @ts-nocheck
/* POLISH-C, royale: guests see the others glide between snapshots; the hero picks his drop spot in the air and lands there; a broken piece
   stops blocking; a ramp is a slope the controller walks up (every rise under its 0.45 m step-up, 3 m at the top). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { ROYALE } from "@/lib/kits/royale";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a 12-player battle royale on a toy island";
async function world() { const bp = ROYALE.apply(planFor(WORDS).bp, WORDS); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const NET = () => new Function(fs.readFileSync("engine/src/99990r-royale.js", "utf8") + "; return { pkRoyaleSim, pkRoyaleNet };")();
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); } }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };
function field() { const pois = [], loot = [], props = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; pois.push({ name: "p" + i, x: Math.cos(a) * 55, z: Math.sin(a) * 55, r: 9 }); }
  for (let k = 0; k < 14; k++) { const a = k * 0.45; loot.push({ x: Math.cos(a) * 30, z: Math.sin(a) * 30, tier: 0 }); } return { R: 90, pois, loot, props, storm: [{ wait: 90, shrink: 60, r: 0.6, dmg: 1 }] }; }

describe("POLISH-C: royale polish", () => {
  it("a guest sees another player glide between two snapshots instead of jumping", () => {
    const E = NET(), C = SESSION(), H = hub(); const hs = C.pkSessionCore({ transport: H.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: H.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("w"); gs.join("w"); H.flush();
    const hsim = E.pkRoyaleSim({ ...field(), seed: 3, humans: ["aaaaaaaaaaaa"] }), gsim = E.pkRoyaleSim({ ...field(), seed: 3, humans: ["bbbbbbbbbbbb"], mirror: true });
    const hn = E.pkRoyaleNet(hsim, hs, "aaaaaaaaaaaa"), gn = E.pkRoyaleNet(gsim, gs, "bbbbbbbbbbbb"); hn.join("bbbbbbbbbbbb");
    const bot = hsim.actors.find((a) => !a.human); bot.ext = true; bot.landed = true; bot.y = 0; bot.x = 10; bot.z = 10;
    hn.update(0.1); H.flush(); gn.update(0.2); const g = gsim.actors[bot.i]; expect(g.x).toBeCloseTo(10, 1);
    bot.x = 14; hn.update(0.1); H.flush();
    gn.update(0.03); expect(g.x).toBeGreaterThan(10.3); expect(g.x).toBeLessThan(13.7); /* partway, not jumped */
    for (let i = 0; i < 3; i++) gn.update(0.05); expect(g.x).toBeCloseTo(14, 2); /* there within 0.15 s */
    bot.x = 60; hn.update(0.1); H.flush(); expect(g.x).toBeCloseTo(60, 1); /* a long jump (a respawn, a teleport) snaps */
  });

  it("the hero picks a named place in the air (M or dropTo), the screen says so, and he lands near it", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = K.sim.actors[0]; expect(a.landed).toBe(false);
    key("keydown", "KeyM"); key("keyup", "KeyM"); expect(K.drop?.name).toBe(K.royale.pois[0].name); key("keydown", "KeyM"); key("keyup", "KeyM"); expect(K.drop?.name).toBe(K.royale.pois[1].name);
    const far = K.royale.pois.slice().sort((p, q) => Math.hypot(q.x - w.ctl.body.x, q.z - w.ctl.body.z) - Math.hypot(p.x - w.ctl.body.x, p.z - w.ctl.body.z))[0];
    K.dropTo(far.name); expect(K.hudText()).toContain("Drop: " + far.name);
    let k = 0; while (!a.landed && k++ < 60 * 20) await tick(1, 1000 / 60); expect(a.landed).toBe(true);
    expect(Math.hypot(w.ctl.body.x - far.x, w.ctl.body.z - far.z)).toBeLessThan(6);
  }); }, 160000);

  it("a broken piece stops blocking, and a ramp is a slope with rises under the step-up", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = K.sim.actors[0], P = w.phys; let k = 0; while (!a.landed && k++ < 60 * 20) await tick(1, 1000 / 60);
    a.mats = 100; a.face = 0; const wall = K.sim.build(a, "wall"); K.step(1 / 60); const e = [[wall.i * 4, wall.j * 4 + 4, wall.i * 4 + 4, wall.j * 4 + 4], [wall.i * 4 + 4, wall.j * 4, wall.i * 4 + 4, wall.j * 4 + 4], [wall.i * 4, wall.j * 4, wall.i * 4 + 4, wall.j * 4], [wall.i * 4, wall.j * 4, wall.i * 4, wall.j * 4 + 4]][wall.dir];
    const mx = (e[0] + e[2]) / 2, mz = (e[1] + e[3]) / 2, n0 = P.solidsAt(mx, mz, 0.2).length; expect(n0).toBeGreaterThan(0);
    K.sim.builds.splice(K.sim.builds.indexOf(wall), 1); K.step(1 / 60); expect(P.solidsAt(mx, mz, 0.2).length).toBe(n0 - 1);
    a.face = 0; const r = K.sim.build(a, "ramp"); K.step(1 / 60); const fx = [0, 1, 0, -1][r.dir], fz = [1, 0, -1, 0][r.dir], y0 = w.land.heightAt(r.x, r.z);
    let prev = P.groundAt(r.x - fx * 2.5, r.z - fz * 2.5, y0 + 10), top = prev, worst = 0;
    for (let t = -1.9; t <= 1.9; t += 0.1) { const g = P.groundAt(r.x + fx * t, r.z + fz * t, y0 + 10); worst = Math.max(worst, g - prev); prev = g; top = Math.max(top, g); }
    expect(worst).toBeLessThan(0.45); expect(top - y0).toBeGreaterThan(2.7);
  }); }, 160000);
});

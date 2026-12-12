// @ts-nocheck
/* Front K9: kit 9, the battle royale, in a real world in the node engine: the kit is asked for by its words (never by a place noun alone),
   lays 6 to 10 named places on the land's walkable ground, rich and poor loot, things to hit, and takes out the world's own foes; the world
   drops the hero from the sky and lands him, he picks up what lies at his feet, F fires and hits a fighter in front, B builds a wall that is
   solid at once and drawn, G gathers material, the storm wall and the screen are up; and the world's match is shared: a second player through
   the session core takes a bot's place, and his build stands in the host's world. Fails on the code before it: there was no royale kit. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key, calibrate } from "./harness/torture-walker.mjs";
import { ROYALE, makeRoyale, royalePlayers, royaleTheme } from "@/lib/kits/royale";
import { pickKit } from "@/lib/kits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a 12-player battle royale on a toy island";
async function world(words = WORDS) { const bp = ROYALE.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const NET = () => new Function(fs.readFileSync("engine/src/99990r-royale.js", "utf8") + "; return { pkRoyaleSim, pkRoyaleNet };")();
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() {} }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };

describe("front K9: the royale kit", () => {
  it("is asked for by its words, never by a place noun alone; theme and players from the words", () => {
    for (const w of ["a 12-player battle royale on a toy island", "battle royale för 12 på en leksaksö", "last one standing in a neon city with a closing storm", "a shrinking zone shooter with build fights"]) { expect(ROYALE.words.test(w), w).toBe(true); expect(pickKit(w)?.id, w).toBe("royale"); }
    for (const w of ["a toy island", "a storm over the sea", "a neon city in the rain", "a royal palace garden"]) { expect(ROYALE.words.test(w), w).toBe(false); expect(pickKit(w)?.id).not.toBe("royale"); }
    expect(pickKit("anything", { brief: { kit: "battle-royale" } })?.id).toBe("royale");
    expect(royalePlayers(WORDS)).toBe(12); expect(royalePlayers("battle royale för 12 på en leksaksö")).toBe(12); expect(royalePlayers("an 8 player battle royale")).toBe(8); expect(royalePlayers("battle royale")).toBe(12);
    expect(royaleTheme(WORDS)).toBe("toy"); expect(royaleTheme("last one standing in a neon city with a closing storm")).toBe("neon");
  });

  it("lays 6 to 10 named places on walkable ground, spread out, with rich loot at them and poor loot between, things to hit, and no other foes", () => {
    for (const words of [WORDS, "last one standing in a neon city with a closing storm"]) { const { royale: R, bp } = makeRoyale(planFor(words).bp, words), sp = bp.spawn;
      expect(R.pois.length).toBeGreaterThanOrEqual(6); expect(R.pois.length).toBeLessThanOrEqual(10); expect(new Set(R.pois.map((p) => p.name)).size).toBe(R.pois.length);
      for (const p of R.pois) { expect(Math.hypot(p.x - sp.x, p.z - sp.z)).toBeLessThan(R.R); for (const q of R.pois) if (q !== p) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(17); }
      expect(R.loot.filter((l) => l.tier === 1).length).toBeGreaterThanOrEqual(R.pois.length * 3); expect(R.loot.filter((l) => l.tier === 0).length).toBeGreaterThan(5); expect(R.props.length).toBeGreaterThan(10);
      expect((bp.life?.foes || []).length).toBe(0); expect(R.storm.length).toBe(5); }
  });

  it("drops the hero from the sky and lands him; he picks up loot, fires and hits, builds a solid wall, gathers; storm and screen are up", async () => { await quiet(async () => {
    const w = await world(), K = w.royale; expect(K).toBeTruthy(); expect(w.bp.kit).toBe("royale"); const S = () => K.sim, c = w.ctl, me = () => S().actors[0];
    expect(c.body.y - w.land.heightAt(c.body.x, c.body.z)).toBeGreaterThan(50); expect(me().landed).toBe(false);
    let k = 0; while (!me().landed && k++ < 60 * 20) await tick(1, 1000 / 60); expect(me().landed).toBe(true); expect(k).toBeLessThan(60 * 15);
    /* loot at his feet */ const g = S().ground.find((q) => !q.taken && q.kind === "weapon"); c.place(g.x, w.land.heightAt(g.x, g.z) + 0.3, g.z, c.yaw); await tick(3); expect(g.taken).toBe(true); expect(me().slots.some((q) => q && q.kind === "weapon")).toBe(true);
    /* fire at a fighter in front */ const a = me(); a.ammo = 30; a.cool = 0; const wi = a.slots.findIndex((q) => q && q.kind === "weapon"); a.sel = wi; a.slots[wi] = { kind: "weapon", id: "line", rarity: 0 };
    const b = S().actors.find((q) => q !== a && q.alive); b.landed = true; b.y = 0; b.ext = true; b.hp = 100; b.shield = 0; const f = a.face; b.x = a.x + Math.sin(f) * 8; b.z = a.z + Math.cos(f) * 8; key("keydown", "KeyF"); key("keyup", "KeyF"); await tick(1); expect(b.hp).toBeLessThan(100);
    /* a wall where he faces, solid at once */ a.mats = 40; const n0 = S().builds.length; key("keydown", "KeyB"); key("keyup", "KeyB"); await tick(2); expect(S().builds.length).toBe(n0 + 1); expect(K.lastBuildMs).toBeLessThan(100); expect(K.drawn.builds).toBeGreaterThan(0);
    const p = S().builds[S().builds.length - 1]; expect(p.kind).toBe("wall");
    /* gather from a thing in reach */ const pr = S().props.find((q) => q.hp > 0); c.place(pr.x + 1.2, w.land.heightAt(pr.x + 1.2, pr.z) + 0.3, pr.z, c.yaw); await tick(3); const m0 = me().mats; me().cool = 0; key("keydown", "KeyG"); key("keyup", "KeyG"); await tick(1); expect(me().mats).toBe(m0 + 10);
    expect(K.hudText()).toMatch(/left/); expect(K.hudText()).toMatch(/storm/); expect(w.scene.children.includes(K.stormWall)).toBe(true);
  }); }, 160000);

  it("the wall stops the hero walking into it", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, c = w.ctl, a = K.sim.actors[0]; let k = 0; while (!a.landed && k++ < 60 * 20) await tick(1, 1000 / 60); await tick(20);
    /* which way does W walk? measure it on open ground, then build a wall that way and walk into it */
    const x0 = c.body.x, z0 = c.body.z; key("keydown", "KeyW"); for (let i = 0; i < 40; i++) await tick(1, 1000 / 60); key("keyup", "KeyW"); await tick(10);
    let dx = c.body.x - x0, dz = c.body.z - z0; const L = Math.hypot(dx, dz); expect(L).toBeGreaterThan(1); dx /= L; dz /= L;
    a.mats = 40; a.face = Math.atan2(dx, dz); const p = K.sim.build(a, "wall"); expect(p).toBeTruthy(); K.step(1 / 60);
    const G = 4, e = [[p.i * G, p.j * G + G, p.i * G + G, p.j * G + G], [p.i * G + G, p.j * G, p.i * G + G, p.j * G + G], [p.i * G, p.j * G, p.i * G + G, p.j * G], [p.i * G, p.j * G, p.i * G, p.j * G + G]][p.dir];
    /* C15: walk square into the middle of the wall. The heading W gives can cross a 4 m wall near its end (a diagonal run passed its corner
       once the land under the drop changed), so the hero is set 2 m in front of its middle and runs along its normal, with the camera turned to it. */
    const mx = (e[0] + e[2]) / 2, mz = (e[1] + e[3]) / 2, nx0 = -(e[3] - e[1]), nz0 = e[2] - e[0], nl = Math.hypot(nx0, nz0), nx = nx0 / nl, nz = nz0 / nl, toward = (c.body.x - mx) * nx + (c.body.z - mz) * nz >= 0 ? -1 : 1;
    const cal = await calibrate(c), yaw = (Math.atan2(nx * toward, nz * toward) - cal.phi) / cal.sign; c.place(mx - nx * toward * 2.2, c.body.y + 0.3, mz - nz * toward * 2.2); await tick(10); c.yaw = yaw;
    const side = () => Math.sign((e[2] - e[0]) * (c.body.z - e[1]) - (e[3] - e[1]) * (c.body.x - e[0])), s0 = side(), along = () => c.body.x * nx * toward + c.body.z * nz * toward, a0 = along();
    key("keydown", "KeyW"); for (let i = 0; i < 150; i++) await tick(1, 1000 / 60, () => { c.yaw = yaw; }); key("keyup", "KeyW");
    expect(side()).toBe(s0); /* still on his own side of the wall */ expect(along() - a0).toBeLessThan(G + 1); /* stopped at the wall, not walked on 10 m */
  }); }, 160000);

  it("is shared: a second player through the session takes a bot's place, and his build stands in the host's world", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, C = SESSION(), H = hub(), E = NET();
    const hs = C.pkSessionCore({ transport: H.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: H.transport(), id: "bbbbbbbbbbbb", name: "Guest" }); hs.join("world"); gs.join("world"); H.flush();
    K.attach(hs); expect(K.net).toBeTruthy(); expect(K.sim.byId("aaaaaaaaaaaa")).toBeTruthy(); expect(K.sim.byId("bbbbbbbbbbbb")).toBeTruthy();
    const gsim = E.pkRoyaleSim({ R: K.royale.R, cx: w.bp.spawn.x, cz: w.bp.spawn.z, seed: K.royale.seed, players: K.royale.players, storm: K.royale.storm, humans: ["bbbbbbbbbbbb"], mirror: true }), gn = E.pkRoyaleNet(gsim, gs, "bbbbbbbbbbbb");
    const ga = gsim.byId("bbbbbbbbbbbb"), sp = w.bp.spawn; ga.landed = true; ga.y = 0; ga.x = sp.x + 6; ga.z = sp.z + 6; ga.face = 0;
    for (let i = 0; i < 12; i++) { await tick(1, 50); gn.update(0.05); H.flush(); }
    const onHost = K.sim.byId("bbbbbbbbbbbb"); expect(onHost.x).toBeCloseTo(sp.x + 6, 0); onHost.mats = 30; const before = K.drawn.builds; gn.act("build", { b: "wall" }); H.flush(); await tick(2);
    expect(K.sim.builds.some((p) => p.by === onHost.i)).toBe(true); expect(K.drawn.builds).toBeGreaterThan(before);
    for (let i = 0; i < 6; i++) { await tick(1, 50); gsim.step(0.05); gn.update(0.05); H.flush(); } expect(gsim.builds.some((p) => p.by === onHost.i)).toBe(true); expect(Math.abs(gsim.t - K.sim.t)).toBeLessThan(0.5);
    const hs1 = K.sim.storm(), gs1 = gsim.storm(); expect(gs1.x).toBeCloseTo(hs1.x, 1); expect(gs1.r).toBeCloseTo(hs1.r, 0);
  }); }, 160000);
});

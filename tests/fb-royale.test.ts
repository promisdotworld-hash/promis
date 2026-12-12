// @ts-nocheck
/* FEEL-B, royale controls and build editing: E edits your own piece ahead (a wall goes door, window, plain; a floor gets a hole; a ramp turns),
   a door lets you walk and shoot through, a window shoots through; a guest edit reaches the host and back; one fire button held keeps firing and
   does what the bar says (a supply is used, by a crate it gathers); a gamepad works through the keys its pad map sends; a touch screen gets its own buttons. */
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
const landed = async (w) => { const a = w.royale.sim.actors[0]; let k = 0; while (!a.landed && k++ < 60 * 20) await tick(1, 1000 / 60); return a; };

describe("FEEL-B: royale controls and build editing", () => {
  it("edit: a wall goes door, window, plain; shots pass an opening; a floor gets a hole; a ramp turns; only your own piece ahead", () => {
    const E = NET(), S = E.pkRoyaleSim({ ...field(), seed: 5, humans: ["me"] }); const a = S.actors[0], b = S.actors[1];
    for (const q of [a, b]) { q.landed = true; q.y = 0; q.ext = true; } a.x = 2; a.z = 2; a.face = 0; a.mats = 100; b.x = 2; b.z = 12; b.hp = 100; b.shield = 0; a.slots[0] = { kind: "weapon", id: "line", rarity: 0 }; a.sel = 0; a.ammo = 50;
    expect(S.edit(a)).toBe(null);
    const wall = S.build(a, "wall"); expect(wall).toBeTruthy();
    expect(S.shoot(a, 0, 1)).toBe(0); expect(b.hp).toBe(100); /* the plain wall takes it */
    expect(S.edit(a).edit).toBe("door"); a.cool = 0; expect(S.shoot(a, 0, 1)).toBe(1); expect(b.hp).toBeLessThan(100);
    expect(S.edit(a).edit).toBe("window"); expect(S.edit(a).edit).toBe(undefined); expect(wall.v).toBe(3);
    b.x = 30; b.z = 30; b.mats = 100; const other = S.build(b, "wall"); a.x = b.x; a.z = b.z; a.face = 0; S.builds.splice(S.builds.indexOf(wall), 1);
    expect(S.edit(a)).toBe(null); expect(other.edit).toBe(undefined); /* not yours */
    a.x = 2; a.z = 2; const fl = S.build(a, "floor"); expect(S.edit(a)).toBe(fl); expect(fl.edit).toBe("hole");
    a.x = 10; a.z = 2; a.face = Math.PI / 2; const ramp = S.build(a, "ramp"), d0 = ramp.dir; expect(S.edit(a)).toBe(ramp); expect(ramp.dir).toBe((d0 + 2) % 4);
  });

  it("a guest's edit reaches the host, and the host's edit reaches the guest", () => {
    const E = NET(), C = SESSION(), H = hub(); const hs = C.pkSessionCore({ transport: H.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: H.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("w"); gs.join("w"); H.flush();
    const hsim = E.pkRoyaleSim({ ...field(), seed: 3, humans: ["aaaaaaaaaaaa"] }), gsim = E.pkRoyaleSim({ ...field(), seed: 3, humans: ["bbbbbbbbbbbb"], mirror: true });
    const hn = E.pkRoyaleNet(hsim, hs, "aaaaaaaaaaaa"), gn = E.pkRoyaleNet(gsim, gs, "bbbbbbbbbbbb"); hn.join("bbbbbbbbbbbb");
    const ga = hsim.byId("bbbbbbbbbbbb"); ga.landed = true; ga.y = 0; ga.x = 6; ga.z = 6; ga.face = 0; ga.mats = 100; const w = hsim.build(ga, "wall");
    hn.update(0.1); H.flush(); const gw = gsim.builds.find((q) => q.id === w.id); expect(gw).toBeTruthy();
    const me = gsim.byId("bbbbbbbbbbbb"); me.x = 6; me.z = 6; me.face = 0; me.landed = true; gn.act("edit"); H.flush(); H.flush();
    expect(w.edit).toBe("door");
    hsim.step(1 / 60); hn.update(0.1); H.flush(); expect(gw.edit).toBe("door"); expect(gw.v).toBe(1);
    const ha = hsim.byId("aaaaaaaaaaaa"); ha.landed = true; ha.y = 0; ha.x = 20; ha.z = 20; ha.face = 0; ha.mats = 100; const f = hsim.build(ha, "floor"); hn.update(0.1); H.flush();
    expect(hn.act("edit")).toBe(f); hsim.step(1 / 60); hn.update(0.1); H.flush(); expect(gsim.builds.find((q) => q.id === f.id).edit).toBe("hole");
  });

  it("in a world: E turns the wall ahead into a door you walk through (the solid at hip height goes, the lintel stays)", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, P = w.phys, a = await landed(w); a.mats = 100; a.face = 0; w.ctl.heading = 0;
    const wall = K.buildPiece("wall"); expect(wall).toBeTruthy(); K.step(1 / 60);
    const e = [[wall.i * 4, wall.j * 4 + 4, wall.i * 4 + 4, wall.j * 4 + 4], [wall.i * 4 + 4, wall.j * 4, wall.i * 4 + 4, wall.j * 4 + 4], [wall.i * 4, wall.j * 4, wall.i * 4 + 4, wall.j * 4], [wall.i * 4, wall.j * 4, wall.i * 4, wall.j * 4 + 4]][wall.dir];
    const mx = (e[0] + e[2]) / 2, mz = (e[1] + e[3]) / 2, y0 = w.land.heightAt(mx, mz), low = () => P.solidsAt(mx, mz, 0.2).filter((q) => !q.wide && q.min[1] < y0 + 1.5 && q.max[1] > y0 + 0.5).length;
    expect(low()).toBeGreaterThan(0); expect(K.pieceShape(wall.id)).toBe("plain"); const before = JSON.stringify(P.solidsAt(mx, mz, 0.2));
    key("keydown", "KeyE"); key("keyup", "KeyE"); K.step(1 / 60);
    expect(wall.edit).toBe("door"); expect(K.pieceShape(wall.id)).toBe("door"); expect(low(), before + " / " + JSON.stringify(P.solidsAt(mx, mz, 0.2))).toBe(0);
    expect(P.solidsAt(mx, mz, 0.2).some((q) => q.min[1] >= y0 + 2.3)).toBe(true);
    key("keydown", "KeyE"); key("keyup", "KeyE"); K.step(1 / 60); expect(K.pieceShape(wall.id)).toBe("window"); expect(low()).toBeGreaterThan(0); /* a window: the low part is wall again */
  }); }, 160000);

  it("fire held (F, R or a gamepad's RT, which sends R) keeps firing; let go and it stops; a supply in the slot is used, an empty slot by a crate gathers", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = await landed(w); a.slots = [{ kind: "weapon", id: "buzz", rarity: 0 }, null, { kind: "item", id: "patch", rarity: 0 }, null, null]; a.sel = 0; a.ammo = 200;
    const s0 = a.ammo; key("keydown", "KeyR"); for (let i = 0; i < 60; i++) await tick(1, 1000 / 60); const s1 = a.ammo; expect(s0 - s1).toBeGreaterThanOrEqual(6);
    key("keyup", "KeyR"); for (let i = 0; i < 30; i++) await tick(1, 1000 / 60); expect(a.ammo).toBe(s1);
    a.hp = 50; a.sel = 2; K.fire(); expect(a.use).toBeTruthy();
    a.use = null; a.cool = 0; K.sim.props.push({ kind: "crate", x: a.x + 1, z: a.z, hp: 50 }); a.sel = 1; const m0 = a.mats; K.fire(); expect(a.mats).toBe(m0 + 10);
  }); }, 160000);

  it("a gamepad: its keys (RB is E, LT is Q, LB the right button, B is C) edit and build; the drop and slots work", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = await landed(w); a.mats = 200; w.ctl.heading = 0;
    K.step(1 / 60); const n0 = K.sim.builds.length; key("keydown", "KeyQ"); key("keyup", "KeyQ"); const r = K.sim.builds.at(-1); expect(r.kind).toBe("ramp");
    const d0 = r.dir; key("keydown", "KeyE"); key("keyup", "KeyE"); expect(r.dir).toBe((d0 + 2) % 4); /* RB (E) turns the ramp ahead */
    w.ctl.heading = Math.PI; K.step(1 / 60); const mev = (t) => { const e = Object.assign(new Event(t), { button: 2 }); try { Object.defineProperty(e, "target", { value: document.body }); } catch (x) {} return e; }; dispatchEvent(mev("mousedown")); dispatchEvent(mev("mouseup")); expect(K.sim.builds.at(-1).kind).toBe("wall");
    key("keydown", "KeyC"); key("keyup", "KeyC"); expect(K.sim.builds.at(-1).kind).toBe("floor"); expect(K.sim.builds.length).toBe(n0 + 3);
    key("keydown", "Digit3"); key("keyup", "Digit3"); expect(a.sel).toBe(2); /* the d-pad picks a slot */
  }); }, 160000);

  it("a touch screen gets the royale's own buttons; Fire held fires, Wall builds, Edit edits, Drop shows only in the air", async () => { await quiet(async () => {
    const mm = globalThis.matchMedia; globalThis.matchMedia = (q) => ({ matches: /coarse/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    try { const w = await world(), K = w.royale; expect(K.touch).toBeTruthy(); const acts = Object.keys(K.touchButtons), B = K.touchButtons; expect(acts).toEqual(["fire", "wall", "ramp", "floor", "edit", "slot", "drop"]);
      const drop = B.drop; K.step(1 / 60); expect(drop.style.visibility).toBe("visible");
      const a = await landed(w); K.step(1 / 60); expect(drop.style.visibility).toBe("hidden");
      a.mats = 100; w.ctl.heading = 0; K.step(1 / 60); B.wall.dispatchEvent(new Event("pointerdown")); const wall = K.sim.builds.at(-1); expect(wall?.kind).toBe("wall");
      B.edit.dispatchEvent(new Event("pointerdown")); expect(wall.edit).toBe("door");
      a.slots[0] = { kind: "weapon", id: "buzz", rarity: 0 }; a.sel = 0; a.ammo = 100; const s0 = a.ammo; const f = B.fire; f.dispatchEvent(new Event("pointerdown"));
      for (let i = 0; i < 40; i++) await tick(1, 1000 / 60); f.dispatchEvent(new Event("pointerup")); const s1 = a.ammo; expect(s0 - s1).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < 20; i++) await tick(1, 1000 / 60); expect(a.ammo).toBe(s1);
    } finally { globalThis.matchMedia = mm; }
  }); }, 160000);
});

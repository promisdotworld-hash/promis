// @ts-nocheck
/* FEEL-B2, royale desktop feel: with no pointer lock a real mouse press fires nothing (it may be the click that takes the lock, or a drag);
   a short click without drag fires once on release; a drag fires nothing; the click that takes the lock fires nothing. With the lock the
   press fires at once and holding keeps firing; the mouse aims (shots and builds follow the camera) and a crosshair shows. The fire button
   with nothing near shoots (so the hero plays the gun's fire), and gathers only with a crate near. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { ROYALE } from "@/lib/kits/royale";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a 12-player battle royale on a toy island";
async function world() { const bp = ROYALE.apply(planFor(WORDS).bp, WORDS); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const landed = async (w) => { const a = w.royale.sim.actors[0]; let k = 0; while (!a.landed && k++ < 60 * 20) await tick(1, 1000 / 60); return a; };
const mouse = (t, o = {}) => { const e = Object.assign(new Event(t), { button: 0, clientX: 100, clientY: 100, movementX: 0, movementY: 0, pkRealMouse: true }, o); try { Object.defineProperty(e, "target", { value: document.body }); } catch (x) {} return e; };
const armed = (a) => { a.slots[0] = { kind: "weapon", id: "line", rarity: 0 }; a.sel = 0; a.ammo = 100; a.cool = 0; };
const lock = (on) => { document.pointerLockElement = on ? document.body : null; };

describe("FEEL-B2: royale desktop mouse and pointer-lock aim", () => {
  it("unlocked: a press fires nothing, a drag fires nothing, a short click fires once, the click that takes the lock fires nothing", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = await landed(w); K.sim.props.length = 0; armed(a); K.step(1 / 60);
    const n0 = a.ammo; dispatchEvent(mouse("mousedown")); expect(a.ammo).toBe(n0); expect(K.held.fire).toBe(0);
    dispatchEvent(mouse("mousemove", { movementX: 30, movementY: 10 })); dispatchEvent(mouse("mouseup", { clientX: 140 })); expect(a.ammo).toBe(n0); /* a drag to turn */
    a.cool = 0; dispatchEvent(mouse("mousedown")); dispatchEvent(mouse("mouseup")); expect(a.ammo).toBe(n0 - 1); /* a short click */
    a.cool = 0; dispatchEvent(mouse("mousedown")); lock(true); dispatchEvent(mouse("mouseup")); expect(a.ammo).toBe(n0 - 1); /* the click that took the lock */
    lock(false);
  }); }, 160000);

  it("locked: the press fires at once, held keeps firing, letting go stops; the mouse aims and a crosshair shows", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = await landed(w); K.sim.props.length = 0; armed(a);
    w.ctl.heading = 0; w.ctl.yaw = 1.2; K.step(1 / 60); expect(a.face).toBeCloseTo(0, 5); expect(K.cross.style.visibility).toBe("hidden");
    lock(true); K.step(1 / 60); expect(a.face).toBeCloseTo(1.2, 5); expect(K.cross.style.visibility).toBe("visible");
    const n0 = a.ammo; dispatchEvent(mouse("mousedown")); expect(a.ammo).toBe(n0 - 1); expect(K.held.fire).toBe(1);
    for (let i = 0; i < 120; i++) { w.ctl.yaw = 1.2; K.step(1 / 60); } expect(a.ammo).toBeLessThan(n0 - 1);
    dispatchEvent(mouse("mouseup")); expect(K.held.fire).toBe(0); const n1 = a.ammo; for (let i = 0; i < 60; i++) K.step(1 / 60); expect(a.ammo).toBe(n1);
    a.mats = 100; w.ctl.yaw = Math.PI / 2; K.step(1 / 60); const wall = K.buildPiece("wall"); expect(wall).toBeTruthy(); expect(wall.dir % 2).toBe(1); /* built where the camera looks (east), not where the hero faced */
    lock(false); w.ctl.yaw = 1.2; K.step(1 / 60); expect(K.cross.style.visibility).toBe("hidden");
  }); }, 160000);

  it("the fire button with nothing near shoots; with a crate near and no gun it gathers", async () => { await quiet(async () => {
    const w = await world(), K = w.royale, a = await landed(w); K.sim.props.length = 0; a.slots = a.slots.map(() => null); a.ammo = 0; a.sel = 0; K.step(1 / 60);
    let shots = 0; const sh0 = K.sim.shoot; K.sim.shoot = (...q) => (shots++, sh0(...q)); const m0 = a.mats; K.fire(); expect(a.mats).toBe(m0); expect(shots).toBe(1); /* nothing near: a shot (the gun fire plays), no gather */
    a.cool = 0; K.sim.props.push({ kind: "crate", x: a.x + 1, z: a.z, hp: 50 }); K.fire(); expect(a.mats).toBeGreaterThan(m0);
  }); }, 160000);
});

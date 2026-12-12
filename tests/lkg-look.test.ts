// @ts-nocheck
/* LOOK-G 2026-12-01: the owner, live: "dehär känns väldigt billigt". A neon city was ninety plain boxes with glowing bands; houses, hospitals
   and stations were sealed boxes with bare walls; the clock tower's gears showed dark blobs and its walls stood still. Now a city is a skyline
   (silhouettes, lit windows, roofs, signs, aircraft lights, a far layer, a wet street) at the hour the words ask; rooms have windows with
   views, light falling in, door frames, skirting, ceilings and wall art by kind of place; the tower's clock has numerals, a pendulum swings
   and gear trains turn on the wall, and the gear hubs are brass caps, not dark blobs. */
import { describe, it, expect, beforeAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { briefByRules } from "@/lib/creation/understand";
import { applyBlocks } from "@/lib/stage";
import { buildTrack, trackHour } from "@/lib/stage/track";

const W = {
  neon: "a kart race through a neon cyberpunk city at dusk with boost pads and item boxes",
  house: "explore inside a cosy old family house with a living room, kitchen and bedrooms, solve the mystery of the missing cat",
  fps: "a first person shooter in an abandoned space station overrun by rogue security robots",
  tower: "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top",
};
const bpOf = (w) => { const { bp } = planFor(w), k = kitLand(applyKit(applyFrame(bp, w), w), w), spec = briefByRules(w).spec; return applyBlocks(k, spec, w, 7).bp; };
const find = (root, pred) => { let hit = null; root.traverse((o) => { if (!hit && pred(o)) hit = o; }); return hit; };
let E;
beforeAll(async () => { E = await loadEngine(); }, 120000);

describe("LOOK-G: a city skyline", () => {
  it("the words set the hour: a neon city at dusk is the violet hour, a plain circuit stays day", () => {
    expect(trackHour("a neon city at dusk")).toBe("dusk"); expect(trackHour("a race at night")).toBe("night"); expect(trackHour("a candy mountain track")).toBe(null);
    const dusk = buildTrack({ words: W.neon, seed: 3 }).parts.stage, day = buildTrack({ words: "a kart race through a neon city", seed: 3 }).parts.stage;
    expect(dusk.time).toBe("dusk"); expect(dusk.sky[0]).toBe("#2a2468"); /* LF8: the violet hour lifted for a real GPU (was #120a2e) */ expect(day.time).toBeUndefined();
  });
  it("a neon circuit's city is a skyline: varied towers with lit windows, roofs, signs, aircraft lights, a far layer and a wet street", async () => {
    const w = await E.kit.blueprintWorld(bpOf(W.neon), {}); await tick(4);
    const near = find(w.scene, (o) => o.name === "skyline-near"), far = find(w.scene, (o) => o.name === "skyline-far"), signs = find(w.scene, (o) => o.name === "glow-skyline-signs");
    const lights = find(w.scene, (o) => o.name === "glow-aircraft-lights"), wet = find(w.scene, (o) => o.name === "wet-street"), sky = find(w.scene, (o) => o.name === "track-skyline");
    expect(near && far && signs && lights && wet && sky).toBeTruthy();
    expect(near.material.emissiveMap).toBeTruthy(); expect(near.geometry.attributes.uv).toBeTruthy();
    const st = sky.userData.stats; expect(Object.keys(st.shapes).length).toBeGreaterThanOrEqual(3); expect(st.far).toBeGreaterThan(30); expect(st.signs).toBeGreaterThan(10); expect(st.beacons).toBeGreaterThan(5);
    expect(find(w.scene, (o) => o.name === "track-tower")).toBe(null); /* the plain boxes are gone */
    expect(w.bp.style.time).toBe("dusk");
  }, 120000);
});

describe("LOOK-G: rooms that are rooms", () => {
  it("a house has windows with a day view and light falling in, door frames, skirting, beams and pictures", async () => {
    const w = await E.kit.blueprintWorld(bpOf(W.house), {}); await tick(4);
    const rooms = find(w.scene, (o) => o.userData && o.userData.dress); expect(rooms).toBeTruthy(); const d = rooms.userData.dress;
    expect(d.windows).toBeGreaterThan(3); expect(d.shafts).toBeGreaterThan(3); expect(d.frames).toBeGreaterThan(3); expect(d.skirting).toBeGreaterThan(10); expect(d.beams).toBeGreaterThan(3); expect(d.pictures).toBeGreaterThan(1);
    expect(find(w.scene, (o) => o.name === "glow-window-views")).toBeTruthy(); expect(find(w.scene, (o) => o.name === "room-pictures")).toBeTruthy();
  }, 120000);
  it("a station's rooms look out on space, carry screens and ribs, and a house's lamps no longer blow its plaster out", async () => {
    const w = await E.kit.blueprintWorld(bpOf(W.fps), {}); await tick(4);
    const rooms = find(w.scene, (o) => o.userData && o.userData.dress), d = rooms.userData.dress;
    expect(d.frames).toBeGreaterThan(5); expect(d.screens).toBeGreaterThan(2); expect(d.beams).toBeGreaterThan(3);
    const bunker = { rooms: [{ id: "a", x: 0, z: 0, w: 8, d: 8, name: "store" }], doors: [], kind: "bunker", trim: "#555555" }, grp = { add() {}, userData: {} };
    expect(globalThis.bpwRoomDress(grp, bunker, 3.2, {}).windows).toBe(0); /* underground: no windows */
    const hw = await E.kit.blueprintWorld(bpOf(W.house), {}); await tick(2); let maxI = 0; hw.scene.traverse((o) => { if (o.isPointLight && o.color && o.color.getHexString() === "ffd9a8") maxI = Math.max(maxI, o.intensity); }); expect(maxI).toBeLessThanOrEqual(12);
  }, 160000);
});

describe("LOOK-G: the clock tower works", () => {
  it("the dial has numerals, a pendulum swings, gear trains turn on the wall, and gear hubs are brass caps above the face", async () => {
    const w = await E.kit.blueprintWorld(bpOf(W.tower), {}); await tick(4);
    const t = find(w.scene, (o) => o.name === "hollow-tower"); expect(t).toBeTruthy();
    expect(t.userData.works.trains).toBeGreaterThanOrEqual(3); expect(t.userData.works.pendulum).toBe(true);
    const dial = find(t, (o) => o.name === "clock-dial"); expect(dial.material.map).toBeTruthy();
    const entry = t.userData.lifts.find((l) => l.works), z0 = entry.gears[0].m.rotation.z, p0 = entry.pend.rotation.z; await tick(60);
    expect(entry.gears[0].m.rotation.z).not.toBe(z0); expect(entry.pend.rotation.z).not.toBe(p0);
    expect(entry.clockTick).toBe(true); /* every lift filter skips the works */
    const g0 = t.userData.gears[0], hub = g0.children.find((c) => c.geometry && c.geometry.type === "CylinderGeometry"); expect(hub.position.y).toBeGreaterThan(0.2);
    expect(hub.material.color.getHSL({}).l).toBeGreaterThan(0.35);
  }, 120000);
});

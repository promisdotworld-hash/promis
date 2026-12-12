// @ts-nocheck
/* POLISH-A, kit 1 (kart): the kart and its seated drivers go through LOOK2's cast path, the minimap never sits on another panel, and the
   items have their own looks. Fails on the code before it: the kart's cast entry replaced no stand-in (dress []) so it was never made, there
   was no driver entry, the kart and drivers carried no kitCast tag, the minimap was pinned bottom left over the key help and the touch stick,
   and every item was a bare primitive (an octahedron box, a ball bolt, a flat disc slick, no ward bubble, no pepper burst). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { kitCast, wearable } from "@/lib/kits/cast";

const src = fs.readFileSync("engine/src/99998k-kart.js", "utf8");
const lib = (T) => new Function("THREE", fs.readFileSync("engine/src/98-car.js", "utf8") + "\n" + src + "; return { pkKartRace, pkKartPhys, pkKartModel, pkkPlaceRect: typeof pkkPlaceRect === 'function' ? pkkPlaceRect : null, pkkMiniSlots: typeof pkkMiniSlots === 'function' ? pkkMiniSlots : null, pkkItemMesh: typeof pkkItemMesh === 'function' ? pkkItemMesh : null };")(T);
const loop = (n = 10, R = 70) => Array.from({ length: n }, (_, i) => ({ x: Math.sin((i / n) * Math.PI * 2) * R, z: Math.cos((i / n) * Math.PI * 2) * R }));

describe("POLISH-A: kart", () => {
  it("the kart and a seated racer are in the kit's cast, both wearable; the engine tags the kart shell and each rival driver", async () => {
    const c = kitCast("kart", { render: { style: "toon" } }, "a kart race on a candy island"), kart = c.find((q) => q.id === "kart-kart"), racer = c.find((q) => q.kind3d === "character");
    expect(kart && wearable(kart)).toBe(true); expect(kart.dress).toContain("kart-kart"); expect(kart.first).toBe(true); expect(racer && wearable(racer)).toBe(true); expect(racer.dress).toContain("kart-driver"); expect(racer.rig).toBe(true);
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), km = L.pkKartModel({});
    expect(km.shell.userData.kitCast).toBe("kart-kart"); expect(km.shell.parent).toBe(km.group); expect(km.seat.parent).toBe(km.group); /* the seat is outside the shell: a made kart hides the shell, never the driver */
    expect(km.wheels.every((w) => w.parent === km.shell)).toBe(true);
    const race = L.pkKartRace({ scene: new T.Scene(), ground: () => 0, points: loop(), rivals: 3, figure: () => new T.Group(), hud: false });
    expect(race.rivals.every((r) => r.km.seat.children[0].userData.kitCast === "kart-driver")).toBe(true);
  });
  it("the minimap takes a slot clear of the key help, the touch stick, the coins and the race panel", async () => {
    const E = await loadEngine(), L = lib(E.THREE || globalThis.THREE); expect(L.pkkPlaceRect).toBeTypeOf("function");
    const vw = 1280, vh = 720, panel = { x: vw - 186, y: 76, w: 170, h: 130 }, help = { x: 16, y: vh - 82, w: 360, h: 64 }, stick = { x: 22, y: vh - 150, w: 128, h: 128 }, coins = { x: 16, y: vh - 56, w: 120, h: 36 }, hearts = { x: vw - 200, y: 84, w: 184, h: 60 };
    const others = [panel, help, stick, coins, hearts], ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const at = L.pkkPlaceRect(L.pkkMiniSlots(vw, vh, 150, panel), others); for (const r of others) expect(ov(at, r)).toBe(0);
    expect(at.x).toBeGreaterThanOrEqual(0); expect(at.y + at.h).toBeLessThanOrEqual(vh);
    const old = { x: 16, y: vh - 16 - 150, w: 150, h: 150 }; expect(others.some((r) => ov(old, r) > 0)).toBe(true); /* where it used to be */
    const phone = L.pkkPlaceRect(L.pkkMiniSlots(390, 844, 150, { y: 76, h: 130 }), [{ x: 22, y: 844 - 150, w: 128, h: 128 }, { x: 204, y: 76, w: 170, h: 130 }]); expect(phone.y).toBeGreaterThan(76 + 130 - 1);
  });
  it("each item has its own look: a prize crystal with a turning core, a haloed bolt, a puddle with drops, a ward bubble, a pepper burst", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T); expect(L.pkkItemMesh).toBeTypeOf("function");
    for (const id of ["box", "bolt", "slick", "ward", "pepper"]) expect(L.pkkItemMesh(id).children.length, id).toBeGreaterThanOrEqual(2);
    const race = L.pkKartRace({ scene: new T.Scene(), ground: () => 0, points: loop(), rivals: 1, hud: false }); race.state.count = 0;
    expect(race.boxes[0].m.userData.pkkItem).toBe("box"); const core = race.boxes[0].m.userData.core, c0 = core.material.color.getHex();
    const K = L.pkKartPhys({ ground: () => 0, x: 500, z: 500, top: 27 }); for (let i = 0; i < 40; i++) race.step(1 / 60, K, {}); expect(core.material.color.getHex()).not.toBe(c0);
    race.state.item = "ward"; race.step(1 / 60, K, { use: true }); race.step(1 / 60, K, {}); expect(race.ward.visible).toBe(true); expect(race.ward.position.x).toBeCloseTo(K.x, 3);
    race.state.item = "pepper"; race.step(1 / 60, K, { use: true }); expect(race.bursts.length).toBe(1); for (let i = 0; i < 40; i++) race.step(1 / 60, K, {}); expect(race.bursts.length).toBe(0);
    const h = race.hazard(0, 0, 0, "player"); expect(h.m.userData.pkkItem).toBe("slick"); expect(h.m.children.length).toBeGreaterThanOrEqual(4);
    expect(src).toMatch(/glyph/); expect(src).not.toMatch(/OctahedronGeometry\(0\.75, 0\), new THREE\.MeshStandardMaterial/);
  });
});

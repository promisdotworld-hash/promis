// @ts-nocheck
/* POLISH-A, kit 2 (the open-air adventure): the foe camp gets foes, a viewpoint opens a map screen, fire hurts foes and the hero, and the
   puzzle rooms' doors take the world's look. Fails on the code before it: there was no campFoes, a foe camp was a pole and a flag, no map,
   no burn, and every door was the same grey stone arch with a blue plane. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { campFoes, applyKit } from "@/lib/kits";
import { planFor } from "./harness/see-world";

const src = fs.readFileSync("engine/src/99996a-adventure.js", "utf8");
const load = (extra = "") => new Function(extra + src + "; return { pkAdventureWorld, pkaDoorLook: typeof pkaDoorLook === 'function' ? pkaDoorLook : null };")();
const world = (pois, more = {}) => { const keys = new Set(), body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
  const ctl = { input: { down: () => false, hit: (k) => keys.delete(k) }, body, place: () => {} };
  const adv = load().pkAdventureWorld({ ctl, H: () => 0, bp: { size: 400, adventure: { pois, rooms: [] }, ...more.bp }, ...more.o });
  return { adv, body, keys }; };

describe("POLISH-A: adventure", () => {
  it("a foe camp gets a pack of foes in bp.life.foes, never nearer the start than 44 m", () => {
    const pois = [{ kind: "foes", name: "the raider camp", x: 120, z: 40, y: 0, r: 4 }, { kind: "foes", name: "near", x: 10, z: 0, y: 0, r: 4 }, { kind: "camp", name: "c", x: 5, z: 5, y: 0, r: 4 }];
    const f = campFoes(pois, { x: 0, z: 0 }, 3); expect(f.length).toBe(4); expect(f.filter((q) => q.kind === "melee").every((q) => q.count >= 3)).toBe(true);
    for (const q of f) { expect(Math.hypot(q.x, q.z)).toBeGreaterThanOrEqual(44); expect(q.hp).toBeGreaterThan(0); }
    const w = "an adventure in a wide green valley with ruins to explore and a raider camp far away", bp = applyKit(planFor(w).bp, w), fp = bp.adventure.pois.filter((p) => p.kind === "foes");
    if (fp.length) { const ids = (bp.life?.foes || []).map((q) => q.id); expect(ids.filter((i) => i.startsWith("camp-")).length).toBe(fp.length * 2); }
  });
  it("climbing a viewpoint opens the map with every place on it; M shuts and opens it; before any find M does nothing", () => {
    const { adv, body, keys } = world([{ kind: "viewpoint", name: "the tower", x: 50, z: 0, y: 0, r: 5 }, { kind: "foes", name: "camp", x: -100, z: 80, y: 0, r: 4 }, { kind: "room", name: "door", x: 60, z: -90, y: 0, r: 4 }]);
    keys.add("KeyM"); adv.step(1 / 60); expect(adv.mapOpen).toBe(false);
    body.x = 50; adv.step(1 / 60); expect(adv.revealed).toBe(true); expect(adv.mapOpen).toBe(true);
    const m = adv.map(); expect(m.places.length).toBe(3); expect(m.places.find((q) => q.kind === "foes").u).toBeCloseTo(0.25, 2); expect(m.hero.u).toBeCloseTo(0.625, 2);
    keys.add("KeyM"); adv.step(1 / 60); expect(adv.mapOpen).toBe(false); keys.add("KeyM"); adv.step(1 / 60); expect(adv.mapOpen).toBe(true);
  });
  it("fire scorches a foe standing in it and the hero standing in it, through the world life", () => {
    let heroHit = 0; const foe = { x: 30, z: 30, alive: true, hp: 30, hurt(a, x, z, h, info) { this.hp -= a; this.info = info; } };
    const { adv, body } = world([], { bp: { terrain: { surface: { ground: "grass meadow" } } } }); adv.life = { foes: [foe], hurtHero: (a) => (heroHit += a) };
    adv.elements.ignite(30, 30); body.x = 30.4; body.z = 30.4; for (let i = 0; i < 70; i++) adv.step(1 / 60);
    expect(foe.hp).toBeLessThan(30); expect(foe.info.fire).toBe(true); expect(heroHit).toBeGreaterThan(0); expect(adv.state.burnedFoes).toBeGreaterThan(0);
    const far = { ...foe, x: 200, z: 200, hp: 30, hurt: foe.hurt }; adv.life.foes = [far]; for (let i = 0; i < 70; i++) adv.step(1 / 60); expect(far.hp).toBe(30);
  });
  it("a room door takes the world's palette (wall, roof, wood, accent), not one grey stone and a blue plane", () => {
    const { pkaDoorLook } = load(); expect(pkaDoorLook).toBeTypeOf("function");
    const a = pkaDoorLook({ palette: { wall: "#e8c8a0", roof: "#a03c2c", wood: "#6b4a2a", accent: "#f0c040", rock: "#888" } }), b = pkaDoorLook({ palette: { wall: "#30343a", roof: "#202428", wood: "#2a2016", accent: "#80f0ff", rock: "#444" } });
    expect(a.frame).toBe("#e8c8a0"); expect(a.lintel).toBe("#a03c2c"); expect(a.leaf).toBe("#6b4a2a"); expect(a.frame).not.toBe(b.frame);
    expect(src).not.toMatch(/#7fd8ff", transparent: true, opacity: 0.35/); /* the old blue door plane */
    const { adv } = world([], { bp: { palette: { wall: "#e8c8a0" } } }); expect(adv.doorLook.frame).toBe("#e8c8a0");
  });
});

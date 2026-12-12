// @ts-nocheck
/* FIXIN (2026-12-02): an inside world is seen and played from inside, its rooms reach the game code, and a city design builds a city.
   Live: Degenverket (an indoor neon factory) stood in a lavender void and its game placed lanes, a cannon and booths up to 38 m outside the
   35 m building; Nio Kattvalv (cat thieves robbing a bank in a rainy neon city block) became one house on a lawn with a fence and trees.
   Stand-ins only: no model, no key, no paid call. Nothing here reads the player's words. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { fakeGdd } from "./harness/core-fakes";
import { checkSpace, applySpace, liftHex, spaceScript, SPACE_TOOLS } from "@/lib/creation/space";
import { factsOf, coderUser, spaceOf } from "@/lib/creation/coder";
import { dryRun, PLAY_API } from "@/lib/creation/play-api";

const base = () => ({ version: 1, n: 1, seed: 7, size: 80, mode: "open", style: { art: "cinematic", time: "night", sky: ["#3a6fb0", "#b9d7f0"], fog: "#c9dcef", fogDensity: 0.012, sun: { az: 0, el: 48, color: "#fff", strength: 2 }, bloom: 0.8, exposure: 1.2, saturation: 1.1, outline: false },
  palette: { ground: "#24262f", grass: "#2b2d38", sky: "#1b1440" }, terrain: { form: "hills", relief: 0.3, seed: 7, colors: { low: "#2b2d38", high: "#2d4c51", rock: "#3a3d4a", path: "#30323d" }, surface: { ground: "grass" } },
  water: null, regions: [], paths: [], vegetation: [], structures: [{ kind: "house", family: "house", x: 3, z: 4 }], props: [], families: [], landmarks: [], effects: { clouds: true, grass: true, particles: "none" }, spawn: { x: 0, z: 0, yaw: 0 }, hero: { height: 1.8 }, named: [] });

const FACTORY_GDD = fakeGdd("Coin Mill", "interior", { world: { framing: "interior", spaces: [{ name: "Coin Line", purpose: "mint", look: "belts" }, { name: "Code Cave", purpose: "code", look: "screens" }, { name: "Cannon Deck", purpose: "launch", look: "a cannon" }], layout: "a two storey factory", landmarks: [], scale: "human", size: 60, time: "night", weather: "clear" } });
const FACTORY = { tools: ["interior"], describe: "a two storey neon factory", size: 60, interior_kind: "station", floors: 2, storey_height: 8, hall_name: "factory floor", way_up: "stairs", floor_color: "#101214", wall_color: "#2a2d2f", trim_color: "#ff2bd6", light_color: "#39ff6a",
  rooms: [{ name: "Coin Line", role: "cargo", floor: 0, size: "m" }, { name: "Code Cave", role: "workshop", floor: 0, size: "l" }, { name: "Cannon Deck", role: "hangar", floor: 1, size: "l" }], things: [] };
const CITY_GDD = fakeGdd("Vault Night", "open", { world: { framing: "open", spaces: [{ name: "Bank Tower", purpose: "the vault", look: "a dark tower" }, { name: "Neon Plaza", purpose: "the getaway", look: "wet asphalt and holograms" }], layout: "an enclosed city block ringed by tall towers, a bank tower in the middle", landmarks: [], scale: "city", size: 240, time: "night", weather: "rain" } });
const CITY = { tools: ["city"], describe: "a rainy neon city block", size: 240, city_blocks: 4, street_width: 14, building_min: 30, building_max: 120, neon_signs: true, wet_streets: true, city_ground: "asphalt", light_grade: "storm", weather: "rain",
  city_places: [{ name: "Bank Tower", x: 0, z: 0, r: 12, tall: true }, { name: "Neon Plaza", x: 50, z: -50, r: 16 }] };

describe("FIXIN: inside worlds, their rooms, and cities", () => {
  it("a dark colour chosen by the design is lifted to a readable one, keeping its hue; a bright one stays", () => {
    const lum = (h) => { const n = parseInt(h.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    expect(lum("#101214")).toBeLessThan(0.01); expect(lum(liftHex("#101214", 0.035))).toBeGreaterThan(0.03); expect(liftHex("#d9dde2", 0.06)).toBe("#d9dde2");
    const { plan } = checkSpace(FACTORY, FACTORY_GDD); expect(lum(plan.interior.colors.floor)).toBeGreaterThan(0.03); expect(lum(plan.interior.colors.wall)).toBeGreaterThan(0.05);
  });

  it("an inside world carries its rooms by name with bounds and floor height, its walkable bounds, a sealed frame, and the hero inside", () => {
    const { plan } = checkSpace(FACTORY, FACTORY_GDD), { bp } = applySpace(base(), plan, FACTORY_GDD, { seed: 3 });
    expect(bp.mode).toBe("interior"); expect(bp.frame).toEqual({ kind: "interior", edge: "none" });
    const b = bp.bounds; expect(b.floors.length).toBe(2); expect(b.floors[1]).toBeGreaterThan(7);
    expect(bp.spawn.x).toBeGreaterThan(b.x0); expect(bp.spawn.x).toBeLessThan(b.x1); expect(bp.spawn.z).toBeGreaterThan(b.z0); expect(bp.spawn.z).toBeLessThan(b.z1);
    const deck = bp.rooms.find((r) => r.name === "Cannon Deck"); expect(deck.floor).toBe(1); expect(deck.y).toBe(b.floors[1]); expect(deck.x1).toBeGreaterThan(deck.x0); expect(deck.x0).toBeGreaterThanOrEqual(b.x0 - 0.01);
  });

  it("the coder is told the playable space and every room's box, and the world facts carry them", () => {
    const { plan } = checkSpace(FACTORY, FACTORY_GDD), { bp } = applySpace(base(), plan, FACTORY_GDD, { seed: 3 }), w = factsOf(bp);
    expect(w.space.rooms.some((r) => r.name === "Code Cave")).toBe(true);
    const u = coderUser({ words: "an idea", gdd: ["Pitch: x"] }, w); expect(u).toContain("THE PLAYABLE SPACE"); expect(u).toMatch(/Code Cave: -?\d/); expect(u).toContain("G.room(name)");
    expect(PLAY_API[""]).toContain("room"); expect(PLAY_API[""]).toContain("space");
  });

  it("the dry run catches things placed outside the building, and G.room places them inside", async () => {
    const { plan } = checkSpace(FACTORY, FACTORY_GDD), { bp } = applySpace(base(), plan, FACTORY_GDD, { seed: 3 }), space = spaceOf(bp);
    const end = `G.hud.text("g","go","tc"); G.every(() => { if (G.time > 200) G.win("ok"); });`;
    const outside = `G.spawn.box({ x: 38, z: 30, w: 2, h: 1, d: 2 }); G.spawn.box({ x: -21, z: 0, w: 2, h: 1, d: 2 }); ${end}`;
    const inside = `const r = G.room("Code Cave"); G.spawn.box({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, y: r.y, w: 2, h: 1, d: 2 }); const d = G.room("cannon deck"); G.spawn.box({ x: d.x, z: d.z, y: d.y, w: 1, h: 1, d: 1 }); ${end}`;
    const a = await dryRun(outside, { space, seconds: 2 }), b2 = await dryRun(inside, { space, seconds: 2 });
    expect(a.faults.join(" ")).toMatch(/outside the playable space/); expect(b2.faults.join(" ")).not.toMatch(/outside the playable space/); expect(b2.ok).toBe(true);
  });

  it("an interior is refused for a design that is not indoors (the bank of a city block is one of the city's places)", () => {
    const { faults } = checkSpace({ tools: ["interior"], describe: "the bank", size: 60, interior_kind: "shop", floors: 2, rooms: [{ name: "Bank Tower", role: "reception", floor: 0, size: "l" }, { name: "Neon Plaza", role: "hub", floor: 1, size: "m" }] }, CITY_GDD);
    expect(faults.join(" ")).toMatch(/not indoors/);
    expect(SPACE_TOOLS).toContain("city");
  });

  it("a city design builds a city: a street grid, towers on the blocks and the design's tall places, urban wet ground, no lawn, no house, no grass", () => {
    const { plan, faults } = checkSpace(CITY, CITY_GDD); expect(faults).toEqual([]);
    expect(plan.terrain.relief).toBeLessThanOrEqual(0.05); expect(plan.terrain.plants).toBe("none"); expect(["asphalt", "pavement"]).toContain(plan.terrain.ground);
    const { bp, built, line } = applySpace(base(), plan, CITY_GDD, { seed: 5 });
    expect(built).toEqual(["city"]); expect(bp.mode).not.toBe("interior"); expect(line).toMatch(/city of 4 by 4 blocks/);
    expect(bp.city.future).toBe(true); expect(bp.city.towers.length).toBeGreaterThan(20); expect(bp.city.towers[0]).toEqual([0, 0]); expect(bp.city.signs).toBe(true);
    expect(bp.paths.length).toBe(10); expect(bp.paths.every((p) => p.width === 14)).toBe(true);
    expect(bp.terrain.surface.wet).toBe(true); expect(bp.terrain.surface.plants).toBe("none"); expect(bp.effects.grass).toBe(false); expect(bp.vegetation).toEqual([]);
    expect(bp.structures.some((s) => /house/.test(s.kind))).toBe(false); expect(bp.frame.kind).toBe("city");
    expect(bp.named.map((n) => n.name)).toEqual(expect.arrayContaining(["Bank Tower", "Neon Plaza"]));
    /* the hero starts on a street, not inside a tower lot */
    const onStreet = bp.paths.some((p) => { const [[ax, az], [bx, bz]] = p.points; return ax === bx ? Math.abs(bp.spawn.x - ax) < p.width / 2 : Math.abs(bp.spawn.z - az) < p.width / 2; }); expect(onStreet).toBe(true);
    /* nothing in the open plaza */ expect(bp.city.towers.some(([x, z]) => Math.hypot(x - 50, z + 50) < 16)).toBe(false);
    expect(spaceScript(plan, 5).look.ground).toMatch(/asphalt|pavement/);
  });

  it("the engine: an inside world gets its own dark air and a cutaway, and the play API names its rooms", () => {
    const src = ["99997a8-indoor.js", "99999-blueprint-world.js", "99999k-play-api.js"].map((f) => fs.readFileSync(`engine/src/${f}`, "utf8")).join("\n");
    expect(src).toContain("function pkIndoorAir("); expect(src).toContain("function pkIndoorShell("); expect(src).toContain("clippingPlanes"); expect(src).toContain("pkIndoorAir(bp)");
    expect(src).toContain("room(name) { return pkPlayRoom(W, name); }"); expect(src).toContain("function pkPlaySpace(");
    const air = new Function(fs.readFileSync("engine/src/99997a8-indoor.js", "utf8") + "\nreturn pkIndoorAir;");
    const THREE = { Color: class { constructor(h) { const n = parseInt(String(h).slice(1), 16); this.r = ((n >> 16) & 255) / 255; this.g = ((n >> 8) & 255) / 255; this.b = (n & 255) / 255; } lerp(o, k) { this.r += (o.r - this.r) * k; this.g += (o.g - this.g) * k; this.b += (o.b - this.b) * k; return this; } getHexString() { return [this.r, this.g, this.b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join(""); } } };
    globalThis.THREE = THREE; const bp = { style: { sky: ["#3a6fb0", "#b9d7f0"], fog: "#c9dcef", fogDensity: 0.012, sun: { strength: 2 } }, art: { light: { sky: ["#3a6fb0", "#b9d7f0"], fog: "#c9dcef", fogDensity: 0.012 } }, interior: { wall: "#424649", light: "#39ff6a" }, effects: { clouds: true } };
    air()(bp); delete globalThis.THREE;
    const dark = (h) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16) < 160;
    expect(dark(bp.style.sky[0])).toBe(true); expect(dark(bp.style.fog)).toBe(true); expect(bp.style.fogDensity).toBeLessThan(0.006); expect(bp.art.light.fog).toBe(bp.style.fog); expect(bp.effects.clouds).toBe(false);
  });
});

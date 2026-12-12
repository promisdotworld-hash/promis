// @ts-nocheck
/* SURFACE (2026-12-02): real surfaces on the built space, structure on facades and in rooms, and game code that uses models and light
   instead of bare primitives. Live: a rainy neon city's streets were flat purple, its towers black boxes with window quads, the factory's
   walls flat panels; the game drew coins as yellow balls, lasers as cyan lines and the vault as a purple cube. Stand-ins only: no model, no
   key, no paid call. The words are the design's: nothing here is a keyword template, the same roles take other surfaces for other words. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { fakeGdd } from "./harness/core-fakes";
import { pickSurfaces, surfaceRoles, surfaceScore } from "@/lib/assets/surfaces";
import { LIBRARY } from "@/lib/assets/library";
import { checkSpace, applySpace } from "@/lib/creation/space";
import { dryRun, PLAY_API, PRIM_LIMIT } from "@/lib/creation/play-api";

const base = () => ({ version: 1, n: 1, seed: 7, size: 80, mode: "open", style: { art: "cinematic", time: "night", sky: ["#3a6fb0", "#b9d7f0"], fog: "#c9dcef", fogDensity: 0.012, sun: { az: 0, el: 48, color: "#fff", strength: 2 }, bloom: 0.8, exposure: 1.2, saturation: 1.1, outline: false },
  palette: { ground: "#24262f", grass: "#2b2d38", sky: "#1b1440", wall: "#2a2d2f", rock: "#3a3d4a", roof: "#30323d" }, terrain: { form: "hills", relief: 0.3, seed: 7, colors: { low: "#2b2d38", high: "#2d4c51", rock: "#3a3d4a", path: "#30323d" }, surface: { ground: "grass" } },
  water: null, regions: [], paths: [], vegetation: [], structures: [], props: [], families: [], landmarks: [], effects: { clouds: true, grass: true, particles: "none" }, spawn: { x: 0, z: 0, yaw: 0 }, hero: { height: 1.8 }, named: [] });
const CITY_GDD = fakeGdd("Vault Night", "open", { world: { framing: "open", spaces: [{ name: "Bank Tower", purpose: "the vault", look: "a dark tower" }, { name: "Neon Plaza", purpose: "the getaway", look: "wet asphalt and holograms" }], layout: "an enclosed city block ringed by tall towers", landmarks: [], scale: "city", size: 240, time: "night", weather: "rain" } });
const CITY = { tools: ["city"], describe: "a rainy neon city block", size: 240, city_blocks: 4, street_width: 14, building_min: 30, building_max: 120, neon_signs: true, wet_streets: true, city_ground: "asphalt", light_grade: "storm", weather: "rain", city_places: [{ name: "Bank Tower", x: 0, z: 0, r: 12, tall: true }] };
const FACTORY_GDD = fakeGdd("Coin Mill", "interior", { world: { framing: "interior", spaces: [{ name: "Coin Line", purpose: "mint", look: "steel belts" }, { name: "Code Cave", purpose: "code", look: "screens" }], layout: "a two storey factory", landmarks: [], scale: "human", size: 60, time: "night", weather: "clear" } });
const FACTORY = { tools: ["interior"], describe: "a two storey neon factory", size: 60, interior_kind: "station", floors: 2, storey_height: 6, hall_name: "factory floor", way_up: "stairs", floor_color: "#101214", wall_color: "#2a2d2f", trim_color: "#ff2bd6", light_color: "#39ff6a",
  rooms: [{ name: "Coin Line", role: "cargo", floor: 0, size: "m" }, { name: "Code Cave", role: "workshop", floor: 0, size: "l" }, { name: "Cannon Deck", role: "hangar", floor: 1, size: "l" }], things: [] };
const prims = (n) => `G.hud.text("goal", "Grab the loot", "tc"); for (let i = 0; i < ${n}; i++) G.spawn.ball({ x: i, z: 0, r: 0.3, color: "#ffd24a" }); G.every(() => { if (G.time > 200) G.win("ok"); }); G.after(240, () => G.lose("Time"));`;
const models = (n) => `G.hud.text("goal", "Grab the loot", "tc"); for (let i = 0; i < ${n}; i++) await G.spawn.model("cc0:coin", { x: i, z: 0, height: 0.3 }); G.spawn.box({ x: 0, z: 2, w: 4, h: 0.1, d: 4, color: "#0f0" }); G.fx.beam({ x: 0, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }, { color: "#f24" }); G.fx.glow({ x: 1, y: 1, z: 1 }, { color: "#ffd24a" }); G.every(() => { if (G.time > 200) G.win("ok"); }); G.after(240, () => G.lose("Time"));`;

describe("SURFACE: surfaces from the design's words", () => {
  it("every picked texture exists in the catalogue and its maps are library files", () => {
    const S = pickSurfaces({ text: "rainy neon city, wet asphalt streets, brutalist concrete towers", roles: ["street", "ground", "facade", "roof"], palette: base().palette });
    for (const k of ["street", "facade"]) { expect(S[k]).toBeTruthy(); expect(LIBRARY.some((x) => x.kind === "texture" && x.id === S[k].id)).toBe(true); expect(S[k].c).toMatch(/^\/assetlib\/t\/[a-z0-9-]+_c\.webp$/); }
    expect(S.wet).toBe(true); expect(S.street.id).toMatch(/asphalt/);
  });
  it("other words give other surfaces for the same roles (no template)", () => {
    const a = pickSurfaces({ text: "a medieval village square of cobblestone and old brick alleys", roles: ["street", "facade"] }), b = pickSurfaces({ text: "a rainy neon city with wet asphalt", roles: ["street", "facade"] });
    expect(a.street.id).toMatch(/cobble/); expect(b.street.id).toMatch(/asphalt/); expect(a.wet).toBe(false); expect(a.street.id).not.toBe(b.street.id);
    const f = pickSurfaces({ text: "a steel factory with industrial walls", roles: ["floor", "wall"] }); expect(f.wall.id).toMatch(/factory|metal|corrugated|concrete/);
  });
  it("a dry world never gets the wet asphalt; a painted look gets no photo surfaces", () => {
    const t = LIBRARY.find((x) => x.id === "asphalt-wet"); expect(surfaceScore(t, "street", "a sunny dry city street", [])).toBeLessThan(surfaceScore(LIBRARY.find((x) => x.id === "asphalt"), "street", "a sunny dry city street", []));
    expect(pickSurfaces({ text: "an anime city", roles: ["street"], look: "toon" })).toBeNull();
  });
  it("the space builder writes the surfaces into the blueprint: a city gets streets and facades, an inside floors and walls", () => {
    const c = applySpace(base(), checkSpace(CITY, CITY_GDD).plan, CITY_GDD, { seed: 5 }); expect(surfaceRoles(c.bp)).toContain("facade"); expect(c.bp.surfaces?.street?.id || c.bp.surfaces?.ground?.id).toBeTruthy(); expect(c.bp.surfaces.wet).toBe(true); expect(c.line).toMatch(/surfaces:/);
    const f = applySpace(base(), checkSpace(FACTORY, FACTORY_GDD).plan, FACTORY_GDD, { seed: 3 }); expect(f.bp.mode).toBe("interior"); expect(f.bp.surfaces?.floor?.id).toBeTruthy(); expect(f.bp.surfaces?.wall?.id).toBeTruthy();
  });
});

describe("SURFACE: the game code uses models and light", () => {
  it("fx.beam and fx.glow are part of the play API (server and engine)", () => {
    expect(PLAY_API.fx).toEqual(expect.arrayContaining(["beam", "glow"]));
    const eng = fs.readFileSync("engine/src/99999k-play-api.js", "utf8"); expect(eng).toMatch(/\bbeam\(a, b, o = \{\}\)/); expect(eng).toMatch(/\bglow\(at, o = \{\}\)/);
  });
  it("code that builds its real objects from bare primitives and no models is a fault the repair round fixes", async () => {
    const bad = await dryRun(prims(PRIM_LIMIT + 4)); expect((bad.soft ?? []).join(" ")).toMatch(/bare boxes, balls or cylinders/); /* FIX-CODER: a soft fault, one polish round; the working game is never dropped for it */ expect(bad.faults.join(" ")).not.toMatch(/bare boxes/);
    const good = await dryRun(models(6)); expect(good.faults.join(" ")).not.toMatch(/bare boxes/); expect(good.ok).toBe(true);
    const few = await dryRun(prims(3)); expect(few.faults.join(" ")).not.toMatch(/bare boxes/);
  });
});

describe("SURFACE: the engine draws them", () => {
  const src = fs.readFileSync("engine/src/99997b-surface.js", "utf8"), bw = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"), sk = fs.readFileSync("engine/src/99998t2-skyline.js", "utf8");
  it("surfaces, decals and room trim are applied after the world is built", () => {
    expect(src).toMatch(/function pkSurfaceWorld\(scene, bp, land\)/); expect(src).toMatch(/function pkSurfaceDecals\(o\)/); expect(src).toMatch(/function pkRoomTrim\(scene, bp\)/);
    expect(bw).toMatch(/pkSurfaceWorld\(scene, bp, land\)/); expect(bw).toMatch(/pkSurfaceDecals\(/); expect(bw).toMatch(/pkRoomTrim\(scene, bp\)/);
  });
  it("a facade has structure: ledges, neon strips and fire escapes", () => { expect(sk).toMatch(/glow-skyline-neon/); expect(sk).toMatch(/stats\.escapes/); expect(sk).toMatch(/stats\.strips/); });
  it("the bundles carry it", () => { for (const f of ["engine/promis-game.js", "public/games/promis-game.js"]) { const b = fs.readFileSync(f, "utf8"); expect(b).toMatch(/function pkSurfaceWorld/); expect(b).toMatch(/glow-skyline-neon/); } });
});

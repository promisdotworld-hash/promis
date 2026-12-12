// @ts-nocheck
/* NO-CANDY (2026-12-03): no world of sweets unless the design is made of sweets, a game through several worlds gets several worlds, a cloud
   world reads as clouds, and the critic only asks for weather the words ask for. Live: a kart game "through several different worlds" was
   one candy circuit; a sunset world of floating cloud islands was pink sand cylinders with mushroom trees and "Missing: the weather is rain".
   Stand-ins only: no model, no key, no paid call. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { fakeGdd } from "./harness/core-fakes";
import { checkSpace, applySpace, cupWorlds } from "@/lib/creation/space";
import { artBible, artLines } from "@/lib/visual/art";
import { trackTheme } from "@/lib/stage/track";
import { claimsByRules } from "@/lib/review/index";
import { factsOf, coderUser } from "@/lib/creation/coder";

const base = () => ({ version: 1, n: 1, seed: 7, size: 80, mode: "open", style: { art: "cinematic", time: "golden", sky: ["#ffb38a", "#ffe0c8"], fog: "#ffe0c8", fogDensity: 0.01, sun: { az: 0, el: 20, color: "#fff", strength: 2 }, bloom: 0.8, exposure: 1.1, saturation: 1, outline: false },
  palette: { ground: "#d9b27c", grass: "#d9b27c", sky: "#ffb38a" }, terrain: { form: "hills", relief: 0.3, seed: 7, colors: { low: "#d9b27c", high: "#a8643c", rock: "#8a8580", path: "#9a958c" }, surface: { ground: "sand" }, format: { kind: "plains", script: { v: 1, size: 300, seed: 7, ground: 0, masses: [], ops: [], water: [], links: [], settle: [], zones: [], spawn: { x: 0, z: 0 } } } },
  water: null, regions: [], paths: [], vegetation: [{ family: "mushroom tree", kind: "mushrooms", spots: [[3, 4], [8, 9]] }], structures: [], props: [], families: [], landmarks: [], effects: { clouds: false, grass: true, particles: "none" }, spawn: { x: 0, z: 0, yaw: 0 }, hero: { height: 1.8 }, named: [] });
const CANDY = /candy|lollipop|gumdrop|frosting|sugar|cane/i;

const CLOUD_GDD = fakeGdd("Puff and the Sunbeams", "floating", { pitch: "a small fluffy sweet cloud creature saves the stolen sunbeams", world: { framing: "floating", spaces: [{ name: "Sun Isle", purpose: "start", look: "soft white cloud island with a windmill" }, { name: "Mist Village", purpose: "help the cloud folk", look: "cloud houses and windmills" }, { name: "Storm Peak", purpose: "the boss", look: "dark storm cloud" }], layout: "floating cloud islands joined by rainbow bridges", landmarks: ["a giant windmill on a cloud", "a rainbow bridge"], scale: "small", size: 300, time: "sunset", weather: "clear" }, art: { palette: ["peach", "pink", "cream white", "gold", "sky blue"], materials: ["cloud", "wood", "glass"], shapes: "soft round puffs", lighting: "warm sunset glow", reference: "a gentle storybook" } });
const CLOUD_SPACE = { tools: ["terrain"], describe: "cloud islands in the sunset sky", size: 300, relief: 0.2, floating: true, islands: [{ x: 0, z: 0, r: 40, h: 10 }, { x: 110, z: 20, r: 28, h: 14 }, { x: -100, z: 60, r: 26, h: 18 }], ground: "sand", plants: "mushrooms", plant_density: 0.5, light_grade: "sunny" };
const KART_GDD = fakeGdd("Blast Cup", "track", { pitch: "a big fun kart race through several different worlds with explosive items, spells and skills", move: "drive", world: { framing: "track", spaces: [{ name: "Volcano World", purpose: "the first race", look: "lava rivers and black basalt" }, { name: "Ice World", purpose: "the second race", look: "frozen glacier and snow" }, { name: "Neon City", purpose: "the final race", look: "neon city streets at night" }], layout: "a cup of three tracks, one per world", landmarks: ["a volcano"], scale: "big", size: 500, time: "day", weather: "clear" }, tools: ["track"] });
const KART_SPACE = { tools: ["track"], describe: "a kart cup", size: 500 };

describe("NO-CANDY", () => {
  it("sweet, sugar, pastel or a sunset never pick a world of sweets; only a plain ask for candy does", () => {
    for (const w of ["a sweet little cloud at sunset", "pastel sky with sugar-white clouds", "a cake shop race", "volcano world", "ice world", "neon city"]) { expect(trackTheme(w)).not.toBe("candy"); expect(artBible(w).theme).not.toBe("candy"); }
    expect(trackTheme("a candy land race")).toBe("candy");
  });
  it("a design's own art is the bible: its landmarks, shapes and colours, never a theme's fixed silhouettes", () => {
    const a = artBible("sunset. clear. warm sunset glow", { design: { landmarks: CLOUD_GDD.world.landmarks, shapes: "soft round puffs", materials: ["cloud", "wood"], palette: ["peach", "pink", "cream white"], lighting: "warm sunset glow" } });
    expect(a.theme).toBe("design"); expect(a.landmarks.join(" ")).toContain("windmill"); expect(artLines(a)).not.toMatch(CANDY); expect(a.palette.some((c) => /^#[0-9a-f]{6}$/.test(c.hex))).toBe(true);
  });
  it("a sunset cloud design builds cloud islands with arching bridges, no sweets and no plants it did not name", () => {
    const { plan } = checkSpace(CLOUD_SPACE, CLOUD_GDD), { bp, line } = applySpace(base(), plan, CLOUD_GDD, { seed: 3 });
    expect(bp.cloudIsles).toBeTruthy(); expect(bp.cloudIsles.islands.length).toBe(3); expect(bp.cloudIsles.bridges.length).toBe(2); expect(bp.cloudIsles.rainbow).toBe(true);
    expect(bp.vegetation.length).toBe(0); expect(JSON.stringify([bp.palette, bp.terrain.colors, bp.vegetation])).not.toMatch(CANDY); expect(line).toMatch(/cloud islands/);
  });
  it("a kart game through several worlds is a cup of circuits, one per world, each with its own look, and the coder gets them by name", () => {
    expect(cupWorlds(KART_GDD).map((w) => w.name)).toEqual(["Volcano World", "Ice World", "Neon City"]);
    const { plan } = checkSpace(KART_SPACE, KART_GDD), { bp, built } = applySpace(base(), plan, KART_GDD, { seed: 5 });
    expect(built).toContain("cup"); expect(bp.cup.map((c) => c.theme)).toEqual(["lava", "snow", "city"]); expect(new Set(bp.cup.map((c) => c.points[0].x)).size).toBe(3);
    expect(JSON.stringify(bp.cup)).not.toMatch(/"candy"/);
    const user = coderUser({ words: "a kart cup", gdd: ["Pitch: x"] }, factsOf(bp)); expect(user).toMatch(/THE CUP: 3 circuits/); expect(user).toMatch(/G\.cup\.go/);
  });
  it("the critic asks for weather only when the words ask for weather", () => {
    const w = (t) => claimsByRules(t).filter((c) => c.kind === "weather").map((c) => c.text);
    expect(w("Puff can blow wind and make it rain on things; a storm-cloud villain stole the sunbeams; rainbow bridges")).toEqual([]);
    expect(w("Puff kan blåsa vindstötar och regna på saker. En stormmoln-skurk har stulit solens strålar")).toEqual([]);
    expect(w("a rainy neon city")).toEqual(["rain"]); expect(w("a samurai duel during a storm")).toEqual(["storm"]);
  });
  it("the engine draws cloud islands and moves a cup race (bundle)", () => {
    const js = fs.readFileSync("public/games/promis-game.js", "utf8"); expect(js).toContain("function pkCloudIsles"); expect(js).toContain("cup: { get list()"); expect(js).toContain("cup track");
  });
});

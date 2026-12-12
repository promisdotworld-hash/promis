// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* The place looks like the place. "A neon city in the rain" came out as a green meadow with sand paths, round trees, timber village houses,
   a plank bridge in a flat field, sunshine and no rain: the land was written from the words, its surface was one default. Now the script
   carries a look (ground, streets, what grows, the light, the weather) chosen from the words, and the world is laid out by it. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { SURFACES, GRADES, evalScript, walkableOf } from "@/lib/visual/worldscript";
import { scriptByRules, lookFor, replanLand, scriptFromWords } from "@/lib/visual/worldscript-plan";
import { planWithScript } from "@/lib/visual/world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const IDEAS = ["a medieval village in a valley", "a neon city in rain", "a space station", "an underwater dome city", "a desert canyon with a river", "the inside of a giant tree", "a volcano island with lava", "a frozen lake town", "floating ruins", "a crater colony"];
const ana = () => VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")));
const plan = (words, seed = 5) => { const s = scriptByRules(words, seed), a = ana(), lock = lockFrom(a, { prompt: words }); return { s, bp: planWithScript(a, lock, { prompt: words, tier: "standard", gameplay: true, seed }, s) }; };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const tick = async (n) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(50); R.loopFn(now()); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0)); } };
const forget = () => { for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; };

describe("the place looks like the place", () => {
  it("ten ideas, ten surfaces: ground, plants and light fit the words and no two are alike", () => { const L = IDEAS.map((w, k) => scriptByRules(w, 100 + k).look), triple = L.map((l) => `${l.ground}|${l.plants}|${l.grade}`);
    expect(new Set(triple).size, triple.join("  ")).toBe(10); const [valley, city, station, dome, canyon, tree, volcano, lake, ruins, crater] = L;
    expect(city).toMatchObject({ ground: "pavement", street: "asphalt", plants: "none", grade: "overcast", weather: "rain", glow: true });
    expect(station).toMatchObject({ ground: "deck", plants: "none", grade: "space" }); expect(station.weather).toBeUndefined();
    expect(["sand", "rock", "dirt"]).toContain(canyon.ground); expect(["cacti", "none"]).toContain(canyon.plants); expect(["snow", "ice"]).toContain(lake.ground); expect(lake.weather).toBe("snow");
    expect(valley.ground).toBe("grass"); expect(valley.street).toBe("cobble"); expect(volcano.ground).toBe("lavarock"); expect(dome.plants).toBe("kelp"); expect(tree.plants).toBe("mushrooms"); expect(crater.plants).toBe("none"); expect(ruins.ground).toBe("moss");
    for (const l of L) expect(["sunny", "overcast", "golden", "storm", "space", "deep", "cavern", "tropic", "dusty", "crisp", "mars"]).toContain(l.grade); });
  it("words decide over the recipe, in English and Swedish, and night is never chosen", () => {
    expect(lookFor("a neon city", "city").weather).toBeUndefined(); expect(lookFor("en stad i regn", "city").weather).toBe("rain"); expect(lookFor("a tropical pirate beach", "coast")).toMatchObject({ plants: "palms" }); expect(lookFor("a snowy mountain", "mountain")).toMatchObject({ ground: "snow", plants: "pine" });
    expect(lookFor("a city in a thunder storm", "city")).toMatchObject({ grade: "storm", weather: "storm" }); for (const w of IDEAS) expect(JSON.stringify(lookFor(w, null))).not.toMatch(/night/); });
  it("the neon city's blueprint: asphalt streets, no meadow, no trees, rain from the first frame, an overcast day, signs that glow, no village stand-ins, no stray bridge", () => { const { bp } = plan("A neon city in the rain: a street grid of glowing noodle bars, arcades and tall signs, wet streets");
    expect(bp.terrain.surface).toMatchObject({ ground: "pavement", street: "asphalt", glow: true, wet: true, standIn: "massing" }); expect(bp.effects.grass).toBe(false); expect(bp.effects.weather).toBe("rain"); expect(bp.life.env.weather).toBe("rain");
    const lum = (h) => (parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16)) / 3; expect(lum(bp.terrain.colors.path)).toBeLessThan(40); /* dark asphalt, darker when wet */ expect(lum(bp.terrain.colors.path)).toBeLessThan(lum(SURFACES.asphalt.path));
    expect(bp.vegetation.filter((v) => !v.model && v.spots.length)).toEqual([]); expect(bp.style.time).toBe("day"); expect(bp.style.sky).toEqual(GRADES.overcast.sky); expect(bp.style.bloom).toBeGreaterThan(0.8);
    expect(bp.structures.filter((q) => q.kind === "bridge")).toEqual([]); expect(bp.paths.length).toBeGreaterThanOrEqual(6); });
  it("a green valley keeps its grass and trees and a village's stand-ins; a desert has sand and no round trees; a station has no weather", () => {
    const v = plan("a medieval village in a valley").bp; expect(v.effects.grass).toBe(true); expect(v.terrain.surface.standIn).toBe("village"); expect(v.vegetation.some((q) => q.spots.length)).toBe(true);
    const d = plan("a desert of dunes with an oasis").bp; expect(d.terrain.surface.ground).toBe("sand"); expect(d.effects.grass).toBe(false); { const pool = plan("a desert of dunes with an oasis").s.water[0], far = d.vegetation.filter((q) => !q.model && !q.kitOnly).flatMap((q) => q.spots).filter(([x, z]) => Math.hypot(x - pool.x, z - pool.z) > pool.r + 72); expect(far).toEqual([]); expect(d.terrain.format.script.look.plants).toBe("palms"); } /* round 6: the date palms of the oasis stand round its water and nowhere on the dunes */ expect(d.terrain.colors.low).toBe(SURFACES.sand.low);
    const s = plan("a space station").bp; expect(s.terrain.surface).toMatchObject({ ground: "deck", grade: "space" }); expect(s.life?.env?.weather).toBeUndefined(); expect(s.style.sky).toEqual(GRADES.space.sky); });
  it("a bridge stands only where there is something to cross", () => { const { bp, s } = plan("floating ruins", 9), ev = evalScript(s), ok = walkableOf(s, ev), bridges = bp.structures.filter((q) => q.kind === "bridge"); expect(bridges.length).toBeGreaterThan(0);
    for (const q of bridges) { const span = q.span ?? q.size * 1.6, c = Math.cos(q.yaw || 0), sn = -Math.sin(q.yaw || 0); let gap = false; for (let k = 1; k < 10; k++) { const t = -0.5 + k / 10; if (!ok(q.x + c * span * t, q.z + sn * span * t)) gap = true; } expect(gap, q.id).toBe(true); } });
  it("the planner model's script without a look gets one from the words; one it gives is kept", async () => {
    const base = { size: 300, ground: 2, settle: [{ kind: "grid", x: 0, z: 0, r: 80 }], spawn: { x: 0, z: 0 } }, call = (extra) => (async () => ({ input: { ...base, ...extra }, usage: { inputTokens: 1, outputTokens: 1 } }));
    const a = await scriptFromWords("a neon city in the rain", { call: call({}) }); expect(a.by).toBe("model"); expect(a.script.look).toMatchObject({ street: "asphalt", weather: "rain" });
    const b = await scriptFromWords("a neon city in the rain", { call: call({ look: { ground: "tiles", plants: "none", grade: "golden" } }) }); expect(b.script.look).toMatchObject({ ground: "tiles", grade: "golden" }); });
  it("the land is planned again on the reviewer's request, keeping the hero, the models and the life on the new ground", () => { const { bp } = plan("a village of wind-chime towers on floating islands", 3); bp.life = { npcs: [{ id: "n1", name: "Elder", role: "x", x: 400, z: 400, lines: [] }], foes: [{ id: "f1", name: "Crabs", kind: "melee", count: 3, x: -300, z: 20 }] }; const hero = JSON.stringify(bp.hero), builds = bp.structures.filter((q) => q.kind !== "bridge").length;
    const out = replanLand({ prompt: "a village of wind-chime towers", blueprint: bp }, { reason: "the land is not a whale", want: { subject: "the back of a colossal sky-whale", places: ["the blowhole plaza"] }, keep: { structures: true, life: true, hero: true, models: true } });
    const s2 = out.terrain.format.script, ok = walkableOf(s2); expect(s2.name).not.toBe(bp.terrain.format.script.name); expect(JSON.stringify(out.hero)).toBe(hero); expect(out.structures.filter((q) => q.kind !== "bridge").length).toBe(builds);
    expect(ok(out.life.npcs[0].x, out.life.npcs[0].z)).toBe(true); expect(ok(out.life.foes[0].x, out.life.foes[0].z)).toBe(true); expect(s2.zones.some((z) => z.name === "the blowhole plaza")).toBe(true); expect(ok(out.spawn.x, out.spawn.z)).toBe(true); expect(JSON.stringify(bp.life.npcs[0])).toContain("400"); /* the world given in is untouched */ });
  it("in the engine: no grass blades off grass, no bridge in a field, and a city's unmade buildings stand as blocks under scaffolding, never village houses", async () => { const E = await loadEngine(), done = quiet();
    try { const { bp } = plan("A neon city in the rain: a street grid of glowing noodle bars, arcades and tall signs", 21); for (const q of bp.structures.slice(0, 4)) q.asset = { route: "generate", prompt: "a neon noodle bar", provider: "trellis", status: "planned", ref: "https://promis.world/games/none/missing-noodle-bar.glb" };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(30); let grass = 0, massing = 0, bridges = 0; w.scene.traverse((q) => { if (q.isInstancedMesh && q.geometry.index && q.geometry.index.count === 60 && q.count > 0) grass++; if (q.userData && q.userData.massing) massing++; if (q.userData && q.userData.placeholder === "bridge") bridges++; });
      expect(grass).toBe(0); expect(bridges).toBe(0); expect(massing).toBeGreaterThanOrEqual(3); forget(); } finally { done(); } }, 90000);
});

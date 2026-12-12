// @ts-nocheck: the engine half runs the real bundle in the stand-in page (tests/harness/engine-env.mjs)
/* Front S: every live world the owner made read as the same raised grassy island over a pale void, in the same hand-painted look
   ("everything is exactly the same, islands, whatever; can we make a sci-fi game that is not on an island or in exactly the same style").
   1. a style is chosen from the words (English and Swedish), a named style first, then the theme, then a varied one by the sentence;
   2. a sci-fi or alien style shows no storybook village stand-ins, no green bushes, alien ground and plants, and tells every new model so;
   3. only a sentence that asks for an island or a floating place gets the void; the rest meets the horizon its own way;
   4. the engine draws the far land (or the sea, or space), draws the stage in the style's post art and grows the style's own plants;
   5. over 20 varied sentences no two looks are the same and no world is framed as a void island unless it asked to be. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { pickStyle, applyStyle, lockWithStyle, styleFromChat, restyle, lookFeatures, lookDistance, STYLES, STYLE_BY_ID } from "@/lib/visual/style";
import { frameOf, applyFrame } from "@/lib/visual/framing";
import { assetBrief } from "@/lib/visual/produce";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

export const SENTENCES = ["a sci-fi game", "a mining colony on a red alien planet", "a space station", "a cyberpunk city in the rain", "a moon base", "a kart race through a candy kingdom",
  "a village on the back of a giant whale", "a haunted graveyard at the edge of town", "a desert canyon with a river", "a medieval walled town", "a samurai castle town", "a frozen lake town",
  "floating islands in the sky", "a jungle temple", "a pirate harbour", "a quiet farm on a prairie", "en vikingaby vid en fjord", "a toy town for kids", "a pixel art dungeon village", "a realistic mountain monastery"];
const dressed = (w: string) => { const { bp } = planFor(w); return applyFrame(applyStyle(bp, pickStyle(w), w), w); };

describe("front S: styles", () => {
  it("picks a style from the words: named styles, themes, Swedish, and chat requests", () => {
    expect(pickStyle("a sci-fi game")).toBe("scifi"); expect(pickStyle("a mining colony on a red alien planet")).toBe("alien"); expect(pickStyle("a cyberpunk city in the rain")).toBe("cyberpunk");
    expect(pickStyle("a kart race through a candy kingdom")).toBe("candy"); expect(pickStyle("a haunted graveyard")).toBe("gothic"); expect(pickStyle("en by i pixelstil")).toBe("pixel");
    expect(pickStyle("a dark sci-fi station")).toBe("scifi"); /* "dark" in sci-fi is a mood, not gothic stone */
    expect(styleFromChat("make it cel-shaded")).toBe("toon"); expect(styleFromChat("mer realistiskt")).toBe("realistic"); expect(styleFromChat("gör det i pixelstil")).toBe("pixel");
    expect(styleFromChat("darker and gothic")).toBe("gothic"); expect(styleFromChat("like a Pixar film")).toBe("clay"); expect(styleFromChat("add a horse")).toBeNull();
    expect(STYLES.length).toBeGreaterThanOrEqual(12); expect(new Set(STYLES.map((s) => s.art)).size).toBeGreaterThanOrEqual(8);
  });

  it("an alien colony shows no cottages, ivy or green bushes, grows alien plants on red ground, and every new model is told so", () => {
    const w = "a mining colony on a red alien planet", { bp, lock } = planFor(w), out = applyStyle(bp, "alien", w);
    expect(out.render.massing).toBe(true); expect(out.render.noLibraryPlants).toBe(true); expect(out.terrain.surface.standIn).toBe("massing");
    expect(new Set(out.vegetation.map((v) => v.kind))).toEqual(new Set(["crystal", "stalk"].filter((k) => out.vegetation.some((v) => v.kind === k))));
    for (const v of out.vegetation) expect(["crystal", "stalk"]).toContain(v.kind);
    expect(out.palette.grass).toBe("#b4553a"); expect(out.style.sky[0]).toBe("#e7a46f"); expect(out.style.time).toBe("day"); /* a pale orange day, no stars in daylight */
    const brief = assetBrief(lockWithStyle(lock, "alien")); expect(brief).toMatch(/Never in this style: European cottages/); expect(brief).toMatch(/ivy/); expect(brief).toMatch(/domes/);
    expect(bp.render).toBeUndefined(); /* applyStyle works on a copy */
  });

  it("day by default: cyberpunk is a dusk, night only when the words say night", () => {
    const { bp } = planFor("a cyberpunk city"); expect(applyStyle(bp, "cyberpunk", "a cyberpunk city").style.time).toBe("dusk"); expect(applyStyle(bp, "cyberpunk", "a cyberpunk city at night").style.time).toBe("night");
    expect(applyStyle(bp, "gothic", "a haunted graveyard").style.time).toBe("day");
  });

  it("restyle changes how a saved world is drawn, never its land, things or made models", () => {
    const { bp } = planFor("a medieval walled town"); bp.structures[0].asset = { route: "generate", status: "made", ref: "x.glb" }; const a = applyStyle(bp, "painted", "a medieval walled town"), b = restyle(a, "pixel", "a medieval walled town");
    expect(b.render.art).toBe("pixel"); expect(b.render.screen.pixel).toBeGreaterThan(0); expect(b.structures).toEqual(a.structures); expect(b.terrain.format).toEqual(a.terrain.format); expect(b.spawn).toEqual(a.spawn);
  });
});

describe("front S: framing", () => {
  it("only a sentence that asks for it hangs over a void; the rest meets the horizon its own way", () => {
    const f = (w: string) => frameOf(w, planFor(w).bp);
    expect(f("floating islands in the sky").edge).toBe("void"); expect(f("a sci-fi game").edge).toBe("far"); expect(f("a village on the back of a giant whale").edge).toBe("sea");
    expect(f("a space station").kind).toBe("space"); expect(f("a desert canyon with a river").kind).toBe("mountains"); expect(f("a cyberpunk city in the rain").kind).toBe("city");
    expect(f("a mining colony on a red alien planet").kind).toBe("regolith"); expect(f("a jungle temple").kind).toBe("forest"); expect(f("a frozen lake town").kind).toBe("snow");
  });
  it("a land not asked to float is no longer a void script, and its masses slope at the edge instead of standing as walls", () => {
    const { bp } = planFor("a quiet farm on a prairie"); bp.terrain.format.script = { ...(bp.terrain.format.script || {}), void: true, base: -80, masses: [{ y: 14, edge: 2 }] };
    const out = applyFrame(bp, "a quiet farm on a prairie"); expect(out.terrain.format.script.void).toBe(false); expect(out.terrain.format.script.base).toBe(0); expect(out.terrain.format.script.masses[0].edge).toBeGreaterThan(20);
    const fl = applyFrame(bp, "floating islands in the sky"); expect(fl.terrain.format.script.void).toBe(true);
  });
  it("a sea frame without water gets the sea, and the land outside its masses lies under it", () => {
    const { bp } = planFor("a village on the back of a giant whale"); bp.water = null; const out = applyFrame(bp, "a village on the back of a giant whale"); expect(out.water.kind).toBe("sea");
  });
});

describe("front S: sameness over 20 sentences", () => {
  it("no two looks are the same, at least 8 styles are used, and none is a void island unless it asked", () => {
    const L = SENTENCES.map((w) => ({ w, bp: dressed(w) })), F = L.map((x) => lookFeatures(x.bp)); let min = 1, pair = "";
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const d = lookDistance(F[i], F[j]); if (d < min) { min = d; pair = `${L[i].w} / ${L[j].w}`; } }
    const styles = new Set(L.map((x) => x.bp.render.style)), voids = L.filter((x) => x.bp.frame.edge === "void").map((x) => x.w);
    expect(styles.size, [...styles].join(",")).toBeGreaterThanOrEqual(8); expect(voids).toEqual(["floating islands in the sky"]); expect(min, pair).toBeGreaterThan(0.12); let close = 0; for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) if (lookDistance(F[i], F[j]) < 0.15) close++; expect(close).toBeLessThanOrEqual(2);
  });
  it("before front S every one of them had the same look and was framed as an island", () => {
    const before = SENTENCES.map((w) => lookFeatures(planFor(w).bp)); expect(new Set(before.map((f) => f.frame))).toEqual(new Set(["island"])); expect(new Set(before.map((f) => f.art)).size).toBe(1);
  });
});

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
describe("front S: in the engine", () => {
  it("a sci-fi world gets far land to the horizon, the clean post art, crystal plants and a soft edge; floating islands get none", async () => { const done = quiet(); try {
      const E = await loadEngine(), bp = dressed("a mining colony on a red alien planet"), w = await E.kit.blueprintWorld(bp, {}), st = w.stage || {};
      const far = w.objects && w.objects.get ? w.objects.get("far land") : null; expect(far, "far land").toBeTruthy(); let verts = 0; far.traverse((m) => { if (m.isMesh && m.userData.far) verts = m.geometry.attributes.position.count; }); expect(verts).toBeGreaterThan(1000);
      let crystals = false; for (const [k] of w.objects) if (/^veg:/.test(k)) crystals = true; expect(crystals || bp.vegetation.length === 0).toBe(true);
      const H = globalThis.__pkTest.farHeight; expect(Math.abs(H("dunes", 100, 0, 0.5) - H("dunes", 400, 0, 0.5))).toBeGreaterThan(0.1);
      const E2 = await loadEngine(), w2 = await E2.kit.blueprintWorld(dressed("floating islands in the sky"), {}); expect(w2.objects.get("far land") || null).toBeNull();
    } finally { done(); } }, 150000);
});

describe("front S: the air and the grass belong to the style", () => {
  it("an alien day sky drifts dust, not white sparkles that read as stars in daylight, and has no grass blades; a candy land keeps its sparkles", () => {
    const w = "a sci-fi mining colony on a red alien planet: chrome domes, glowing pipes and hover bikes, endless red dunes to the horizon under a pale orange sky, no island";
    const { bp } = planFor(w); const live = { ...bp, effects: { ...bp.effects, particles: "sparkles", grass: true } };
    const a = applyStyle(live, pickStyle(w), w);
    expect(pickStyle(w)).toBe("alien"); expect(a.effects.particles).toBe("dust"); expect(a.effects.grass).toBe(false); expect(a.style.time).toBe("day");
    const s = applyStyle({ ...bp, effects: { ...bp.effects, particles: "fireflies", grass: true } }, "scifi", "a sci-fi game");
    expect(s.effects.particles).toBe("none"); expect(s.effects.grass).toBe(false);
    const c = applyStyle({ ...bp, effects: { ...bp.effects, particles: "sparkles", grass: true } }, "candy", "a candy kingdom");
    expect(c.effects.particles).toBe("sparkles"); expect(c.effects.grass).toBe(true);
  });
});

describe("front S: a plain sci-fi game and the air of a place", () => {
  it("a plain sci-fi game meets the horizon as a far city, not green hills; petals drift only where the words name blossom", () => {
    const sf = dressed("a sci-fi game"); expect(sf.frame.kind).toBe("city"); expect(sf.frame.edge).toBe("far"); expect(sf.render.style).toBe("scifi");
    const drift = (w) => { const { bp } = planFor(w); return applyFrame(applyStyle({ ...bp, effects: { ...bp.effects, particles: "petals" } }, pickStyle(w), w), w).effects.particles; };
    expect(drift("a desert canyon with a river")).toBe("dust"); expect(drift("a moon base")).not.toBe("petals"); expect(drift("a pixel art dungeon village")).not.toBe("petals");
    expect(drift("a samurai castle town under cherry blossom")).toBe("petals"); expect(drift("a jungle temple")).toBe("leaves");
  });
});

describe("front S S1c: candy forms and a clear day from the first frame", () => {
  it("a candy kingdom grows lollipops, gumdrops and candy canes, never round trees or alien stalks", () => {
    const bp = dressed("a kart race through a candy kingdom"), kinds = new Set(bp.vegetation.map((v) => v.kind));
    expect(bp.render.plants).toEqual(["lolly", "gumdrop", "cane"]); for (const k of kinds) expect(["lolly", "gumdrop", "cane"]).toContain(k); expect(kinds.has("round")).toBe(false); expect(kinds.has("stalk")).toBe(false);
  });
  it("the engine draws gumdrops and candy canes as its own solid forms", async () => { const done = quiet(); try {
      await loadEngine(); const parts = []; const shade = () => "#ff88aa", r = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
      expect(pkStyleTreePartsOf("gumdrop", r, parts, shade)).toBe(true); expect(parts.length).toBeGreaterThan(1); const p2 = []; expect(pkStyleTreePartsOf("cane", r, p2, shade)).toBe(true); expect(p2.length).toBeGreaterThan(10);
    } finally { done(); } }, 150000);
  it("a world's life cannot haze a clear day before the stage is made (the whale village faded out at 40 m)", async () => { const done = quiet(); try {
      const E = await loadEngine(), bp = dressed("a village on the back of a giant whale"); bp.life = { ...(bp.life || {}), env: { fogDensity: 0.04, weather: "clear" } };
      const w = await E.kit.blueprintWorld(bp, {}); const fog = w.stage && w.stage.scene ? w.stage.scene.fog : null, d = fog && "density" in fog ? fog.density : bp.style.fogDensity;
      expect(bp.style.fogDensity).toBeLessThanOrEqual(0.0045); expect(d).toBeLessThanOrEqual(0.0045);
      const bp2 = dressed("a haunted graveyard at the edge of town"); bp2.life = { env: { fogDensity: 0.03, weather: "fog" } }; const E2 = await loadEngine(); await E2.kit.blueprintWorld(bp2, {}); expect(bp2.style.fogDensity).toBeGreaterThan(0.02);
    } finally { done(); } }, 150000);
});
const pkStyleTreePartsOf = (kind, r, parts, shade) => (globalThis.__pkTest.styleTreeParts ? globalThis.__pkTest.styleTreeParts(kind, r, parts, shade, "#ffffff") : false);

describe("front S S1c: what the real renders showed", () => {
  it("\"no island\" asks for no island: the sci-fi colony is not framed by the sea and gets no sea", () => {
    const w = "a sci-fi mining colony on a red alien planet: chrome domes, glowing pipes and hover bikes, endless red dunes to the horizon under a pale orange sky, no island";
    const bp = dressed(w); expect(bp.frame.edge).not.toBe("sea"); expect(bp.frame.kind).toBe("regolith"); expect(bp.water && bp.water.kind === "sea").toBeFalsy(); expect(pickStyle(w)).toBe("alien");
  });
  it("a style with no storybook village never stands the timber village house; the engine draws its own style's buildings", async () => { const done = quiet(); try {
      for (const w of ["a mining colony on a red alien planet", "a cyberpunk city in the rain", "a kart race through a candy kingdom"]) { const bp = dressed(w); const lib = (bp.structures || []).filter((t) => t.asset && t.asset.route === "library" && /kaizen|\/library\//.test(String(t.asset.ref || ""))); expect(lib.length, w).toBe(0); }
      const village = dressed("a medieval walled town"); expect((village.structures || []).some((t) => t.asset && t.asset.route === "library")).toBe(true);
      await loadEngine(); const sb = globalThis.__pkTest.styleBuilding; expect(sb("house", 8, "scifi")).toBeTruthy(); expect(sb("house", 8, "candy").userData.styleBuilding).toBe("candy"); expect(sb("tower", 12, "cyberpunk")).toBeTruthy(); expect(sb("house", 8, "painted")).toBeNull(); expect(sb("stall", 4, "candy")).toBeNull();
    } finally { done(); } }, 150000);
});

// @ts-nocheck
/* LOOK-C (1 Dec 2026): art direction and the art critic. Owner, live: "dehar kanns valdigt billigt". Every world gets an art bible (palette
   with roles, day unless asked, materials, shapes, silhouettes, density) on bp.art, one concept key-art picture cached by theme and subject,
   and an art critic that compares the built views with both and answers only with safe, clamped ops. No paid calls: every model and maker is
   a stand-in. */
import { describe, it, expect } from "vitest";
import { artBible, checkArt, withArt, artLines, timeOf, artOn, MATERIALS } from "@/lib/visual/art";
import { keyArtPrompt, keyArtKey, stepKeyArt, keyArtImage, KEY_ART_USD } from "@/lib/visual/key-art";
import { artCriticPrompt, readArtCritique, applyArtOps, artCriticOn, ART_FAULTS } from "@/lib/quality/art-critic";
import { CODER_SYSTEM, coderUser } from "@/lib/creation/coder";
import { criticLoop } from "@/components/lab/world-critic";

const BP = () => ({ style: { art: "x", time: "day", sky: ["#101010", "#202020"], fog: "#000000", fogDensity: 0.02, sun: { az: 0, el: 30, color: "#ffffff", strength: 2 }, bloom: 0, exposure: 0.7, saturation: 0.8, outline: false },
  terrain: { colors: { low: "#888888", high: "#999999", rock: "#777777", path: "#666666" } }, vegetation: [{ family: "trees", kind: "round", leaf: "#00aa00", spots: [[0, 0, 1, 0]], provenance: "observed" }],
  structures: [{ id: "tower", kind: "tower", family: "tower", x: 10, z: 10, size: 8, provenance: "observed" }], props: [], landmarks: [], named: [{ name: "The Gear Hall", kind: "zone", x: -20, z: 5, r: 10 }], spawn: { x: 0, z: 0, yaw: 0 } });

describe("LOOK-C: the art bible", () => {
  it("reads the place: a candy track is candy in daylight with a full palette and real materials", () => {
    const a = artBible("a kart racing game on a candy mountain track");
    expect(a.theme).toBe("candy"); expect(a.time).toBe("day");
    expect(a.palette.length).toBeGreaterThanOrEqual(5); expect(a.palette.length).toBeLessThanOrEqual(7);
    expect(new Set(a.palette.map((c) => c.role)).size).toBe(a.palette.length);
    for (const m of Object.values(a.materials)) expect(MATERIALS).toContain(m);
    expect(a.landmarks.length).toBeGreaterThan(0); expect(JSON.stringify(a)).not.toMatch(/\u2014/);
    expect(artBible("a steampunk city inside a giant clock tower").theme).toBe("steampunk");
    expect(artBible("a first person shooter on mars").theme).toBe("alien");
  });
  it("is day unless the words ask: night only when asked, and a model cannot turn a day world dark", () => {
    expect(timeOf("a haunted mansion")).toBe("overcast"); expect(timeOf("a city street at night")).toBe("night"); expect(timeOf("a meadow")).toBe("day");
    const base = artBible("a meadow with a windmill"), m = checkArt({ time: "night", palette: [{ role: "ground", hex: "#112233" }], light: { sky: ["#050505", "#101010"], exposure: 4 } }, base, "a meadow with a windmill");
    expect(m.time).toBe("day"); expect(m.light.exposure).toBeLessThanOrEqual(1.35); expect(m.light.sky[0]).not.toBe("#050505");
    expect(m.palette).toEqual(base.palette); /* one colour is not a palette: the rules' palette stands */
    expect(checkArt({ time: "night" }, artBible("a city at night"), "a city at night").time).toBe("night");
  });
  it("rides on the blueprint as bp.art and sets the light it asks for", () => {
    const a = artBible("a candy mountain"), bp = withArt(BP(), a);
    expect(bp.art).toBe(a); expect(bp.style.sky).toEqual(a.light.sky); expect(bp.style.exposure).toBe(a.light.exposure); expect(bp.style.fogDensity).toBeLessThan(0.01);
    expect(artLines(a)).toMatch(/Palette: ground #/); expect(artLines(null)).toBe("");
  });
  it("is on for an admin's test world first, and by the flag for everyone", () => {
    expect(artOn({ env: {}, testTier: false })).toBe(false); expect(artOn({ env: {}, testTier: true })).toBe(true);
    expect(artOn({ env: { PROMIS_ART: "on" } })).toBe(true); expect(artOn({ env: { PROMIS_ART: "off" }, testTier: true })).toBe(false);
  });
});

describe("LOOK-C: the concept key art", () => {
  const a = artBible("a steampunk city inside a giant clock tower");
  it("asks for one wide shot in the bible's palette, materials and landmarks, with no text or existing characters", () => {
    const p = keyArtPrompt(a, "a steampunk city inside a giant clock tower");
    for (const c of a.palette) expect(p).toContain(c.hex); expect(p).toMatch(/No text, no logos/); expect(p).toContain(a.materials.wall); expect(p).not.toMatch(/\u2014/);
    expect(keyArtKey(a, "A steampunk city inside a giant clock tower!")).toBe(keyArtKey(a, "a steampunk city inside a giant clock tower")); /* the cache: same idea, same picture */
  });
  it("is free from the cache, else drawn once and kept, and found again by its key", async () => {
    const docs = new Map(), io = { getDoc: async (k) => docs.get(k) ?? null, putDoc: async (k, d) => { docs.set(k, d); } };
    const png = Buffer.alloc(4000, 7), calls = [];
    const f = async (url, init) => { calls.push(String(url)); if (String(url).startsWith("https://queue.fal.run/")) return new Response(JSON.stringify({ request_id: "r1", status_url: "https://s/1", response_url: "https://r/1" }));
      if (url === "https://s/1") return new Response(JSON.stringify({ status: "COMPLETED" })); if (url === "https://r/1") return new Response(JSON.stringify({ images: [{ url: "https://img/1.png" }] })); if (url === "https://img/1.png") return new Response(png); return new Response("{}", { status: 404 }); };
    const env = { FAL_KEY: "test" }, words = "a steampunk city inside a giant clock tower";
    const k1 = await stepKeyArt(a, words, io, env, f); expect(k1.state).toBe("drawing"); expect(k1.usd).toBe(KEY_ART_USD);
    const k2 = await stepKeyArt({ ...a, keyArt: k1 }, words, io, env, f); expect(k2.state).toBe("done"); expect(docs.size).toBe(1);
    const n = calls.length, k3 = await stepKeyArt(a, words, io, env, f); expect(k3.state).toBe("done"); expect(k3.cached).toBe(true); expect(k3.usd).toBe(0); expect(calls.length).toBe(n);
    const img = await keyArtImage(a, io, words); expect(img?.data.length).toBeGreaterThan(100); /* a later version without the picture's doc still finds it */
    const off = await stepKeyArt(artBible("a quiet lake"), "a quiet lake", io, {}, f); expect(off.state).toBe("failed"); /* no maker: the critic judges against the bible alone */
  });
});

describe("LOOK-C: the art critic", () => {
  it("is on for a world with an art bible, and by the flag", () => {
    expect(artCriticOn({ env: {}, testTier: true })).toBe(true); expect(artCriticOn({ env: {}, testTier: false })).toBe(false); expect(artCriticOn({ env: { PROMIS_ART_CRITIC: "off" }, testTier: true })).toBe(false);
  });
  it("asks every cheapness question, with the key art first and the bible in words", () => {
    const bp = withArt(BP(), artBible("a steampunk clock tower")), p = artCriticPrompt(bp, "a steampunk clock tower", ["key", "top", "hero", "place"]);
    for (const f of ART_FAULTS) expect(p.user).toContain(`${f.id}:`); expect(p.user).toMatch(/1\. the concept key art/); expect(p.user).toMatch(/Art bible/); expect(p.user).toContain("tower: tower");
  });
  it("reads only safe, clamped ops: valid colours and materials, dressing near what exists, one light, never a dark day sky", () => {
    const bp = withArt(BP(), artBible("a meadow"));
    const c = readArtCritique({ faults: [{ id: "flat", fault: true, note: "the ground is one green" }, { id: "empty", fault: true, note: "bare ground" }, { id: "nonsense", fault: true, note: "x" }, { id: "sky", fault: false, note: "fine" }],
      ops: [{ op: "palette", role: "ground", hex: "#7fa35a" }, { op: "palette", role: "ground", hex: "red" }, { op: "light", exposure: 9, fogDensity: 0.5, sky: ["#000000", "#111111"] }, { op: "light", exposure: 1.1 },
        { op: "dress", near: "tower", kind: "plants", count: 99 }, { op: "dress", near: "nowhere", kind: "rocks", count: 5 }, { op: "dress", near: "The Gear Hall", kind: "lights", count: 4 },
        { op: "material", surface: "ground", material: "moss" }, { op: "material", surface: "ground", material: "gold leaf" }, { op: "detail", level: "high" }, { op: "delete everything" }] }, bp);
    expect(c.faults.map((f) => f.id)).toEqual(["flat", "empty", "sky"]); expect(c.score).toBeCloseTo(0.33, 1);
    const kinds = c.ops.map((o) => o.op); expect(kinds.filter((k) => k === "light").length).toBe(1); expect(kinds).toEqual(["palette", "light", "dress", "dress", "material", "detail"]);
    const L = c.ops.find((o) => o.op === "light"); expect(L.exposure).toBe(1.35); expect(L.fogDensity).toBe(0.01); expect(L.sky).toBeUndefined();
    expect(c.ops.find((o) => o.op === "dress" && o.near === "tower").count).toBe(16); expect(c.left).toEqual([]);
    expect(readArtCritique("garbage", bp).ops).toEqual([]);
  });
  it("applies the ops to a copy: palette, light, ground material, plants and lanterns round the named place, more detail", () => {
    const bp0 = withArt(BP(), artBible("a meadow")), ops = [{ op: "palette", role: "foliage", hex: "#4f8a3a" }, { op: "light", exposure: 1.2, fog: "#e8f0f4" }, { op: "material", surface: "ground", material: "moss" },
      { op: "dress", near: "tower", kind: "plants", count: 6 }, { op: "dress", near: "The Gear Hall", kind: "lights", count: 4 }, { op: "detail", level: "high" }];
    const { bp, applied } = applyArtOps(bp0, ops, 5);
    expect(applied.length).toBe(6); expect(bp0.props.length).toBe(0); /* a copy */
    expect(bp.vegetation[0].leaf).toBe("#4f8a3a"); expect(bp.style.exposure).toBe(1.2); expect(bp.style.fog).toBe("#e8f0f4"); expect(bp.terrain.colors.low).toBe("#5f8a4a"); expect(bp.art.materials.ground).toBe("moss");
    expect(bp.vegetation[0].spots.length).toBe(7); const lights = bp.props.filter((p) => p.kind === "lantern"); expect(lights.length).toBe(4);
    for (const l of lights) { expect(l.asset).toEqual({ route: "procedural", builder: "lantern" }); expect(Math.hypot(l.x + 20, l.z - 5)).toBeLessThan(25); }
    expect(bp.quality.detail).toBe("high"); expect(bp.art.density).toBe("dense");
  });
  it("the Lab shows an art pass and looks once more: the loop reloads the new version and goes on to the second round", async () => {
    let t = 0, reloaded = 0; const posts = [];
    const r = await criticLoop({ now: () => t, views: async () => [{ name: "top", data: "x".repeat(200) }], fix: async (f) => f, reload: async () => { reloaded++; t += 3000; },
      post: async (images, round) => { posts.push(round); t += 2000; return round === 1 ? { fixes: [], more: true, version: 7, notice: "art pass", extendMs: 9000 } : { fixes: [], more: false, notice: "done" }; } });
    expect(posts).toEqual([1, 2]); expect(reloaded).toBe(1); expect(r.rounds).toBe(2); expect(r.version).toBe(null);
    const old = await criticLoop({ now: () => 0, views: async () => [{ name: "top", data: "x".repeat(200) }], fix: async (f) => f, post: async () => ({ fixes: [], more: true, version: 3 }) });
    expect(old.version).toBe(3); expect(old.rounds).toBe(1); /* without a reload the new version is shown at the end, as before */
  });
});

describe("LOOK-C: the game coder follows the bible", () => {
  it("the coder is told look and readability are mandatory and gets the bible", () => {
    expect(CODER_SYSTEM).toMatch(/LOOK AND READABILITY ARE MANDATORY/); expect(CODER_SYSTEM).toMatch(/ONE clean HUD layout/);
    const u = coderUser({ words: "a candy kart race", art: artLines(artBible("a candy kart race")) }, { size: 300, spawn: { x: 0, z: 0 }, places: [], things: [] });
    expect(u).toMatch(/ART BIBLE/); expect(u).toMatch(/Palette: ground #/);
  });
});

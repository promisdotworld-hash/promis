// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* LIVE-FIX 4: the stand-in phase of a live kart world (prj_11b861c22ce482cf5a). Before the fix, "Explore now" walked the stand-in hero on foot
   (the play mode, and its kart, came only once the whole world had built) among Japanese stone lanterns and totem poles in a candy world;
   a kart world planned a sword; and with Tripo out of credit the hero's 0.59 USD was still set aside for a model that could not be made. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine } from "./harness/engine-env.mjs";
import { pickModel, themeOf } from "@/lib/visual/library";
import { libraryFor } from "@/lib/visual/blueprint";
import { generationsOf } from "@/lib/visual/world";
import { planAssets } from "@/lib/assets/plan";
import { noCredit, tripoOut } from "@/lib/assets/tripo-credit";
import { kitUses } from "@/lib/kits/uses";

const KART = "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style";
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
async function possessSeen(playMode) { const E = await loadEngine(), { bp } = planFor("a kart race on a candy mountain"); if (playMode) bp.playMode = playMode; else delete bp.playMode;
  let seated = null, n = 0; const P = globalThis.parent, orig = P.postMessage; P.postMessage = (m) => { if (m && m.event === "PLAYER_POSSESSION_READY") { n++; const pm = globalThis.__promisMode; seated = !!(pm && pm.vehicle); } return orig.call(P, m); };
  globalThis.__promisMode = null; try { await E.kit.blueprintWorld(bp, {}); } finally { P.postMessage = orig; } return { seated, n }; }

describe("LF4: the stand-in phase follows the kit", () => {
  it("in a kart world the player is announced (Explore now, Play) only once seated in the kart", async () => { const done = quiet();
    try { const r = await possessSeen({ move: "drive", hero: "vehicle", camera: "chase", vehicle: { kind: "kart" } }); expect(r.n).toBe(1); expect(r.seated, "the kart exists when the player can enter").toBe(true); } finally { done(); } }, 120000);
  it("a world on foot still announces the player early, while it builds", async () => { const done = quiet();
    try { const r = await possessSeen(null); expect(r.n).toBe(1); expect(r.seated, "announced before the play mode, as before").toBe(false); } finally { done(); } }, 120000);
});

describe("LF4: no Japanese lanterns, totems or shrines unless the words ask", () => {
  it("a candy kart world gets no Kaizen stone lantern, totem or bell, even as a last resort", () => {
    const th = themeOf(KART); for (const k of ["prop:lantern", "prop:totem", "prop:bell", "building:shrine", "building:gate"]) { const m = pickModel(k, "anime", "seed-1", { theme: th }); expect(m?.id ?? "", k).not.toMatch(/kaizen\/(lantern|totem|bell|shrine|gate|dojo)$/); } });
  it("a samurai village still gets them", () => { const m = pickModel("prop:lantern", "anime", "seed-1", { theme: themeOf("a samurai village with a shrine") }); expect(m?.id).toMatch(/kaizen\/lantern$/); });
  it("the village ring of lanterns: the anime look alone is no Japan", () => {
    expect(libraryFor("lantern", ["anime", "lantern", "candy", "toon"]) ?? "").not.toMatch(/kaizen/); expect(libraryFor("lantern", ["anime", "japanese", "lantern"])).toMatch(/kaizen\/lantern/); });
});

describe("LF4: a kit never plans what it never uses", () => {
  const bpOf = (kit) => ({ kit, structures: [], props: [], vegetation: [], families: [], hero: { asset: { route: "generate", prompt: "a racer" }, height: 1.8 },
    play: { collect: { asset: { route: "generate", prompt: "a gumdrop" }, height: 0.6 }, foe: { asset: { route: "generate", prompt: "a sour wasp" }, height: 1.2 }, weapon: { asset: { route: "generate", prompt: "a candy sword" }, height: 1 } } });
  it("a kart world plans no weapon and no foe model; an adventure keeps both", () => {
    const kart = generationsOf(bpOf("kart")).map((g) => g.id), adv = generationsOf(bpOf("adventure")).map((g) => g.id);
    expect(kart).not.toContain("w-play-weapon"); expect(kart).not.toContain("w-play-foe"); expect(kart).toContain("w-play-collect"); expect(kart).toContain("w-hero");
    expect(adv).toContain("w-play-weapon"); expect(adv).toContain("w-play-foe"); });
  it("every kit with its own arms says so", () => { for (const k of ["kart", "obby", "farm", "towers", "horror", "royale", "moba", "anime-arena", "western", "horde"]) expect(kitUses(k, "weapon"), k).toBe(false); for (const k of ["adventure", "dungeon", null]) expect(kitUses(k, "weapon")).toBe(true); });
});

describe("LF4: Tripo out of credit", () => {
  const P = { sheetOnly: true, picture: 0.04, tripo: 0.3, rig: 0.25, sheetPicture: 0.04, trellis: 0.02, fal: true };
  const gens = [{ id: "w-hero", kind3d: "character", hero: true }, { id: "w-play-weapon", kind3d: "prop" }, { id: "w-signature", kind3d: "prop" }, { id: "w-kit-kart-kart", kind3d: "vehicle" }, { id: "w-kit-boost-pad", kind3d: "prop" }, { id: "w-kit-item-box", kind3d: "prop" }, { id: "w-play-collect", kind3d: "prop" }, { id: "w-kit-role-candy-workshop", kind3d: "building" }, { id: "w-kit-role-toffee-mill", kind3d: "building" }, { id: "w-play-foe", kind3d: "creature" }];
  it("the error Tripo gave live is read as no credit", () => { expect(noCredit("Tripo did not take the model (You don't have enough credit to create this task)")).toBe(true); expect(noCredit("Tripo is busy; tried again shortly")).toBe(false); });
  it("with Tripo out, the hero's money goes to the kit's own things, and the hero and foe are played by Promis's own", () => {
    const before = planAssets(gens, P, { targetUsd: 0.75 }), after = planAssets(gens, P, { targetUsd: 0.75, noTripo: true });
    expect(before.make, "before: the hero takes 0.59").toContain("w-hero"); expect(after.make).not.toContain("w-hero"); expect(after.stand).toEqual(expect.arrayContaining(["w-hero", "w-play-foe"]));
    for (const id of ["w-kit-kart-kart", "w-kit-boost-pad", "w-kit-item-box"]) expect(after.make, id).toContain(id); expect(after.lines.some((l) => l.how === "figure" || l.how === "tripo")).toBe(false); expect(after.totalUsd).toBeLessThanOrEqual(0.75); });
  it("PROMIS_TRIPO_CREDIT says so by hand", async () => { expect(await tripoOut({ PROMIS_TRIPO_CREDIT: "out" })).toBe(true); expect(await tripoOut({ PROMIS_TRIPO_CREDIT: "ok" })).toBe(false); });
});

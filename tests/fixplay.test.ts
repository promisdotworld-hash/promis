// @ts-nocheck
import { describe, it, expect } from "vitest"; import fs from "node:fs"; import vm from "node:vm";
import { placeVerdicts } from "@/lib/review";
import { langOf, coderUser } from "@/lib/creation/coder";
import { envision, placesShort, unlistedPlaces, cleanVision } from "@/lib/creation/vision";
import { dryRun } from "@/lib/creation/play-api";
import { clearStart } from "@/lib/creation/space";

const ENGINE = (f) => fs.readFileSync(`engine/src/${f}`, "utf8");

describe("FIX-PLAY: the critic does not ask an interior for a district", () => {
  const words = "neon scam factory in a cyber city, nerds launching memecoins";
  it("an interior built by the space builder gets no 'built up round the start' line", () => {
    const bp = { mode: "interior", stage: { kind: "interior", by: "space" }, frame: { kind: "interior" }, structures: [], spawn: { x: 0, z: 0 } };
    expect(placeVerdicts(words, bp).some((v) => /district/.test(v.claim.text))).toBe(false);
  });
  it("an open city still gets it", () => {
    const bp = { mode: "outdoor", stage: { kind: "open" }, frame: { kind: "city" }, structures: [], spawn: { x: 0, z: 0 } };
    expect(placeVerdicts(words, bp).some((v) => /district/.test(v.claim.text))).toBe(true);
  });
});

describe("FIX-PLAY: the game speaks the player's language", () => {
  it("reads the language of the idea", () => {
    expect(langOf("pepe memecoin spel där du är pepe som lanserar massa memecoins från en fabrik utav cyber scammer nördar")).toBe("Swedish");
    expect(langOf("a cat robbing a bank in a neon city, pvp")).toBe("English");
    expect(langOf("un juego donde eres un gato que roba un banco")).toBe("Spanish");
    expect(langOf("ein Spiel, in dem du eine Katze bist und die Bank ausraubst")).toBe("German");
  });
  it("tells the coder to write every player-facing text in it", () => {
    const u = coderUser({ words: "katter som rånar en bank i en neonstad" }, { size: 60, spawn: { x: 0, z: 0 }, places: [], things: [] });
    expect(u).toMatch(/LANGUAGE: the player wrote in Swedish/);
  });
});

describe("FIX-PLAY: a plan that lists too few places asks once more", () => {
  const one = { title: "Rugpull Works", logline: "l", world: "w", places: [{ name: "Mint-hallen", what: "maskiner" }], hero: { name: "Krok", who: "groda" },
    play: ["Du börjar vid Mint-hallen och drar i spaken.", "Du springer med myntet till Raketdäcket.", "Du tar ut vinsten vid Kassakiosken."], look: "x", sound: "y", first: ["a"], chapters: [{ title: "c", ask: "d" }] };
  it("names the places the steps use that the list lacks", () => {
    const v = cleanVision(one, "model");
    expect(unlistedPlaces(v)).toEqual(expect.arrayContaining(["Raketdäcket", "Kassakiosken"])); expect(placesShort(v)).toBe(true);
  });
  it("retries and keeps the answer with more places", async () => {
    let n = 0, asked = "";
    const call = async (o) => { n++; if (n === 2) asked = o.user; return { input: n === 1 ? one : { ...one, places: [...one.places, { name: "Raketdäcket", what: "ramper" }, { name: "Kassakiosken", what: "uttag" }] } }; };
    const v = await envision("pepe memecoin spel", { sink: [], env: { ANTHROPIC_API_KEY: "x" }, call });
    expect(n).toBe(2); expect(asked).toMatch(/Raketdäcket/); expect(v.places.length).toBe(3);
  });
});

describe("FIX-PLAY: no defeat before the player can act", () => {
  it("the dry run fails code that loses in its first seconds", async () => {
    const r = await dryRun(`G.hud.text("g","Mål"); G.every(() => { if (G.hero.hp < 999) G.lose("Du förlorade"); });`, { seconds: 6 });
    expect(r.faults.some((f) => /lost 0\.\d s after the start/.test(f))).toBe(true);
  });
  it("the dry run passes code that only loses later", async () => {
    const r = await dryRun(`G.hud.text("g","Mål"); G.every(() => { if (G.time > 20) G.lose("Tiden är slut"); });`, { seconds: 25 });
    expect(r.faults.some((f) => /after the start/.test(f))).toBe(false);
  });
  it("the engine grants a start grace and a grace after the hero swaps", () => {
    const src = ENGINE("99999k-play-api.js"), head = src.slice(0, src.indexOf("globalThis.pkPlayGrace = pkPlayGrace;") + "globalThis.pkPlayGrace = pkPlayGrace;".length);
    const ctx = { performance: { now: () => 100000 }, globalThis: {} }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(head, ctx);
    expect(ctx.pkPlayGrace(1)).toBe(true); expect(ctx.pkPlayGrace(6)).toBe(false);
    ctx.__pkHeroSwapAt = 99000; expect(ctx.pkPlayGrace(60)).toBe(true); ctx.__pkHeroSwapAt = 90000; expect(ctx.pkPlayGrace(60)).toBe(false);
    expect(src).toMatch(/hurt\(n, from\) \{ if \(over \|\| H\.iframes > 0 \|\| pkPlayGrace\(clock\)\) return;/);
    expect(src).toMatch(/lose\(msg\) \{ if \(over\) return; if \(pkPlayGrace\(clock\)\)/);
    expect(src).toMatch(/__pkLabView && globalThis\.__pkLabView !== "play"\) return;/);
    expect(ENGINE("99999-blueprint-world.js")).toMatch(/__pkHeroSwapAt = performance\.now\(\)/);
  });
});

describe("FIX-PLAY: the start stays clear", () => {
  it("moves a big prop off the spawn and out of the camera strip", () => {
    const bp = { spawn: { x: 0, z: 0, yaw: 0 }, props: [{ id: "dome", x: 0.4, z: 0.3, s: 1 }, { id: "behind", x: 0.2, z: -3, s: 1 }, { id: "far", x: 10, z: 10, s: 1 }] };
    const out = clearStart(bp).props;
    expect(Math.hypot(out[0].x, out[0].z)).toBeGreaterThanOrEqual(2.9);
    const b = out[1]; expect(Math.abs(b.x)).toBeGreaterThanOrEqual(2); expect(out[2]).toMatchObject({ x: 10, z: 10 });
  });
  it("the play API keeps big spawned things off the start too", () => {
    const src = ENGINE("99999k-play-api.js");
    expect(src).toMatch(/box\(p = \{\}\) \{ p = clearStart\(p,/); expect(src).toMatch(/async model\(ref, p = \{\}\) \{ p = clearStart\(p,/);
  });
});

describe("FIX-PLAY: the hero reads and the Lab opens in play", () => {
  it("a dark inside world gets the strongest readability pass", () => {
    const src = ENGINE("99997a9-hero-read.js"); const ctx = { globalThis: {} }; ctx.globalThis = ctx; vm.createContext(ctx);
    vm.runInContext(src.slice(0, src.indexOf("function pkHeroAccent")), ctx);
    expect(ctx.pkHeroDark({ mode: "interior", style: { time: "night" } })).toBeGreaterThan(0.85);
    expect(ctx.pkHeroDark({ mode: "outdoor", style: { time: "day" } })).toBeLessThan(0.5);
    expect(ENGINE("99999-blueprint-world.js")).toMatch(/pkHeroRead\(\{ scene, camera, ctl, bp, getHero: \(\) => ctl\.character \}\)/);
    expect(ENGINE("9-kit.js")).toMatch(/dist \* \(api\.camScale \|\| 1\)/);
  });
  it("the Lab re-enters play after every build unless the creator chose a camera", () => {
    const src = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(src).toMatch(/if \(!userCam\.current \|\| camRef\.current === "play"\) \{[^}]*dispatchEvent\(new CustomEvent\("promis:play"\)\)/);
    expect(src).not.toMatch(/else if \(camRef\.current === "play"\) post\(\{ type: "promis-camera", mode: "ground" \}\)/);
  });
});

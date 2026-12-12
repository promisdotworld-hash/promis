import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { LIBRARY, matchAsset, lookFor, pickSky, pickTexture, worldChoice, libraryHints, styleTags } from "@/lib/assets/library";
import { libraryFor } from "@/lib/game-models";
import { applyStyle } from "@/lib/visual/style";

/* ASSET-LIB (docs/loop/ASSETLIB.md): the CC0 library, its matcher and the engine looks */
const root = path.resolve(__dirname, "..");
const SOURCES = ["Poly Haven", "ambientCG", "Quaternius", "Kenney"];

describe("ASSET-LIB catalogue", () => {
  it("loads, with models, textures and skies of many styles", () => {
    const n = (k: string) => LIBRARY.filter((x) => x.kind === k).length;
    expect(n("model")).toBeGreaterThanOrEqual(150); expect(n("texture")).toBeGreaterThanOrEqual(40); expect(n("sky")).toBeGreaterThanOrEqual(8);
    for (const s of ["realistic", "stylized", "toon", "lowpoly", "anime-friendly", "cyberpunk", "fantasy", "cartoon", "meme-friendly"]) expect(LIBRARY.some((x) => x.styles.includes(s)), s).toBe(true);
    expect(new Set(LIBRARY.map((x) => x.kind + ":" + x.id)).size).toBe(LIBRARY.length);
  });
  it("is CC0 only, from the official sources, and every file is packed and served", () => {
    for (const x of LIBRARY) {
      expect(x.license, x.id).toBe("CC0-1.0"); expect(SOURCES, x.id).toContain(x.source);
      const files = x.kind === "texture" ? Object.values(x.maps ?? {}) : [x.url!];
      expect(files.length, x.id).toBeGreaterThan(0);
      for (const f of files) { expect(f, x.id).toMatch(/^\/assetlib\/[mts]\/[a-z0-9-_]+\.(glb|webp)$/); expect(fs.existsSync(path.join(root, "public", f)), f).toBe(true); }
    }
  });
  it("models are meshopt packed, marked as library, and within budget", () => {
    for (const x of LIBRARY.filter((q) => q.kind === "model")) {
      const b = fs.readFileSync(path.join(root, "public", x.url!)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
      expect(b.readUInt32LE(0), x.id).toBe(0x46546c67); expect(j.extensionsUsed, x.id).toContain("EXT_meshopt_compression"); expect(j.extras?.promisLib, x.id).toBe(x.id);
      expect(x.bytes, x.id).toBeLessThan(2_500_000);
    }
  });
  it("never ships raw downloads or a game page", () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of walk(path.join(root, "public/assetlib"))) expect(f).toMatch(/\.(glb|webp)$/);
  });
});

describe("ASSET-LIB matcher", () => {
  it("a massive neon sign is the cyberpunk sign", () => {
    const m = matchAsset("massive neon sign"); expect(m?.item.id).toBe("neon-sign"); expect(m?.item.styles).toContain("cyberpunk");
    expect(matchAsset("massive neon sign", { style: "cyberpunk", kind: "prop" })?.item.id).toBe("neon-sign");
  });
  it("a cat thief is a cat character that moves", () => {
    const m = matchAsset("cat thief", { kind: "character" }); expect(m?.item.id).toBe("cat-lowpoly"); expect(m?.item.rig).toBe(true); expect(m?.item.animations?.length).toBeGreaterThan(0);
    expect(matchAsset("cat", { style: "toon", words: "a cute cartoon cat cafe" })?.item.subject).toMatch(/\bcat\b/);
  });
  it("is strict: a thing it does not have is made, not swapped for a near one", () => {
    expect(matchAsset("dragon knight")).toBeNull();
    expect(matchAsset("a cyberpunk detective with a robotic arm and a trench coat")).toBeNull();
    expect(matchAsset("cat", { kind: "vehicle" })).toBeNull();
    expect(matchAsset("wooden barrel", { style: "realistic" })?.item.id).toBe("barrel-real");
    expect(matchAsset("wooden barrel", { style: "realistic" })?.item.styles).toContain("realistic");
  });
  it("the hero is never taken from the library, and a moving figure needs bones", () => {
    const style = { id: "x", name: "Toon", world: "a cute cartoon town", palette: "", materials: "", shapes: "", light: "" };
    expect(libraryFor(style, { id: "h", kind: "character", subject: "cat thief", rig: "biped", hero: true })).toBeNull();
    expect(libraryFor(style, { id: "c", kind: "creature", subject: "cat thief", rig: "crawler" })?.id).toBe("cat-lowpoly");
    expect(libraryFor(style, { id: "c", kind: "prop", subject: "traffic cone", rig: "none" })?.id).toBe("cone");
    expect(libraryFor(style, { id: "c", kind: "prop", subject: "traffic cone", rig: "none" }, { PROMIS_ASSET_LIB: "0" })).toBeNull();
  });
  it("styles and looks: anime is toon, meme is flat bold, cyberpunk is neon, realistic is gritty", () => {
    expect(lookFor("anime")).toBe("toon"); expect(lookFor(null, "a manga school story")).toBe("toon"); expect(lookFor("toon")).toBe("toon");
    expect(lookFor("painted", "skibidi meme game")).toBe("meme"); expect(lookFor("cyberpunk")).toBe("neon"); expect(lookFor(null, "altered carbon city")).toBe("neon");
    expect(lookFor("realistic")).toBe("gritty"); expect(lookFor("lowpoly")).toBe("flat"); expect(lookFor("painted")).toBe("keep");
    expect(styleTags("anime")).toContain("anime-friendly");
  });
  it("skies and ground follow the art bible; only a realistic world wears them", () => {
    expect(pickSky({ time: "night", style: "realistic" })?.subject).toMatch(/night/);
    expect(pickSky({ time: "dusk" })?.subject).toMatch(/sunset|dusk/);
    expect(pickTexture("cobble", { use: "ground" })?.subject).toMatch(/cobblestone/);
    expect(pickTexture("snow", { use: "ground" })?.subject).toMatch(/snow/);
    const real = worldChoice({ style: "realistic", art: { time: "night", materials: { ground: "cobble" } } });
    expect(real.look).toBe("gritty"); expect(real.sky).toMatch(/^\/assetlib\/s\/night/); expect(real.ground?.c).toMatch(/^\/assetlib\/t\/cobble[a-z-]*_c\.webp$/);
    expect(worldChoice({ style: "anime", art: { time: "day", materials: { ground: "grass" } } })).toEqual({ look: "toon" });
  });
  it("the coder is told which library models fit the idea", () => {
    const h = libraryHints("a cat robbery in a neon city", { style: "cyberpunk" });
    expect(h.join(" ")).toMatch(/cc0:neon-sign/);
    expect(libraryHints("cat thief heist", {}).join(" ")).toMatch(/cc0:cat-lowpoly/);
  });
});

/* the engine part, run as the bundle runs it: a plain script with THREE in scope */
function engineLib() {
  const src = fs.readFileSync(path.join(root, "engine/src/9-asset-lib.js"), "utf8");
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function("THREE", `${src}; return { pkLibLook, pkLibRef, pkLibLookFor, pkLibWorld, pkLibLookNow };`)(THREE) as {
    pkLibLook: (o: THREE.Object3D, l: string) => THREE.Object3D; pkLibRef: (x: string) => string; pkLibLookFor: (g: unknown, u: string) => string | null;
    pkLibWorld: (w: unknown, bp: unknown) => unknown; pkLibLookNow: () => { look: string; made: boolean } };
}
const thing = (hex: string) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial({ color: hex }))); return g; };

describe("ASSET-LIB engine looks", () => {
  const E = engineLib();
  it("cc0 refs point at the library files", () => {
    expect(E.pkLibRef("cc0:cat-lowpoly")).toBe("https://promis.world/assetlib/m/cat-lowpoly.glb"); expect(E.pkLibRef("assets/3d/x.glb")).toBe("assets/3d/x.glb"); expect(E.pkLibRef("cc0:../x")).toBe("cc0:../x");
  });
  it("anime and manga: toon ramp and an inked outline", () => {
    const g = E.pkLibLook(thing("#ff8844"), "toon"), meshes: THREE.Mesh[] = []; g.traverse((q) => { if ((q as THREE.Mesh).isMesh) meshes.push(q as THREE.Mesh); });
    const body = meshes.find((m) => !m.userData.pkInk)!, ink = meshes.find((m) => m.userData.pkInk)!;
    expect((body.material as THREE.Material).type).toBe("MeshToonMaterial"); expect((body.material as THREE.MeshToonMaterial).gradientMap).toBeTruthy();
    expect(ink).toBeTruthy(); expect((ink.material as THREE.Material).side).toBe(THREE.BackSide);
  });
  it("meme is bold and outlined, neon glows, gritty is rough, flat is faceted", () => {
    const mat = (l: string, hex = "#ff3399") => { const g = E.pkLibLook(thing(hex), l); return (g.children[0] as THREE.Mesh).material as THREE.Material & Record<string, unknown>; };
    expect(mat("meme").type).toBe("MeshToonMaterial");
    const n = mat("neon") as unknown as THREE.MeshStandardMaterial; expect(n.emissiveIntensity).toBeGreaterThan(1); expect(n.emissive.getHex()).not.toBe(0);
    const dark = mat("neon", "#333333") as unknown as THREE.MeshStandardMaterial; expect(dark.metalness).toBeGreaterThan(0.5); expect(dark.emissiveIntensity).toBe(0);
    expect((mat("gritty") as unknown as THREE.MeshStandardMaterial).roughness).toBeGreaterThanOrEqual(0.75);
    expect((mat("flat") as unknown as THREE.MeshLambertMaterial).flatShading).toBe(true);
  });
  it("library models wear the world's look; made models only when the blueprint asks", () => {
    E.pkLibWorld(null, { assetLib: { look: "toon" } });
    expect(E.pkLibLookFor({ userData: { promisLib: "cat-lowpoly" } }, "x")).toBe("toon");
    expect(E.pkLibLookFor({ userData: {} }, "https://promis.world/assetlib/m/cone.glb")).toBe("toon");
    expect(E.pkLibLookFor({ userData: {} }, "assets/3d/hero.glb")).toBeNull();
    E.pkLibWorld(null, { assetLib: { look: "neon", made: true } }); expect(E.pkLibLookFor({ userData: {} }, "assets/3d/hero.glb")).toBe("neon");
    E.pkLibWorld(null, {}); expect(E.pkLibLookNow().look).toBe("keep");
  });
  it("the blueprint carries the choice: an anime world is toon, a realistic night world gets a night sky", () => {
    /* a minimal blueprint: applyStyle only needs the fields it restyles */
    const bp = { style: { time: "day", fogDensity: 0.002, sky: ["#000", "#fff"] }, palette: {}, terrain: { colors: { low: "#000", high: "#111", rock: "#222", path: "#333" } }, vegetation: [], effects: {} } as unknown as Parameters<typeof applyStyle>[0];
    expect((applyStyle(bp, "anime", "a manga school") as unknown as { assetLib: { look: string } }).assetLib.look).toBe("toon");
    const real = applyStyle(bp, "realistic", "a rainy night in the city") as unknown as { assetLib: { look: string; sky?: string } };
    expect(real.assetLib.look).toBe("gritty"); expect(real.assetLib.sky).toMatch(/night/);
  });
});

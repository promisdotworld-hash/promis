// @ts-nocheck
/* LOOK-B (1 Dec 2026): the owner said the worlds felt cheap: flat single colours on plain boxes and cylinders. Every engine-built surface now
   gets a crafted material kind drawn by the shader in world space, every engine box a bevel, gears and rocks real shapes, the tower its
   pipes, lamps and trims, and the rooms of a level fold their still pieces into a few draws. These checks fail on the engine before. */
import { describe, it, expect } from "vitest";
import { loadEngine, holdReal, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { sceneCost } from "./harness/scene-cost.mjs";
import { planFor } from "./harness/see-world";
import { applyKit } from "../src/lib/kits/index";
import { applyBlocks } from "@/lib/stage/index";
import { specOf } from "@/lib/stage/spec";
const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const FPS = "a first person shooter in an abandoned space station overrun by rogue security robots";
const FIGHT = "a dragon ball style fight where two super warriors fly, charge their energy and fire huge ki blasts at each other above a wasteland of rock spires";
async function world(s) { globalThis.__pkQ = "balanced"; const spec = specOf(s); let bp = applyBlocks(planFor(s, 7).bp, spec, s, 7).bp; bp = applyKit(bp, s) || bp; const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}), R = FakeRenderer.last; holdReal(true); for (let i = 0; i < 30; i++) { advance(16); R.loopFn(now()); }
  const scene = globalThis.window.__bp && globalThis.window.__bp.stage ? globalThis.window.__bp.stage.scene : w.stage.scene; return { E, w, bp, scene }; }
const quiet = async (f) => { const w0 = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w0; } };

describe("LOOK-B: crafted surfaces and shapes", () => {
  it("a crafted material puts its kind's pattern, bump and roughness into the shader, for standard and cel materials alike", async () => {
    const E0 = await loadEngine(), T = E0.THREE; expect(typeof globalThis.pkCraftMat).toBe("function");
    for (const [src, lib] of [[new T.MeshStandardMaterial({ color: "#b8923c" }), "standard"], [new T.MeshToonMaterial({ color: "#b8923c" }), "toon"]]) {
      const m = globalThis.pkCraftMat(src, "brass"); expect(m).not.toBe(src); const sh = { uniforms: {}, defines: {}, vertexShader: T.ShaderLib[lib].vertexShader, fragmentShader: T.ShaderLib[lib].fragmentShader }; m.onBeforeCompile(sh);
      expect(sh.defines.CR_KIND).toBe(1); expect(sh.fragmentShader).toContain("crPattern(cuv"); expect(sh.vertexShader).toContain("vCrW =");
      if (lib === "toon") { expect(sh.fragmentShader.indexOf("lights_toon_pars_fragment")).toBeLessThan(sh.fragmentShader.indexOf("vec3 crBumpN")); expect(sh.fragmentShader).not.toContain("normal = crBumpN"); }
      else { expect(sh.fragmentShader).toContain("normal = crBumpN"); expect(sh.fragmentShader).toContain("roughnessFactor = clamp"); } }
    const glow = new T.MeshStandardMaterial({ color: "#88ccff", emissive: "#2288ff" }), sc = new T.Scene(), g = new T.Group(); g.name = "pk-arena-set"; g.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), glow)); sc.add(g); globalThis.pkCraftWorld(sc, {}); expect(g.children[0].material).toBe(glow); /* a glowing thing keeps its glow */
  }, 120000);

  it("an engine box has its edges cut (44 triangles, uvs kept); a gear is one geometry with teeth; a rock is not a dodecahedron", async () => {
    const E0 = await loadEngine(), T = E0.THREE; expect(globalThis.pkBevelTris(1, 0.5, 0.5, 0.05).length / 3).toBe(44); const b = globalThis.pkBevelBox(2, 1, 1); expect(b.attributes.uv.count).toBe(b.attributes.position.count);
    expect(globalThis.pkBevelOf(0.1, 1, 1)).toBe(0); /* a thin rail is not cut */ const gear = globalThis.pkGearGeo(3, 0.6); gear.computeBoundingBox(); expect(gear.boundingBox.max.x).toBeGreaterThan(3.2); expect(globalThis.pkRockGeo(1, 3).attributes.position.count).toBeGreaterThan(200);
  }, 120000);

  it("the clock tower: gears are one mesh each (no tooth boxes), trims, pipes and lamps stand in it, and its surfaces are crafted brass", async () => quiet(async () => {
    const { scene } = await world(TOWER); const tower = scene.getObjectByName("hollow-tower"); expect(tower).toBeTruthy(); let teeth = 0; tower.traverse((q) => { const p = q.geometry && q.geometry.parameters; if (q.isMesh && q.geometry.type === "BoxGeometry" && p && p.width === 0.7 && p.height === 0.5 && p.depth === 0.6) teeth++; });
    expect(teeth).toBe(0); for (const n of ["tower-trim", "tower-pipes", "tower-lamps"]) expect(tower.getObjectByName(n), n).toBeTruthy();
    expect(globalThis.__pkCraft.kinds.brass).toBeGreaterThan(10); expect(tower.getObjectByName("tower-wall").material.userData.pkCraft).toBeTruthy();
    expect(sceneCost(scene).draws).toBeLessThan(340); /* it was 468 with every tooth its own draw */ }), 120000);

  it("a shooter level: its rooms fold their still pieces (it drew 1,991 times) and its cover is sci-fi panelling", async () => quiet(async () => {
    const { scene } = await world(FPS); const c = sceneCost(scene); expect(c.draws).toBeLessThan(1000); expect(globalThis.__pkCraft.kinds.panel || 0).toBeGreaterThan(10); expect(globalThis.__pkCraft.kinds.stone || 0).toBeLessThan(globalThis.__pkCraft.kinds.panel); }), 120000);

  it("the fight arena: rocks are lumpy rock and columns fluted stone, and the art bible and the critic's detail change the materials and the dressing", async () => quiet(async () => {
    const { scene, E } = await world(FIGHT); let dodeca = 0, rock = 0; scene.traverse((q) => { if (q.isMesh && q.geometry.type === "DodecahedronGeometry" && q.userData.craft === "rock") dodeca++; if (q.isMesh && q.material && q.material.userData && q.material.userData.pkCraft === "rock") rock++; }); expect(dodeca).toBe(0); expect(rock).toBeGreaterThan(3);
    const bp = { art: { materials: { wall: "brick", ground: "sand", metal: "copper", path: "cobble", roof: "tile", accent: "neon" }, density: "dense", palette: [{ role: "shadow", hex: "#203040" }] }, quality: { detail: "high" } };
    expect(globalThis.pkcArtKind(bp, "wall")).toBe("brick"); expect(globalThis.pkcArtKind(bp, "metal")).toBe("brass"); expect(globalThis.pkcDensity(bp)).toBeGreaterThan(1.5); expect(globalThis.pkcDetail(bp)).toBeGreaterThan(1);
    const T = E.THREE, sc = new T.Scene(), g = new T.Group(); g.name = "pk-arena-set"; g.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: "#8d877c" }))); sc.add(g); globalThis.pkCraftWorld(sc, bp); expect(g.children[0].material.userData.pkCraft).toBe("brick"); /* a grey stone wall becomes the bible's brick */ }), 120000);
});

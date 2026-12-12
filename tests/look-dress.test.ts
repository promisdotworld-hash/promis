// @ts-nocheck
/* front LOOK: the kits' people, foes and animals were capsules, spheres and boxes until a made model arrived. They are now readable figures
   and creatures (head, torso, arms and legs with gear by role; four legs and a head; a blob with eyes; a bot with a visor; a winged flyer),
   built once per kind, tinted by the kit's own colour and moved toward the world's render style. Every kit's material maker passes its colours
   through pksKitColor, so a candy world is pastel, a gothic one muted and a cyberpunk one neon. Fails on the code before it: there was no
   pksDressGeo, and the kit worlds drew capsules. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { applyKit } from "../src/lib/kits/index";
import { applyStyle } from "../src/lib/visual/style";
import fs from "node:fs";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const KINDS = ["hero", "figure-tank", "figure-mage", "figure-rogue", "figure-healer", "figure-scout", "figure-fighter", "minion", "villager", "skeleton", "brute", "caster", "blob", "bot", "flyer", "quad", "wolf", "deer", "rabbit", "boar"];
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
async function sceneOf(words, style) { return quiet(async () => { let bp = applyKit(planFor(words).bp, words); if (style) bp = applyStyle(bp, style, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); const api = globalThis.window.__bp; return { E, scene: api && api.stage ? api.stage.scene : w.stage.scene, w }; }); }
function census(scene) { let capsules = 0, dressed = 0; scene.traverseVisible((o) => { if (!o.isMesh) return; const t = o.geometry && o.geometry.type; let built = false; for (let q = o; q; q = q.parent) if (q.userData && (q.userData.made || q.userData.mount || q.userData.life)) built = true; /* made models and the world-life mounts are real models, not stand-ins */
    if (t === "CapsuleGeometry" && !built) capsules++; if (o.geometry && o.geometry.userData && o.geometry.userData.dressed) dressed++; }); return { capsules, dressed }; }

describe("front LOOK: readable shapes for the kits' stand-ins", () => {
  it("every kind is one coloured geometry of the asked height, centred like a capsule, cheap enough to instance", async () => {
    const E = await loadEngine(), T = globalThis.__pkTest;
    for (const k of KINDS) { const g = T.dressGeo(k, 1.8); expect(g, k).toBeTruthy(); expect(g.attributes.color, k).toBeTruthy(); g.computeBoundingBox(); const b = g.boundingBox;
      expect(b.max.y - b.min.y).toBeCloseTo(1.8, 1); expect(Math.abs(b.max.y + b.min.y)).toBeLessThan(0.02); expect(tris(g), k).toBeLessThan(1400); }
    const f = T.dressGeo("hero", 1.8, { feet: true }); f.computeBoundingBox(); expect(f.boundingBox.min.y).toBeCloseTo(0, 2);
    expect(T.dressGeo("hero", 1.8)).toBe(T.dressGeo("hero", 1.8)); /* built once per kind and height */
  });

  it("the world's style moves a kit colour: pastel candy, muted gothic, neon cyberpunk; no style leaves it alone", async () => {
    await loadEngine(); const T = globalThis.__pkTest, hsl = (c) => { const o = {}; c.getHSL(o); return o; }, base = "#3a6a9a";
    expect(T.kitColor(base, {})).toBe(base); const candy = hsl(T.kitColor(base, { render: { style: "candy" } })), goth = hsl(T.kitColor(base, { render: { style: "gothic" } })), neon = hsl(T.kitColor(base, { render: { style: "cyberpunk" } })), b0 = hsl(new (globalThis.__pkTHREE || (await loadEngine()).THREE).Color(base));
    expect(candy.l).toBeGreaterThan(b0.l); expect(goth.s).toBeLessThan(b0.s); expect(neon.s).toBeGreaterThan(b0.s);
  });

  for (const [kit, words, style] of [["horde", "survive the zombie night in a neon city", "candy"], ["moba", "a three-lane battle of mages in a jungle temple", "toon"], ["dungeon", "a dwarven dungeon raid with a healer and a tank", "gothic"], ["royale", "a 12-player battle royale on a toy island", "cyberpunk"], ["western", "a frontier town in the wild west with my horse", "lowpoly"], ["towers", "defend the crystal from goblins in a canyon", "gothic"]])
    it(`${kit}: its people, foes and animals are dressed shapes, not capsules (default and ${style})`, async () => { for (const st of [null, style]) { const { scene } = await sceneOf(words, st), c = census(scene); expect(c.capsules, `${kit} ${st}`).toBe(0); expect(c.dressed, `${kit} ${st}`).toBeGreaterThan(0); } }, 60000);

  it("every kit's material maker passes its colours through the style (source check for the twelve kit engines)", () => {
    const files = { horde: "99993a-horde.js", towers: "99990t-towers.js", moba: "99990m-moba.js", dungeon: "99990d-dungeon.js", royale: "99990r-royale.js", western: "99992a-western.js", farm: "99991f-farm.js", obby: "99994a-obby.js", adventure: "99996a-adventure.js", arena: "99995c-arena-world.js", horror: "99990h-horror.js" };
    for (const [k, f] of Object.entries(files)) { const s = fs.readFileSync("engine/src/" + f, "utf8"); expect(/pksKitColor|pksDressify\(body, pksStyleOf\(bp\), \{ tint: true \}\)/.test(s), k).toBe(true); }
  });
});

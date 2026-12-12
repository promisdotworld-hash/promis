// @ts-nocheck
/* LOOK-E 2026-12-01: the land is crafted by what the place is made of (never sand inside a tower), the tower is lit as a place (a shaft of
   light, pools under the lamps, lamps over the floors, a glowing clock), a station's rooms have guide lights, signs and floor codes, nothing
   floats or sinks or stands on a path, a red planet is red, and every stage has a backdrop or is closed. */
import { describe, it, expect, beforeAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { briefByRules } from "@/lib/creation/understand";
import { applyBlocks } from "@/lib/stage";
import { planetColors } from "@/lib/stage/planet";

const W = {
  tower: "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top",
  arena: "a dragon ball style fight where two super warriors fly, charge their energy and fire huge ki blasts at each other above a wasteland of rock spires",
  fps: "a first person shooter in an abandoned space station overrun by rogue security robots",
  planet: "explore a red alien planet with crystal spires, craters and two moons in the sky",
  open: "a cosy fantasy village by a lake with a mill, a market and forest hills around it",
};
const bpOf = (w) => { const { bp } = planFor(w), k = kitLand(applyKit(applyFrame(bp, w), w), w), spec = briefByRules(w).spec; return applyBlocks(k, spec, w, 7).bp; };
let E;
beforeAll(async () => { E = await loadEngine(); }, 120000);

describe("LOOK-E: crafted land", () => {
  it("the land's kind follows the place: brass in a tower (never sand), packed earth in an arena, dunes or regolith on a planet, grass in a village", () => {
    const k = globalThis.pkLandKind;
    expect(typeof k).toBe("function");
    expect(k({ stage: { kind: "tower" }, terrain: { surface: { ground: "sand" } } })).toBe("brass");
    expect(k({ stage: { kind: "tower" }, terrain: { surface: { ground: "planks" } } })).toBe("planks");
    expect(k({ stage: { kind: "arena" }, terrain: { surface: { ground: "sand" } } })).toBe("soil");
    expect(k({ stage: { kind: "planet", ground: "dunes" }, terrain: { surface: { ground: "dust" } } })).toBe("sand");
    expect(k({ terrain: { surface: { ground: "grass" } }, effects: { grass: true } })).toBe("grass");
  });
  it("the tower's floor is crafted brass on the land's own shader, and the tower is lit as a place", async () => {
    const w = await E.kit.blueprintWorld(bpOf(W.tower), {}); await tick(4);
    expect(w.landCraft && w.landCraft.kind).toBe("brass"); expect(w.landCraft.hard).toBe(true);
    expect(String(w.land.material.customProgramCacheKey())).toContain("pkLand:");
    let tower = null, shaft = null, clock = null, dial = null; w.scene.traverse((q) => { if (q.name === "hollow-tower") tower = q; if (q.name === "light-shaft") shaft = q; if (q.name === "glow-clock") clock = q; if (q.name === "clock-dial") dial = q; });
    expect(tower).toBeTruthy(); const L = tower.userData.light; expect(L.lights).toBeGreaterThanOrEqual(4); expect(L.pools).toBeGreaterThan(6);
    expect(shaft).toBeTruthy(); expect(shaft.material.side).toBe(0); /* seen from outside only: a hero in it is not washed out */
    expect(clock).toBeTruthy(); expect(dial.material.toneMapped).toBe(false);
  }, 120000);
});

describe("LOOK-E: rooms that read as places", () => {
  it("a station level has guide lights, signs and floor codes", async () => {
    const w = await E.kit.blueprintWorld(bpOf(W.fps), {}); await tick(4);
    let det = null; w.scene.traverse((q) => { if (q.userData && q.userData.detail) det = q.userData.detail; });
    expect(det).toBeTruthy(); expect(det.strips).toBeGreaterThan(50); expect(det.signs).toBeGreaterThan(3); expect(det.codes).toBeGreaterThan(0);
  }, 120000);
});

describe("LOOK-E: nothing floats, nothing sinks, nothing on a path", () => {
  it("a lifted thing comes down to its ground, a sunk one comes up, a flying one stays", async () => {
    const bp = bpOf(W.open), w = await E.kit.blueprintWorld(bp, {}); await tick(4); const T = globalThis.__pkThree;
    const mk = (kind, x, z, y) => { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()); m.userData.kind = kind; m.userData.noSolid = true; w.scene.add(m); m.position.set(x, y, z); m.updateMatrixWorld(true); return m; };
    const clear = []; for (let i = 0; i < 400 && clear.length < 3; i++) { const a = i * 0.7, d = 4 + i * 0.25, qx = bp.spawn.x + Math.cos(a) * d, qz = bp.spawn.z + Math.sin(a) * d, hi = w.phys.groundAt(qx, qz, 1e4), lo = w.phys.groundAt(qx, qz, hi - 3); if (Math.abs(hi - lo) < 0.05 && Math.abs(hi - w.phys.groundAt(qx + 1, qz + 1, 1e4)) < 0.4) clear.push([qx, qz, hi]); } /* open ground: nothing built over or under it */
    expect(clear.length).toBe(3); const [[x, z, g], [x2, z2, g2], [x3, z3, g3]] = clear;
    const crate = mk("crate", x, z, g + 2.5), sunk = mk("barrel", x2, z2, g2 - 0.45), bird = mk("bird", x3, z3, g3 + 6);
    const r = globalThis.pkGroundPass({ objects: new Map([["a", crate], ["b", sunk], ["c", bird]]), phys: w.phys, bp: { paths: [] } });
    expect(r.dropped).toBe(1); expect(r.lifted).toBe(1); expect(r.kept).toBe(1);
    const B = new T.Box3().setFromObject(crate); expect(Math.abs(B.min.y - g)).toBeLessThan(0.3);
    expect(new T.Box3().setFromObject(bird).min.y).toBeGreaterThan(g3 + 4);
    expect(new T.Box3().setFromObject(sunk).max.y).toBeGreaterThan(g2 + 0.5);
  }, 120000);
  it("small dressing with no role on a path is taken off it; the pass ran on the built world", async () => {
    const bp = bpOf(W.open), w = await E.kit.blueprintWorld(bp, {}); await tick(4); const T = globalThis.__pkThree;
    expect(w.groundPass && w.groundPass.looked).toBeGreaterThan(10);
    const p = bp.paths.find((q) => q.points && q.points.length > 1); expect(p).toBeTruthy(); const [px, pz] = p.points[0];
    const m = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), new T.MeshStandardMaterial()); m.userData.kind = "crate"; m.userData.noSolid = true; m.position.set(px, w.phys.groundAt(px, pz, 1e4) + 0.4, pz); w.scene.add(m);
    const r = globalThis.pkGroundPass({ objects: new Map([["d", m]]), phys: w.phys, bp }); expect(r.offPath).toBe(1); expect(m.visible).toBe(false);
  }, 120000);
});

describe("LOOK-E: colour and backdrops", () => {
  it("a red planet is red even when it has crystals", () => {
    const c = planetColors("explore a red alien planet with crystal spires", "crystal"), T = globalThis.__pkThree, col = new T.Color(c.low), hsl = { h: 0, s: 0, l: 0 }; col.getHSL(hsl);
    expect(hsl.h * 360 < 30 || hsl.h * 360 > 340).toBe(true);
    const bp = bpOf(W.planet); expect(String(bp.stage.terrainColors.low).toLowerCase()).toBe(c.low.toLowerCase());
  });
  it("every stage is closed or has a backdrop to the horizon", async () => {
    for (const n of ["arena", "planet", "open"]) { const w = await E.kit.blueprintWorld(bpOf(W[n]), {}); await tick(2); expect([...w.objects.keys()].some((k) => /^far/.test(k)), n).toBe(true); }
    const t = bpOf(W.tower), f = bpOf(W.fps); expect(t.terrain.format.script.hollow && t.terrain.format.script.hollow.kind).toBe("tower"); expect(f.mode).toBe("interior");
  }, 160000);
});

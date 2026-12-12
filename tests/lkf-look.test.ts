// @ts-nocheck
/* LOOK-F 2026-12-01: the arena and the open world looked cheap after the look rounds (the owner: "känns väldigt billigt"). In renders the
   ki arena's rock spires were flat pale land cones, its ring a plain tan disc with a thin line; the open world's grass was a flat carpet,
   trees the same cones in rows, paths flat strips, a desert dressed like a meadow and a frozen lake turquoise. These hold the fixes. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick } from "./harness/torture-walker.mjs";
import { applyBlocks } from "@/lib/stage/index";
import { specOf } from "@/lib/stage/spec";
import { arenaStage } from "@/lib/stage/arena";
import { planFor } from "./harness/see-world";
import { applyStyle, pickStyle } from "@/lib/visual/style";
import { applyKit } from "@/lib/kits/index";

const ARENA = "a dragon ball style fight where two super warriors fly, charge their energy and fire huge ki blasts at each other above a wasteland of rock spires";
const OPEN = "an open world farm valley with a lake, pine woods and a small village to explore";
const DESERT = "an open world desert adventure with dunes, an oasis and canyon rocks to explore";
const SNOW = "an open world snowy mountain valley with pine forests and a frozen lake to explore";
const world = (words) => { const spec = specOf(words); let bp = planFor(words, 7).bp; bp = applyStyle(bp, pickStyle(words), words); bp = applyKit(bp, words, { brief: { kit: spec.kit } }); const r = applyBlocks(bp, spec, words, 7); return r.bp || r; };
const near = (pts, x, z, d) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L)); if (Math.hypot(ax + vx * t - x, az + vz * t - z) < d) return true; } return false; };
const posOf = (im) => { const a = im.instanceMatrix.array, out = []; for (let i = 0; i < im.count; i++) out.push([a[i * 16 + 12], a[i * 16 + 14]]); return out; };

describe("LOOK-F: the fight stage", () => {
  it("spire words give a ring of carved spires for the engine, not narrow land cones", () => {
    const r = arenaStage(specOf(ARENA), ARENA, 7), st = r.parts.stage, ops = r.parts.script.ops;
    expect(st.spireRing.length).toBeGreaterThanOrEqual(20);
    expect(st.spireRing.some((s) => s.h < 32)).toBe(true); /* near ones low enough to land on in flight */
    expect(ops.filter((o) => o.op === "peak" && o.r <= 12).length).toBe(0);
  });
  it("the engine dresses the arena: spires, a cut-stone floor, a carved rim, rubble, scorch, dust, clouds and shafts", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(world(ARENA), {}); await tick(4);
    const L = w.arenaFight && w.arenaFight.look; expect(L).toBeTruthy();
    expect(L.spires).toBeGreaterThanOrEqual(20); expect(L.floor).toBe(true); expect(L.rim).toBe(true); expect(L.rubble).toBeGreaterThan(30); expect(L.scorch).toBeGreaterThan(5);
    expect(L.parts.spires.geometry.attributes.color).toBeTruthy(); expect(w.arenaFight.meshes.rim.visible).toBe(false);
    expect(L.draws).toBeLessThanOrEqual(8);
  }, 120000);
  it("a spire is banded rock: several strata colours, its height, a flat mesa top", async () => {
    await loadEngine(); const g = globalThis.pkStrataSpireGeo(30, 4, 11, globalThis.PKAL_STRATA.plateau, true), P = g.attributes.position, C = g.attributes.color, cols = new Set(); let top = 0;
    for (let i = 0; i < P.count; i++) { top = Math.max(top, P.getY(i)); cols.add([C.getX(i), C.getY(i), C.getZ(i)].map((v) => v.toFixed(2)).join()); }
    expect(cols.size).toBeGreaterThanOrEqual(3); expect(top).toBeGreaterThan(20); expect(top).toBeLessThan(45);
  });
});

describe("LOOK-F: the open world", () => {
  it("a temperate world gets tree variety, undergrowth, flowers, path edges, rocks and shore foam, none of it on paths or in the lake", async () => {
    const bp = world(OPEN), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(4); const N = w.natureLook;
    expect(N.biome).toBe("temperate"); expect(N.trees).toBeGreaterThan(20); expect(N.under).toBeGreaterThan(20); expect(N.flowers).toBeGreaterThan(100); expect(N.edges).toBeGreaterThan(50); expect(N.rocks).toBeGreaterThan(20); expect(N.foam).toBe(true);
    expect(N.draws).toBeLessThanOrEqual(6);
    const paths = bp.paths.filter((p) => p.points && p.points.length > 1);
    for (const [x, z] of posOf(N.parts.flowers)) expect(paths.some((p) => near(p.points, x, z, (p.width || 3) / 2))).toBe(false);
    if (bp.water && bp.water.r) for (const [x, z] of posOf(N.parts.rocks)) expect(Math.hypot(x - bp.water.x, z - bp.water.z)).toBeGreaterThan(bp.water.r);
    for (const [x, z] of posOf(N.parts.edges)) expect(paths.some((p) => near(p.points, x, z, (p.width || 3) / 2 + 1))).toBe(true); /* edge stones line a path */
  }, 120000);
  it("a desert gets dry scrub and dusty trees, a snowy valley no flowers and an iced lake", async () => {
    const E = await loadEngine(); const wd = await E.kit.blueprintWorld(world(DESERT), {}); await tick(4); const D = wd.natureLook;
    expect(D.biome).toBe("desert"); expect(D.parts.flowers.name).toBe("pk-nature-scrub"); expect(D.tinted).toBeGreaterThan(0);
    const ws = await E.kit.blueprintWorld(world(SNOW), {}); await tick(4); const S = ws.natureLook;
    expect(S.biome).toBe("snow"); expect(S.flowers).toBe(0); expect(S.parts.ice).toBeTruthy();
  }, 160000);
  it("the light setting keeps it cheap: no flowers, undergrowth or edge stones", async () => {
    const E = await loadEngine(); globalThis.__pkQ = "light"; try { const w = await E.kit.blueprintWorld(world(OPEN), {}); await tick(4); const N = w.natureLook; expect(N.flowers).toBe(0); expect(N.under).toBe(0); expect(N.edges).toBe(0); expect(N.draws).toBeLessThanOrEqual(2); } finally { globalThis.__pkQ = undefined; }
  }, 120000);
});

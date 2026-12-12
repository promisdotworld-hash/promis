// @ts-nocheck
/* LF1: the owner's first live test world, "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style"
   (test tier, 2026-11-30). The race clock ran while the world was still being built (7th of 7, 57 s, 0 km/h before the player had control),
   big made trees and candy rocks stood on the track and over the start grid with the chase camera inside their trunks, the rules course went
   through the world's named places in a zigzag so the road crossed itself, the reviewer said the track, drifting and boost pads were missing
   (the kart kit draws them in the running game, never in the blueprint), and the kit's own karts, boost pads and item boxes were left for later
   while houses were made. Each case fails on the code before LF1. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
const lib = (T) => new Function("THREE", fs.readFileSync("engine/src/98-car.js", "utf8") + "\n" + fs.readFileSync("engine/src/99998k-kart.js", "utf8") + "; return { roadRibbon, pkKartRace, pkKartPhys, pkkCrosses: typeof pkkCrosses === 'function' ? pkkCrosses : null };")(T);
const loop = (n = 10, R = 70) => Array.from({ length: n }, (_, i) => ({ x: Math.sin((i / n) * Math.PI * 2) * R, z: Math.cos((i / n) * Math.PI * 2) * R }));

describe("LF1: the live kart world", () => {
  it("the race waits for the player: no countdown and no clock until the world is ready and the player drives", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene(); let ready = false;
    const race = L.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 3, hud: false, waitInput: true, ready: () => ready });
    const at = race.grid(0), K = L.pkKartPhys({ ground: () => 0, x: at.x, z: at.z, yaw: at.yaw });
    for (let i = 0; i < 60 * 20; i++) race.step(1 / 60, K, {}); /* 20 s of the world being built, nobody at the wheel */
    expect(race.state.count).toBeGreaterThan(3); expect(race.state.t).toBe(0); expect(race.rivals.every((r) => r.s < 0)).toBe(true);
    for (let i = 0; i < 60; i++) race.step(1 / 60, K, { go: true }); /* the player presses W, but the world is not ready yet */
    expect(race.state.count).toBeGreaterThan(3);
    ready = true; for (let i = 0; i < 60 * 5; i++) race.step(1 / 60, K, {}); expect(race.state.count).toBeGreaterThan(3); /* ready, still waiting for the player */
    race.step(1 / 60, K, { go: true }); for (let i = 0; i < 60 * 4; i++) race.step(1 / 60, K, {}); expect(race.state.count).toBeLessThanOrEqual(0); expect(race.state.t).toBeGreaterThan(3.5);
    const pm = fs.readFileSync("engine/src/99998m-play-mode.js", "utf8"); expect(pm).toContain("waitInput: true"); expect(pm).toContain("go: Math.abs(a.z || 0) > 0.05");
  });
  it("a zigzag course through the named places is made a loop that never crosses itself", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene();
    const live = [[14.1, 14.1], [-7.5, 59.5], [88.6, 5.9], [-54.2, -37.9], [2.1, -64.9], [53.6, -29.7]]; /* the live world's six race gates, in its order */
    expect(L.pkkCrosses).toBeTruthy(); expect(L.pkkCrosses(live)).toBe(true);
    const race = L.pkKartRace({ scene, ground: () => 0, points: live.map(([x, z]) => ({ x, z })), rivals: 0, hud: false }); expect(race).toBeTruthy();
    const path = race.road.path(10).filter((_, i) => i % 2 === 0); expect(L.pkkCrosses(path)).toBe(false);
  });
  it("nothing of the world stands on the track: placed things and scattered dressing on the road are cleared, the rest stay", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene();
    const race = L.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 2, hud: false }); const p = race.road.at(30, 0), far = race.road.at(30, 40);
    const tree = new T.Mesh(new T.BoxGeometry(6, 12, 6)); tree.position.set(p.x, 0, p.z); scene.add(tree); /* a big made tree on the road */
    const edge = new T.Mesh(new T.BoxGeometry(8, 10, 8)); const q = race.road.at(60, race.width * 0.5 + 4); edge.position.set(q.x, 0, q.z); scene.add(edge); /* its crown reaches over the road */
    const away = new T.Mesh(new T.BoxGeometry(2, 4, 2)); away.position.set(far.x, 0, far.z); scene.add(away);
    const objects = new Map([["tree", tree], ["edge", edge], ["away", away]]), removed = []; const phys = { remove: (m) => removed.push(m) };
    const im = new T.InstancedMesh(new T.ConeGeometry(1, 3, 6), new T.MeshBasicMaterial(), 2), M4 = new T.Matrix4(); im.setMatrixAt(0, M4.makeTranslation(p.x + 1, 0, p.z)); im.setMatrixAt(1, M4.makeTranslation(far.x, 0, far.z)); scene.add(im);
    const n = race.clear({ objects, scene, phys }); expect(n).toBeGreaterThanOrEqual(3);
    expect(tree.visible).toBe(false); expect(edge.visible).toBe(false); expect(away.visible).toBe(true); expect(removed).toContain(tree);
    const v = new T.Vector3(), s = new T.Vector3(), r = new T.Quaternion(); im.getMatrixAt(0, M4); M4.decompose(v, r, s); expect(s.x).toBe(0); im.getMatrixAt(1, M4); M4.decompose(v, r, s); expect(s.x).toBe(1);
    expect(race.group.visible).toBe(true); /* the race's own posts and pads are never cleared */
    const pm = fs.readFileSync("engine/src/99998m-play-mode.js", "utf8"); expect(pm).toContain("race.clear({ objects: world.objects, scene, phys })");
  });
  it("the reviewer counts what the kart kit builds in the running game: track, drifting, boost pads, item boxes", async () => {
    const { matchClaims, factsOf } = await import("@/lib/review"); const { KIT_SAYS } = await import("@/lib/review/eyes");
    const bp = { kit: "kart", structures: [], props: [], vegetation: [], regions: [], terrain: { form: "valley" }, size: 300, style: { time: "day" }, effects: {}, life: { vehicles: [{ kind: "kart" }] } };
    const f = factsOf(bp); const claims = [{ id: "a", kind: "ability", text: "drifting around corners", weight: 2, words: ["drifting"] }, { id: "b", kind: "thing", text: "boost pads on the track", weight: 2, words: ["boost", "pad"] }, { id: "c", kind: "thing", text: "item boxes", weight: 2, words: ["item", "box"] }, { id: "d", kind: "place", text: "a racing track", weight: 3, words: ["track"] }];
    const vs = matchClaims(claims, f); expect(vs.map((x) => x.state)).toEqual(["met", "met", "met", "met"]); expect(KIT_SAYS.kart).toContain("track");
    const bare = factsOf({ ...bp, kit: undefined }); expect(matchClaims(claims, bare).filter((x) => x.state === "met").length).toBe(0);
  });
  it("the game kit's own things are made before houses when the money holds one sheet", async () => {
    const { planAssets } = await import("@/lib/assets/plan");
    const gens = [{ id: "w-hero", kind3d: "character", hero: true }, ...["w-kit-lollipop-tower", "w-kit-role-candy-workshop", "w-kit-role-toffee-mill", "w-kit-wafer-hall"].map((id) => ({ id, kind3d: "building" })), ...["w-kit-cherry-kart", "w-kit-glowing-boost-pad", "w-kit-item-box", "w-kit-gumdrop-bumper", "w-kit-jelly-bush"].map((id) => ({ id, kind3d: "prop" })), { id: "w-play-collect", kind3d: "prop" }];
    const prices = { picture: 0.04, tripo: 0.3, rig: 0.25, trellis: 0.02, sheetPicture: 0.04, fal: true, sheetOnly: true };
    const plan = planAssets(gens, prices, { targetUsd: 0.75, gameKit: "kart" }); /* C14: only a world with a game kit puts its w-kit things first */
    for (const id of ["w-kit-cherry-kart", "w-kit-glowing-boost-pad", "w-kit-item-box"]) expect(plan.make).toContain(id);
  });
});

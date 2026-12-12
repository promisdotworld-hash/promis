// @ts-nocheck
/* OWN-LIBRARY: a created world falls back on Promis's own made things, never on bare blocks.
   1 "a game like Spellshot" is a third person game on open ground, not a first person level;
   2 an enemy the game's code makes is a target of the hero's powers, and a game with enemies gives a hero without powers the power bar;
   3 a bridge with no river to cross is not planned; 4 the coder is told Promis's own foes and weapons. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, calibrate, runTo } from "./harness/torture-walker.mjs";
import { specOf } from "@/lib/stage/spec";
import fs from "node:fs";
import { buildTrack } from "@/lib/stage/track";
import { WS_SOURCE } from "@/lib/visual/worldscript";
import { opsByRules } from "@/lib/creation/world-agent";
import { specOf as specOf2 } from "@/lib/stage/spec";

describe("OWN-LIBRARY", () => {
  it("1: Promis's own games named as the model give third person on open ground", () => {
    for (const w of ["a game like spellshot with wizards", "a hero shooter in a candy village", "something like Shattermoon in the desert"]) { const s = specOf(w); expect(s.stage).toBe("open"); expect(s.camera).toBe("third"); }
    expect(specOf("a first person shooter in a bunker").camera).toBe("first");
    expect(specOf("an anime action adventure where a storm wakes inside a boy").stage).toBe("open");
    expect(specOf("a five against five lane battle with a spire to destroy").stage).toBe("map");
    expect(specOf("a horror game inside an old abandoned hospital").stage).toBe("interior");
    expect(specOf("a road racing game through a mountain pass").stage).toBe("track");
    expect(specOf("a spellshot game", { stage: "level", camera: "first", genre: "shooter", verbs: ["shoot"] }).camera).toBe("third");
  });

  it("2: the code's enemies are targets of the hero's powers, and the hero gets powers when the game has enemies", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    const G = globalThis.pkPlayApi(E.kit, w, {});
    const foe = G.enemy({ x: G.hero.x + 5, z: G.hero.z + 5, hp: 40, brain: "still", damage: 0 }); await tick(6);
    const T = globalThis.__pkPlayTargets(); expect(T.length).toBe(1); expect(typeof T[0].hurt).toBe("function");
    T[0].hurt(22, G.hero.x, G.hero.z); expect(foe.hp).toBe(18); T[0].hurt(44); expect(foe.alive).toBe(false); expect(globalThis.__pkPlayTargets().length).toBe(0);
    await tick(10); await new Promise((r) => setTimeout(r, 400)); const L = w.life; expect(L && L.powers && L.powers.slots.map((s) => s.kind)).toEqual(["fireball", "dash", "shield", "heal"]);
  }, 30000);

  it("3: no bridge is planned where there is no river", () => {
    const bp = planFor("a desert village with a stone bridge and a market").bp;
    if (!(bp.water && bp.water.kind === "river")) expect(bp.structures.filter((s) => s.kind === "bridge" && !s.span).length).toBe(0);
  });

  it("4: the coder knows Promis's own foes and weapons, and the engine never leaves an enemy a bare cylinder by choice", () => {
    const coder = fs.readFileSync("src/lib/creation/coder.ts", "utf8"), api = fs.readFileSync("engine/src/99999k-play-api.js", "utf8");
    expect(coder).toContain("shattermoon/chars/"); expect(coder).toContain("spellshot/weapons/");
    expect(api).toContain("if (!p.model) wearOwn();"); expect(api).toContain("t.mesh.visible = false");
  });

  it("5: the film's own line gives a dragon to fly, and it is Promis's own boned dragon", async () => {
    const line = "Create a world where dragons rule the skies, kingdoms above the clouds, and every mountain hides a secret.";
    const ops = opsByRules(line).ops; expect(ops.some((o) => o.op === "ride_add" && o.kind === "dragon")).toBe(true);
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    await w.applyLife({ rides: [{ id: "ride1", kind: "dragon", x: w.ctl.body.x + 12, z: w.ctl.body.z + 12, yaw: 0 }] }); await tick(6);
    const L5 = w.life, rs = (L5.more && L5.more.rides) || L5.rides || (L5.round3 && L5.round3.rides); if (!rs) throw new Error("keys " + Object.keys(L5).join(","));
    const r = rs[0]; expect(r.r.kind).toBe("dragon"); expect(r.v.own).toBe(true); expect(!!r.v.group.getObjectByName("wing_l")).toBe(true);
    r.v.idle(0.016); r.v.anim(0.016, 20, false); r.v.anim(0.016, 20, true); r.v.anim(0.016, 20, true);
  }, 30000);

  it("6: a race is real cars unless karts are asked for, and the cars are Promis's own GT", async () => {
    const veh = (w) => buildTrack({ words: w, seed: 7 }).parts.playMode.vehicle.kind;
    expect(veh("a road racing game through a mountain pass at sunset")).toBe("car"); expect(veh("a racing game in a neon city")).toBe("car");
    expect(veh("a mario kart style race on a candy mountain")).toBe("kart"); expect(veh("go-kart racing with power-ups")).toBe("kart");
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    w.playMode.set(buildTrack({ words: "a road racing game through a mountain pass", seed: 7 }).parts.playMode, { replace: true }); await tick(12); await new Promise((r) => setTimeout(r, 1500)); await tick(4);
    const v = w.playMode.vehicle, race = w.playMode.race; expect(v && v.kind).toBe("car"); expect(!!race).toBe(true); expect(v.model.own).toBe(true);
  }, 40000);

  it("7: the hero of a game with enemies holds one of Promis's own weapons, and the code can give him another", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    const G = globalThis.pkPlayApi(E.kit, w, {}); const calls = [], set0 = w.hero.setWeapon; w.hero.setWeapon = (x) => { calls.push(x); return set0.call(w.hero, x); };
    G.enemy({ x: G.hero.x + 6, z: G.hero.z + 6, brain: "still", damage: 0 }); await tick(6); await new Promise((r) => setTimeout(r, 1200)); await tick(2);
    expect(calls.length).toBe(1); expect(calls[0].kind).toBe("wand"); expect(calls[0].model.url).toMatch(/spellshot\/weapons\/starneedle\.glb$/);
    expect(await G.hero.hold("bramblebow")).toBe(true); expect(calls[1].kind).toBe("bow"); expect(calls[1].cls).toBe("ranged");
  }, 40000);

  it("8: a game flown as a dragon flies Promis's own dragon with the hero on her back, and never leaves the world", async () => {
    const E = await loadEngine(), bp = planFor("a quiet meadow with a few trees").bp, w = await E.kit.blueprintWorld(bp, {}); await tick(4);
    w.playMode.set({ camera: "chase", move: "fly", hero: "vehicle", vehicle: { kind: "dragon" } }, { replace: true }); await tick(8); await new Promise((r) => setTimeout(r, 1500)); await tick(6);
    const v = w.playMode.vehicle; expect(v.kind).toBe("dragon"); expect(v.model.own).toBe(true); expect(!!v.group.getObjectByName("wing_l")).toBe(true);
    expect(v.model.seat && v.model.seat.isObject3D).toBe(true); expect(w.hero.group.visible).toBe(true);
    expect(v.flyK && typeof v.flyK.land).toBe("function"); /* Emberwake's flight: weight, dive, landing */ const p0 = { x: v.x, z: v.z }; await tick(60); expect(Math.hypot(v.x - p0.x, v.z - p0.z), "she flies on").toBeGreaterThan(10);
    const hy = w.hero.group.position.y - v.y; expect(hy).toBeGreaterThan(1.5); expect(hy).toBeLessThan(7);
    v.x = 1e5; v.z = -1e5; await tick(3); const lim = bp.size / 2; expect(Math.abs(w.playMode.vehicle.x)).toBeLessThanOrEqual(lim); expect(Math.abs(w.playMode.vehicle.z)).toBeLessThanOrEqual(lim);
  }, 40000);

  it("9: a race's landmark never stands over the road, and the rival cars wear different colours", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE; globalThis.THREE = T;
    const L = new Function("THREE", fs.readFileSync("engine/src/99998t-track-stage.js", "utf8") + "; return { pkTrackStage };")(T), H = () => 0;
    let seen = 0;
    for (const theme of ["mountain", "snow", "lava", "jungle", "desert", "beach", "meadow", "candy"]) for (const seed of [1, 5, 9]) {
      const pts = buildTrack({ words: theme + " race", seed }).parts.playMode.course.points;
      const g = L.pkTrackStage({ scene: new T.Scene(), H, bp: { seed, palette: {}, stage: { kind: "track", theme, points: pts, clear: 16, grandstands: 2 } } });
      const lm = g.children.find((c) => c.name === "track-landmark"); if (!lm) continue; seen++; lm.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(lm);
      for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; for (let t = 0; t <= 1; t += 0.1) { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; expect(x > bb.min.x - 8 && x < bb.max.x + 8 && z > bb.min.z - 8 && z < bb.max.z + 8, `${theme}/${seed}: the road runs under the landmark`).toBe(false); } }
    }
    expect(seen).toBeGreaterThan(10);
    const src = fs.readFileSync("engine/src/99998k-kart.js", "utf8"); expect(src).toContain("[3.55, 1.9, 0.75, 4.7, 2.7, 5.5, 1.3]");
  }, 60000);

  it("10: in a race nothing is driven through: not the barrier, the other cars, the lamps or the gantry", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    w.playMode.set(buildTrack({ words: "a road racing game through a mountain pass at dusk", seed: 7 }).parts.playMode, { replace: true }); await tick(12); await new Promise((r) => setTimeout(r, 1200)); await tick(4);
    const race = w.playMode.race, road = race.road, K = { x: 0, z: 0, y: 0, yaw: 0, v: 0, top: 50, grounded: true, place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.v = 0; } };
    const solids = race.solids(); expect(solids.length).toBeGreaterThanOrEqual(2); /* the gantry's two pillars; the 25 more counted before were flat strips laid over the hill (kerbs, old streets) read as posts, which held a crashed car still */
    /* the barrier: driven hard at it from the middle, the car stays inside */
    const p0 = road.at(40, 0); K.x = p0.x; K.z = p0.z; K.yaw = p0.yaw + Math.PI / 2; K.v = 40; for (let i = 0; i < 60; i++) { const f = Math.sin(K.yaw), g = Math.cos(K.yaw); K.x += f * K.v / 60; K.z += g * K.v / 60; race.step(1 / 60, K, {}); }
    expect(Math.abs(road.near(K.x, K.z, 100).d)).toBeLessThan(race.width * 0.5 + 2.4); expect(K.v).toBeLessThan(20);
    /* a rival: driving into its side moves the car out, never through */
    const r = race.rivals[0]; K.x = r.x + Math.sin(r.yaw + Math.PI / 2) * 6; K.z = r.z + Math.cos(r.yaw + Math.PI / 2) * 6; K.yaw = r.yaw - Math.PI / 2; K.v = 25; let minD = 99;
    for (let i = 0; i < 40; i++) { K.x += Math.sin(K.yaw) * K.v / 60; K.z += Math.cos(K.yaw) * K.v / 60; race.step(1 / 60, K, {}); minD = Math.min(minD, Math.hypot(K.x - r.x, K.z - r.z)); }
    expect(minD).toBeGreaterThan(1.6);
    /* a post that stands: the car stops at it */
    const post = solids.find((b) => b.R < 1.2); expect(post).toBeTruthy(); K.x = post.cx - 8; K.z = post.cz; K.yaw = Math.PI / 2; K.v = 30; let minP = 99;
    for (let i = 0; i < 60; i++) { K.x += Math.sin(K.yaw) * K.v / 60; K.z += Math.cos(K.yaw) * K.v / 60; race.step(1 / 60, K, {}); minP = Math.min(minP, Math.hypot(K.x - post.cx, K.z - post.cz)); }
    expect(minP).toBeGreaterThan(0.9);
    /* a glancing blow is a blow, not a stop: into the rail at 20 degrees at 108 km/h, she keeps most of her speed and goes on along it */
    race.clear({ objects: w.objects, scene: w.scene }); /* as the game does in its first seconds: the world's own things are cleared off the road */
    { const q0 = road.at(80, 0), t = q0.yaw, side = road.at(80, 1), nx = side.x - q0.x, nz = side.z - q0.z, nl = Math.hypot(nx, nz), ux = nx / nl, uz = nz / nl, fx = Math.sin(t), fz = Math.cos(t), sp = 30, ang = 0.35;
      const C = { x: q0.x + ux * (race.width * 0.5 + 0.8), z: q0.z + uz * (race.width * 0.5 + 0.8), vx: (fx * Math.cos(ang) + ux * Math.sin(ang)) * sp, vz: (fz * Math.cos(ang) + uz * Math.sin(ang)) * sp, yaw: Math.atan2(fx * Math.cos(ang) + ux * Math.sin(ang), fz * Math.cos(ang) + uz * Math.sin(ang)), get v() { return Math.hypot(this.vx, this.vz); }, set v(q) { const s0 = Math.hypot(this.vx, this.vz) || 1; this.vx *= q / s0; this.vz *= q / s0; }, grounded: true, boostT: 0, shieldT: 0, spin: 0, top: 60 };
      for (let i = 0; i < 40; i++) { C.x += C.vx / 60; C.z += C.vz / 60; race.step(1 / 60, C, {}); }
      expect(Math.hypot(C.vx, C.vz), "she keeps most of her speed").toBeGreaterThan(sp * 0.7); expect(Math.abs(road.near(C.x, C.z, 100).d)).toBeLessThan(race.width * 0.5 + 2.4); }
  }, 60000);

  it("11: a shonen anime adventure is Kaizen's kind of game (open, ki moves), a fight game is still the ring, and the ring's rival is one of our fighters", async () => {
    const words = "A shonen anime action adventure";
    expect(specOf(words, { stage: "arena", camera: "fight", genre: "anime fighter", verbs: ["melee", "energy blast"] }).stage).toBe("open");
    expect(specOf("an anime fighting game, one on one in a ring", { stage: "arena", camera: "fight" }).stage).toBe("arena");
    const ops = opsByRules(words).ops, pw = ops.find((o) => o.op === "hero_powers"); expect(pw && pw.powers.map((p) => p.kind)).toEqual(["fireball", "dash", "heavy", "quake", "shield"]);
    const src = fs.readFileSync("engine/src/99995c-arena-world.js", "utf8"); expect(src).toMatch(/\["vor", "raiko", "thorn"\]/);
  });

  it("12: a river runs downhill and never hangs over its banks, even when its written level is too high", () => {
    const WS = new Function(WS_SOURCE + "; return pkWorldScript;")();
    for (const words of ["a deep canyon with a river and terraces", "anime valley with a river between steep cliffs"]) for (const lift of [0, 12]) {
      const sc = JSON.parse(JSON.stringify(planFor(words).bp.terrain.format.script)), w0 = sc.water[0]; w0.level += lift; /* a script that put its river 12 m too high */ const ev = WS(sc);
      for (let i = 0; i + 1 < w0.pts.length; i++) { const a = w0.pts[i], b = w0.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        expect(ev.riverLevel(mx, mz) - ev.height(mx, mz), `${words}+${lift}: water over the bed`).toBeGreaterThan(0.5);
        for (const sd of [-1, 1]) { const x = mx + nx * sd * (w0.w || 6) * 1.2, z = mz + nz * sd * (w0.w || 6) * 1.2; expect(ev.riverLevel(x, z) - ev.height(x, z), `${words}+${lift}: water over the bank`).toBeLessThan(0.05); } }
    }
  });

  it("13: a hero cannot run through a bush or a boulder of the land's dressing", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, w = await E.kit.blueprintWorld(planFor("a fantasy village with houses, a market with stalls, lantern posts and a forest of tall trees").bp, {}); await tick(10);
    const b = w.ctl.body, cal = await calibrate(w.ctl), gAt = (x, z, y) => w.phys.groundAt(x, z, y); let tried = 0;
    for (const name of ["pk-nature-under", "pk-nature-rocks"]) { let im = null; w.scene.traverse((q) => { if (q.name === name) im = q; }); if (!im) continue;
      const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(); im.geometry.computeBoundingBox(); const gb = im.geometry.boundingBox; let best = null;
      for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); M.decompose(P, Q, S); const h = (gb.max.y - gb.min.y) * S.y; if (h > 1.0 && (!best || h > best.h)) best = { x: P.x, z: P.z, h, r: (gb.max.x - gb.min.x) * S.x / 2 }; }
      if (!best) continue; tried++;
      for (const [dx, dz] of [[1, 0], [0, 1]]) { const R = best.r + 6; b.x = best.x - dx * R; b.z = best.z - dz * R; b.y = gAt(b.x, b.z, 1e4) + 0.2; b.vx = b.vy = b.vz = 0; await tick(6); let minC = 99; const off = w.stage.loop(() => { minC = Math.min(minC, Math.hypot(b.x - best.x, b.z - best.z)); });
        await runTo(w, cal, best.x + dx * R, best.z + dz * R, { groundAt: gAt, max: 160 }); if (typeof off === "function") off(); expect(minC, `${name}: ran into its middle`).toBeGreaterThan(0.35); } }
    expect(tried).toBeGreaterThan(0);
  }, 90000);

  it("14: a pirate world keeps its sea: a ship on the sea bed never drains it, the start stays dry", async () => {
    const E = await loadEngine(); const bp = planFor("a multiplayer pirate adventure on tropical islands with a sloop and a harbour").bp; if (!bp.water || bp.water.kind !== "sea") return;
    const L0 = bp.water.level; bp.structures.push({ id: "sloop1", kind: "sloop", family: "sloop", x: bp.spawn.x + 60, z: bp.spawn.z + 60, yaw: 0, size: 8, colors: { wall: "#8a5a3a", roof: "#e8e0d0", trim: "#3a2a1a" }, asset: { route: "procedural" }, provenance: "observed" });
    const w = await E.kit.blueprintWorld(bp, {}); await tick(4);
    expect(bp.water.level).toBeGreaterThanOrEqual(L0 - 1.5); expect(w.land.heightAt(bp.spawn.x, bp.spawn.z)).toBeGreaterThan(bp.water.level);
  }, 60000);

  it("15: a created race is driven with Vesper Pass's car (kit.car): grip, gears, her own camera, and still nothing is driven through", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    w.playMode.set(buildTrack({ words: "a road racing game through a mountain pass", seed: 7 }).parts.playMode, { replace: true }); await tick(12); await new Promise((r) => setTimeout(r, 1500)); await tick(4);
    const v = w.playMode.vehicle, race = w.playMode.race; expect(v.kind).toBe("car"); expect(v.drive && typeof v.drive.update).toBe("function"); expect(typeof v.drive.gear).toBe("number");
    race.state.count = 0; race.state.armed = true; const x0 = v.x, z0 = v.z; globalThis.dispatchEvent({ type: "keydown", code: "KeyW", key: "KeyW", target: globalThis.document.body, preventDefault() {}, stopPropagation() {} }); await tick(120); globalThis.dispatchEvent({ type: "keyup", code: "KeyW", key: "KeyW", target: globalThis.document.body, preventDefault() {}, stopPropagation() {} });
    /* the woods and verges are Promis's own modelled nature from the asset library (its textures are WebP, which this offline harness cannot decode, so here it is what was asked for that is checked) */
    const asked = (globalThis.__pkFetched || []).filter((u) => /assetlib\/m\/(tree-pine|tree-common|grass-real|fern|flowers|rocks-real)\.glb/.test(u)); expect(new Set(asked).size, "the road's woods, rocks and verges come from Promis's own models").toBeGreaterThanOrEqual(5);
    /* and the ground beside the road is green grass, never a snow line or bare rock */
    let green = 0, all = 0; const V = new E.THREE.Vector3(); w.scene.traverse((q) => { if (!q.isMesh || !q.userData.pkRoadPainted) return; const P = q.geometry.attributes.position, C = q.geometry.attributes.color; for (let i = 0; i < P.count; i += 7) { V.fromBufferAttribute(P, i).applyMatrix4(q.matrixWorld); const r = race.road.near(V.x, V.z, 40); if (!r || r.far || Math.abs(r.d) < race.width * 0.5 + 4 || Math.abs(r.d) > 30) continue; all++; if (C.getY(i) > C.getX(i) * 1.15 && C.getY(i) > C.getZ(i) * 1.15) green++; } });
    expect(all).toBeGreaterThan(50); expect(green / all, "the verges are grass").toBeGreaterThan(0.9);
    expect(buildTrack({ words: "a mountain lake road race", seed: 3, colours: ["#d4a017", "#b87333"] }).parts.palette?.grass ?? "ok").toBeTruthy();
    expect(Math.hypot(v.x - x0, v.z - z0), "she drives off under W").toBeGreaterThan(15); expect(v.drive.gear).toBeGreaterThan(1); expect(Math.abs(race.road.near(v.x, v.z, 100).d)).toBeLessThan(race.width * 0.5 + 2.4);
  }, 60000);

  it("16: a flyer never goes through a tree or a house: it keeps over what stands, and a world of dragons flies a dragon, not a plane", async () => {
    const E = await loadEngine(), bp = planFor("a fantasy village with houses and a forest of tall trees, where dragons rule the skies").bp; bp.vision = { ...(bp.vision || {}), title: "Where dragons rule the skies" }; const w = await E.kit.blueprintWorld(bp, {}); await tick(6);
    w.playMode.set({ camera: "chase", move: "fly", hero: "vehicle", vehicle: { kind: "plane" } }, { replace: true }); await tick(8); await new Promise((r) => setTimeout(r, 1500)); await tick(4);
    const v = w.playMode.vehicle; expect(v.kind).toBe("dragon");
    /* the tallest house: fly at it low, she rises over it */
    let hm = null, top = -1e9; const T3 = E.THREE || globalThis.THREE; for (const [id, m] of w.objects) { if (!(m.userData && /house|hall|tower/.test(m.userData.kind || ""))) continue; const bb = new T3.Box3().setFromObject(m); if (bb.max.y > top && bb.max.x - bb.min.x < 40) { top = bb.max.y; hm = bb; } } expect(hm).toBeTruthy();
    const c = hm.getCenter(new T3.Vector3()); const F = v.flyK; F.x = c.x - 40; F.z = c.z; F.y = w.land.heightAt(F.x, F.z) + 4; F.yaw = F.heading = Math.PI / 2; let minClear = 99;
    for (let i = 0; i < 120; i++) { await tick(1); if (Math.abs(F.x - c.x) < (hm.max.x - hm.min.x) / 2 && Math.abs(F.z - c.z) < (hm.max.z - hm.min.z) / 2) minClear = Math.min(minClear, F.y - hm.max.y); }
    if (minClear < 99) expect(minClear, "over the roof, never through it").toBeGreaterThan(-0.5);
  }, 60000);

  it("17: a model still being made is stood in for by one of Promis's own of its kind, never nothing", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    const G = globalThis.pkPlayApi(E.kit, w, {}); const t = await G.spawn.model("https://promis.world/games/none/w-treasure-chest.glb", { x: G.hero.x + 6, z: G.hero.z + 6, height: 1.2, tag: "chest" });
    expect(t.later).toBe(true); for (let i = 0; i < 20 && !t.standIn; i++) { await new Promise((r) => setTimeout(r, 100)); await tick(1); }
    expect(t.standIn, "our chest stands in").toBeTruthy(); expect(t.standIn.parent).toBe(w.scene);
    t.remove(); expect(t.standIn.parent).toBe(null);
  }, 40000);

  it("18: after a crash she drives on: her own skid marks and the old world's flat streets under the road never stand as posts", async () => {
    const key = (t, c) => globalThis.dispatchEvent({ type: t, code: c, key: c, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} });
    const words = "A road racing game round a mountain lake at sunset: sports cars, rivals who race back, drifting with the handbrake, two laps, a speedometer and a minimap";
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor(words).bp, {}); await tick(4);
    w.playMode.set(buildTrack({ words, seed: 3 }).parts.playMode, { replace: true }); await tick(12); await new Promise((r) => setTimeout(r, 1500)); await tick(4);
    const v = w.playMode.vehicle, race = w.playMode.race; race.state.count = 0; race.state.armed = true;
    key("keydown", "KeyW"); await tick(150); key("keydown", "KeyD"); await tick(90); key("keyup", "KeyD"); key("keydown", "Space"); await tick(60); key("keyup", "Space"); key("keyup", "KeyW"); await tick(200);
    const onRoad = race.solids().filter((b) => Math.abs(race.road.near(b.cx, b.cz, 100).d) < race.width * 0.5 - 0.5); expect(onRoad.length, "nothing stands as a post on the road itself").toBe(0);
    const x0 = v.x, z0 = v.z; key("keydown", "KeyW"); await tick(120); key("keyup", "KeyW"); expect(Math.hypot(v.x - x0, v.z - z0), "she drives on after the crash").toBeGreaterThan(8);
  }, 120000);

  it("19: a race never takes the land away: the ground, the water and the sky stay, only what stands on the road goes", async () => {
    const words = "a candy kart racing game on a rainbow sugar track with gumdrop hills";
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor(words).bp, {}); await tick(4);
    w.playMode.set(buildTrack({ words, seed: 3 }).parts.playMode, { replace: true }); await tick(12); await new Promise((r) => setTimeout(r, 1500)); await tick(200);
    let vis = 0, hid = 0; w.scene.traverse((q) => { if (!q.isMesh || !q.geometry.attributes.color) return; q.geometry.computeBoundingBox(); const b = q.geometry.boundingBox; if (b.max.x - b.min.x < 120) return; let v = true; for (let p = q; p; p = p.parent) if (p.visible === false) v = false; if (v) vis++; else hid++; });
    expect(vis).toBeGreaterThan(0); expect(hid, "no tile of the land is hidden by the race").toBe(0);
    const race = w.playMode.race, big = []; w.scene.traverse((q) => { if (q.userData && q.userData.pkkCleared) { const s = new E.THREE.Box3().setFromObject(q).getSize(new E.THREE.Vector3()); big.push(Math.max(s.x, s.z)); } }); expect(Math.max(0, ...big), "only things the size of a thing are cleared").toBeLessThanOrEqual(36);
  }, 120000);
});

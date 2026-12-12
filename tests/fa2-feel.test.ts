// @ts-nocheck
/* FEEL-A2: crowds walk, and more kits tell their made figures what they do. A crowd (MOBA minions, horde foes, tower foes) is one
   instanced mesh; each member's matrix now carries a step: a bob, a sway, a lean into its speed (a flyer hovers). Western game animals
   flinch when shot and go down when killed, a duelist draws, fires or falls; farm animals perk up when fed, when their produce is ready and
   when it is taken; a horror threat rears up when it gives chase and strikes when it catches someone; the arena rival's made model plays
   the rival's moves and falls at a knockout. Fails on the code before it: crowd matrices held only a yaw (no tilt at all), and none of
   these kits spoke to a made figure. */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { HORDE } from "@/lib/kits/horde";
import { TOWERS } from "@/lib/kits/towers";
import { WESTERN } from "@/lib/kits/western";
import { FARM } from "@/lib/kits/farm";
import { HORROR } from "@/lib/kits/horror";
import { ARENA } from "@/lib/kits/anime-arena";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const world = async (K, words) => { const bp = K.apply(planFor(words).bp, words), E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; };
/* a stand-in for a made figure's driver: it records what it is told */
const fake = (obj, log) => { Object.defineProperty(obj.userData, "actorMotion", { value: { act(n) { log.push(n); return n; }, tick() {} }, enumerable: false, configurable: true }); return obj; };
const Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), M4 = new THREE.Matrix4(), UPV = new THREE.Vector3(0, 1, 0);
/* the most any live member of the scene's crowds leans off upright over n frames */
async function crowdTilt(w, n, only) { const crowds = []; if (only) crowds.push(...only); else w.scene.traverse((o) => { if (o.isInstancedMesh && o.instanceMatrix && o.instanceMatrix.count > 1) crowds.push(o); }); let most = 0, members = 0;
  for (let f = 0; f < n; f++) { await tick(1); for (const im of crowds) for (let i = 0; i < Math.min(im.count, 40); i++) { members++; im.getMatrixAt(i, M4); M4.decompose(P, Q, S); most = Math.max(most, new THREE.Vector3(0, 1, 0).applyQuaternion(Q).angleTo(UPV)); } }
  return { most, members }; }

describe("FEEL-A2: crowds walk, and the kits tell their figures what they do", () => {
  it("pkCrowdGait: a walking member bobs, sways and leans; one standing barely breathes; a jump of place starts afresh; a flyer hovers", async () => { await quiet(async () => {
    await loadEngine(); const G = globalThis.__pkTest.crowdGait, rec = { seed: 1 }, V = new THREE.Vector3(), q = new THREE.Quaternion();
    let ys = [], lean = 0, roll = []; for (let i = 0; i < 120; i++) { V.set(0, 0, 0); q.identity(); G(rec, i * 0.05, 0, 1 / 60, 1, V, q); if (i > 30) { ys.push(V.y); lean = Math.max(lean, rec.pitch); roll.push(rec.roll); } }
    expect(rec.sp).toBeGreaterThan(2.5); expect(Math.max(...ys) - Math.min(...ys), "it bobs with its steps").toBeGreaterThan(0.05); expect(lean, "it leans into its speed").toBeGreaterThan(0.05); expect(Math.max(...roll) - Math.min(...roll), "it sways").toBeGreaterThan(0.08);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(q).angleTo(UPV), "the matrix carries the tilt").toBeGreaterThan(0.03);
    const x = 119 * 0.05; ys = []; for (let i = 0; i < 120; i++) { V.set(0, 0, 0); q.identity(); G(rec, x, 0, 1 / 60, 1, V, q); if (i > 60) ys.push(V.y); } expect(rec.g).toBeLessThan(0.05); expect(Math.max(...ys), "standing, only a breath").toBeLessThan(0.02);
    V.set(0, 0, 0); q.identity(); G(rec, 80, 80, 1 / 60, 1, V, q); expect(rec.sp, "a respawn is not a run").toBe(0);
    const fr = { seed: 2 }, fy = []; for (let i = 0; i < 200; i++) { V.set(0, 0, 0); q.identity(); G(fr, 0, i * 0.03, 1 / 60, 1, V, q, { fly: true }); fy.push(V.y); } expect(Math.max(...fy) - Math.min(...fy), "a flyer hovers").toBeGreaterThan(0.15);
  }); }, 60000);

  it("horde foes and tower foes step: their crowd matrices tilt as they walk", async () => { await quiet(async () => {
    const h = await world(HORDE, "survive the zombie night in a neon city"); await tick(200); const a = await crowdTilt(h, 40); expect(a.members, "foes are out").toBeGreaterThan(0); expect(a.most, "horde foes lean and sway").toBeGreaterThan(0.03);
    const t = await world(TOWERS, "defend the crystal from goblins in a canyon"); const W = t.towers; W.call(); await tick(120); /* NEXT-B: the towers kit calls a wave with W.call(); only its foe crowds count */ const foes = W.foeCrowds || []; expect(foes.length, "the foe crowds").toBeGreaterThan(0); expect(foes.reduce((a, o) => a + o.count, 0), "foes are out on the field").toBeGreaterThan(0); const b = await crowdTilt(t, 40, foes);
    expect(b.members, "a wave is out").toBeGreaterThan(0); expect(b.most, "tower foes lean and sway").toBeGreaterThan(0.03);
  }); }, 180000);

  it("western: a shot animal flinches and a killed one goes down; a duelist draws, then fires or falls", async () => { await quiet(async () => {
    const w = await world(WESTERN, "a frontier town in the wild west with my horse"), W = w.western, a = W.animals.find((x) => x.mesh && !x.dead); expect(a).toBeTruthy();
    const log = []; fake(a.mesh.children[a.mesh.children.length - 1], log); await tick(2); a.hp = Math.max(0.5, a.hp - 1); await tick(2); expect(log.some((n) => /^hurt/.test(n)), "a shot animal flinches").toBe(true);
    a.hp = 0; a.dead = true; await tick(2); expect(log.at(-1), "a killed one goes down").toBe("down");
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.4))); const dl = []; fake(g.children[0], dl); w.scene.add(g); W.actors.push({ role: "duelist", x: 0, z: 0, yaw: 0, mesh: g });
    W.duel = { phase: "draw", step() {} }; await tick(2); expect(dl, "the duelist draws").toContain("aim"); W.endDuel("won"); expect(dl.at(-1), "shot, he falls").toBe("down");
    W.duel = { phase: "stare", step() {} }; W.endDuel("lost"); expect(dl.at(-1), "he fires first").toBe("shot");
  }); }, 120000);

  it("farm: an animal perks up when fed, when its produce is ready and when it is taken", async () => { await quiet(async () => {
    const w = await world(FARM, "grow magical pumpkins in a sleepy valley village"), W = w.farm, log = []; w.scene.traverse((o) => { if (o.userData && /^farm-/.test(o.userData.kitCast || "")) fake(o, log); });
    expect(log.length).toBe(0); const a = W.animals[0]; expect(a).toBeTruthy(); const n0 = log.length; a.fed = true; a.timer = 1e6; await tick(2); expect(a.ready).toBe(true); expect(log.length, "ready: it shows it").toBeGreaterThan(n0); expect(log.at(-1)).toBe("emote");
    const at = W.where(a.id); if (at && w.ctl && w.ctl.body) { w.ctl.body.x = at.x; w.ctl.body.z = at.z; } const n1 = log.length; expect(W.collect(a.id)).toBeTruthy(); expect(log.length, "taken: it shows it").toBeGreaterThan(n1);
    a.morning(); const n2 = log.length; expect(W.feed(a.id)).toBe(true); expect(log.length, "fed: it shows it").toBeGreaterThan(n2);
  }); }, 120000);

  it("horror: a threat rears up when it gives chase and strikes when it catches someone", async () => { await quiet(async () => {
    const w = await world(HORROR, "a haunted mansion where we collect relics before it finds us"), W = w.horror, log = []; W.threatMeshes.forEach((g) => fake(g, log)); await tick(2);
    const t = W.sim.threats[0]; expect(t).toBeTruthy(); W.sim.step = () => {}; /* hold the sim: its own AI would move the state on */ t.state = "chase"; await tick(1); expect(log, "it rears up").toContain("emote"); t.cool = 12; await tick(1); expect(log.at(-1), "a catch is a blow").toBe("strike1");
  }); }, 120000);

  it("arena: the made rival plays the rival's moves and falls at a knockout", async () => { await quiet(async () => {
    const w = await world(ARENA, "an anime fight between two rival warriors on a shattered moon"), F = w.arenaFight, log = []; let rg = null; w.scene.traverse((o) => { if (o.userData && o.userData.kitCast === "arena-rival") rg = o; }); expect(rg).toBeTruthy(); fake(rg, log);
    F.ready = true; /* LF2: the match waits for the player's first key; this check is about the rival's body, so it starts the round itself */ F.rival.wait = 99; await tick(2); F.b.stun = 1; await tick(2); expect(log.some((n) => /knock|hurt/.test(n)), "a hit rival reels").toBe(true);
    F.b.hp = 0; await tick(2); expect(log, "a knockout: it goes down").toContain("down");
  }); }, 120000);
});

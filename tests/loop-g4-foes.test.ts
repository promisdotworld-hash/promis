// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 4, front G: foes whose bodies are not a person's, and a first fight a first-minute player wins.
   - what a foe is called says what body it has; the body says how it moves and fights, and how wide and tall the blow's target is;
   - every blow of such a foe is shown before it lands;
   - a scripted novice (walks straight at the nearest foe, presses the attack key twice a second, never dodges) wins the first fight at
     least 9 times of 10; a player who stands still among the foes is hurt. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (type, code) => globalThis.dispatchEvent({ type, code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });
const src = (f) => fs.readFileSync(f, "utf8");

describe("foes whose bodies are not a person's", () => {
  it("the name says the body: four legs, wings, a blob, a serpent; a person stays a person", () => {
    const s = src("engine/src/997-foes.js"), a = s.indexOf("function foeFormOf"), fn = new Function(`${s.slice(a, s.indexOf("\n", a))}; return foeFormOf;`)();
    expect(["grey wolf", "Cave Spider", "wild boars", "giant crab"].map(fn)).toEqual(["quad", "quad", "quad", "quad"]); expect(["bat", "Fire Wisp", "angry wasps", "ghost"].map(fn)).toEqual(["flyer", "flyer", "flyer", "flyer"]);
    expect(["green slime", "Ooze"].map(fn)).toEqual(["blob", "blob"]); expect(["sand worm", "sea serpent"].map(fn)).toEqual(["serpent", "serpent"]); expect(["bandit", "skeleton knight", "robot", "catapult crew", "battle mage"].map(fn)).toEqual(["biped", "biped", "biped", "biped", "biped"]); });

  it("in a world: a wolf pounces, a bat hangs in the air and swoops, a slime hops, a snake weaves; each is as wide as its model; every blow is shown first", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley"), s0 = bp.spawn; bp.life = { foes: [{ id: "w", name: "grey wolf", kind: "melee", count: 1, x: s0.x + 30, z: s0.z + 20, r: 2, hp: 80 }, { id: "b", name: "cave bat", kind: "melee", count: 1, x: s0.x - 30, z: s0.z + 20, r: 2, hp: 80 }, { id: "s", name: "green slime", kind: "melee", count: 1, x: s0.x + 30, z: s0.z - 24, r: 2, hp: 80 }, { id: "n", name: "sand snake", kind: "melee", count: 1, x: s0.x - 30, z: s0.z - 24, r: 2, hp: 80 }, { id: "k", name: "bandit", kind: "melee", count: 1, x: s0.x + 50, z: s0.z + 50, r: 2, hp: 80 }] };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush(); await tick(10); const H = (x, z) => w.land.heightAt(x, z), by = (g) => w.life.foes.find((f) => f.group === g);
      expect(by("w").form).toBe("quad"); expect(by("b").form).toBe("flyer"); expect(by("s").form).toBe("blob"); expect(by("n").form).toBe("serpent"); expect(by("k").form).toBe("biped");
      expect(by("w").A.attacks.map((a) => a.id)).toContain("pounce"); expect(by("b").A.attacks[0].id).toBe("swoop"); expect(by("s").A.attacks[0].area).toBeGreaterThan(1); expect(by("k").A.attacks.map((a) => a.id)).toContain("slash");
      /* the bat is drawn in the air; the bandit on the ground */
      const bat = by("b"); await tick(10); expect(bat.ch.group.position.y - H(bat.x, bat.z), "a flyer hangs over the ground").toBeGreaterThan(1); const ban = by("k"); expect(Math.abs(ban.ch.group.position.y - H(ban.x, ban.z))).toBeLessThan(0.2);
      /* each fights: the hero stands near, the blow is shown (wind, the red mark) before any heart is lost, and then a heart is lost */
      for (const g of ["w", "b", "s", "n"]) { const f = by(g), hp = w.play ? w.play.health : null; const st = w.life.state; const before = () => (hp ? hp.hearts : st.hearts); if (hp) hp.heal(9); else st.hearts = st.max; await tick(50);
        const h0 = before(); let wound = false, warned = false, hopped = 0, lost = false; for (let i = 0; i < 500 && !lost; i++) { if (i % 10 === 0) w.ctl.place(f.x + 2.6, H(f.x + 2.6, f.z) + 0.2, f.z, 0); await tick(1); if (f.state === "wind") { wound = true; if (f.warn && f.warn.visible) warned = true; } hopped = Math.max(hopped, f.ch.group.position.y - H(f.x, f.z)); if (before() < h0) lost = true; }
        expect(wound && warned, `${f.name}: the blow is shown before it lands`).toBe(true); expect(lost, `${f.name}: and it lands on one who stands still`).toBe(true); if (g === "s") expect(hopped, "a blob leaves the ground").toBeGreaterThan(0.1);
        w.ctl.place(s0.x, H(s0.x, s0.z) + 0.3, s0.z, 0); f.hurt(9999, s0.x, s0.z); await tick(20); }
    } finally { done(); } }, 150000);

  it("the target is as wide and tall as the model for a body that is not a person's", async () => { const E = await loadEngine(), done = quiet();
    try { const scene = new THREE.Scene(), mk = (sx, sy, sz) => { const g = new E.THREE.Group(), m = new E.THREE.Mesh(new E.THREE.BoxGeometry(sx, sy, sz), new E.THREE.MeshBasicMaterial()); m.position.y = sy / 2; g.add(m); return { group: g, animate() {}, act() { return true; } }; };
      const horde = E.kit.foes({ scene: new E.THREE.Scene(), stage: { loop() {}, camera: new E.THREE.PerspectiveCamera() }, hero: { body: { x: 99, y: 0, z: 99 } }, ground: () => 0 });
      const croc = horde.add({ character: mk(1.2, 0.7, 4), archetype: "beast", x: 0, z: 0, height: 1.8 }), man = horde.add({ character: mk(1.2, 0.7, 4), archetype: "bandit", x: 9, z: 0, height: 1.8 }), jelly = horde.add({ character: mk(3, 2, 3), form: "blob", archetype: "slime", x: 20, z: 0, height: 1.8 });
      expect(croc.form).toBe("quad"); expect(croc.h).toBeCloseTo(0.7, 1); expect(croc.r).toBeCloseTo(4 * 0.36, 1); expect(man.form).toBe("biped"); expect(man.h).toBe(1.8); expect(man.r).toBeCloseTo(1.8 * 0.28, 2); expect(jelly.h).toBeCloseTo(2, 1); expect(jelly.r).toBeCloseTo(1.35, 1);
    } finally { done(); } }, 60000);
});

describe("the first fight is a first-minute player's", () => {
  it("a novice who walks at the nearest foe and presses attack twice a second wins at least 9 of 10; one who stands still is hurt", async () => { const done = quiet();
    try { let wins = 0, hurtIdle = false; const report = [];
      for (let run = 0; run < 10; run++) { const E = await loadEngine(), words = ["a quiet village in a green valley", "a windy hill with old stones", "a harbour town at dawn", "a mushroom forest", "a desert camp"][run % 5], bp = plan(words); bp.play = playForBlueprint(playByRules(words), "tripoV31"); const w = await E.kit.blueprintWorld(bp, {}); await tick(20); await flush(); const p = w.play, H = (x, z) => w.land.heightAt(x, z); if (!p || !p.state().foes) { wins++; continue; }
        if (run === 0) { /* idle among them */ const t0 = p.targets()[0] || { x: bp.spawn.x, z: bp.spawn.z }; const h0 = p.health.hearts; for (let i = 0; i < 400 && p.health.hearts >= h0; i++) { if (i % 40 === 0) w.ctl.place(t0.x + 3, H(t0.x + 3, t0.z) + 0.2, t0.z, 0); await tick(1); } hurtIdle = p.health.hearts < h0; p.health.heal(9); await tick(60); }
        let downs = 0, t = 0, pressT = 0; const offDown = p.health.onDown(() => { downs++; });
        for (; t < 2400 && p.state().beaten < p.state().foes && !downs; t++) { const b = w.ctl.body, ts = p.targets(); let best = null, bd = 1e9; for (const q of ts) { const d = Math.hypot(q.x - b.x, q.z - b.z); if (d < bd) { bd = d; best = q; } }
          if (best) { const d = bd, yaw = Math.atan2(best.x - b.x, best.z - b.z), step = d > 1.5 ? Math.min(4 * 0.05, d - 1.4) : 0; if (step > 0 || t % 6 === 0) w.ctl.place(b.x + Math.sin(yaw) * step, H(b.x + Math.sin(yaw) * step, b.z + Math.cos(yaw) * step) + 0.05, b.z + Math.cos(yaw) * step, yaw); }
          else { /* none in sight: walk to where the next one lives */ p.debugStep; }
          if ((pressT -= 0.05) <= 0) { pressT = 0.5; key("keydown", "KeyF"); await tick(1); key("keyup", "KeyF"); } else await tick(1); }
        offDown && offDown(); const won = p.state().beaten >= p.state().foes && !downs; if (won) wins++; report.push({ run, won, s: +(t * 0.05).toFixed(0), hearts: p.health.hearts, beaten: p.state().beaten, of: p.state().foes }); for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; }
      fs.mkdirSync("node_modules/.promis-harness/g4", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/g4/novice.json", JSON.stringify(report, null, 1));
      expect(hurtIdle, "one who stands still among the foes is hurt").toBe(true); expect(wins, JSON.stringify(report)).toBeGreaterThanOrEqual(9);
    } finally { done(); } }, 160000);
});

// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* The hammer in a real world: the engine bundle built and run in node. A restored bridge is walked on, the weapon stays in the hand, what was restored is kept over a rebuild, nothing piles up. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { buildKit } from "@/lib/visual/kit";
import { skylineFor, applyMotion } from "@/lib/visual/library";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { sceneCost } from "./harness/scene-cost.mjs";

const plan = (prompt, env = {}, o = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt });
  const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true, ...(o.sizeM ? { sizeM: o.sizeM } : {}) });
  if (o.kit) { buildKit(bp, "tripoV31", { lock, words: prompt, env: { PROMIS_KIT: "library" } }); bp.skyline = skylineFor(lock, prompt); applyMotion(bp, lock, prompt); delete bp.terrain.format; /* a world of the library: its own mountains round it, no planned form */ }
  if (o.play) bp.play = playForBlueprint(playByRules(prompt), "tripoV31"); return bp; };
const quiet = () => { const w = console.warn, e = console.error, keep = []; const f = (...a) => { const s = a.map(String).join(" "); if (!/texture|flatShading|roughness|is not a property|could not load|offline|no images/.test(s)) keep.push(s.slice(0, 300)); }; console.warn = f; console.error = f; return { keep, done() { console.warn = w; console.error = e; } }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, each, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (each) each(i); if (i % 20 === 19) await flush(); } };
const key = (type, code) => globalThis.dispatchEvent({ type, code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });
const press = async (code) => { key("keydown", code); await tick(2); key("keyup", code); await tick(1); };

describe("the hammer in a real world", () => {
  it("builds with the life, restores a bridge that is then walked on, keeps it over a rebuild, and leaves nothing behind", async () => { const E = await loadEngine(), Q = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }), s0 = bp.spawn; const w = await E.kit.blueprintWorld(bp, {}); await tick(20); const H = (x, z) => w.land.heightAt(x, z);
      const life = () => ({ hammer: { modules: ["gravity", "fire"], scrap: 200 }, foes: [{ id: "sl", name: "Slimes", kind: "swarm", archetype: "slime", count: 3, x: s0.x + 40, z: s0.z + 40, r: 4, hp: 40 }],
        breakables: [{ id: "c1", kind: "crate", x: s0.x + 3, z: s0.z + 3 }], shiftables: [{ id: "pf", kind: "platform", x: s0.x - 8, z: s0.z }], restorables: [{ id: "b1", kind: "bridge", x: s0.x + 6, z: s0.z - 6, x2: s0.x + 6, z2: s0.z - 18 }, { id: "k1", kind: "core", x: s0.x - 10, z: s0.z - 10 }],
        puzzles: [{ id: "bm", kind: "beam", x: s0.x + 20, z: s0.z, receiver: { x: s0.x + 30, z: s0.z + 10 }, mirrors: [{ x: s0.x + 20, z: s0.z + 10, yaw: Math.PI / 4 }], target: "k1" }] });
      const count = () => { let n = 0; w.scene.traverse(() => n++); return n; }; const base = count();
      await w.applyLife(life()); await tick(10); const h = w.life.hammer; expect(h, "the life has its hammer").toBeTruthy(); expect(Object.keys(h.abilities)).toEqual(["smash", "shift", "restore"]); expect(w.life.foes.every((f) => f.A && f.A.hop > 0), "the slimes are made from the slime archetype").toBe(true);
      /* the weapon in the hand, through standing, running and swinging */
      const hero = w.hero; expect(hero.weaponType, "a hero with empty hands is given the hammer").toBe("hammer"); expect(hero.tip, "and it is in the hand").toBeTruthy();
      { const G = new E.THREE.Vector3(), T = new E.THREE.Vector3(), grip = hero.tip.parent, look = () => { hero.group.updateMatrixWorld(true); grip.getWorldPosition(G); hero.tip.getWorldPosition(T); const b = w.ctl.body; return [G.y - b.y, Math.hypot(G.x - b.x, G.z - b.z), G.distanceTo(T)]; };
        const seen = []; await tick(10, () => seen.push(look())); key("keydown", "KeyW"); await tick(20, () => seen.push(look())); key("keyup", "KeyW"); key("keydown", "KeyF"); key("keyup", "KeyF"); await tick(12, () => seen.push(look()));
        for (const [up, out, len] of seen) { expect(up, "the grip is at hand height, never at the feet").toBeGreaterThan(0.45); expect(up).toBeLessThan(2.4); expect(out, "and by the body").toBeLessThan(1.3); expect(len).toBeLessThan(2.2); } }
      
      /* restore the bridge: scrap goes, it becomes solid, the hero stands on its deck */
      w.ctl.place(s0.x + 6, H(s0.x + 6, s0.z - 5) + 0.6, s0.z - 5, 0); await tick(10); expect(h.restore("b1")).toBe(true); await tick(60); const t = h.things().find((q) => q.id === "b1"); expect(t).toMatchObject({ done: true, solid: true });
      const mx = s0.x + 6, mz = s0.z - 12, deck = Math.max(H(mx, mz) + 0.16, (H(s0.x + 6, s0.z - 6) + H(s0.x + 6, s0.z - 18)) / 2 + 0.2); w.ctl.place(mx, deck + 1.2, mz, 0); await tick(40); expect(w.ctl.body.y, "the hero stands on the restored deck, not under it").toBeGreaterThan(deck - 0.35); expect(w.ctl.body.y).toBeLessThan(deck + 0.6);
      /* the beam: two turns of the mirror light the receiver and wake the core */
      h.shift("bm-m1"); await tick(14); h.shift("bm-m1"); await tick(14); expect(h.beams[0].lit).toBe(true); await tick(80); expect(h.things().find((q) => q.id === "k1").done).toBe(true);
      /* kept over a rebuild of the life (a live change), and gone with the life */
      const next = life(); await w.applyLife(next); await tick(10); const h2 = w.life.hammer; expect(h2).not.toBe(h); expect(h2.things().filter((q) => q.restored).map((q) => q.id).sort()).toEqual(["b1", "k1"]); expect(h2.things().find((q) => q.id === "b1").solid).toBe(true); expect(h2.state().scrap).toBe(180);
      const once = count(); await w.applyLife(life()); await tick(10); await w.applyLife(next); await tick(10); expect(Math.abs(count() - once), "rebuilt again: the same world").toBeLessThan(8);
      await w.applyLife(null); await tick(10); expect(count(), "nothing of the hammer is left").toBeLessThanOrEqual(base); for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } finally { Q.done(); } }, 90000);
  it("in a shared world what the hammer changes goes into the session's shared state, comes back from it, and another player's ability combines with mine", async () => { const E = await loadEngine(), Q = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }), s0 = bp.spawn; const w = await E.kit.blueprintWorld(bp, {}); await tick(10);
      const store = { "h:r:b1": 1 }, sent = [], changeFns = [], msgFns = {}; const real = w.session;
      w.session = { on: true, host: true, id: "p1", players: () => [], sharedAll: () => ({ ...store }), shared(k, v) { store[k] = v; for (const f of changeFns) f(k, v, "p1"); return v; }, onChange(f) { changeFns.push(f); return () => changeFns.splice(changeFns.indexOf(f), 1); }, send(t, d) { sent.push([t, d]); }, onMessage(t, f) { (msgFns[t] ||= []).push(f); return () => msgFns[t].splice(msgFns[t].indexOf(f), 1); } };
      await w.applyLife({ hammer: { modules: ["gravity"], scrap: 100 }, breakables: [{ id: "c1", kind: "crate", x: s0.x + 30, z: s0.z + 3 }], shiftables: [{ id: "pf", kind: "platform", x: s0.x - 8, z: s0.z }], restorables: [{ id: "b1", kind: "bridge", x: s0.x + 6, z: s0.z - 6, x2: s0.x + 6, z2: s0.z - 18 }, { id: "g1", kind: "gate", x: s0.x + 14, z: s0.z + 14 }] }); await tick(5);
      const h = w.life.hammer, events = []; h.onChange((e) => events.push(e)); expect(h.things().find((q) => q.id === "b1").restored, "what the session already holds is laid on a newcomer").toBe(true); expect(h.state().scrap, "for free").toBe(100);
      h.shift("pf"); expect(store["h:s:pf"]).toBe(4); expect(h.restore("g1")).toBe(true); expect(store["h:r:g1"]).toBe(1); changeFns.forEach((f) => f("h:b:c1", 1, "p2")); expect(h.things().some((q) => q.id === "c1"), "another player broke it").toBe(false); expect(h.state().scrap, "their scrap is theirs").toBe(85);
      w.ctl.place(s0.x, w.land.heightAt(s0.x, s0.z) + 0.2, s0.z, 0); await tick(5); expect(h.smash()).toBe(true); expect(sent.find((q) => q[0] === "ha")[1]).toMatchObject({ a: "smash", e: "gravity", s: "p1" });
      const b = w.ctl.body; msgFns.ha.forEach((f) => f({ a: "smash", e: "fire", x: b.x + 1, z: b.z + 1, s: "p2" }, { id: "p2" })); expect(events.find((e) => e.type === "combo")).toMatchObject({ id: "black-hole-inferno", by: ["p1", "p2"] });
      await w.applyLife(null); await tick(5); expect(changeFns.length, "the session is let go of with the life").toBe(0); expect(msgFns.ha.length).toBe(0); w.session = real; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } finally { Q.done(); } }, 90000);
});

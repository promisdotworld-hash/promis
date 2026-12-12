// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 4, front G: a shared world plays ONE game. Two copies of the real engine, joined in memory: what one gathers or beats in the
   first play is everyone's, what the host's rules spawn, open and set down stands on the guest too (and a guest's pickup or tower on the host),
   a rule-spawned foe is fought through the host, a vehicle one drives is seen to go by the other, a power one casts is seen (and harmless)
   on the other's copy, and a hero who is down is seen down and no longer a target. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); bp.play = playForBlueprint(playByRules(prompt), "tripoV31"); return bp; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const hub = () => { const nodes = new Map(), q = []; return { sent: 0,
  transport() { let me = null; const H = this; return { kind: "memory", start(m, cb) { me = m; if (cb.onRoom) cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); },
    send(to, msg) { const s = JSON.stringify(msg), from = me.id; H.sent++; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); },
    stop() { if (!me || !nodes.has(me.id)) return; nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; },
  flush() { for (let i = 0; i < 20 && q.length; i++) { const run = q.splice(0); for (const f of run) f(); } } }; };
const key = (type, code) => globalThis.dispatchEvent({ type, code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });

describe("a shared world plays one game", () => {
  it("first play, rule things, rule-spawned foes, pickups, towers, a vehicle, a power and a hero down are the same for both players", async () => {
    const warn = console.warn, err = console.error; console.warn = () => {}; console.error = (...a) => { if (/session/.test(String(a[0]))) err(...a); };
    try { const EA = await loadEngine(), EB = await loadEngine(), H = hub(), words = "a quiet village in a green valley";
      const mk = async (E, id, name) => { const bp = plan(words), s0 = bp.spawn;
        const script = { state: { gems: 0 }, shared: ["gems"], zones: [{ id: "arena", x: s0.x + 30, z: s0.z + 24, r: 6, hidden: true }],
          things: [{ id: "gem1", kind: "pickup", tag: "gem", x: s0.x + 14, z: s0.z - 12 }, { id: "gate1", kind: "door", tag: "gate", x: s0.x - 14, z: s0.z - 14 }],
          templates: [{ id: "imp", kind: "foe", hp: 60, name: "Imp" }, { id: "tower", kind: "tower", range: 3 }],
          rules: [{ on: { t: "event", name: "wave" }, do: [{ a: "spawn", template: "imp", at: "arena", n: 2, tag: "wave" }, { a: "open", tag: "gate" }] }, { on: { t: "collect", tag: "gem" }, do: [{ a: "add", name: "gems", v: 1 }] }, { on: { t: "event", name: "build" }, where: "each", do: [{ a: "place", template: "tower", max: 3 }] }] };
        bp.life = { foes: [{ id: "f1", name: "crab", kind: "melee", count: 1, x: s0.x + 70, z: s0.z + 60, r: 3, hp: 60 }], hero: { powers: [{ name: "Fireball", kind: "fireball" }] }, vehicles: [{ id: "kart1", kind: "kart", x: s0.x - 10, z: s0.z + 12 }], rules: { multiplayer: true, script } };
        const w = await E.kit.blueprintWorld(bp, { session: { transport: H.transport(), id, name } }); return { w, bp, R: FakeRenderer.last }; };
      const A = await mk(EA, "aaaaaaaaaaaa", "Ada"), B = await mk(EB, "bbbbbbbbbbbb", "Bo");
      const tick = async (n, dt = 50) => { for (let i = 0; i < n; i++) { advance(dt); A.R.loopFn(now()); B.R.loopFn(now()); H.flush(); if (i % 20 === 19) await flush(); } };
      await tick(40); await flush(); await tick(20); const sa = A.w.session, sb = B.w.session; expect(sa.host && !sb.host && sb.on).toBe(true);
      const ha = A.w.land.heightAt, s0 = A.bp.spawn, ga = A.w.life.game, gb = B.w.life.game; expect(ga && gb).toBeTruthy();

      /* the first play: what Ada gathers is gathered for Bo too */
      const pa = A.w.play, pb = B.w.play; if (pa.state().of > 0) { expect(pb.state().got).toBe(0); expect(pa.debugStep()).toBe("item"); await tick(12); expect(pa.state().got).toBe(1); expect(pb.state().got, "the guest's count follows").toBe(1); }

      /* the host's rules spawn a wave and open a gate: both stand so on the guest */
      expect(gb.entities().find((e) => e.id === "gate1").open).toBe(false); ga.emit("event", { name: "wave" }); for (let i = 0; i < 40 && A.w.life.foes.filter((f) => f.rule).length < 2; i++) { await tick(2); await flush(); }
      const ra = A.w.life.foes.filter((f) => f.rule); expect(ra.length).toBe(2); for (let i = 0; i < 40 && B.w.life.foes.filter((f) => f.rule).length < 2; i++) { await tick(2); await flush(); }
      const rb = B.w.life.foes.filter((f) => f.rule); expect(rb.length, "the guest has the spawned foes").toBe(2); expect(gb.entities().find((e) => e.id === "gate1").open, "and the open gate").toBe(true);
      expect(rb.map((f) => f.rule.id).sort()).toEqual(ra.map((f) => f.rule.id).sort());
      /* they are the host's to think for: where the host's goes, the guest's of the same name goes */
      const fa0 = ra[0], fb0 = rb.find((f) => f.rule.id === fa0.rule.id); fa0.x += 4; fa0.z -= 3; await tick(29); const fl = [fa0.x, fa0.z]; await tick(1); /* players are solid to each other now (11 Dec): they stand apart, and this foe may be chasing one while it is watched, so the guest may trail it by one message's worth of its stride */ const lagRoom = Math.hypot(fa0.x - fl[0], fa0.z - fl[1]) * 3; expect(Math.hypot(fb0.x - fa0.x, fb0.z - fa0.z)).toBeLessThan(0.8 + lagRoom);
      /* a blow by the guest lands on the host's; when it falls it is gone for both */
      const hp0 = fa0.hp; fb0.hurt(10, B.w.ctl.body.x, B.w.ctl.body.z); await tick(6); expect(fa0.hp).toBeLessThan(hp0); for (let i = 0; i < 12 && fa0.alive; i++) { fb0.hurt(40, B.w.ctl.body.x, B.w.ctl.body.z); await tick(20); } expect(fa0.alive).toBe(false); await tick(12); expect(fb0.alive).toBe(false); expect(gb.entities().some((e) => e.id === fa0.rule.id)).toBe(false);

      /* a thing the guest picks up is gone for the host, and the shared count is everyone's */
      const gem = gb.entities().find((e) => e.id === "gem1"); B.w.ctl.place(gem.x, ha(gem.x, gem.z) + 0.3, gem.z, 0); await tick(10); expect(gb.entities().some((e) => e.id === "gem1")).toBe(false); expect(ga.entities().some((e) => e.id === "gem1"), "gone on the host too").toBe(false); expect(ga.state.gems).toBe(1); expect(gb.state.gems).toBe(1);
      await tick(100); expect(gb.entities().some((e) => e.id === "gem1"), "and it does not come back").toBe(false);

      /* a tower the guest sets down is set down by the host and stands for both */
      gb.emit("event", { name: "build" }); await tick(2); expect(gb.placing).toBeTruthy(); expect(gb.confirmPlace(s0.x + 6, s0.z + 6)).toBe(true); await tick(12); const ta = ga.entities().filter((e) => e.kind === "tower"), tb = gb.entities().filter((e) => e.kind === "tower"); expect(ta.length).toBe(1); expect(tb.length).toBe(1); expect(tb[0].id).toBe(ta[0].id); expect(Math.hypot(tb[0].x - ta[0].x, tb[0].z - ta[0].z)).toBeLessThan(0.2);

      /* Ada drives the kart: Bo sees it go */
      const ka = A.w.life.cars[0], kb = B.w.life.cars[0], k0 = { x: kb.veh.group.position.x, z: kb.veh.group.position.z }; A.w.ctl.place(ka.veh.group.position.x + 1.5, ha(ka.veh.group.position.x + 1.5, ka.veh.group.position.z) + 0.3, ka.veh.group.position.z, 0); await tick(4); key("keydown", "KeyE"); key("keyup", "KeyE"); await tick(4); expect(!!A.w.life.state.driving, "Ada sits in it").toBe(true);
      key("keydown", "KeyW"); await tick(60); key("keyup", "KeyW"); await tick(10); const moved = Math.hypot(ka.veh.group.position.x - k0.x, ka.veh.group.position.z - k0.z); expect(moved, "it drove").toBeGreaterThan(2); expect(Math.hypot(kb.veh.group.position.x - ka.veh.group.position.x, kb.veh.group.position.z - ka.veh.group.position.z), "and is seen where it is").toBeLessThan(1.5); expect(kb.far).toBeTruthy();
      /* Bo stands by it and presses E in the same moment Ada steps out (the keys are one keyboard here): the seat was taken, so he is not in it */ { const g2 = kb.veh.group; B.w.ctl.place(g2.position.x + 1.5, ha(g2.position.x + 1.5, g2.position.z) + 0.3, g2.position.z, 0); await tick(3); expect(kb.far).toBeTruthy(); }
      key("keydown", "KeyE"); key("keyup", "KeyE"); expect(!!B.w.life.state.driving, "a taken seat is not entered").toBe(false); await tick(10); expect(!!A.w.life.state.driving).toBe(false); expect(!!kb.far, "free again when she steps out").toBe(false);

      /* a power Ada casts is seen on Bo's copy, and does no harm there */
      const crabB = B.w.life.foes.find((f) => !f.rule), hpB = crabB.hp; expect(B.w.life.powers.busy).toBe(0); expect(A.w.life.powers.cast(0)).toBe(true); await tick(3); expect(B.w.life.powers.busy, "the fireball flies on the guest's screen").toBeGreaterThan(0); await tick(60); expect(crabB.hp).toBe(hpB);

      /* Bo runs out of hearts: Ada sees him down, and up again after he wakes */
      const hb = B.w.play.health; let sawDown = false, wasDown = false; for (let i = 0; i < 400 && !wasDown; i++) { if (i % 24 === 0 && hb.hearts > 0) hb.hurt(1, 0, 0); await tick(1); if (B.w.play.down) wasDown = true; } expect(wasDown, "out of hearts he is down").toBe(true);
      for (let i = 0; i < 16; i++) { await tick(1); if (sa.players()[0].down) sawDown = true; } expect(sawDown, "seen down by the other").toBe(true); expect(A.w.life.foes.__net.bodies().length, "and no foe goes for one who is down").toBe(0); await tick(80); expect(sa.players()[0].down).toBe(false); expect(hb.hearts).toBe(hb.max);
      sa.dispose(); sb.dispose();
    } finally { console.warn = warn; console.error = err; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 150000);
});

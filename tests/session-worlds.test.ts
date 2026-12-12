// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* A shared engine world, for real: two copies of the real engine each build the same world and are joined by a transport in memory (the
   session's own code runs as it would over the wire; only the wire is replaced). They see each other move and act, fight the same foes
   (the host thinks for them), hand the host over, share the world's state and get it back after a reconnect. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); bp.play = playForBlueprint(playByRules(prompt), "tripoV31"); return bp; };
const flush = () => new Promise((r) => setTimeout(r, 0));
/* the wire, in memory: who is in the room, and messages that arrive in order a moment later (as text, as on a data channel) */
const hub = () => { const nodes = new Map(), q = []; return { sent: 0,
  transport() { let me = null; const H = this; return { kind: "memory", start(m, cb) { me = m; if (cb.onRoom) cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); },
    send(to, msg) { const s = JSON.stringify(msg), from = me.id; H.sent++; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); },
    stop() { if (!me || !nodes.has(me.id)) return; nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; },
  flush() { for (let i = 0; i < 20 && q.length; i++) { const run = q.splice(0); for (const f of run) f(); } } }; };
const key = (type, code) => globalThis.dispatchEvent({ type, code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });

describe("a shared engine world", () => {
  it("two players see each other move and act, fight the same foes through the host, hand the host over, share state and get it back on a return", async () => {
    const warn = console.warn, err = console.error; console.warn = () => {}; console.error = (...a) => { if (/session/.test(String(a[0]))) err(...a); };
    try { const EA = await loadEngine(), EB = await loadEngine(), H = hub(), words = "a quiet village in a green valley";
      const mk = async (E, id, name) => { const bp = plan(words), s0 = bp.spawn; bp.life = { foes: [{ id: "f1", name: "crab", kind: "melee", count: 3, x: s0.x + 40, z: s0.z + 30, r: 4, hp: 60 }], rules: { multiplayer: true } };
        const w = await E.kit.blueprintWorld(bp, { session: { transport: H.transport(), id, name } }); return { w, bp, R: FakeRenderer.last }; };
      const A = await mk(EA, "aaaaaaaaaaaa", "Ada"), B = await mk(EB, "bbbbbbbbbbbb", "Bo"); expect(A.R).not.toBe(B.R);
      const tick = async (n, dt = 50) => { for (let i = 0; i < n; i++) { advance(dt); A.R.loopFn(now()); B.R.loopFn(now()); H.flush(); if (i % 20 === 19) await flush(); } };
      const sa = A.w.session, sb = B.w.session; expect(sa && sb).toBeTruthy(); await tick(40); await flush(); await tick(20);
      /* in the room, one host: the lowest id */
      expect(sa.on && sb.on).toBe(true); expect(sa.peers().map((p) => p.name)).toEqual(["Bo"]); expect(sb.peers().map((p) => p.name)).toEqual(["Ada"]); expect(sa.host).toBe(true); expect(sb.host).toBe(false);
      /* each sees the other where they stand, as a figure in the scene with a name over it */
      const ha = A.w.land.heightAt, a0 = A.bp.spawn; A.w.ctl.place(a0.x + 6, ha(a0.x + 6, a0.z) + 0.2, a0.z, 0); await tick(30);
      const seenByB = sb.players()[0], seenByA = sa.players()[0]; expect(seenByB.shown && seenByA.shown).toBe(true);
      expect(Math.hypot(seenByB.x - A.w.ctl.body.x, seenByB.z - A.w.ctl.body.z)).toBeLessThan(0.3); expect(Math.hypot(seenByA.x - B.w.ctl.body.x, seenByA.z - B.w.ctl.body.z)).toBeLessThan(0.3);
      expect(sb.figure("aaaaaaaaaaaa").group.parent).toBe(B.w.scene); let tags = 0; B.w.scene.traverse((q) => { if (q.isSprite && q.userData.name === "Ada") tags++; }); expect(tags).toBe(1);
      /* players are solid to each other: put one on the other and they stand apart (Zeo, 11 Dec: "man kan springa igenom spelare") */
      { const ax = A.w.ctl.body.x, az = A.w.ctl.body.z; B.w.ctl.place(ax + 0.1, ha(ax + 0.1, az) + 0.2, az, 0); await tick(30); expect(Math.hypot(A.w.ctl.body.x - B.w.ctl.body.x, A.w.ctl.body.z - B.w.ctl.body.z), "two players never stand inside each other").toBeGreaterThan(0.6); }
      /* moving: the stride is seen while it lasts, the place follows smoothly (no jump between two messages), and it stops when they stop */
      B.w.ctl.place(a0.x - 8, ha(a0.x - 8, a0.z) + 0.2, a0.z, 0); await tick(20); key("keydown", "KeyW"); let maxStep = 0, last = null, strode = 0; for (let i = 0; i < 40; i++) { await tick(1, 33); const p = sa.players()[0]; if (last) maxStep = Math.max(maxStep, Math.hypot(p.x - last.x, p.z - last.z)); last = { x: p.x, z: p.z }; if (p.state && p.state.mv > 0.3) strode++; }
      key("keyup", "KeyW"); expect(strode, "the far player is seen striding").toBeGreaterThan(10); expect(maxStep, "moved between messages, never jumped").toBeLessThan(0.9); expect(maxStep).toBeGreaterThan(0.05);
      await tick(70); /* C22: FEEL-2 gives the hero momentum (grip 10), so a stop takes about a second, not half */ expect(sa.players()[0].state.mv).toBeLessThan(0.1); expect(Math.hypot(sa.players()[0].x - B.w.ctl.body.x, sa.players()[0].z - B.w.ctl.body.z)).toBeLessThan(0.3);
      /* a one-shot clip (a blow) on one is played on the other's copy of them */
      A.w.hero.act("attack", 1); await tick(10); expect(sb.players()[0].clip).toBe("attack");
      /* the foes: the guest's do not think (they follow the host), the host's do */
      const fa = A.w.life.foes, fb = B.w.life.foes; expect(fa.length).toBe(3); expect(fb.length).toBe(3); expect(fa.__net.guest).toBe(false); expect(fb.__net.guest).toBe(true);
      fa[0].x += 5; fa[0].z += 3; await tick(30); expect(Math.hypot(fb[0].x - fa[0].x, fb[0].z - fa[0].z), "the guest's foe goes where the host's is").toBeLessThan(0.6);
      /* a blow by the guest lands on the host's foe, and its death is everyone's */
      const hp0 = fa[1].hp; fb[1].hurt(10, B.w.ctl.body.x, B.w.ctl.body.z); expect(fb[1].hp, "not applied on the guest's own copy").toBe(hp0); await tick(6); expect(fa[1].hp).toBeLessThan(hp0); await tick(10); expect(fb[1].hp).toBe(fa[1].hp);
      for (let i = 0; i < 12 && fa[1].alive; i++) { fb[1].hurt(40, B.w.ctl.body.x, B.w.ctl.body.z); await tick(30); } expect(fa[1].alive).toBe(false); await tick(6); expect(fb[1].alive).toBe(false);
      /* a foe near a far player goes for them and its blow reaches them (the host sends it) */
      B.w.play.health.heal(B.w.play.health.max); await tick(2); /* C22: FEEL-2 slowed the hero (5.8 m/s), so the far player can come out of the fight above with no hearts left; this step starts them whole */
      const hb0 = B.w.play.health.hearts; B.w.ctl.place(fa[0].x + 1.2, ha(fa[0].x + 1.2, fa[0].z) + 0.2, fa[0].z, 0); A.w.ctl.place(a0.x, ha(a0.x, a0.z) + 0.2, a0.z, 0); let went = false; for (let i = 0; i < 400 && B.w.play.health.hearts >= hb0; i++) { await tick(1); if (fa[0]._tgt && fa[0]._tgt.id === "bbbbbbbbbbbb") went = true; if (i % 20 === 0) B.w.ctl.place(fa[0].x + 1.2, ha(fa[0].x + 1.2, fa[0].z) + 0.2, fa[0].z, 0); }
      expect(went, "the host's foe took the far player as its target").toBe(true); expect(B.w.play.health.hearts, "and hurt them").toBeLessThan(hb0);
      /* the shared map: the host's write reaches the guest; the guest's is asked of the host and comes back to both */
      const got = []; sb.onChange((k, v) => got.push([k, v])); sa.shared("bridge", "restored"); await tick(3); expect(sb.shared("bridge")).toBe("restored"); expect(got).toContainEqual(["bridge", "restored"]);
      sb.shared("gate", { open: true }); expect(sb.shared("gate")).toBeUndefined(); await tick(3); expect(sa.shared("gate")).toEqual({ open: true }); expect(sb.shared("gate")).toEqual({ open: true });
      /* the host leaves: the guest hosts, its foes think again */
      B.w.ctl.place(a0.x, ha(a0.x, a0.z) + 0.2, a0.z, 0); await tick(10); sa.leave(); await tick(5); expect(sb.host).toBe(true); expect(sb.peers().length).toBe(0); expect(fb.__net.guest).toBe(false); expect(sb.players().length).toBe(0); expect(sb.figure("aaaaaaaaaaaa")).toBeNull();
      const f2 = fb[2]; expect(f2.alive).toBe(true); B.w.ctl.place(f2.x + 6, ha(f2.x + 6, f2.z) + 0.2, f2.z, 0); const x0 = f2.x, z0 = f2.z; let thought = false; for (let i = 0; i < 60; i++) { await tick(1); if (f2.state !== "idle") thought = true; } expect(thought, "the new host's foes think").toBe(true); expect(Math.hypot(f2.x - x0, f2.z - z0), "and move by themselves").toBeGreaterThan(0.4);
      /* while the first one is away the world goes on: a foe falls, a key is written */
      for (let i = 0; i < 12 && f2.alive; i++) { f2.hurt(60, B.w.ctl.body.x, B.w.ctl.body.z); await tick(30); } expect(f2.alive).toBe(false); sb.shared("core", 3); expect(fa[2].alive).toBe(true);
      /* the return: the lower id hosts again and is told how things stand (the shared map and the fight), by the one who hosted meanwhile */
      sa.join(); await tick(40); expect(sa.on).toBe(true); expect(sa.host).toBe(true); expect(sb.host).toBe(false); expect(sa.shared("core")).toBe(3); expect(sa.shared("bridge")).toBe("restored"); expect(fa[2].alive, "the foe that fell while away is down here too").toBe(false); expect(fa[1].alive).toBe(false);
      expect(sb.players()[0].shown).toBe(true); expect(fb.__net.guest).toBe(true);
      /* off again: nothing of the session is left in the scene */
      sa.dispose(); sb.dispose(); let left = 0; for (const w of [A.w, B.w]) w.scene.traverse((q) => { if (q.userData && (q.userData.farPlayer || (q.isSprite && q.userData.name))) left++; }); expect(left).toBe(0);
    } finally { console.warn = warn; console.error = err; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 150000);

  it("a world whose life does not ask for it never joins a room", async () => { const E = await loadEngine(), H = hub(), bp = plan("a quiet village in a green valley"); const warn = console.warn; console.warn = () => {};
    try { const w = await E.kit.blueprintWorld(bp, { session: { transport: H.transport() } }), R = FakeRenderer.last; for (let i = 0; i < 60; i++) { advance(50); R.loopFn(now()); } expect(w.session.on).toBe(false); expect(H.sent).toBe(0); w.session.dispose(); } finally { console.warn = warn; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 60000);
});

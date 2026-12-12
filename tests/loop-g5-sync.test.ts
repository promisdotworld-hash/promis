// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 5, front G: what one player carries is seen carried by the others (and cannot be taken from the air), and a tower's line of light is seen by guests. */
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

describe("a shared world: carried things and towers' light", () => {
  it("a flag a guest carries rides with him on the host, nobody else can take it, and it comes down where he lets go; the host's tower strikes and the guest sees the light", async () => {
    const warn = console.warn, err = console.error; console.warn = () => {}; console.error = (...a) => { if (/session/.test(String(a[0]))) err(...a); };
    try { const EA = await loadEngine(), EB = await loadEngine(), H = hub(), words = "a quiet village in a green valley";
      const mk = async (E, id, name) => { const bp = plan(words), s0 = bp.spawn;
        const script = { state: {}, zones: [{ id: "arena", x: s0.x + 30, z: s0.z + 24, r: 6, hidden: true }],
          things: [{ id: "flag1", kind: "flag", tag: "flag", x: s0.x + 8, z: s0.z - 6 }],
          templates: [{ id: "imp", kind: "foe", hp: 400, name: "Imp" }, { id: "tower", kind: "tower", range: 14, damage: 5 }],
          rules: [{ on: { t: "event", name: "grab" }, where: "each", do: [{ a: "carry", tag: "flag" }] }, { on: { t: "event", name: "letgo" }, where: "each", do: [{ a: "drop" }] },
            { on: { t: "event", name: "wave" }, do: [{ a: "spawn", template: "imp", at: "arena", n: 1, tag: "wave" }] }, { on: { t: "event", name: "guard" }, do: [{ a: "spawn", template: "tower", at: "arena", n: 1 }] }] };
        bp.life = { foes: [], rules: { multiplayer: true, script } };
        const w = await E.kit.blueprintWorld(bp, { session: { transport: H.transport(), id, name } }); return { w, bp, R: FakeRenderer.last }; };
      const A = await mk(EA, "aaaaaaaaaaaa", "Ada"), B = await mk(EB, "bbbbbbbbbbbb", "Bo");
      const tick = async (n, dt = 50) => { for (let i = 0; i < n; i++) { advance(dt); A.R.loopFn(now()); B.R.loopFn(now()); H.flush(); if (i % 20 === 19) await flush(); } };
      await tick(40); await flush(); await tick(20); const sa = A.w.session, sb = B.w.session; expect(sa.host && !sb.host && sb.on).toBe(true);
      const ha = A.w.land.heightAt, s0 = A.bp.spawn, ga = A.w.life.game, gb = B.w.life.game, fa = ga.entities().find((e) => e.id === "flag1"), fb = gb.entities().find((e) => e.id === "flag1"); expect(fa && fb).toBeTruthy();
      /* Bo takes the flag and walks: on Ada's screen it rides above the ground where he is */
      B.w.ctl.place(s0.x + 20, ha(s0.x + 20, s0.z + 2) + 0.3, s0.z + 2, 0); await tick(4); gb.emit("event", { name: "grab" }); await tick(12); expect(gb.core.carried && gb.core.carried.id).toBe("flag1");
      const bb = B.w.ctl.body; expect(!!fa.far, "the host knows it is carried").toBe(true); expect(Math.hypot(fa.x - bb.x, fa.z - bb.z), "and where").toBeLessThan(1); expect(fa.g.position.y - ha(fa.x, fa.z), "it is in the air there").toBeGreaterThan(1);
      /* Ada cannot take what Bo holds */
      A.w.ctl.place(bb.x + 1, ha(bb.x + 1, bb.z) + 0.3, bb.z, 0); await tick(3); ga.emit("event", { name: "grab" }); await tick(3); expect(ga.core.carried, "not taken from the air").toBeFalsy();
      /* he lets go: it stands on the ground there for both */
      gb.emit("event", { name: "letgo" }); await tick(12); expect(!!fa.far).toBe(false); expect(Math.abs(fa.g.position.y - ha(fa.x, fa.z))).toBeLessThan(0.3); expect(Math.hypot(fa.x - fb.x, fa.z - fb.z)).toBeLessThan(0.5);
      /* Ada takes it: Bo sees it carried and cannot take it */
      ga.emit("event", { name: "grab" }); await tick(12); expect(ga.core.carried && ga.core.carried.id).toBe("flag1"); expect(!!fb.far, "the guest sees it carried").toBe(true); expect(fb.g.position.y - ha(fb.x, fb.z)).toBeGreaterThan(1); gb.emit("event", { name: "grab" }); await tick(3); expect(gb.core.carried).toBeFalsy();
      ga.emit("event", { name: "letgo" }); await tick(12); expect(!!fb.far).toBe(false);
      /* the host's tower strikes a foe: the guest sees the line of light */
      ga.emit("event", { name: "wave" }); ga.emit("event", { name: "guard" }); let seenA = 0, seenB = 0; for (let i = 0; i < 200 && !(seenA && seenB); i++) { await tick(1); seenA = Math.max(seenA, ga.bolts); seenB = Math.max(seenB, gb.bolts); if (i % 20 === 19) await flush(); }
      expect(seenA, "the tower struck on the host").toBeGreaterThan(0); expect(seenB, "and its light was seen by the guest").toBeGreaterThan(0);
      sa.dispose(); sb.dispose();
    } finally { console.warn = warn; console.error = err; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 150000);
});

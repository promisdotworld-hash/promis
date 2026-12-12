// @ts-nocheck: the page is a stand-in; the engine is the real bundle
/* Front P, round 3: what one player drives is seen by the other. Two copies of the real engine joined in memory: Ada turns her game into a driving game and drives; on Bo's screen a hull of that kind stands where she is and follows her; when she steps out it is gone. Before, the other player saw nothing of a mode's vehicle. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); bp.life = { rules: { multiplayer: true } }; return bp; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const hub = () => { const nodes = new Map(), q = []; return {
  transport() { let me = null; return { kind: "memory", start(m, cb) { me = m; if (cb.onRoom) cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); },
    send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); },
    stop() { if (!me || !nodes.has(me.id)) return; nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; },
  flush() { for (let i = 0; i < 20 && q.length; i++) { const run = q.splice(0); for (const f of run) f(); } } }; };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });
describe("a mode's vehicle is seen by the other players", () => {
  it("a kart one player drives stands and moves on the other's screen, and is gone when she steps out", async () => { const warn = console.warn, err = console.error; console.warn = () => {}; console.error = () => {};
    try { const EA = await loadEngine(), EB = await loadEngine(), H = hub(), words = "a quiet village in a green valley";
      const mk = async (E, id, name) => { const bp = plan(words); const w = await E.kit.blueprintWorld(bp, { session: { transport: H.transport(), id, name } }); return { w, bp, R: FakeRenderer.last }; };
      const A = await mk(EA, "aaaaaaaaaaaa", "Ada"), B = await mk(EB, "bbbbbbbbbbbb", "Bo");
      const tick = async (n, dt = 50) => { for (let i = 0; i < n; i++) { advance(dt); A.R.loopFn(now()); B.R.loopFn(now()); H.flush(); if (i % 20 === 19) await flush(); } };
      await tick(40); await flush(); await tick(20); expect(A.w.session.on && B.w.session.on).toBe(true); expect(B.w.playMode.far.size).toBe(0);
      A.w.playMode.set({ camera: "chase", move: "drive", hero: "vehicle", vehicle: { kind: "kart" } }, { replace: true }); await tick(12);
      const v = A.w.playMode.vehicle; expect(v).toBeTruthy(); const far = B.w.playMode.far; expect(far.size, "Bo sees a vehicle").toBe(1); const f = [...far.values()][0]; expect(f.kind).toBe(v.kind); expect(Math.hypot(f.x - v.x, f.z - v.z)).toBeLessThan(1.5); expect(f.group.parent, "it stands in Bo's world").toBeTruthy();
      const x0 = v.x, z0 = v.z; v.v = 12; for (let i = 0; i < 30; i++) { v.v = 12; await tick(1); } const went = Math.hypot(v.x - x0, v.z - z0); if (went > 3) { await tick(10); expect(Math.hypot(f.x - v.x, f.z - v.z), "it follows her").toBeLessThan(2.5); expect(Math.hypot(f.x - x0, f.z - z0)).toBeGreaterThan(went * 0.5); }
      A.w.playMode.set({ camera: "third", move: "walk", hero: "figure" }, { replace: true }); await tick(8); expect(far.size, "gone when she steps out").toBe(0); expect(f.group.parent).toBeFalsy();
    } finally { console.warn = warn; console.error = err; } }, 160000);
});

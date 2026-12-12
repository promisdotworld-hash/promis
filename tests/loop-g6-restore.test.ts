// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 6, front G: the game kept by the server is taken up in a running world. One authority (the real service over a store in
   memory) answers two worlds one after the other, as the Lab's relay would: in the first a player gathers part of what the game asks and
   the world saves it through the authority; the second is the same world on another device (nothing kept on the device): it asks the
   authority, and the game goes on where it was, with what was gathered gone from the ground. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { playCall } from "@/lib/play/service";
import { shapeFor } from "@/lib/creation/shapes";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const mem = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), mutate: async (k, fn) => { const out = fn(m.has(k) ? structuredClone(m.get(k)) : null); if (out != null) m.set(k, structuredClone(out)); return out; } }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const WORDS = "a quiet village in a green valley: repair the broken windmill", GAME = "w-6a6a6a6a6a6a6a6a6a6a", ADA = { id: "acct-ada", guest: false, ip: "ip1" };

describe("a game kept by the server", () => {
  it("is taken up by the same world on another device: the count, and what was gathered is gone from the ground", async () => {
    const warn = console.warn, err = console.error; console.warn = () => {}; console.error = () => {};
    try { const db = mem(), env = { PROMIS_PLAY_SECRET: "test-secret-for-play" }; let t = 1_800_000_000_000, calls = [];
      /* the Lab's part: what the world asks its page is asked of the authority, and the answer is sent back in */
      const pump = async () => { const q = (globalThis.__pkPosted || []).splice(0); for (const m of q) { if (!m || m.type !== "promis-play-call") continue; const [method, action] = String(m.call).split(" "); calls.push(m.call); const r = await playCall(GAME, action, method, m.req, {}, ADA, { db, env, now: (t += 1500) }); globalThis.dispatchEvent({ type: "message", data: { type: "promis-play-reply", id: m.id, ok: r.status === 200, status: r.status, data: r.status === 200 ? r.body : null, failure: r.status === 200 ? null : r.body } }); } };
      const open = async () => { const E = await loadEngine(), bp = plan(WORDS); bp.life = { foes: [], rules: { script: shapeFor(WORDS, { spawn: bp.spawn, size: bp.size }, [], 0, { twist: "none" }).script } }; const w = await E.kit.blueprintWorld(bp, {}); return w; };
      const run = async (n) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(100); R.loopFn(now()); if (i % 5 === 4) { await flush(); await pump(); await flush(); } } };
      /* the first device */
      const A = await open(); await run(20); const gA = A.life.game, partsA = gA.entities().filter((e) => e.kind === "pickup" && e.def.tag === "part"); expect(partsA.length).toBe(5);
      for (const p of partsA.slice(0, 2)) { A.ctl.place(p.x, A.land.heightAt(p.x, p.z) + 0.6, p.z, 0); await run(6); } expect(gA.state.parts).toBe(2); const gone = partsA.slice(0, 2).map((p) => p.id);
      for (let i = 0; i < 40 && !calls.includes("POST save"); i++) await run(10); expect(calls, "the world saved its game through the authority").toContain("POST save");
      const kept = await playCall(GAME, "save", "GET", null, {}, ADA, { db, env, now: t }); expect(kept.body.save && kept.body.save.data, "the server holds it").toBeTruthy();
      if (A.dispose) try { A.dispose(); } catch (e) {} for (const k in globalThis.__pkListeners || {}) globalThis.__pkListeners[k].length = 0;
      /* another device: nothing of this game is kept on it */
      try { globalThis.localStorage.clear(); } catch (e) {} calls = []; (globalThis.__pkPosted || []).length = 0;
      const B = await open(); const gB0 = B.life.game; expect(gB0.state.parts, "it starts as new").toBe(0);
      for (let i = 0; i < 30 && B.life.game.state.parts !== 2; i++) await run(10);
      const gB = B.life.game; expect(calls, "it asked the authority for the game").toContain("GET save"); expect(gB.state.parts, "the count is where it was").toBe(2);
      const left = gB.entities().filter((e) => e.kind === "pickup" && e.def.tag === "part" && e.alive !== false).map((e) => e.id); expect(left.length, "what was gathered is not on the ground again").toBe(3); for (const id of gone) expect(left).not.toContain(id);
      /* and the game can be finished from there */
      for (const id of left) { const p = gB.entities().find((e) => e.id === id); B.ctl.place(p.x, B.land.heightAt(p.x, p.z) + 0.6, p.z, 0); await run(6); } const z = gB.core.zones.get("machine"); B.ctl.place(z.x, B.land.heightAt(z.x, z.z) + 0.6, z.z, 0); await run(8); expect(gB.over).toBe("won");
    } finally { console.warn = warn; console.error = err; for (const k in globalThis.__pkListeners || {}) globalThis.__pkListeners[k].length = 0; } }, 150000);
});

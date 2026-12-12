// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Eight games written as rules, each played to its end in a real world built in node: a scripted player wins it, an idle or careless one
   loses it where it can be lost, and when the rules are taken away nothing is left behind. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { rulesForGenre, validateRules, GENRES } from "@/lib/creation/rules";

const plan = (prompt, env = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const timers = (s, f) => { const c = JSON.parse(JSON.stringify(s)); for (const r of c.rules) for (const a of r.do) if (a.a === "timer") a.s = f(a.name, a.s); return c; };

describe("eight games as rules, played in a real world", () => {
  it("each is won by a player who plays it, lost where it can be lost, and leaves nothing behind", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const H = (x, z) => w.land.heightAt(x, z), W = { spawn: { x: s0.x, z: s0.z }, size: bp.size };
      const count = () => { let n = 0; w.scene.traverse(() => n++); return n; }, base = count(), go = async (x, z, n = 3) => { w.ctl.place(x, H(x, z) + 0.6, z, 0); await tick(n); }, finite = (g) => { for (const v of Object.values(g.state)) expect(Number.isFinite(v)).toBe(true); const b = w.ctl.body; expect([b.x, b.y, b.z].every(Number.isFinite)).toBe(true); };
      const start = async (script) => { await go(s0.x, s0.z); await w.applyLife({ rules: { script } }); await tick(4); const g = w.life.game; expect(g, "the life has its rules").toBeTruthy(); return g; }, zone = (g, id) => g.core.zones.get(id), thing = (g, id) => g.entities().find((e) => e.id === id);
      const wave = async (g, tag, wait = 200) => { let killed = 0; for (let i = 0; i < wait; i++) { const fs2 = w.life.foes.filter((f) => f.rule && f.alive && f.rule.tags.includes(tag)); if (fs2.length && !g.entities().some((e) => e.pending)) { for (const f of fs2) { f.hurt(99999); killed++; } await tick(4); return killed; } await tick(2); } return killed; };
      const play = { 
        race: async (g) => { for (let lap = 0; lap < 3; lap++) for (let i = 1; i <= 6; i++) { const z = zone(g, `cp${i}`); await go(z.x, z.z); } expect(g.state.lap).toBe(3); },
        waves: async (g) => { let k = 0; for (let i = 0; i < 5 && !g.over; i++) k += await wave(g, "wave"); expect(k, "foes really came and fell").toBeGreaterThanOrEqual(10); await tick(6); },
        deliver: async (g) => { for (const e of g.entities().filter((q) => q.tags.includes("parcel")).slice()) await go(e.x, e.z); expect(g.state.carrying).toBe(5); const d = zone(g, "depot"); await go(d.x, d.z); },
        survive: async (g) => { await tick(70); },
        stealth: async (g) => { const v = zone(g, "vault"); await go(v.x, v.z); },
        ctf: async (g) => { const h = zone(g, "home"); for (let i = 0; i < 3; i++) { const f = thing(g, "flag"); await go(f.home[0] + 0.5, f.home[1]); expect(g.core.carried, "the flag is carried").toBeTruthy(); await go(h.x + 20, h.z + 20); await go(h.x, h.z); } },
        farm: async (g) => { const m = zone(g, "market"); for (let r = 0; r < 2; r++) { for (let i = 1; i <= 6; i++) { const c = thing(g, `crop${i}`); await go(c.x + 0.6, c.z); expect(g.interact(), "a ripe crop is harvested").toBe(true); expect(g.interact(), "and not twice").toBe(false); } await go(m.x + 20, m.z); await go(m.x, m.z); await tick(30); } },
        puzzle: async (g) => { const at = async (id) => { const s = thing(g, id); await go(s.x + 0.6, s.z); return g.interact(); }; await at("sw2"); expect(g.state.on, "a wrong lever does nothing good").toBe(0); await at("sw1"); await at("sw3"); expect(g.state.on, "out of order: all spring back").toBe(0); await at("sw1"); await at("sw2"); await at("sw3"); expect(g.state.on).toBe(3); expect(thing(g, "gate").open).toBe(true); const v = zone(g, "vault"); await go(v.x, v.z); } };
      const lose = { race: "clock", deliver: "clock", ctf: "clock", waves: "down", survive: "down", stealth: "seen" };
      for (const genre of GENRES) { const full = validateRules(rulesForGenre(genre, W), W).script, fast = timers(full, (name, s) => (name === "next" ? 1 : name === "survive" ? 3 : s)), farm = genre === "farm" ? JSON.parse(JSON.stringify(fast).replace('"a":"cool","tag":"$it","s":12', '"a":"cool","tag":"$it","s":1')) : fast;
        let g = await start(farm); await play[genre](g); await tick(4); expect(g.over, `${genre} is won by playing it`).toBe("won"); finite(g);
        if (lose[genre]) { g = await start(timers(full, (name, s) => (lose[genre] === "clock" && ["race", "run", "match"].includes(name) ? 2 : s))); if (lose[genre] === "down") g.emit("down"); else if (lose[genre] === "seen") { await tick(20); const guard = thing(g, "g1"); await go(guard.x, guard.z + 0.3, 6); } else await tick(60); expect(g.over, `${genre} can be lost`).toBe("lost"); await tick(lose[genre] === "clock" ? 45 : 66); expect(g.over, `${genre} starts again after a loss`).toBeNull(); finite(g); }
        await w.applyLife(null); await tick(6); expect(count(), `${genre} leaves nothing in the world`).toBe(base); }
    } finally { done(); } }, 170000);
});

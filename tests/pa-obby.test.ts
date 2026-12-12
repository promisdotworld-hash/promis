// @ts-nocheck
/* POLISH-A, kit 4 (the obby): gems give something (a gem star for a run that takes them all, and unlocks kept across runs: a spark trail, a
   halo, gold trims), the pads are dressed with trims by the course's theme, the torture walker (keys held, the controller's own stride) runs
   the course's walk links both ways and across every pad, and the hero's drop shadow is a proper soft blob on the piece under the feet.
   Fails on the code before it: a gem only counted, nothing was kept or unlocked and there was no gem star; a pad was a bare box; the shadow
   was a hard disc read from the land under the course (hidden over most of the course, 90 m down). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key, calibrate, runTo } from "./harness/torture-walker.mjs";
import { OBBY } from "@/lib/kits/obby";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
async function world(words) { const bp = OBBY.apply(planFor(words).bp, words); const E = await loadEngine(); try { E.G?.localStorage?.clear?.(); globalThis.localStorage?.clear?.(); } catch (e) {} const w = await E.kit.blueprintWorld(bp, {}); await tick(30); return w; }
const src = fs.readFileSync("engine/src/99994a-obby.js", "utf8"), core = new Function(src + "; return { pkObbyUnlocks: typeof pkObbyUnlocks === 'function' ? pkObbyUnlocks : null, pkObbyTrimPlan: typeof pkObbyTrimPlan === 'function' ? pkObbyTrimPlan : null };")();

describe("POLISH-A: obby", () => {
  it("gems unlock a trail, a halo and gold trims across runs, and a run that takes every gem earns the gem star", async () => { await quiet(async () => {
    expect(core.pkObbyUnlocks).toBeTypeOf("function"); expect(core.pkObbyUnlocks(1, 6).map((u) => u.id)).toEqual([]); expect(core.pkObbyUnlocks(2, 6).map((u) => u.id)).toEqual(["trail"]); expect(core.pkObbyUnlocks(6, 6).map((u) => u.id)).toEqual(["trail", "halo", "gold"]);
    const w = await world("a rainbow obstacle course in the clouds"), o = w.obby, c = w.ctl, b = c.body, gems = [...o.gems.values()]; expect(gems.length).toBeGreaterThan(1); expect(o.unlocks).toEqual([]);
    o.state.running = true; for (const gq of gems) { c.place(o.origin.x + gq.g.x, o.origin.y + gq.g.y - 0.9, o.origin.z + gq.g.z, 0); b.vy = 0; o.step(1 / 60); }
    expect(o.state.gems).toBe(gems.length); expect(o.unlocks).toEqual(["trail", "halo", "gold"]); expect(o.fx.trail.length).toBeGreaterThan(0); expect(!!o.fx.halo).toBe(true); expect(o.trimPlan.color).toBe("#ffcf3a");
    expect(JSON.parse(globalThis.localStorage.getItem(Object.keys(globalThis.localStorage).find?.((k) => k.endsWith(":gems")) || "") || "null") || [...o.ever]).toHaveLength(gems.length);
    const fin = o.course.pieces.find((p) => p.kind === "finish"), t = o.top(fin); c.place(t.x, t.y + 0.02, t.z, 0); b.onGround = true; b.vy = 0; o.step(1 / 60);
    expect(o.state.finished).toBe(true); expect(o.state.gemStar).toBe(true); expect(o.hudText()).toContain("&#9670;");
  }); }, 120000);
  it("pads wear trims by theme (studs for candy, posts for jungle, glow for lava and neon) that ride with their piece", async () => { await quiet(async () => {
    const P = core.pkObbyTrimPlan; expect(P).toBeTypeOf("function"); expect(P("candy", {}).corner).toBe("studs"); expect(P("jungle", {}).corner).toBe("posts"); expect(P("lava", {}).glow).toBe(true); expect(P("clouds", {}).color).not.toBe(P("lava", {}).color);
    const w = await world("a lava parkour tower with moving platforms"), o = w.obby, pads = [...o.pieces.values()].filter((q) => q.mesh && q.box && q.p.kind !== "wall");
    expect(o.trims.length).toBeGreaterThanOrEqual(pads.length); for (const q of pads) { const tr = q.mesh.children.filter((m) => m.userData.trim); expect(tr.length, q.p.id).toBe(1); expect(tr[0].userData.trimParts, q.p.id).toBeGreaterThanOrEqual(4); } /* C10: one merged trim mesh per pad (one draw), still at least four strips in it */
    const mv = pads.find((q) => q.p.move); if (mv) { const tr = mv.mesh.children.find((m) => m.userData.trim); expect(tr.parent).toBe(mv.mesh); }
  }); }, 120000);
  it("the torture walker runs the course: every walk link both ways and across every pad with the keys held, never stuck, never thrown, never wedged", async () => { await quiet(async () => {
    const out = [];
    for (const words of ["a rainbow obstacle course in the clouds", "an obby through a candy factory"]) {
      const w = await world(words), o = w.obby, c = w.ctl, b = c.body, gAt = (x, z, y) => w.phys.groundAt(x, z, y); o.paused = true;
      const st = o.course.pieces.find((p) => p.kind === "start"), t0 = o.top(st); c.place(t0.x, t0.y + 0.05, t0.z, 0); await tick(10); const cal = await calibrate(c);
      const legs = []; for (const e of o.course.edges.filter((q) => q.kind === "walk")) { const a = o.course.pieces.find((p) => p.id === e.from), z = o.course.pieces.find((p) => p.id === e.to); if (a && z) { legs.push([a, z]); legs.push([z, a]); } }
      for (const p of o.course.pieces.filter((q) => ["pad", "check", "start", "finish", "belt"].includes(q.kind) && !q.move)) { const t = o.top(p), along = p.w >= p.d, m = Math.max(0.6, (along ? p.w : p.d) / 2 - 0.8); legs.push([{ ...p, at: along ? [t.x - m, t.z] : [t.x, t.z - m] }, { ...p, at: along ? [t.x + m, t.z] : [t.x, t.z + m] }]); }
      let ran = 0, arrived = 0, stuck = 0, launch = 0; const bad = [];
      for (const [a, z] of legs.slice(0, 40)) { const ta = a.at ? { x: a.at[0], z: a.at[1], y: o.top(a).y } : o.top(a), tz = z.at ? { x: z.at[0], z: z.at[1] } : o.top(z);
        c.place(ta.x, ta.y + 0.05, ta.z, 0); b.vx = b.vy = b.vz = 0; await tick(8); const ev = await runTo(w, cal, tz.x, tz.z, { groundAt: gAt, sprint: false, near: 0.7, max: 400 }); ran++; if (ev.arrived) arrived++; stuck += ev.stuck; launch += ev.launch; if (!ev.arrived || ev.stuck || ev.launch) bad.push([a.id, z.id, ev.arrived, ev.stuck, ev.launch, ev.at.slice(0, 2)]); }
      await tick(20); const v = w.validate(), wedged = v.problems.filter((q) => /inside something solid/.test(q)).length; out.push([words, ran, arrived, stuck, launch, wedged]);
      expect(ran, words).toBeGreaterThan(5); expect(bad, words).toEqual([]); expect(wedged, words).toBe(0); }
    globalThis.__paObbyRuns = out;
  }); }, 175000);
  it("the drop shadow is a soft blob on the piece under the feet, smaller and fainter the higher the jump, gone over a drop", async () => { await quiet(async () => {
    const w = await world("a rainbow obstacle course in the clouds"), o = w.obby, c = w.ctl, b = c.body, sh = o.shadow; expect(sh.userData.blob).toBe(true);
    expect(!!sh.material.alphaMap).toBe(true); expect(sh.material.polygonOffset).toBe(true); expect(sh.material.depthWrite).toBe(false);
    const img = sh.material.alphaMap.image, N = img.width, a = (i, j) => img.data[(j * N + i) * 4 + 3]; expect(a(N / 2, N / 2)).toBeGreaterThan(200); expect(a(1, N / 2)).toBeLessThan(20); expect(a(Math.round(N * 0.75), N / 2)).toBeGreaterThan(20); /* soft: full in the middle, fading, nothing at the rim */
    o.paused = false; const st = o.course.pieces.find((p) => p.kind === "start"), t = o.top(st); c.place(t.x, t.y + 0.05, t.z, 0); await tick(20);
    expect(sh.visible).toBe(true); expect(Math.abs(sh.position.y - t.y)).toBeLessThan(0.1); const s0 = sh.scale.x, o0 = sh.material.opacity;
    c.place(t.x, t.y + 5, t.z, 0); o.step(1 / 60); expect(sh.visible).toBe(true); expect(Math.abs(sh.position.y - t.y)).toBeLessThan(0.1); expect(sh.scale.x).toBeLessThan(s0); expect(sh.material.opacity).toBeLessThan(o0);
    const all = [...o.pieces.values()].filter((q) => q.box); let gap = null; for (let k = 1; k < 40 && !gap; k++) { const x = t.x + k * 1.5, z = t.z; if (!all.some((q) => x > q.box.min.x - 1 && x < q.box.max.x + 1 && z > q.box.min.z - 1 && z < q.box.max.z + 1)) gap = { x, z }; }
    if (gap) { o.paused = true; c.place(gap.x, t.y + 1, gap.z, 0); b.vy = 0; o.paused = false; o.step(1 / 60); expect(sh.visible).toBe(false); }
  }); }, 120000);
});

// @ts-nocheck
/* Front L1: people live. A person of the world has a day of their own (they walk to each of their places and stay a while), greets the hero
   once by their role, turns to the hero, and the one who gives the game speaks by its stage and says it is done when it is won. A person no
   library figure honestly plays in this place is drawn by the engine, dressed as people of the place dress. Fails on the code before: there was
   no plain figure (pkPlainFigure did not exist), no routine, no greeting and no stage lines. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
const lib = (T) => new Function("THREE", fs.readFileSync("engine/src/99999b7-plain-figure.js", "utf8") + "; return { pkPlainFigure, pkPlainCulture };")(T);
const box = (T, g) => { g.updateMatrixWorld(true); return new T.Box3().setFromObject(g); };

describe("the engine's plain person", () => {
  it("is a person's height, dressed for the place, and walks with its arms and legs at its pace", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T);
    expect(L.pkPlainCulture("a desert canyon with a river")).toBe("desert"); expect(L.pkPlainCulture("a space station")).toBe("space"); expect(L.pkPlainCulture("a samurai castle town")).toBe("japan");
    const f = L.pkPlainFigure({ culture: "desert", id: "npc-1", height: 1.75 }), b = box(T, f.group), h = b.max.y - b.min.y;
    expect(h).toBeGreaterThan(1.6); expect(h).toBeLessThan(1.95); expect(f.culture).toBe("desert"); expect(f.plain).toBe(true);
    const legAt = () => { let r = 0; f.group.traverse((o) => { if (o.isGroup && o !== f.group && Math.abs(o.position.y - 0.86) < 0.01) r += Math.abs(o.rotation.x); }); return r; };
    for (let i = 0; i < 10; i++) f.animate(1 / 30, 0); const still = legAt(); let walk = 0; for (let i = 0; i < 30; i++) { f.animate(1 / 30, 0.6); walk = Math.max(walk, legAt()); }
    expect(still).toBeLessThan(0.02); expect(walk).toBeGreaterThan(0.3);
    const a = L.pkPlainFigure({ culture: "space", id: "a" }), d = L.pkPlainFigure({ culture: "desert", id: "a" }); const cols = (g) => { const s = new Set(); g.traverse((o) => { if (o.isMesh) s.add(o.material.color.getHexString()); }); return [...s].sort().join(); };
    expect(cols(a.group)).not.toBe(cols(d.group)); /* dressed differently by place */
  });
});

describe("in a world, a person keeps a day, greets once by role and speaks by the game's stage", () => {
  it("walks between their places, greets the hero once when near, and is drawn plain where no figure fits", async () => {
    const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try {
      const E = await loadEngine(), bp = planFor("a desert canyon with a river").bp, sx = bp.spawn.x, sz = bp.spawn.z;
      bp.life = { ...(bp.life || {}), npcs: [{ id: "npc-1", name: "Sefa", role: "water seller", x: sx + 30, z: sz + 30, lines: ["Two coins a skin."], greet: "Come closer, traveller, have a look.", wander: 2, routine: [[sx + 30, sz + 30], [sx + 18, sz + 30]], hold0: 0.5, asset: { route: "procedural", builder: "person:desert" } }] };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(30);
      let fig = null; w.scene.traverse((o) => { if (!fig && o.userData && o.userData.npc === "npc-1") fig = o; }); expect(fig).toBeTruthy(); expect(fig.userData.plain).toBe("desert");
      const x0 = fig.position.x; let minX = x0; for (let i = 0; i < 60; i++) { await tick(30); minX = Math.min(minX, fig.position.x); } /* C7: 30 s of game time; the 20 s window was only long enough while real time leaked into the clock */
      expect(x0 - minX).toBeGreaterThan(4); /* it walked toward its second place */
      const texts = () => { const out = []; const walk = (el) => { if (!el) return; if (typeof el.textContent === "string" && el.textContent) out.push(el.textContent); for (const c of el.children || el.childNodes || []) walk(c); }; walk(globalThis.document.body); return out.join(" | "); };
      w.ctl.place(fig.position.x + 2, fig.position.y + 0.5, fig.position.z); await tick(20);
      expect(texts()).toMatch(/Sefa: Come closer, traveller/);
    } finally { console.warn = w0; console.error = e0; } }, 150000);
  it("the giver's lines follow the goal's stage, start over at a new stage, and say it is done when won (source)", () => {
    const src = fs.readFileSync("engine/src/99999b-world-life.js", "utf8");
    expect(src).toMatch(/if \(ruler && ruler\.over === "won" && n\.done\) return n\.done/);
    expect(src).toMatch(/if \(p\.stageAt !== k\) \{ p\.stageAt = k; p\.line = 0; \}/);
    expect(src).toMatch(/if \(ob !== lastObj\) \{ if \(lastObj != null && ob\) stageNo\+\+; lastObj = ob; \}/);
  });
});

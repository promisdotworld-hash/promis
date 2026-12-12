// @ts-nocheck
/* Front POLISH-B: the horde's leftovers from K5. The boss has attacks of its own (a slam, a charge, a volley), each shown on the ground for
   at least 0.8 s before it lands, and a hero who steps out of the slam's ring on the warning takes nothing; the level-up cards are picked by a
   tap and by a gamepad (left, right, A) as well as by keys; a high follow camera is switched on by V. Fails on the code before it: the boss
   had no attacks (S.boss was missing), the cards were one block of text with no element to tap, no gamepad was read, and there was no V. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { HORDE } from "@/lib/kits/horde";
import { keysOf } from "@/lib/kits";

const K = () => new Function(fs.readFileSync("engine/src/99993a-horde.js", "utf8") + "; return { pkHordeSim };")();
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const bossOf = (S) => { for (let i = 0; i < S.MF; i++) if (S.falive[i] && S.ftype[i] === 4) return i; return -1; };
const put = (S, i, d, a) => { S.hero.x = S.fx[i] + Math.sin(a) * d; S.hero.z = S.fz[i] + Math.cos(a) * d; const dc = Math.hypot(S.hero.x - S.cx, S.hero.z - S.cz); if (dc > S.R - 1) { S.hero.x = S.fx[i] - Math.sin(a) * d; S.hero.z = S.fz[i] - Math.cos(a) * d; } };

describe("front POLISH-B: the horde", () => {
  it("the boss slams, charges and fires a volley, each telegraphed on the ground for at least 0.8 s, and it stands still while winding up", () => {
    const S = K().pkHordeSim({ R: 50, seed: 3, ownHero: true, blocks: [], boss: 4, dawn: 9999 }); S.weapons.length = 0; S.hero.maxHp = S.hero.hp = 1e9;
    const dists = [3, 9, 18]; let n = 0, still = true, wind = null;
    for (let k = 0; k < 20 * 90 && !S.over; k++) {
      const b = bossOf(S); if (b >= 0 && S.boss.phase === "idle" && S.boss.wait < 0.06) put(S, b, dists[n++ % 3], n * 1.3);
      S.step(1 / 20);
      if (b >= 0 && S.boss.phase === "wind") { if (!wind) wind = { x: S.fx[b], z: S.fz[b] }; else if (Math.hypot(S.fx[b] - wind.x, S.fz[b] - wind.z) > 0.01) still = false; } else wind = null;
    }
    const kinds = new Set(S.boss.log.map((e) => e.kind)); expect([...kinds].sort()).toEqual(["charge", "slam", "volley"]);
    for (const e of S.boss.log) expect(e.landAt - e.warnAt).toBeGreaterThanOrEqual(0.8);
    expect(S.boss.hits.slam).toBeGreaterThan(0); expect(S.boss.hits.charge).toBeGreaterThan(0); expect(S.boss.hits.volley).toBeGreaterThan(0); expect(still).toBe(true);
  });

  it("a hero who steps out of the slam's ring on its warning takes nothing from it", () => {
    const S = K().pkHordeSim({ R: 50, seed: 5, ownHero: true, blocks: [], boss: 4, dawn: 9999 }); S.weapons.length = 0; S.hero.maxHp = S.hero.hp = 1e9;
    for (let k = 0; k < 20 * 60 && !S.over; k++) { const b = bossOf(S);
      if (b >= 0 && S.boss.phase === "idle") put(S, b, 3, 0.5); if (b >= 0 && S.events.tele && S.events.tele.kind === "slam") { S.hero.x = S.events.tele.x + 10; S.hero.z = S.events.tele.z; }
      S.step(1 / 20); }
    expect(S.boss.log.filter((e) => e.kind === "slam").length).toBeGreaterThanOrEqual(3); expect(S.boss.hits.slam).toBe(0);
  });

  it("in a world: the telegraph is drawn, a card is taken by a tap and by a gamepad, and V gives a high follow camera", async () => { await quiet(async () => {
    const words = "survive the zombie night in a neon city", bp = HORDE.apply(planFor(words).bp, words); bp.horde.boss = 3; const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10);
    const H = w.horde, S = () => H.sim; S().hero.hp = S().hero.maxHp = 1e9; S().weapons.length = 1;
    const feed = () => { const s = S(); s.galive[0] = 1; s.gx[0] = s.hero.x; s.gz[0] = s.hero.z; s.gv[0] = s.next + 1; s.gems++; };
    /* a tap on the second card */
    feed(); for (let k = 0; k < 20 && !S().pending; k++) await tick(1); expect(S().pending).toBeTruthy(); await tick(1);
    expect(H.cardEls.length).toBe(S().pending.length); const lv = S().level, picked = S().pending[1]; H.cardEls[1].onpointerdown({ preventDefault() {} }); expect(S().pending).toBe(null); expect(S().level).toBe(lv);
    expect(S().weapons.some((x) => x.id === picked.id) || S().passives[picked.id] > 0 || picked.kind === "evo").toBe(true);
    /* a gamepad: right, then A */
    const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }, g0 = navigator.getGamepads; navigator.getGamepads = () => [pad];
    try { feed(); for (let k = 0; k < 20 && !S().pending; k++) await tick(1); expect(S().pending).toBeTruthy(); await tick(1);
      pad.buttons[15].pressed = true; await tick(1); pad.buttons[15].pressed = false; await tick(1); expect(H.cardSel).toBe(1);
      pad.buttons[0].pressed = true; await tick(1); pad.buttons[0].pressed = false; await tick(1); expect(S().pending).toBe(null); } finally { navigator.getGamepads = g0; }
    /* the boss comes and its telegraph shows on the ground */
    let seen = null; for (let k = 0; k < 60 * 20 && !seen; k++) { await tick(1, 1000 / 60); if (H.teleShown) seen = H.teleShown; }
    expect(seen).toBeTruthy(); expect(H.teleMesh[seen].visible).toBe(true);
    /* V: the high follow camera */
    expect(keysOf("horde").some((k) => k.code === "KeyV")).toBe(true);
    key("keydown", "KeyV"); key("keyup", "KeyV"); await tick(3); const c = w.camera, b = w.ctl.body; expect(H.camHigh).toBe(true); expect(w.ctl.camOwned).toBe(true); expect(c.position.y - b.y).toBeGreaterThan(12);
    key("keydown", "KeyV"); key("keyup", "KeyV"); await tick(3); expect(w.ctl.camOwned).toBe(false);
  }); }, 160000);
});

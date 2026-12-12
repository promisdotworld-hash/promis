// @ts-nocheck
/* Front UX: every kit says what its keys do; a world that plays as a kit shows a key strip at the bottom left when it starts, fading after
   8 s of play and back on "?" (and H when the kit does not use H); on touch screens the main actions are buttons. A kit that draws its own goal
   owns the goal panel: the world's quest box and the rules card stand down. The strip never covers a goal panel.
   Fails on the code before it: kits had no keys and there was no strip. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { KITS, KIT_KEYS, keysOf, applyKit } from "@/lib/kits";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const all = (el, out = []) => { for (const c of el.children || []) { out.push(c); all(c, out); } return out; };
const css = (el) => String((el && el.style && el.style.cssText) || "");

describe("front UX: kit keys", () => {
  it("every registered kit has keys, with 1 to 5 tap actions that send a key", () => {
    const ids = Object.keys(KITS); expect(ids.length).toBeGreaterThanOrEqual(12);
    for (const id of ids) {
      const k = keysOf(id); expect(k.length, id).toBeGreaterThanOrEqual(2);
      for (const x of k) { expect(x.key.trim().length, id).toBeGreaterThan(0); expect(x.does.trim().length, id).toBeGreaterThan(0); expect(/\u2014/.test(x.does), id).toBe(false); }
      const taps = k.filter((x) => x.tap); expect(taps.length, id).toBeGreaterThanOrEqual(1); expect(taps.length, id).toBeLessThanOrEqual(5);
      for (const t of taps) expect(t.code, id).toMatch(/^(Key[A-Z]|Digit\d|Space|Tab|ShiftLeft)$/);
      expect(KITS[id].keys).toBe(k);
    }
    expect(Object.keys(KIT_KEYS).sort()).toEqual(ids.sort());
  });

  it("applyKit puts the kit's keys on the world", () => {
    const words = "survive the zombie night in a neon city", bp = applyKit(planFor(words).bp, words);
    expect(bp.kit).toBe("horde"); expect(bp.kitKeys).toEqual(keysOf("horde"));
  });

  it("the strip sits bottom left, clear of every goal panel (nominal 1280 x 720)", () => {
    const src = fs.readFileSync("engine/src/99990u-kit-ui.js", "utf8"), strip = /pk-kit-keys[\s\S]*?cssText = "([^"]+)"/.exec(src)[1];
    const n = (re) => +((re.exec(strip) || [])[1] ?? NaN), left = n(/left:(\d+)px/), bottom = n(/\+ (\d+)px\)/), maxH = n(/max-height:(\d+)px/), maxW = Math.min(0.3 * 1280, n(/(\d+)px\);max-height/));
    const S = { x0: left, x1: left + maxW, y0: 720 - bottom - maxH, y1: 720 - bottom };
    const hit = (r) => !(r.x1 <= S.x0 || r.x0 >= S.x1 || r.y1 <= S.y0 || r.y0 >= S.y1);
    /* goal panels: the world's quest box and rules card (right), the kits' panels across the top, and the farm and western lines bottom left at 96 px */
    const panels = [{ x0: 964, x1: 1264, y0: 84, y1: 400 }, { x0: 1024, x1: 1264, y0: 196, y1: 420 }, { x0: 340, x1: 940, y0: 0, y1: 160 }];
    for (const f of ["engine/src/99992a-western.js", "engine/src/99991f-farm.js"]) { const s = fs.readFileSync(f, "utf8"), b = +/bottom:(\d+)px/.exec(s)[1]; panels.push({ x0: 16, x1: 520, y0: 720 - b - 120, y1: 720 - b }); }
    for (const p of panels) expect(hit(p), JSON.stringify(p)).toBe(false);
  });

  it("in a world: the strip shows on start, fades after 8 s of play, comes back on ? and H; the kit owns the goal panel", async () => { await quiet(async () => {
    const words = "survive the zombie night in a neon city", bp = applyKit(planFor(words).bp, words), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10);
    const ui = w.kitUi; expect(ui).toBeTruthy(); expect(ui.keys.length).toBeGreaterThan(1); expect(ui.usesH).toBe(false);
    const els = all(globalThis.document.body), strip = els.find((e) => e.className === "pk-kit-keys");
    expect(strip).toBeTruthy(); expect(String(strip.innerHTML)).toMatch(/upgrade/); expect(ui.visible()).toBe(true);
    await tick(60 * 7); expect(ui.visible()).toBe(true);
    await tick(60 * 2); expect(ui.visible()).toBe(false); expect(String(ui.button.style.opacity)).toBe("1");
    key("keydown", "KeyH"); key("keyup", "KeyH"); await tick(1); expect(ui.visible()).toBe(true);
    await tick(60 * 9); expect(ui.visible()).toBe(false);
    key("keydown", "Slash"); await tick(1); expect(ui.visible()).toBe(true);
    await tick(60 * 9); ui.button.dispatchEvent({ type: "click", preventDefault() {} }); await tick(1); expect(ui.visible()).toBe(true);
    /* the horde draws its own goal: the world's quest box and the rules card are hidden */
    expect(globalThis.__pkKitHud).toBe("horde");
    const quest = els.find((e) => /right:16px;top:calc\(env\(safe-area-inset-top,0px\) \+ 84px\)/.test(css(e)));
    if (quest) expect(quest.style.display).toBe("none");
    const card = all(globalThis.document.body).find((e) => e.className === "pk-rules"); if (card) expect(card.style.display).toBe("none");
  }); }, 120000);

  it("a kit that uses H keeps H for itself (western whistles): the strip comes back on ? only", async () => { await quiet(async () => {
    const words = "a frontier town in the wild west with my horse", bp = applyKit(planFor(words).bp, words); expect(bp.kit).toBe("western");
    const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); const ui = w.kitUi;
    expect(ui.usesH).toBe(true); await tick(60 * 9); expect(ui.visible()).toBe(false);
    key("keydown", "KeyH"); key("keyup", "KeyH"); await tick(1); expect(ui.visible()).toBe(false);
    key("keydown", "Slash"); await tick(1); expect(ui.visible()).toBe(true);
    /* western is an open kit: the world's own goal panel stays */
    expect(globalThis.__pkKitHud || null).toBe(null);
  }); }, 120000);
});

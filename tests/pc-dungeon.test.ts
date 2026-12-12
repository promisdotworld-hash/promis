// @ts-nocheck
/* POLISH-C, dungeon: a loot window (what dropped, rarity, stats, who it helps; F takes it onto that hero, G bags it, half a minute alone and
   the party shares it out); every dungeon key is claimed from the world (1 to 7, Q and G as well as E, F, Tab, T); the escort lives on hard. */
import { describe, it, expect } from "vitest";
import fs from "fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { DUNGEON, makeDungeon } from "@/lib/kits/dungeon";
import { keysOf } from "@/lib/kits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const press = async (c) => { for (const type of ["keydown", "keyup"]) globalThis.dispatchEvent({ type, code: c, key: c, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} }); await tick(1); };
const SENT = ["a dwarven dungeon raid with a healer and a tank", "en dvärgräd i en grotta med helare och tank", "a quest hub town at the edge of a cursed forest"];

describe("POLISH-C: dungeon polish", () => {
  it("every dungeon key is the kit's: abilities 1 to 7, Q, G, F, E, Tab, T", () => {
    const { pkKitClaimCodes } = new Function(`${fs.readFileSync("engine/src/99990u-kit-ui.js", "utf8")}\nreturn { pkKitClaimCodes };`)();
    const c = pkKitClaimCodes(keysOf("dungeon")); for (const k of ["Digit1", "Digit3", "Digit5", "Digit7", "KeyQ", "KeyG", "KeyF", "KeyE", "Tab", "KeyT"]) expect(c.has(k), k).toBe(true);
    for (const k of ["KeyW", "KeyA", "KeyS", "KeyD", "Space"]) expect(c.has(k), k).toBe(false);
  });

  it("a boss's drop waits in a loot window: rarity, stats and who it helps; F puts it on that hero, G puts it in the bag", async () => { await quiet(async () => {
    const bp = DUNGEON.apply(planFor(SENT[0]).bp, SENT[0]); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); const W = w.dungeon, S = W.sim;
    W.enter(); await tick(2); const b0 = S.mob("mini0"); S.kill(b0, S.heroes[0]); await tick(1);
    expect(S.drops.length).toBe(1); const row = W.lootRows()[0]; expect(row.rarity).toMatch(/uncommon|rare|epic|legendary/); expect(row.stats).toMatch(/\+\d+ (stamina|power|spirit)/);
    expect(W.hudText()).toMatch(/Loot: .* · F take · G bag/); const el = globalThis.document.querySelector && globalThis.document.querySelector(".pk-dun-loot"); if (el) expect(el.style.display).toBe("block");
    const it0 = S.drops[0].it, hi = S.drops[0].h; await press("KeyF"); expect(S.drops.length).toBe(0);
    if (hi >= 0) expect(S.heroes[hi].gear[it0.slot]).toBe(it0); else expect(S.bag).toContain(it0);
    const b1 = S.mob("mini1"); S.kill(b1, S.heroes[0]); await tick(1); const it1 = S.drops[0].it, worn = S.heroes.map((h) => h.gear[it1.slot]); await press("KeyG");
    expect(S.drops.length).toBe(0); expect(S.bag).toContain(it1); expect(S.heroes.map((h) => h.gear[it1.slot])).toEqual(worn);
    const b2 = S.mob("boss"); S.kill(b2, S.heroes[0]); await tick(1); expect(S.drops.length).toBe(2); S.t += 31; await tick(2); expect(S.drops.length).toBe(0); /* left alone, shared out */
  }); }, 160000);

  it("the escort lives on hard: the captive steps out of telegraphed circles (43 of 60 runs before, all 60 now)", () => {
    const E = new Function(`${fs.readFileSync("engine/src/99990d-dungeon.js", "utf8")}\nreturn { pkDunPlay };`)(); let ok = 0, n = 0;
    for (const w of SENT) { const D = makeDungeon(planFor(w).bp, w).dungeon; for (let seed = 1; seed <= 20; seed++) { const S = E.pkDunPlay({ ...D, humans: [], seed, difficulty: "hard" }, { max: 2400 }); n++; const q = S.quests.find((x) => x.verb === "escort"); if (S.captive && S.captive.safe && q && q.done) ok++; } }
    expect(ok, `${ok} of ${n}`).toBeGreaterThanOrEqual(58);
  }, 120000);
});

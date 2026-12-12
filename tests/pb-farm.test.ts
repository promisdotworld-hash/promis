// @ts-nocheck
/* Front POLISH-B: the farm's leftovers from K7. The key help (front UX) names every key the farm answers and nothing it does not, and the
   shop now has a key (B buys one of the seed in hand); the shop's stock runs out and is full again each morning; the world's own people
   (L1's voice) become the neighbours with their own lines when the plan holds them, and the neighbour's line comes from those lines.
   Fails on the code before it: there was no key to buy at the shop, seeds were endless, and every neighbour was an invented one with the
   kit's three fixed lines. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { FARM, planFarm } from "@/lib/kits/farm";
import { keysOf } from "@/lib/kits";

const SRC = (f) => fs.readFileSync(f, "utf8");
const K = () => new Function(SRC("engine/src/99991f-farm.js") + "; return { pkFarmState, pkNeighbours, PK_STOCK };")();
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "grow magical pumpkins in a sleepy valley village";
const letters = (keys) => new Set(keys.flatMap((k) => k.key.split(/\s+/)).filter((x) => /^[A-Z]$/.test(x)));
const handled = (file, from, to) => { const s = SRC(file), a = s.indexOf(from), b = s.indexOf(to, a); return new Set([...s.slice(a, b).matchAll(/"Key([A-Z])"/g)].map((m) => m[1])); };

describe("front POLISH-B: the farm", () => {
  it("the key help names every letter key the farm and the western answer, and only those", () => {
    expect([...letters(keysOf("farm"))].sort()).toEqual([...handled("engine/src/99991f-farm.js", 'addEventListener("keydown"', "W.update =")].sort());
    expect([...letters(keysOf("western"))].sort()).toEqual([...handled("engine/src/99992a-western.js", 'addEventListener("keydown"', "W.update =")].sort());
    expect(keysOf("farm").some((k) => k.key === "1 to 4")).toBe(true); expect(/Digit\[1-4\]/.test(SRC("engine/src/99991f-farm.js"))).toBe(true);
  });

  it("the shop's stock runs out and is full again the next morning; another seed is not touched", () => {
    const { pkFarmState, PK_STOCK } = K(), F = pkFarmState({ coin: 1000 });
    for (let i = 0; i < PK_STOCK.turnip; i++) expect(F.buySeed("turnip")).toBe(true);
    const coin = F.coin; expect(F.buySeed("turnip")).toBe(false); expect(F.coin).toBe(coin); expect(F.stock.turnip).toBe(0); expect(F.buySeed("carrot", 2)).toBe(true); expect(F.stock.carrot).toBe(PK_STOCK.carrot - 2);
    expect(F.buySeed("glowberry", PK_STOCK.glowberry + 1)).toBe(false);
    F.morning(); expect(F.stock).toEqual(PK_STOCK); expect(F.buySeed("turnip")).toBe(true);
  });

  it("the world's own people are the neighbours with their own lines; invented ones fill the rest", () => {
    const p = planFor(WORDS).bp; p.life = p.life || {}; const sp = p.spawn || { x: 0, z: 0 };
    p.life.npcs = [{ id: "v-1", name: "Odile Marsh", role: "beekeeper", x: sp.x + 5, z: sp.z, lines: ["The bees went quiet when the mill stopped.", "Bring me glowberries and I will tell you why.", "You have the patience of a good keeper."] }, { id: "v-2", name: "Gus Penn", role: "miller", x: sp.x - 5, z: sp.z, lines: ["The wheel turns slow this year."] }, { id: "giver", name: "Mayor Hollis", role: "mayor", x: sp.x, z: sp.z + 5, lines: ["Find the lost key."], gives: true, stages: [["Find the lost key."]] }];
    const bp = planFarm(p, WORDS), F = bp.farm, nb = F.neighbours;
    expect(nb[0]).toMatchObject({ id: "v-1", name: "Odile Marsh", role: "beekeeper", voiced: true }); expect(nb[0].lines[0]).toMatch(/bees went quiet/); expect(nb[0].likes).toContain("glowberry");
    expect(nb[1]).toMatchObject({ id: "v-2", voiced: true }); expect(nb.length).toBeGreaterThanOrEqual(3); expect(nb.slice(2).every((n) => !n.voiced && n.id.startsWith("farm-n"))).toBe(true); expect(nb.some((n) => n.id === "giver")).toBe(false);
    const npcs = bp.life.npcs; expect(npcs.filter((q) => q.id === "v-1").length).toBe(1); expect(npcs.find((q) => q.id === "v-1").lines[0]).toMatch(/bees went quiet/); expect(npcs.find((q) => q.id === "giver").gives).toBe(true);
    expect(npcs.find((q) => q.id === "farm-n2").lines.join(" ")).toMatch(/New on the old farm/);
    const { pkNeighbours } = K(), N = pkNeighbours({ list: nb }); expect(N.line("v-1")).toBe('Odile: "The bees went quiet when the mill stopped."'); expect(N.line("v-1")).toMatch(/glowberries/); expect(N.line("farm-n2")).toMatch(/Still settling in/);
    N.hearts["v-2"] = 8; expect(N.line("v-2")).toBe('Gus: "The wheel turns slow this year."');
  });

  it("in a world: B at the shop buys one of the seed in hand from the stock, which is full again after a night's sleep", async () => { await quiet(async () => {
    const bp = FARM.apply(planFor(WORDS).bp, WORDS), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(20); const W = w.farm; expect(W).toBeTruthy();
    const S = bp.farm.shop; w.ctl.place(S.x + S.r + 2, w.phys.groundAt(S.x + S.r + 2, S.z, 500) + 0.1, S.z, 0); w.ctl.body.vx = w.ctl.body.vz = 0; await tick(2); W.farm.coin = 500; W.hand = "pumpkin";
    const s0 = W.farm.seeds.pumpkin || 0, st0 = W.farm.stock.pumpkin; key("keydown", "KeyB"); key("keyup", "KeyB"); await tick(1); expect(W.farm.seeds.pumpkin).toBe(s0 + 1); expect(W.farm.stock.pumpkin).toBe(st0 - 1);
    for (let i = 0; i < 10; i++) { key("keydown", "KeyB"); key("keyup", "KeyB"); await tick(1); } expect(W.farm.stock.pumpkin).toBe(0); expect(W.farm.seeds.pumpkin).toBe(s0 + st0);
    W.day.next(); await tick(1); expect(W.farm.stock.pumpkin).toBe(st0);
  }); }, 160000);
});

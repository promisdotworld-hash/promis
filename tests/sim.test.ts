import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* The simulation engine (engine/src/92-sim.js) is pure, so it is run here for real, and its outputs are checked against
   numbers worked out by hand from the rules. */
const src = fs.readFileSync("engine/src/92-sim.js", "utf8");
const { simEngine } = new Function(`${src}; return { simEngine };`)() as { simEngine: (o?: unknown) => any };

const base = () => ({
  seed: 7, money: "cash",
  resources: { cash: { name: "Credits", start: 1000 }, ore: { name: "Ore", start: 0 } },
  facility: [{ name: "Shed", slots: 3, power: 10, cooling: 10, cost: 0 }, { name: "Hall", slots: 6, power: 20, cooling: 20, cost: 500 }],
  machines: {
    drill: { name: "Drill", cost: 100, power: 4, heat: 3, produces: { ore: 0.5 }, upkeep: 0.01, wear: 0.001, failRate: 0, tags: ["dig"], upgrades: [{ name: "Bit", cost: 50, mult: { produces: 1.5 } }] },
    gen: { name: "Generator", cost: 150, power: 0, heat: 1, provides: { power: 10 } },
    fan: { name: "Fan", cost: 40, power: 1, heat: 0, provides: { cooling: 8 } },
    laser: { name: "Laser drill", cost: 300, power: 6, heat: 4, produces: { ore: 2 } },
  },
  energyPrice: 3.6, // 1 kW for one second costs 0.001
  prices: { ore: { start: 2, volatility: 0, revert: 0, depth: 100 } },
  research: { optics: { name: "Optics", cost: 200, time: 60, unlocks: ["laser"] }, grease: { name: "Grease", cost: 50, time: 0, mult: { dig: { produces: 2 } } } },
  staff: { tech: { name: "Technician", hire: 20, wage: 0.02, effect: { repair: 6 } } },
});

describe("simulation engine", () => {
  it("produces exactly what the rules say, and charges energy and upkeep", () => {
    const s = simEngine(base()); expect(s.buy("drill").ok).toBe(true); s.step(100);
    expect(s.state.res.ore).toBeCloseTo(50, 6); // 0.5 per second for 100 seconds
    // 1000 - 100 (drill) - energy 4 kW * 3.6 / 3600 * 100 = 0.4 - upkeep 0.01 * 100 = 1
    expect(s.state.res.cash).toBeCloseTo(1000 - 100 - 0.4 - 1, 6);
    expect(s.state.ledger.energy).toBeCloseTo(0.4, 6); expect(s.state.ledger.purchases).toBe(100);
  });
  it("machines past the power available do not run; a generator brings them back", () => {
    const s = simEngine(base()); s.buy("drill"); s.buy("drill"); s.buy("drill"); // 12 kW wanted, 10 available
    let st = s.stats(); expect(st.running.length).toBe(2); expect(st.idle.length).toBe(1);
    s.sell(st.idle[0]); s.buy("gen"); st = s.stats(); expect(st.powerCap).toBe(20); expect(st.running.length).toBe(3);
  });
  it("heat above cooling throttles production by cooling / heat and wears machines faster", () => {
    const s = simEngine(base()); s.buy("drill"); s.buy("drill"); s.expand(); /* Hall: cooling 20 */
    const cool = simEngine(base()); cool.buy("drill"); cool.buy("drill"); cool.buy("drill"); /* heat 9, cooling 10 */
    expect(cool.stats().throttle).toBe(1);
    const hot = simEngine({ ...base(), facility: [{ name: "Box", slots: 4, power: 40, cooling: 6, cost: 0 }] }); hot.buy("drill"); hot.buy("drill"); hot.buy("drill"); /* heat 9 */
    const st = hot.stats(); expect(st.throttle).toBeCloseTo(6 / 9, 9); expect(st.rates.ore).toBeCloseTo(1.5 * 6 / 9, 9);
    hot.step(100); cool.step(100); expect(hot.state.machines[0].wear).toBeGreaterThan(cool.state.machines[0].wear); void s;
  });
  it("upgrades, research multipliers and unlocks apply", () => {
    const s = simEngine(base()); s.buy("drill"); expect(s.upgrade(s.state.machines[0].id).ok).toBe(true); expect(s.stats().rates.ore).toBeCloseTo(0.75, 9);
    expect(s.study("grease").ok).toBe(true); expect(s.stats().rates.ore).toBeCloseTo(1.5, 9);
    expect(s.buy("laser").why).toBe("needs research"); expect(s.study("optics").ok).toBe(true); s.step(59); expect(s.unlocked("laser")).toBe(false); s.step(2); expect(s.unlocked("laser")).toBe(true);
  });
  it("selling moves the price against the seller by the market's depth", () => {
    const s = simEngine(base()); s.state.res.ore = 100; const q = s.quote("ore", 50)!; const end = 2 * Math.exp(-0.5);
    expect(q.after).toBeCloseTo(end, 9); expect(q.total).toBeCloseTo(((2 + end) / 2) * 50, 9);
    const before = s.state.res.cash; expect(s.trade("ore", 50).ok).toBe(true); expect(s.state.res.cash - before).toBeCloseTo(q.total, 9); expect(s.state.res.ore).toBe(50);
    expect(s.trade("ore", 80).ok).toBe(false);
  });
  it("worn machines break, a repair costs money and restores them, technicians repair by themselves", () => {
    const cfg = base(); (cfg.machines.drill as any).wear = 0.05; (cfg.machines.drill as any).failRate = 5;
    const s = simEngine(cfg); s.buy("drill"); s.step(40); const m = s.state.machines[0]; expect(m.broken).toBe(true); expect(s.stats().running.length).toBe(0);
    const c = s.repairCost(m), cash = s.state.res.cash; expect(s.repair(m.id).ok).toBe(true); expect(cash - s.state.res.cash).toBeCloseTo(c, 9); expect(m.broken).toBe(false); expect(m.wear).toBe(0);
    const t = simEngine(cfg); t.buy("drill"); t.hire("tech"); t.step(600); expect(t.state.ledger.repairs).toBeGreaterThan(0);
  });
  it("the ledger adds up: money now = start + income + sales + trade - every cost", () => {
    const s = simEngine(base()); s.buy("drill"); s.buy("fan"); s.hire("tech"); s.step(500); s.trade("ore", 100); s.study("grease"); s.step(300);
    const L = s.state.ledger, expected = 1000 + L.income + L.sales + L.trade - L.energy - L.upkeep - L.wages - L.purchases - L.repairs - L.research;
    expect(s.state.res.cash).toBeCloseTo(expected, 6);
  });
  it("a save loads back to the same state, offline time is simulated, and a broken save is refused", () => {
    const s = simEngine(base()); s.buy("drill"); s.step(50); const json = s.save();
    const t = simEngine(base()); expect(t.load(json).ok).toBe(true); expect(t.state.res.ore).toBeCloseTo(s.state.res.ore, 9); expect(t.state.machines.length).toBe(1);
    const u = simEngine(base()); u.load(json, 100); expect(u.state.res.ore).toBeCloseTo(s.state.res.ore + 50, 6);
    expect(simEngine(base()).load("{oops").ok).toBe(false); expect(simEngine(base()).load(JSON.stringify({ v: 9 })).ok).toBe(false);
  });
  it("one long step equals many short ones", () => {
    const a = simEngine(base()), b = simEngine(base()); a.buy("drill"); b.buy("drill"); a.step(1000); for (let i = 0; i < 1000; i++) b.step(1);
    expect(a.state.res.ore).toBeCloseTo(b.state.res.ore, 6); expect(a.state.res.cash).toBeCloseTo(b.state.res.cash, 6);
  });
  it("is fast enough to run a day of a full facility in a moment", () => {
    const cfg = base(); cfg.facility = [{ name: "Big", slots: 60, power: 1000, cooling: 1000, cost: 0 }]; cfg.resources.cash.start = 1e6;
    const s = simEngine(cfg); for (let i = 0; i < 60; i++) s.buy("drill"); const t0 = performance.now(); s.step(86400); const ms = performance.now() - t0;
    expect(ms).toBeLessThan(3000); console.log(`sim: 60 machines, 86400 simulated seconds in ${ms.toFixed(0)} ms`);
  });
  it("knows nothing about any one game", () => {
    expect(src).not.toMatch(/\b(bitcoin|ethereum|hashrate|gpu|mining|rig|crypto)\b/i);
  });
});

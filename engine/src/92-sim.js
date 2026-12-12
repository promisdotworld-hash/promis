/* ---------- simulation engine: economies, production and management, for any tycoon or management game ----------
   Pure rules with no drawing, driven entirely by the game's own config: nothing here knows what a game is about (farming,
   factories, a restaurant). Tested on its own (tests/sim.test.ts) with hand-computed expectations.
   Time is in simulated seconds; the game decides how fast it runs. Every amount moves through one ledger, so profit and loss add up.

   config = {
     seed, resources: { id: { name, start, unit } },                     one of them is the money: o.money (default "cash")
     facility: [{ name, slots, power, cooling, cost }],                    levels of the place: slots for machines, base power and cooling
     machines: { id: { name, cost, power (kW used), heat, produces: { res: per second }, consumes: { res: per second },
                       provides: { power, cooling }, upkeep (money per second), wear (0..1 per second at full load),
                       failRate (chance per second of breaking, at full wear), repair (share of cost), tags: [], requires: researchId,
                       upgrades: [{ name, cost, mult: { produces, power, heat, wear } }] } },
     energyPrice: money per kWh,
     prices: { res: { start, volatility, revert, depth, min, max } },     a market for resources that can be traded
     research: { id: { name, cost, time, requires: [], mult: { tag or "*": { produces, power, heat, wear } }, unlocks: [machineIds] } },
     staff: { id: { name, hire, wage, max, effect: { wear, repair (auto repairs per minute), produces } } }
   } */
function simEngine(o = {}) {
  const money = o.money || "cash", R = o.resources || { [money]: { name: "Cash", start: 0 } }, M = o.machines || {}, F = o.facility && o.facility.length ? o.facility : [{ name: "Room", slots: 6, power: 10, cooling: 10, cost: 0 }];
  const PR = o.prices || {}, RS = o.research || {}, ST = o.staff || {}, energyPrice = o.energyPrice ?? 0.15, HIST = o.history || 120, SAMPLE = o.sampleEvery || 10;
  let seed = (o.seed ?? 1) >>> 0; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const fresh = () => ({ v: 1, time: 0, level: 0, res: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.start ?? 0])), machines: [], nextId: 1, research: { done: [], active: null }, staff: {},
    prices: Object.fromEntries(Object.entries(PR).map(([k, p]) => [k, p.start])), ledger: { income: 0, energy: 0, upkeep: 0, wages: 0, purchases: 0, sales: 0, repairs: 0, research: 0, trade: 0 }, history: [], seed });
  let S = fresh(); const listeners = {}, emit = (t, d) => { (listeners[t] || []).forEach((f) => f(d)); (listeners["*"] || []).forEach((f) => f(t, d)); };
  const fail = (why) => ({ ok: false, why }), ok = (v = {}) => ({ ok: true, ...v });
  const afford = (cost) => (S.res[money] ?? 0) >= cost, pay = (cost, kind) => { S.res[money] -= cost; S.ledger[kind] += cost; };
  const fac = () => F[S.level];
  /* the multipliers on a machine from its upgrades, the research done and the staff hired */
  const multOf = (inst, key) => { const def = M[inst.type]; let m = 1; for (let i = 0; i < inst.upg; i++) m *= ((def.upgrades || [])[i]?.mult || {})[key] ?? 1;
    for (const id of S.research.done) { const mm = RS[id]?.mult || {}; for (const [tag, eff] of Object.entries(mm)) if (tag === "*" || tag === inst.type || (def.tags || []).includes(tag)) m *= eff[key] ?? 1; }
    for (const [id, n] of Object.entries(S.staff)) { const e = ST[id]?.effect || {}; if (e[key] != null) m *= Math.pow(e[key], n); } return m; };
  const unlocked = (type) => { const d = M[type]; return !!d && (!d.requires || S.research.done.includes(d.requires)) && !Object.entries(RS).some(([k, r]) => (r.unlocks || []).includes(type) && !S.research.done.includes(k)); };

  /** What the place is doing right now: power and cooling used and available, which machines run and how hard, and the rates. */
  const stats = () => { let powerCap = fac().power, cooling = fac().cooling; for (const m of S.machines) { const p = M[m.type].provides; if (p && !m.broken && !m.off) { powerCap += (p.power || 0) * multOf(m, "provides"); cooling += (p.cooling || 0) * multOf(m, "provides"); } }
    let powerUsed = 0, heat = 0; const running = []; for (const m of S.machines) { const d = M[m.type]; if (m.broken || m.off) continue; const pw = (d.power || 0) * multOf(m, "power"); if (powerUsed + pw > powerCap + 1e-9) continue; powerUsed += pw; heat += (d.heat || 0) * multOf(m, "heat"); running.push(m); }
    const throttle = heat > cooling ? cooling / heat : 1, rates = {}; let upkeep = 0;
    for (const m of running) { const d = M[m.type]; for (const [r, v] of Object.entries(d.produces || {})) rates[r] = (rates[r] || 0) + v * multOf(m, "produces") * throttle; for (const [r, v] of Object.entries(d.consumes || {})) rates[r] = (rates[r] || 0) - v * throttle; upkeep += d.upkeep || 0; }
    const wages = Object.entries(S.staff).reduce((s, [id, n]) => s + (ST[id]?.wage || 0) * n, 0), energy = powerUsed * energyPrice / 3600;
    const value = Object.entries(rates).reduce((s, [r, v]) => s + (r === money ? v : v * (S.prices[r] ?? 0)), 0);
    return { powerUsed, powerCap, heat, cooling, throttle, overheated: heat > cooling, running: running.map((m) => m.id), idle: S.machines.filter((m) => !running.includes(m)).map((m) => m.id), rates, costs: { energy, upkeep, wages }, profit: value - energy - upkeep - wages, slots: fac().slots, used: S.machines.length }; };

  /** Advance the simulation by dt simulated seconds (long spans are split, so a day offline is the same as a day played). */
  const step = (dt) => { while (dt > 1e-9) { const h = Math.min(dt, 1); tick(h); dt -= h; } return api; };
  const tick = (dt) => { const s = stats(); S.time += dt;
    for (const [r, v] of Object.entries(s.rates)) { S.res[r] = Math.max(0, (S.res[r] || 0) + v * dt); if (r === money && v > 0) S.ledger.income += v * dt; }
    const cost = (s.costs.energy + s.costs.upkeep + s.costs.wages) * dt; S.res[money] -= cost; S.ledger.energy += s.costs.energy * dt; S.ledger.upkeep += s.costs.upkeep * dt; S.ledger.wages += s.costs.wages * dt;
    const over = s.overheated ? 1 + (s.heat / Math.max(1e-9, s.cooling) - 1) * 2 : 1;
    for (const m of S.machines) { if (m.broken || !s.running.includes(m.id)) continue; const d = M[m.type]; m.wear = Math.min(1, m.wear + (d.wear || 0) * multOf(m, "wear") * over * dt);
      if (d.failRate && rnd() < d.failRate * Math.pow(m.wear, 3) * dt) { m.broken = true; emit("broken", { id: m.id, type: m.type }); } }
    const auto = Object.entries(S.staff).reduce((n, [id, k]) => n + (ST[id]?.effect?.repair || 0) * k, 0); if (auto > 0) { S.autoRepair = (S.autoRepair || 0) + auto * dt / 60; while (S.autoRepair >= 1) { const b = S.machines.filter((m) => m.broken || m.wear > 0.8).sort((a, b2) => b2.wear - a.wear)[0]; S.autoRepair -= 1; if (!b) { S.autoRepair = 0; break; } const r = repair(b.id); if (!r.ok) break; } }
    for (const [r, p] of Object.entries(PR)) { const cur = S.prices[r], target = p.start * (p.trend ? Math.exp(p.trend * S.time) : 1); let n = cur + (target - cur) * (p.revert ?? 0.01) * dt + (p.volatility ?? 0.02) * cur * gauss() * Math.sqrt(dt); n = Math.min(p.max ?? Infinity, Math.max(p.min ?? 0.0001, n)); S.prices[r] = n; }
    if (S.research.active) { const a = S.research.active; a.left -= dt; if (a.left <= 0) { S.research.done.push(a.id); S.research.active = null; emit("research", { id: a.id }); } }
    if (Math.floor(S.time / SAMPLE) !== Math.floor((S.time - dt) / SAMPLE)) { S.history.push({ t: Math.round(S.time), money: +S.res[money].toFixed(2), profit: +s.profit.toFixed(4), prices: { ...S.prices }, res: { ...S.res } }); if (S.history.length > HIST) S.history.shift(); }
    if (S.res[money] < 0 && !S.inDebt) { S.inDebt = true; emit("debt", { money: S.res[money] }); } else if (S.res[money] >= 0) S.inDebt = false; };

  /** Buy a machine into a free slot (or the first free one). */
  const buy = (type, slot) => { const d = M[type]; if (!d) return fail("unknown machine"); if (!unlocked(type)) return fail("needs research"); if (S.machines.length >= fac().slots) return fail("no free slot");
    const taken = new Set(S.machines.map((m) => m.slot)); if (slot == null) { slot = 0; while (taken.has(slot)) slot++; } else if (taken.has(slot) || slot < 0 || slot >= fac().slots) return fail("slot taken");
    if (!afford(d.cost)) return fail("not enough " + (R[money]?.name || money)); pay(d.cost, "purchases"); const m = { id: S.nextId++, type, slot, wear: 0, upg: 0, broken: false, paid: d.cost }; S.machines.push(m); emit("buy", m); return ok({ machine: m }); };
  /** Sell a machine back for its paid price less wear (a broken one for scrap). */
  const sellMachine = (id) => { const i = S.machines.findIndex((m) => m.id === id); if (i < 0) return fail("no such machine"); const m = S.machines[i]; const back = m.paid * (m.broken ? 0.1 : 0.6 * (1 - m.wear * 0.7)); S.machines.splice(i, 1); S.res[money] += back; S.ledger.sales += back; emit("sell", { id, back }); return ok({ back }); };
  const upgrade = (id) => { const m = S.machines.find((x) => x.id === id); if (!m) return fail("no such machine"); const u = (M[m.type].upgrades || [])[m.upg]; if (!u) return fail("fully upgraded"); if (!afford(u.cost)) return fail("not enough money"); pay(u.cost, "purchases"); m.paid += u.cost; m.upg++; emit("upgrade", m); return ok({ machine: m }); };
  const repairCost = (m) => Math.round(M[m.type].cost * (M[m.type].repair ?? 0.15) * Math.max(0.2, m.wear) * (m.broken ? 1.5 : 1) * 100) / 100;
  const repair = (id) => { const m = S.machines.find((x) => x.id === id); if (!m) return fail("no such machine"); if (!m.broken && m.wear < 0.01) return fail("no need"); const c = repairCost(m); if (!afford(c)) return fail("not enough money"); pay(c, "repairs"); m.wear = 0; m.broken = false; emit("repair", { id, cost: c }); return ok({ cost: c }); };
  const toggle = (id) => { const m = S.machines.find((x) => x.id === id); if (!m) return fail("no such machine"); m.off = !m.off; return ok({ off: m.off }); };
  const expand = () => { const n = F[S.level + 1]; if (!n) return fail("largest already"); if (!afford(n.cost)) return fail("not enough money"); pay(n.cost, "purchases"); S.level++; emit("expand", { level: S.level }); return ok({ level: S.level }); };
  const study = (id) => { const r = RS[id]; if (!r) return fail("unknown research"); if (S.research.done.includes(id)) return fail("done"); if (S.research.active) return fail("busy"); if ((r.requires || []).some((q) => !S.research.done.includes(q))) return fail("needs " + r.requires.join(", ")); if (!afford(r.cost)) return fail("not enough money");
    pay(r.cost, "research"); S.research.active = { id, left: r.time || 0 }; if (!r.time) { S.research.done.push(id); S.research.active = null; emit("research", { id }); } return ok(); };
  const hire = (id) => { const s = ST[id]; if (!s) return fail("unknown role"); if ((S.staff[id] || 0) >= (s.max ?? 99)) return fail("enough already"); if (!afford(s.hire || 0)) return fail("not enough money"); pay(s.hire || 0, "wages"); S.staff[id] = (S.staff[id] || 0) + 1; emit("hire", { id }); return ok(); };
  const dismiss = (id) => { if (!S.staff[id]) return fail("nobody to let go"); S.staff[id]--; if (!S.staff[id]) delete S.staff[id]; return ok(); };
  /** Trade on the market: qty > 0 sells, qty < 0 buys. Big orders move the price against the trader (depth = how deep the market is). */
  const quote = (r, qty) => { const p = PR[r]; if (!p) return null; const depth = p.depth ?? 1e9, start = S.prices[r], end = Math.max(p.min ?? 0.0001, start * Math.exp(-qty / depth)); const avg = qty === 0 ? start : (start + end) / 2; return { price: avg, total: avg * Math.abs(qty), after: end }; };
  const trade = (r, qty) => { const q = quote(r, qty); if (!q) return fail("no market"); if (qty > 0 && (S.res[r] || 0) < qty - 1e-9) return fail("not enough " + (R[r]?.name || r)); if (qty < 0 && !afford(q.total)) return fail("not enough money");
    S.res[r] = (S.res[r] || 0) - qty; S.res[money] += qty > 0 ? q.total : -q.total; S.ledger.trade += qty > 0 ? q.total : -q.total; S.prices[r] = q.after; emit("trade", { r, qty, price: q.price }); return ok(q); };
  /** Everything needed to carry on later. load() checks it against the config before taking it. */
  const save = () => JSON.stringify({ ...S, seed });
  const load = (json, offline = 0) => { try { const d = typeof json === "string" ? JSON.parse(json) : json; if (!d || d.v !== 1 || !Array.isArray(d.machines)) return fail("not a save");
      const base = fresh(); S = { ...base, ...d, res: { ...base.res, ...d.res }, ledger: { ...base.ledger, ...d.ledger }, prices: { ...base.prices, ...d.prices }, research: { done: (d.research?.done || []).filter((k) => RS[k]), active: d.research?.active && RS[d.research.active.id] ? d.research.active : null }, machines: d.machines.filter((m) => M[m.type]) };
      S.level = Math.min(F.length - 1, Math.max(0, S.level | 0)); seed = (d.seed ?? seed) >>> 0; if (offline > 0) step(Math.min(offline, o.maxOffline ?? 8 * 3600)); return ok(); } catch (e) { return fail("unreadable save"); } };
  const reset = () => { S = fresh(); seed = (o.seed ?? 1) >>> 0; return api; };
  const api = { get state() { return S; }, config: { money, resources: R, machines: M, facility: F, research: RS, staff: ST, prices: PR, energyPrice }, step, stats, buy, sell: sellMachine, upgrade, repair, repairCost, toggle, expand, study, hire, dismiss, quote, trade, save, load, reset, unlocked, multOf,
    on(t, f) { (listeners[t] = listeners[t] || []).push(f); return () => { listeners[t] = listeners[t].filter((x) => x !== f); }; },
    /** Keep the game going across visits: saves to the browser under key every few seconds and on leaving, and loads on start with the time away simulated. */
    persist(key, every = 5) { if (typeof localStorage === "undefined") return api; try { const raw = localStorage.getItem(key); if (raw) { const d = JSON.parse(raw); load(d.state, Math.max(0, (Date.now() - (d.at || Date.now())) / 1000) * (o.offlineRate ?? 1)); } } catch (e) {}
      const put = () => { try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), state: JSON.parse(save()) })); } catch (e) {} }; setInterval(put, every * 1000); addEventListener("pagehide", put); api.saveNow = put; return api; } };
  return api;
}

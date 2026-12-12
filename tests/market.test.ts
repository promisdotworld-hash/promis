// Live prices, the trading league and the market aware agent, driven through the published site's request handler with fixed prices.
import { beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { privateKeyToAccount } from "viem/accounts";

process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-mkt-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
const { handleCloud, saveCloud, normalizeCloud, marketFacts } = await import("@/lib/cloud");
const { store } = await import("@/lib/store");
const { quotesFrom, addSample, changeOf, usdText, forgetQuotes } = await import("@/lib/prices");
const { applyTrade, equityOf, FEE } = await import("@/lib/league");
type Player = import("@/lib/league").Player;
const { publicCloud, cloudActive } = await import("@/lib/cloud-public");
const { KIT_RUNTIME, KIT_DOCS, kitConfig } = await import("@/lib/kit");

const alice = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"), bob = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a"); // public dev keys
const PID = "prj_market0000001", HOST = "desk.promis.test", OWNER = "u_marketowner0000000";
const site = { slug: "desk", projectId: PID, ownerId: OWNER, name: "Desk", version: 1, publishedAt: "", files: { "index.html": "<html></html>" } };
const tok = (symbol: string, kind: string, usd: number, liquidityUsd = 500000, change: number | null = null) => ({ symbol, name: symbol, kind, address: "0x" + "ab".repeat(20), decimals: 18, usd, liquidityUsd, change, changeHours: change == null ? null : 24 });
/** Sets the prices every part of the platform will read for the next 20 seconds. */
const price = (o: Record<string, number>, thin: string[] = []) => { forgetQuotes(); return store.cacheSet("price_quotes", { at: Date.now(), ethUsd: 2000, tokens: [tok("ETH", "crypto", 2000, 9e6), tok("USDG", "stable", 1, 9e6), ...Object.entries(o).map(([s, p]) => tok(s, s === "SPY" ? "etf" : "stock", p, thin.includes(s) ? 20000 : 500000, s === "NVDA" ? 2.5 : null))] }); };
function browser() {
  const jar = new Map<string, string>();
  return async (method: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = { host: HOST, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-real-ip": "1.2.3.4" };
    if (method !== "GET") headers.origin = `https://${HOST}`; if (body) headers["content-type"] = "application/json";
    const res = await handleCloud(new Request(`https://${HOST}/api/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), site as never, HOST, path.split("?")[0]);
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v) jar.set(k, v); else jar.delete(k); }
    return { status: res.status, json: await res.json().catch(() => ({})) as any };
  };
}
async function signedIn(who = alice) { const b = browser(); const n = await b("GET", `auth/nonce?address=${who.address}`); await b("POST", "auth/verify", { address: who.address, signature: await who.signMessage({ message: n.json.message }) }); return b; }

describe("prices", () => {
  it("takes each token's price from its deepest pool and ignores pools too thin to mean anything", () => {
    const { ethUsd, prices } = quotesFrom([
      { base: "ETH", token: "USDG", perBase: 2000, baseAmount: 5000 }, { base: "ETH", token: "USDG", perBase: 1900, baseAmount: 10 },
      { base: "USDG", token: "NVDA", perBase: 1 / 160, baseAmount: 600000 }, { base: "ETH", token: "NVDA", perBase: 2000 / 150, baseAmount: 100 }, // the second is shallower: 200k
      { base: "USDG", token: "GME", perBase: 1 / 25, baseAmount: 900 }, // 900 dollars: no price at all
      { base: "ETH", token: "TSLA", perBase: 2000 / 400, baseAmount: 300 }, { base: "USDG", token: "BROKEN", perBase: 0, baseAmount: 1e6 },
    ]);
    expect(ethUsd).toBe(2000); expect(prices.NVDA.usd).toBeCloseTo(160); expect(prices.TSLA.usd).toBeCloseTo(400); expect(prices.TSLA.liquidityUsd).toBe(600000);
    expect(prices.GME).toBeUndefined(); expect(prices.BROKEN).toBeUndefined(); expect(prices.USDG.usd).toBe(1);
    expect(quotesFrom([{ base: "USDG", token: "NVDA", perBase: 1 / 160, baseAmount: 1e6 }])).toEqual({ ethUsd: 0, prices: {} }); // no reference, no prices
  });
  it("records one sample per quarter hour and reports change only from what was recorded", () => {
    const t0 = 1_800_000_000 - (1_800_000_000 % 900);
    let h = addSample(null, t0, { NVDA: 100 })!;
    expect(addSample(h, t0 + 899, { NVDA: 101 })).toBeNull(); // same quarter hour
    expect(changeOf(h, "NVDA", 110, t0 + 1800)).toEqual({ change: null, changeHours: null }); // less than an hour of history: no number
    expect(changeOf(h, "NVDA", 110, t0 + 2 * 3600)).toEqual({ change: 10, changeHours: 2 }); // young record: says how far back it looks
    for (let i = 1; i <= 100; i++) h = addSample(h, t0 + i * 900, { NVDA: 100 + i })!;
    const now = t0 + 100 * 900; // 25 hours later
    expect(changeOf(h, "NVDA", 220, now)).toEqual({ change: Math.round((220 / 104 - 1) * 10000) / 100, changeHours: 24 }); // against the sample 24 hours ago (100 + 4)
    expect(changeOf(h, "TSLA", 5, now)).toEqual({ change: null, changeHours: null });
    for (let i = 101; i <= 800; i++) h = addSample(h, t0 + i * 900, { NVDA: 1 })!;
    expect(h.points).toHaveLength(672); // seven days are kept
    expect(usdText(73576.14)).toBe("$73,576.14"); expect(usdText(159.547)).toBe("$159.55"); expect(usdText(0.1473548)).toBe("$0.1474");
  });
  it("serves the market and a chart to any published site", async () => {
    await price({ NVDA: 160, TSLA: 400, SPY: 750 }); const b = browser();
    const m = await b("GET", "market");
    expect(m.json.tokens.map((t: any) => t.symbol)).toEqual(["ETH", "USDG", "NVDA", "TSLA", "SPY"]); expect(m.json.tokens[2]).toMatchObject({ symbol: "NVDA", price: 160, change: 2.5, kind: "stock" });
    const c = await b("GET", "market/chart?symbol=nvda"); expect(c.json.symbol).toBe("NVDA"); expect(c.json.points.at(-1).p).toBe(160);
    expect((await b("GET", "market/chart?symbol=NOPE")).status).toBe(404);
  });
});

describe("trading league: the rules", () => {
  const start = (): Player => ({ wallet: alice.address.toLowerCase(), start: 10000, cash: 10000, pos: {}, trades: 0, joinedAt: "", updatedAt: "", log: [] });
  it("buys and sells at the given price, charges the fee both ways, and never creates money", () => {
    const b = applyTrade(start(), { symbol: "NVDA", side: "buy", usd: 1000 }, 100); if (!b.ok) throw new Error(b.error);
    expect(b.player.cash).toBe(9000); expect(b.filled.q).toBeCloseTo(1000 / (100 * (1 + FEE)), 6);
    const q = { at: 0, ethUsd: 0, tokens: [tok("NVDA", "stock", 100)] } as never;
    expect(equityOf(b.player, q)).toBeCloseTo(10000 - 1000 * FEE / (1 + FEE), 1); // buying costs the fee and nothing else
    const s = applyTrade(b.player, { symbol: "NVDA", side: "sell", usd: 1e9 }, 100); if (!s.ok) throw new Error(s.error); // asking for more than it is worth sells everything
    expect(s.filled.all).toBe(true); expect(s.player.pos).toEqual({}); expect(s.player.cash).toBeLessThan(10000); expect(s.player.cash).toBeCloseTo(10000 - 1000 * (1 - (1 - FEE) / (1 + FEE)), 1);
    const half = applyTrade(b.player, { symbol: "NVDA", side: "sell", usd: 400 }, 100); if (!half.ok) throw new Error(half.error);
    expect(half.player.cash).toBe(9400); expect(half.player.pos.NVDA.q).toBeGreaterThan(0); expect(half.player.pos.NVDA.c).toBeLessThan(1000);
    // A round trip at an unchanged price always loses: there is nothing to farm.
    let p = start(); for (let i = 0; i < 20; i++) { const x = applyTrade(p, { symbol: "NVDA", side: "buy", usd: p.cash }, 100); if (!x.ok) throw new Error(x.error); const y = applyTrade(x.player, { symbol: "NVDA", side: "sell", usd: 1e12 }, 100); if (!y.ok) throw new Error(y.error); expect(y.player.cash).toBeLessThan(p.cash); p = y.player; }
    expect(p.log).toHaveLength(20); expect(p.trades).toBe(40);
  });
  it("refuses what an account cannot do", () => {
    expect(applyTrade(start(), { symbol: "NVDA", side: "buy", usd: 10000.01 }, 100)).toMatchObject({ ok: false });
    expect(applyTrade(start(), { symbol: "NVDA", side: "sell", usd: 10 }, 100)).toMatchObject({ ok: false });
    for (const usd of [0, -5, NaN, Infinity, 0.5]) expect(applyTrade(start(), { symbol: "NVDA", side: "buy", usd }, 100)).toMatchObject({ ok: false });
    for (const p of [0, -1, NaN, Infinity]) expect(applyTrade(start(), { symbol: "NVDA", side: "buy", usd: 100 }, p)).toMatchObject({ ok: false });
  });
});

describe("trading league: on a site", () => {
  beforeAll(async () => { await saveCloud(PID, { league: { enabled: true, name: "Desk Cup", startCash: 10000, endsAt: null } }); });
  it("needs a wallet to play, gives the starting balance once, and shows the market to everyone", async () => {
    await price({ NVDA: 100, TSLA: 400, SPY: 750 }, ["SPY"]);
    const anon = browser(), v = await anon("GET", "league");
    expect(v.json).toMatchObject({ live: true, name: "Desk Cup", startCash: 10000, players: 0, me: null }); expect(v.json.market.map((t: any) => t.symbol)).toEqual(["ETH", "NVDA", "TSLA"]); // no stablecoin, no thin pool
    expect((await anon("POST", "league/join", {})).status).toBe(401); expect((await anon("POST", "league/trade", { symbol: "NVDA", side: "buy", usd: 100 })).status).toBe(401);
    const a = await signedIn();
    expect((await a("POST", "league/trade", { symbol: "NVDA", side: "buy", usd: 100 })).json.code).toBe("join");
    const j = await a("POST", "league/join", {}); expect(j.json.me).toMatchObject({ cash: 10000, equity: 10000, pnl: 0, rank: 1 });
    await a("POST", "league/trade", { symbol: "NVDA", side: "buy", usd: 4000 });
    expect((await a("POST", "league/join", {})).json.me.cash).toBe(6000); // joining again changes nothing
  });
  it("trades at the server's price whatever the browser sends, and ranks players by what they are worth now", async () => {
    await price({ NVDA: 100, TSLA: 400 });
    const a = await signedIn(alice), b = await signedIn(bob); await b("POST", "league/join", {});
    const cheat = await b("POST", "league/trade", { symbol: "TSLA", side: "buy", usd: 5000, price: 0.01, quantity: 1e9, cash: 1e12 });
    expect(cheat.json.filled).toMatchObject({ symbol: "TSLA", price: 400 }); expect(cheat.json.filled.quantity).toBeCloseTo(5000 / (400 * (1 + FEE)), 5); expect(cheat.json.me.cash).toBe(5000);
    expect((await b("POST", "league/trade", { symbol: "USDG", side: "buy", usd: 100 })).status).toBe(400); expect((await b("POST", "league/trade", { symbol: "DOGE", side: "buy", usd: 100 })).status).toBe(400);
    expect((await b("POST", "league/trade", { symbol: "TSLA", side: "buy", usd: 999999 })).status).toBe(400); expect((await b("POST", "league/trade", { symbol: "TSLA", side: "hold", usd: 5 })).status).toBe(400);
    await price({ NVDA: 150, TSLA: 400 }); // NVDA moves up: alice, who holds it, is now ahead
    const view = await a("GET", "league");
    expect(view.json.players).toBe(2); expect(view.json.board).toHaveLength(2); expect(view.json.board[0]).toMatchObject({ rank: 1, wallet: alice.address.toLowerCase() }); expect(view.json.board[0].pnl).toBeGreaterThan(15);
    expect(view.json.me.positions[0]).toMatchObject({ symbol: "NVDA", price: 150 }); expect(view.json.me.rank).toBe(1); expect(view.json.board[1].pnl).toBeLessThan(0);
    expect(JSON.stringify(view.json.board)).not.toContain("cash"); // the board shows standings, not other people's accounts
  });
  it("stops when the season ends and fixes the standings", async () => {
    await saveCloud(PID, { league: { enabled: true, name: "Desk Cup", startCash: 10000, endsAt: new Date(Date.now() - 1000).toISOString() } });
    await new Promise((r) => setTimeout(r, 10)); const a = await signedIn(alice);
    const { getCloud } = await import("@/lib/cloud"); await getCloud(PID, true);
    expect((await a("POST", "league/trade", { symbol: "NVDA", side: "sell", usd: 100 })).json.code).toBe("ended"); expect((await a("POST", "league/join", {})).json.code).toBe("ended");
    const v1 = await a("GET", "league"); expect(v1.json).toMatchObject({ ended: true, final: true });
    expect((await a("GET", "league")).json.board).toEqual(v1.json.board);
    await saveCloud(PID, { league: { enabled: false } }); await getCloud(PID, true);
    expect((await a("GET", "league")).json).toEqual({ live: false });
  });
});

describe("configuration and the agent", () => {
  it("cleans the league settings and tells a page only what it needs", () => {
    const c = normalizeCloud({ league: { enabled: true, name: "x".repeat(99), startCash: 5, endsAt: "not a date" }, ai: { enabled: true, market: "yes" } });
    expect(c.league).toEqual({ enabled: true, name: "x".repeat(40), startCash: 100, endsAt: null }); expect(c.ai.market).toBe(false);
    expect(normalizeCloud({}).league).toEqual({ enabled: false, name: "", startCash: 10000, endsAt: null }); expect(cloudActive(normalizeCloud({}))).toBe(false); expect(cloudActive(c)).toBe(true);
    expect(publicCloud(c).league).toEqual({ name: "x".repeat(40), startCash: 100, endsAt: null }); expect(publicCloud(normalizeCloud({})).league).toBeNull();
    expect(JSON.parse(kitConfig(null, null, c).split("window.PROMIS = ")[1].replace(/;\s*$/, "")).cloud.league.startCash).toBe(100);
  });
  it("gives a market aware agent the onchain prices, labelled as what they are", async () => {
    forgetQuotes(); await store.cacheSet("price_quotes", { at: Date.now(), ethUsd: 2000, tokens: [tok("NVDA", "stock", 159.547, 5e5, 2.5), tok("USDG", "stable", 1)] });
    const facts = await marketFacts();
    expect(facts).toContain("NVDA (NVDA): $159.55, +2.5% over the last 24h"); expect(facts).not.toContain("USDG"); expect(facts).toContain("onchain pool prices"); expect(facts).toContain("can differ from the stock exchange price");
  });
  it("the kit carries the market and league bindings and stays valid script", () => {
    expect(() => new Function(KIT_RUNTIME)).not.toThrow();
    for (const name of ["stock-list", "stock-chart", "portfolio-list", "league-trade", "league-board", "league-join"]) { expect(KIT_RUNTIME).toContain(name); expect(KIT_DOCS).toContain(name); }
  });
});

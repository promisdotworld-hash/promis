import { createPublicClient, http, parseAbi, type Address } from "viem";
import { robinhood } from "./chain";
import { store } from "./store";
import { UNISWAP, MARKET_TOKENS } from "./kit";

/**
 * Live prices of the verified tokens on Robinhood Chain (tokenized stocks and ETFs, cbBTC, PONS, ETH), read from Uniswap v3 pools.
 * A price is the pool price of the deepest pool for that token, in USDG terms. It is an onchain price: for tokenized stocks it can differ
 * from the exchange price, most of all when the underlying market is closed. Nothing here is estimated or filled in.
 *
 * History is what Promis itself has recorded: one sample per 15 minutes whenever anything asks for prices. There is no archive to backfill from.
 */
export type Kind = "stock" | "etf" | "crypto" | "stable";
const META: Record<string, [string, Kind]> = {
  ETH: ["Ether", "crypto"], USDG: ["Global Dollar", "stable"], cbBTC: ["Coinbase Wrapped BTC", "crypto"], PONS: ["Pons", "crypto"],
  AAPL: ["Apple", "stock"], AMD: ["AMD", "stock"], AMZN: ["Amazon", "stock"], COIN: ["Coinbase", "stock"], GME: ["GameStop", "stock"], GOOGL: ["Alphabet", "stock"], META: ["Meta", "stock"],
  MSFT: ["Microsoft", "stock"], MSTR: ["Strategy", "stock"], NVDA: ["NVIDIA", "stock"], PLTR: ["Palantir", "stock"], TSLA: ["Tesla", "stock"],
  GLD: ["Gold (GLD)", "etf"], QQQ: ["Nasdaq 100 (QQQ)", "etf"], SPY: ["S&P 500 (SPY)", "etf"],
};
export interface Quote { symbol: string; name: string; kind: Kind; address: string; decimals: number; usd: number; liquidityUsd: number; change: number | null; changeHours: number | null }
export interface Quotes { at: number; ethUsd: number; tokens: Quote[] }
export const MIN_LIQUIDITY_USD = 5000; // a pool with less on its base side has no meaningful price

const MULTICALL = "0xcA11bde05977b3631167028862bE2a173976CA11" as Address;
const factoryAbi = parseAbi(["function getPool(address,address,uint24) view returns (address)"]);
const poolAbi = parseAbi(["function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 a, uint16 b, uint16 c, uint8 d, bool e)", "function token0() view returns (address)"]);
const ercAbi = parseAbi(["function balanceOf(address) view returns (uint256)"]);
const client = () => createPublicClient({ chain: robinhood, transport: http() });
const WETH = { symbol: "ETH", address: UNISWAP.weth, decimals: 18 }, USDG = MARKET_TOKENS.find((t) => t.symbol === "USDG")!;

interface Pool { base: "ETH" | "USDG"; token: string; pool: string; baseIs0: boolean }
let poolsMem: { at: number; pools: Pool[] } | null = null;
/** Which pools exist. They are created rarely, so the list is kept for an hour. */
async function pools(): Promise<Pool[]> {
  if (poolsMem && Date.now() - poolsMem.at < 3600_000) return poolsMem.pools;
  const saved = await store.cacheGet<Pool[]>("price_pools", 3600_000);
  if (saved?.length) { poolsMem = { at: Date.now(), pools: saved }; return saved; }
  const c = client(), bases = [WETH, USDG];
  const combos = bases.flatMap((b) => MARKET_TOKENS.filter((t) => t.address.toLowerCase() !== b.address.toLowerCase()).flatMap((t) => [100, 500, 3000, 10000].map((fee) => ({ b, t, fee }))));
  const found = await c.multicall({ multicallAddress: MULTICALL, allowFailure: true, contracts: combos.map((x) => ({ address: UNISWAP.factory as Address, abi: factoryAbi, functionName: "getPool", args: [x.b.address, x.t.address, x.fee] })) });
  const live = combos.map((x, i) => ({ ...x, pool: String(found[i].result ?? "") })).filter((x) => /^0x[a-fA-F0-9]{40}$/.test(x.pool) && !/^0x0+$/.test(x.pool));
  const t0 = await c.multicall({ multicallAddress: MULTICALL, allowFailure: true, contracts: live.map((x) => ({ address: x.pool as Address, abi: poolAbi, functionName: "token0" })) });
  const list: Pool[] = live.flatMap((x, i) => (t0[i].result ? [{ base: x.b.symbol as "ETH" | "USDG", token: x.t.symbol, pool: x.pool, baseIs0: String(t0[i].result).toLowerCase() === x.b.address.toLowerCase() }] : []));
  if (!list.length) throw new Error("no pools");
  poolsMem = { at: Date.now(), pools: list }; await store.cacheSet("price_pools", list);
  return list;
}

/** The price logic, separate from the chain so it can be tested: pool states in, quotes out. */
export function quotesFrom(states: { base: "ETH" | "USDG"; token: string; perBase: number; baseAmount: number }[]): { ethUsd: number; prices: Record<string, { usd: number; liquidityUsd: number }> } {
  const ref = states.filter((s) => s.base === "ETH" && s.token === "USDG" && s.perBase > 0).sort((a, b) => b.baseAmount - a.baseAmount)[0];
  const ethUsd = ref ? ref.perBase : 0, prices: Record<string, { usd: number; liquidityUsd: number }> = {};
  if (!(ethUsd > 0)) return { ethUsd: 0, prices };
  prices.ETH = { usd: ethUsd, liquidityUsd: ref.baseAmount * ethUsd }; prices.USDG = { usd: 1, liquidityUsd: ref.baseAmount * ethUsd };
  for (const s of states) {
    if (s.token === "USDG" || !(s.perBase > 0) || !Number.isFinite(s.perBase)) continue;
    const baseUsd = s.base === "ETH" ? ethUsd : 1, liquidityUsd = s.baseAmount * baseUsd, usd = baseUsd / s.perBase;
    if (liquidityUsd < MIN_LIQUIDITY_USD || !(usd > 0) || !Number.isFinite(usd)) continue;
    if (!prices[s.token] || liquidityUsd > prices[s.token].liquidityUsd) prices[s.token] = { usd, liquidityUsd }; // the deepest pool sets the price
  }
  return { ethUsd, prices };
}

// ---------- history: what Promis has recorded ----------
const BUCKET = 900, KEEP = 7 * 96; // 15 minutes, seven days
export interface History { points: { t: number; p: Record<string, number> }[] }
const HISTORY = "chain/price-history.json";
const sig = (n: number) => Number(n.toPrecision(7));
/** Adds the current prices as the sample of this quarter hour, once. */
export function addSample(h: History | null, now: number, prices: Record<string, number>): History | null {
  const t = Math.floor(now / BUCKET) * BUCKET, points = h?.points ?? [];
  if (points.at(-1)?.t === t) return null; // already recorded
  return { points: [...points, { t, p: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, sig(v)])) }].slice(-KEEP) };
}
/** Change against the sample closest to 24 hours ago, or against the oldest sample when the record is younger (and then it says how old). */
export function changeOf(h: History | null, symbol: string, usd: number, now: number): { change: number | null; changeHours: number | null } {
  const pts = (h?.points ?? []).filter((x) => x.p[symbol] > 0 && now - x.t >= 3600);
  if (!pts.length) return { change: null, changeHours: null };
  const target = now - 86400, base = pts.reduce((best, x) => (Math.abs(x.t - target) < Math.abs(best.t - target) ? x : best), pts[0]);
  return { change: Math.round((usd / base.p[symbol] - 1) * 10000) / 100, changeHours: Math.min(24, Math.round((now - base.t) / 3600)) };
}

let mem: { at: number; v: Quotes } | null = null, pending: Promise<Quotes> | null = null;
const FRESH = 20_000;
/** Current prices. Shared by everything on the platform through a short cache, so many visitors cost one chain read. */
export async function quotes(): Promise<Quotes> {
  if (mem && Date.now() - mem.at < FRESH) return mem.v;
  if (pending) return pending;
  pending = (async () => {
    const saved = await store.cacheGet<Quotes>("price_quotes", FRESH);
    if (saved) { mem = { at: saved.at, v: saved }; return saved; }
    const list = await pools(), c = client();
    const r = await c.multicall({ multicallAddress: MULTICALL, allowFailure: true, contracts: list.flatMap((x) => [{ address: x.pool as Address, abi: poolAbi, functionName: "slot0" } as const, { address: (x.base === "ETH" ? WETH.address : USDG.address) as Address, abi: ercAbi, functionName: "balanceOf", args: [x.pool as Address] } as const]) });
    const dec = (s: string) => (s === "ETH" ? 18 : MARKET_TOKENS.find((t) => t.symbol === s)!.decimals);
    const states = list.flatMap((x, i) => {
      const s0 = r[i * 2].result as readonly [bigint, ...unknown[]] | undefined, bal = r[i * 2 + 1].result as bigint | undefined;
      if (!s0 || bal == null) return [];
      const sq = Number(s0[0]) / 2 ** 96, raw = sq * sq; if (!(raw > 0)) return [];
      return [{ base: x.base, token: x.token, perBase: (x.baseIs0 ? raw : 1 / raw) * 10 ** (dec(x.base) - dec(x.token)), baseAmount: Number(bal) / 10 ** dec(x.base) }];
    });
    const { ethUsd, prices } = quotesFrom(states);
    if (!(ethUsd > 0)) throw new Error("no reference price");
    const now = Math.floor(Date.now() / 1000);
    let history = await store.getDoc<History>(HISTORY);
    const next = addSample(history, now, Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, v.usd])));
    if (next) { history = next; await store.mutateDoc<History>(HISTORY, (cur) => addSample(cur, now, Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, v.usd])))).catch(() => {}); }
    const all = [{ ...WETH }, ...MARKET_TOKENS];
    const tokens: Quote[] = all.flatMap((t) => (prices[t.symbol] && META[t.symbol] ? [{ symbol: t.symbol, name: META[t.symbol][0], kind: META[t.symbol][1], address: t.address, decimals: t.decimals, usd: sig(prices[t.symbol].usd), liquidityUsd: Math.round(prices[t.symbol].liquidityUsd), ...changeOf(history, t.symbol, prices[t.symbol].usd, now) }] : []));
    const v: Quotes = { at: Date.now(), ethUsd: sig(ethUsd), tokens };
    mem = { at: v.at, v }; await store.cacheSet("price_quotes", v);
    return v;
  })().finally(() => { pending = null; });
  return pending;
}
/** Drops this instance's copy, so the next read goes to the shared cache or the chain. */
export const forgetQuotes = () => { mem = null; };
export const quoteOf = (q: Quotes, symbol: string) => q.tokens.find((t) => t.symbol.toLowerCase() === symbol.toLowerCase()) ?? null;
/** Recorded prices of one token, oldest first. */
export async function priceHistory(symbol: string): Promise<{ t: number; p: number }[]> {
  const h = await store.getDoc<History>(HISTORY);
  return (h?.points ?? []).flatMap((x) => (x.p[symbol] > 0 ? [{ t: x.t, p: x.p[symbol] }] : []));
}
export const usdText = (n: number) => (n >= 1000 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}` : n >= 1 ? `$${n.toFixed(2)}` : `$${Number(n.toPrecision(4))}`);

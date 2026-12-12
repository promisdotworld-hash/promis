import { createPublicClient, http, type Address, type Hex } from "viem";
import { robinhood } from "./chain";
import { store } from "./store";

/**
 * Token index. Reads a token's real history from Robinhood Chain (transfers, and buys and sells on its Pons bonding curve)
 * and keeps a compact, incrementally updated summary: holders, recent trades and a price series. Every number a site shows
 * through it comes from chain logs. Nothing is estimated except the clock time of a block, which is interpolated between two real block timestamps.
 */
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
// Pons V2 curve events, identified on mainnet: (buyer, recipient | quoteIn, tokensOut, ...fees) and (seller, recipient | tokensIn, quoteOut, ...fees).
const BUY = "0xec36bf571f136799e8dc0b0b8bea4b04d8bd3d43de838aab0d5fc21d4cbfc455", SELL = "0x8113d738abdcb6b38357e9d53a54a7157861a09031b453651f0fe7fe151f59df";
const ZERO = "0x0000000000000000000000000000000000000000", DEAD = "0x000000000000000000000000000000000000dead";
const CHUNK = 500_000n, BUCKET = 900, MAX_TRADES = 300, MAX_POINTS = 700, MAX_HOLDERS = 20_000;

export interface Trade { k: "buy" | "sell"; w: string; e: string; n: string; t: number; b: number; x: string } // wallet, eth wei, token wei, unix time, block, tx
export interface Point { t: number; o: number; h: number; l: number; c: number; v: number; n?: number } // 15 minute bucket: price in ETH per token, volume in ETH, number of trades
export interface TokenIndex {
  token: string; curve: string; from: number; cursor: number; cursorTime: number; updatedAt: number; complete: boolean;
  trades: Trade[]; points: Point[]; balances: Record<string, string>; holdersCapped?: boolean;
  totals: { buys: number; sells: number; volume: string };
}
const key = (token: string) => { if (!/^0x[a-f0-9]{40}$/.test(token)) throw new Error("invalid token"); return `chain/${token}.json`; };
const client = () => createPublicClient({ chain: robinhood, transport: http() });
const addr = (topic: Hex) => `0x${topic.slice(26)}`.toLowerCase();
const word = (data: Hex, i: number) => BigInt(`0x${data.slice(2 + i * 64, 66 + i * 64) || "0"}`);
type RawLog = { address: string; topics: Hex[]; data: Hex; blockNumber: bigint; transactionHash: Hex; logIndex: number };

/** Applies one chunk of logs to the index. Pure, so it is tested without a chain. */
export function applyLogs(ix: TokenIndex, logs: RawLog[], timeOf: (block: bigint) => number): TokenIndex {
  const bal = new Map(Object.entries(ix.balances).map(([a, v]) => [a, BigInt(v)]));
  const trades = [...ix.trades], points = [...ix.points]; let { buys, sells } = ix.totals, volume = BigInt(ix.totals.volume), capped = ix.holdersCapped;
  const move = (a: string, d: bigint) => { if (a === ZERO) return; const v = (bal.get(a) ?? 0n) + d; if (v <= 0n) bal.delete(a); else if (bal.has(a) || bal.size < MAX_HOLDERS) bal.set(a, v); else capped = true; };
  for (const l of [...logs].sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1))) {
    const a = l.address.toLowerCase(), t0 = l.topics[0];
    if (a === ix.token && t0 === TRANSFER && l.topics.length === 3) { const v = word(l.data, 0); move(addr(l.topics[1]), -v); move(addr(l.topics[2]), v); continue; }
    if (a !== ix.curve || (t0 !== BUY && t0 !== SELL) || l.topics.length < 3) continue;
    const buy = t0 === BUY, eth = word(l.data, buy ? 0 : 1), tok = word(l.data, buy ? 1 : 0);
    if (eth <= 0n || tok <= 0n) continue;
    const t = timeOf(l.blockNumber), price = Number(eth) / Number(tok);
    trades.push({ k: buy ? "buy" : "sell", w: addr(l.topics[2]), e: eth.toString(), n: tok.toString(), t, b: Number(l.blockNumber), x: l.transactionHash });
    if (buy) buys++; else sells++; volume += eth;
    const bt = Math.floor(t / BUCKET) * BUCKET, last = points.at(-1), ev = Number(eth) / 1e18;
    if (last && last.t === bt) { points[points.length - 1] = { ...last, h: Math.max(last.h, price), l: Math.min(last.l, price), c: price, v: last.v + ev, n: (last.n ?? 0) + 1 }; }
    else points.push({ t: bt, o: last ? last.c : price, h: price, l: price, c: price, v: ev, n: 1 });
  }
  return { ...ix, trades: trades.slice(-MAX_TRADES), points: points.slice(-MAX_POINTS), balances: Object.fromEntries([...bal].map(([a, v]) => [a, v.toString()])), holdersCapped: capped, totals: { buys, sells, volume: volume.toString() } };
}

/**
 * The block the token was created in: its launch transaction's block when known, otherwise the block of its first mint
 * (a Transfer from the zero address), searched backwards from the head. Returns null when the chain cannot say.
 */
async function launchBlock(token: string, txHash?: string | null): Promise<number | null> {
  const c = client();
  if (txHash && /^0x[a-fA-F0-9]{64}$/.test(txHash)) { const r = await c.getTransactionReceipt({ hash: txHash as Hex }).catch(() => null); if (r) return Number(r.blockNumber); }
  const head = await c.getBlockNumber(), STEP = 10_000_000n; // the node accepts ranges of this size for a filtered query
  let first: number | null = null;
  for (let to = head; to > 0n; to -= STEP) {
    const from = to > STEP ? to - STEP + 1n : 0n;
    const logs = (await c.request({ method: "eth_getLogs", params: [{ address: token as Address, topics: [TRANSFER, `0x${"0".repeat(64)}`], fromBlock: `0x${from.toString(16)}`, toBlock: `0x${to.toString(16)}` }] } as never)) as { blockNumber: Hex }[];
    if (logs.length) first = Math.min(...logs.map((l) => Number(BigInt(l.blockNumber))));
    else if (first != null) break; // an empty window before the first mint: nothing older exists
    if (from === 0n) break;
  }
  return first;
}

const fresh = new Map<string, { at: number; ix: TokenIndex }>();
/**
 * Returns the index, advancing it first if it is older than a few seconds. Advancing is bounded per call (so a request never
 * hangs) and safe under concurrency: a worker's result is only stored if nobody else advanced the index meanwhile.
 */
export async function tokenIndex(token: string, curve: string, opts: { txHash?: string | null; budgetMs?: number } = {}): Promise<TokenIndex> {
  token = token.toLowerCase(); curve = curve.toLowerCase();
  const hit = fresh.get(token);
  if (hit && Date.now() - hit.at < 8000) return hit.ix;
  let ix = await store.getDoc<TokenIndex>(key(token));
  if (!ix) {
    const found = await launchBlock(token, opts.txHash).catch(() => null);
    if (found == null) throw new Error("The token's history could not be read from chain yet.");
    const from = found; ix = { token, curve, from, cursor: from - 1, cursorTime: 0, updatedAt: 0, complete: false, trades: [], points: [], balances: {}, totals: { buys: 0, sells: 0, volume: "0" } };
  }
  if (Date.now() - ix.updatedAt > 12000) {
    const c = client(), t0 = Date.now(), budget = opts.budgetMs ?? 6000;
    try {
      const head = await c.getBlockNumber();
      let cur = ix, span = CHUNK;
      while (BigInt(cur.cursor) < head && Date.now() - t0 < budget) {
        const fromB = BigInt(cur.cursor) + 1n, toB = fromB + span - 1n > head ? head : fromB + span - 1n;
        let logs: RawLog[];
        try { logs = (await c.getLogs({ address: [token as Address, curve as Address], fromBlock: fromB, toBlock: toB })) as unknown as RawLog[]; }
        catch { if (span <= 2000n) throw new Error("log range refused"); span /= 4n; continue; } // the node refused the range: ask for less
        // Clock time: two real block timestamps, straight line between them.
        const [a, b] = await Promise.all([c.getBlock({ blockNumber: fromB }), c.getBlock({ blockNumber: toB })]);
        const ta = Number(a.timestamp), tb = Number(b.timestamp), n = Number(toB - fromB) || 1;
        cur = { ...applyLogs(cur, logs, (blk) => Math.round(ta + ((tb - ta) * Number(blk - fromB)) / n)), cursor: Number(toB), cursorTime: tb };
      }
      const done: TokenIndex = { ...cur, updatedAt: Date.now(), complete: BigInt(cur.cursor) >= head };
      const base = ix.cursor;
      // Store only if the stored index is still where this run started from.
      await store.mutateDoc<TokenIndex>(key(token), (stored) => (stored && stored.cursor !== base ? null : done));
      ix = (await store.getDoc<TokenIndex>(key(token))) ?? done;
    } catch { /* the chain was unreachable: serve what is stored */ }
  }
  fresh.set(token, { at: Date.now(), ix }); if (fresh.size > 200) fresh.delete(fresh.keys().next().value as string);
  return ix;
}

// ---- views a site can show ----
const eth = (wei: string) => Number(BigInt(wei)) / 1e18, tok = (wei: string) => Number(BigInt(wei) / 10n ** 12n) / 1e6;
export function tradesView(ix: TokenIndex, limit = 30) {
  return ix.trades.slice(-limit).reverse().map((t) => ({ kind: t.k, wallet: t.w, eth: eth(t.e), tokens: tok(t.n), price: Number(BigInt(t.e)) / Number(BigInt(t.n)), at: t.t, tx: t.x }));
}
export function holdersView(ix: TokenIndex, limit = 20) {
  const supply = 1_000_000_000;
  const all = Object.entries(ix.balances).filter(([a]) => a !== DEAD).map(([a, v]) => ({ wallet: a, balance: tok(v) })).sort((x, y) => y.balance - x.balance);
  const people = all.filter((h) => h.wallet !== ix.curve);
  return { count: people.length, capped: !!ix.holdersCapped, curve: all.find((h) => h.wallet === ix.curve)?.balance ?? 0,
    top: all.slice(0, limit).map((h, i) => ({ rank: i + 1, wallet: h.wallet, balance: h.balance, share: Math.round((h.balance / supply) * 10000) / 100, label: h.wallet === ix.curve ? "Bonding curve" : null })) };
}
export function chartView(ix: TokenIndex, now = Math.floor(Date.now() / 1000)) {
  const day = now - 86400, last = ix.points.at(-1) ?? null, first = ix.points[0] ?? null;
  const dayAgo = [...ix.points].reverse().find((p) => p.t <= day) ?? null, base = dayAgo ?? first; // a token younger than a day is compared with its first trade, and says so
  const recent = ix.points.filter((p) => p.t > day - BUCKET);
  return { points: ix.points.map((p) => ({ t: p.t, p: p.c, v: Math.round(p.v * 1e6) / 1e6 })), price: last?.c ?? null,
    change: last && base && base !== last && base.c > 0 ? Math.round((last.c / base.c - 1) * 10000) / 100 : null, changeSince: dayAgo ? "24h" : "launch",
    volume24h: recent.reduce((s, p) => s + p.v, 0), trades24h: recent.reduce((s, p) => s + (p.n ?? 0), 0),
    totals: { buys: ix.totals.buys, sells: ix.totals.sells, volume: eth(ix.totals.volume) }, synced: ix.complete, asOf: ix.cursorTime };
}

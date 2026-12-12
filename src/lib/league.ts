import { store } from "./store";
import { quotes, quoteOf, type Quotes } from "./prices";
import type { LeagueConfig } from "./cloud-public";

/**
 * Trading league: a game with pretend dollars and real prices. A visitor signs in with a wallet, gets the starting balance and trades the
 * verified tokens of Robinhood Chain (tokenized stocks and ETFs, cbBTC, PONS, ETH) at the price the server reads from chain.
 * No funds move and no contract is involved. The browser never supplies a price or a balance, so the board cannot be faked from a page.
 */
export interface Position { q: number; c: number } // quantity, and what it cost in pretend dollars
export interface Player { wallet: string; start: number; cash: number; pos: Record<string, Position>; trades: number; joinedAt: string; updatedAt: string; log: { t: number; side: "buy" | "sell"; symbol: string; q: number; price: number }[] }
export const FEE = 0.003; // charged on every trade, so trading on a price that is a few seconds old does not pay
export const MIN_TRADE_LIQUIDITY = 50000, MIN_TRADE_USD = 1, MAX_PLAYERS = 5000;
const PID = /^[a-z0-9_]{6,48}$/, WALLET = /^0x[a-f0-9]{40}$/;
const r6 = (n: number) => Math.round(n * 1e6) / 1e6, r2 = (n: number) => Math.round(n * 100) / 100;
const key = (pid: string, wallet: string) => { if (!PID.test(pid) || !WALLET.test(wallet)) throw new Error("invalid"); return `cloud/${pid}/league/p/${wallet}.json`; };
export const ended = (cfg: LeagueConfig, now = Date.now()) => !!cfg.endsAt && Date.parse(cfg.endsAt) <= now;
export const tradable = (q: Quotes) => q.tokens.filter((t) => t.kind !== "stable" && t.liquidityUsd >= MIN_TRADE_LIQUIDITY);

/** What a player's account is worth at these prices. A holding without a current price counts at what it cost. */
export function equityOf(p: Player, q: Quotes): number {
  return r2(p.cash + Object.entries(p.pos).reduce((s, [sym, pos]) => { const t = quoteOf(q, sym); return s + (t ? pos.q * t.usd : pos.c); }, 0));
}
/** One trade at a price the server chose. Pure: the stored account only changes when this says ok. */
export function applyTrade(p: Player, o: { symbol: string; side: "buy" | "sell"; usd: number }, price: number, now = Date.now()): { ok: true; player: Player; filled: { q: number; usd: number; all: boolean } } | { ok: false; error: string } {
  if (!(price > 0) || !Number.isFinite(price)) return { ok: false, error: "There is no price for that right now." };
  if (!(o.usd >= MIN_TRADE_USD) || !Number.isFinite(o.usd)) return { ok: false, error: `Trade at least $${MIN_TRADE_USD}.` };
  const pos = { ...p.pos }, cur = pos[o.symbol] ?? { q: 0, c: 0 };
  let cash = p.cash, q: number, usd: number, all = false;
  if (o.side === "buy") {
    usd = r2(o.usd);
    if (usd > cash + 1e-9) return { ok: false, error: `You have $${r2(cash).toLocaleString("en-US")} to spend.` };
    q = usd / (price * (1 + FEE)); cash = r6(cash - usd);
    pos[o.symbol] = { q: r6(cur.q + q), c: r6(cur.c + usd) };
  } else {
    if (!(cur.q > 0)) return { ok: false, error: `You hold no ${o.symbol}.` };
    const worth = cur.q * price * (1 - FEE);
    all = o.usd >= worth * 0.999; // asking for everything, or more, sells the whole position
    usd = all ? r2(worth) : r2(o.usd); q = all ? cur.q : usd / (price * (1 - FEE));
    cash = r6(cash + usd);
    if (all || cur.q - q < 1e-9) delete pos[o.symbol]; else pos[o.symbol] = { q: r6(cur.q - q), c: r6(cur.c * (1 - q / cur.q)) };
  }
  const player: Player = { ...p, cash, pos, trades: p.trades + 1, updatedAt: new Date(now).toISOString(), log: [...p.log, { t: Math.floor(now / 1000), side: o.side, symbol: o.symbol, q: r6(q), price }].slice(-20) };
  return { ok: true, player, filled: { q: r6(q), usd, all } };
}

type Row = { rank: number; wallet: string; equity: number; pnl: number; trades: number };
const boards = new Map<string, { asOf: number; rows: Row[]; players: number }>(); // standings per project, for one set of prices
async function board(pid: string, cfg: LeagueConfig, q: Quotes, fresh = false): Promise<{ rows: Row[]; players: number; final: boolean }> {
  const over = ended(cfg);
  if (over) { // the season is over: the standings are fixed the first time anyone looks, and never move again
    const fin = await store.getDoc<{ at: string; rows: Row[]; players: number }>(`cloud/${pid}/league/final.json`);
    if (fin && Date.parse(fin.at) >= Date.parse(cfg.endsAt!)) return { rows: fin.rows, players: fin.players, final: true };
  }
  const hit = boards.get(pid);
  if (!fresh && !over && hit && hit.asOf === q.at) return { rows: hit.rows, players: hit.players, final: false };
  const all = await store.listRows<Player>(`cloud/${pid}/league/p/`, MAX_PLAYERS);
  const rows = all.filter((p) => p && WALLET.test(p.wallet)).map((p) => { const e = equityOf(p, q); return { wallet: p.wallet, equity: e, pnl: Math.round((e / p.start - 1) * 10000) / 100, trades: p.trades }; })
    .sort((a, b) => b.pnl - a.pnl || a.wallet.localeCompare(b.wallet)).map((r, i) => ({ rank: i + 1, ...r }));
  if (over) await store.putDoc(`cloud/${pid}/league/final.json`, { at: new Date().toISOString(), rows, players: rows.length });
  boards.set(pid, { asOf: q.at, rows, players: rows.length }); if (boards.size > 200) boards.delete(boards.keys().next().value as string);
  return { rows, players: rows.length, final: over };
}

export type LeagueResult = { status: number; body: Record<string, unknown> };
const fail = (status: number, error: string, code?: string): LeagueResult => ({ status, body: { error, ...(code ? { code } : {}) } });
function mine(p: Player, q: Quotes) {
  const equity = equityOf(p, q);
  return { cash: r2(p.cash), equity, pnl: Math.round((equity / p.start - 1) * 10000) / 100, trades: p.trades, joinedAt: p.joinedAt,
    positions: Object.entries(p.pos).map(([symbol, pos]) => { const t = quoteOf(q, symbol), value = t ? pos.q * t.usd : pos.c; return { symbol, name: t?.name ?? symbol, quantity: pos.q, price: t?.usd ?? null, value: r2(value), cost: r2(pos.c), pnl: pos.c > 0 ? Math.round((value / pos.c - 1) * 10000) / 100 : 0 }; }).sort((a, b) => b.value - a.value),
    recent: [...p.log].reverse() };
}

export const league = {
  /** Everything a page shows: the market, the standings, and the signed in player's own account. */
  async view(pid: string, cfg: LeagueConfig, wallet: string | null): Promise<LeagueResult> {
    if (!cfg.enabled) return { status: 200, body: { live: false } };
    const q = await quotes(), b = await board(pid, cfg, q), me = wallet ? await store.getDoc<Player>(key(pid, wallet)) : null;
    return { status: 200, body: { live: true, name: cfg.name || "Trading league", startCash: cfg.startCash, endsAt: cfg.endsAt, ended: ended(cfg), final: b.final, fee: FEE, players: b.players, asOf: q.at,
      market: tradable(q).map((t) => ({ symbol: t.symbol, name: t.name, kind: t.kind, price: t.usd, change: t.change })), board: b.rows.slice(0, 100),
      me: me ? { ...mine(me, q), rank: b.rows.find((r) => r.wallet === wallet)?.rank ?? null } : null } };
  },
  async join(pid: string, cfg: LeagueConfig, wallet: string): Promise<LeagueResult> {
    if (!cfg.enabled) return fail(404, "There is no league here.", "off");
    if (ended(cfg)) return fail(400, "This league has ended.", "ended");
    const existing = await store.getDoc<Player>(key(pid, wallet));
    if (!existing) {
      if ((await store.listDocs(`cloud/${pid}/league/p/`)).length >= MAX_PLAYERS) return fail(507, "This league is full.");
      const at = new Date().toISOString();
      await store.mutateDoc<Player>(key(pid, wallet), (cur) => cur ?? { wallet, start: cfg.startCash, cash: cfg.startCash, pos: {}, trades: 0, joinedAt: at, updatedAt: at, log: [] });
      boards.delete(pid);
    }
    return this.view(pid, cfg, wallet);
  },
  async trade(pid: string, cfg: LeagueConfig, wallet: string, body: Record<string, unknown> | null): Promise<LeagueResult> {
    if (!cfg.enabled) return fail(404, "There is no league here.", "off");
    if (ended(cfg)) return fail(400, "This league has ended.", "ended");
    const side = body?.side === "sell" ? "sell" : body?.side === "buy" ? "buy" : null, usd = typeof body?.usd === "number" ? body.usd : Number(body?.usd);
    if (!side || typeof body?.symbol !== "string") return fail(400, "Choose what to trade.");
    const q = await quotes();
    if (Date.now() - q.at > 90_000) return fail(503, "Prices are not fresh right now. Try again in a moment.");
    const t = tradable(q).find((x) => x.symbol.toLowerCase() === String(body.symbol).toLowerCase());
    if (!t) return fail(400, "That cannot be traded in this league.");
    let out: ReturnType<typeof applyTrade> | null = null, joined = true;
    await store.mutateDoc<Player>(key(pid, wallet), (cur) => { if (!cur) { joined = false; return null; } out = applyTrade(cur, { symbol: t.symbol, side, usd }, t.usd); return out.ok ? out.player : null; });
    if (!joined) return fail(400, "Join the league first.", "join");
    const res = out as ReturnType<typeof applyTrade> | null;
    if (!res || !res.ok) return fail(400, res && !res.ok ? res.error : "The trade did not go through.");
    boards.delete(pid);
    const v = await this.view(pid, cfg, wallet);
    return { status: 200, body: { ...v.body, filled: { symbol: t.symbol, side, quantity: res.filled.q, usd: res.filled.usd, price: t.usd } } };
  },
};

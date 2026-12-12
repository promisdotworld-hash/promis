import { createPublicClient, http, parseAbiItem, type Hex } from "viem";
import { robinhood, RPC_URL, serverRpc, privateRpc } from "./chain";
import { store } from "./store";
import { append } from "./ledger";
import { getSettings } from "./settings";
import { treasury, ethUsd, weiPerCredit, payKey, USDG, withLivePromis, type Payment } from "./payments";

/**
 * Paying for credits with no wallet connected: the buyer copies Promis's address and an exact amount, and sends it from any wallet on
 * Robinhood Chain. The amount is the pack's price plus a few unique last digits, so the payment itself says which order it is for.
 * The server finds it onchain (USDG by its Transfer logs, ETH by reading the blocks since the order was made) or is handed the transaction
 * hash, checks it against the order (to the treasury, the exact amount, after the order was made, succeeded) and credits the account once:
 * the ledger key is the transaction's, the same key a payment made any other way would use, and a transaction already credited to one
 * account can never be credited to another.
 */
export type InvoiceSlot = "eth" | "stable" | "promis";
/** $PROMIS (12 Dec 2026, the owner): paid for credits and burned, all of it. It is sent straight to the burn address, so every token
 *  paid is out of supply the moment it is paid, provably, onchain; Promis never holds it. Priced by the admin's price per credit. */
export const PROMIS_TOKEN = { address: "0xaeb60473d69b26ef599356799a21a572b7a85490", symbol: "PROMIS", decimals: 18 } as const, BURN = "0x000000000000000000000000000000000000dead";
const tokenOf = (slot: InvoiceSlot) => (slot === "promis" ? PROMIS_TOKEN : USDG);
export interface Invoice { id: string; accountId: string; credits: number; slot: InvoiceSlot; symbol: string; decimals: number; amount: string; to: string; usd: number; createdAt: string; expiresAt: string; fromBlock: string; scanned: string; logScanned: string; checkedAt?: number; status: "open" | "paid" | "expired"; txHash?: string; block?: string; paidAt?: string }
export const PAY_WINDOW_MS = 30 * 60_000, MATCH_MS = 24 * 3600_000;
const TAIL = 9999, ETH_STEP = 10n ** 10n; // ETH amounts end on the 8th decimal
const client = () => createPublicClient({ chain: robinhood, transport: http(serverRpc()) }), publicClient = () => createPublicClient({ chain: robinhood, transport: http(RPC_URL) });
const invKey = (id: string) => `invoices/${id}.json`, amountKey = (slot: InvoiceSlot, amount: string) => `invoices/amount/${slot}_${amount}.json`;
const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

/** the price of a pack in the token's smallest unit, before the unique digits */
export function baseAmount(slot: InvoiceSlot, credits: number, usdPerCredit: number, ethUsdPrice: number, promisPerCredit = 0): bigint | null {
  if (slot === "promis") { if (!(credits > 0) || !(promisPerCredit > 0)) return null; const v = BigInt(Math.round(credits * promisPerCredit * 1e6)) * 10n ** 12n; return ((v + ETH_STEP - 1n) / ETH_STEP) * ETH_STEP; }
  if (!(credits > 0) || !(usdPerCredit > 0)) return null;
  if (slot === "stable") return BigInt(Math.round(credits * usdPerCredit * 1e6)) * 10n ** BigInt(USDG.decimals - 6);
  const w = weiPerCredit(usdPerCredit, ethUsdPrice); if (!w) return null; const wei = w * BigInt(credits); return ((wei + ETH_STEP - 1n) / ETH_STEP) * ETH_STEP;
}
/** the unique last digits: 1 to 9999 of the smallest step shown (a millionth of a dollar for USDG, 0.00000001 ETH) */
export const tailUnit = (slot: InvoiceSlot) => (slot === "stable" ? 10n ** BigInt(USDG.decimals - 6) : ETH_STEP); /* ETH and $PROMIS: the 8th decimal */

export async function createInvoice(accountId: string, credits: number, slot: InvoiceSlot): Promise<{ ok: true; invoice: Invoice } | { ok: false; status: number; error: string }> {
  const s0 = await getSettings(true), s = slot === "promis" ? await withLivePromis(s0) : s0, to = slot === "promis" ? BURN : treasury(); if (!to) return { ok: false, status: 503, error: "Payments are not set up yet." };
  if (slot === "promis" && !(s.promisPerCredit > 0)) return { ok: false, status: 400, error: s0.promisLive ? "The $PROMIS price cannot be read right now. Try again in a minute." : "Paying with $PROMIS is not switched on yet." };
  if (!s.packs.includes(credits)) return { ok: false, status: 400, error: "Choose one of the packs." };
  if (s.pay[slot]) return { ok: false, status: 400, error: "This currency is paid through the payment contract." };
  const usd = slot === "eth" ? await ethUsd() : 1; if (!(usd > 0)) return { ok: false, status: 503, error: "The ETH price is not available right now. Try USDG, or again in a minute." };
  const base = baseAmount(slot, credits, s.usdPerCredit, usd, s.promisPerCredit); if (!base) return { ok: false, status: 503, error: "Payments are switched off right now." };
  const rate = (await store.cacheGet<{ n: number; at: number }>(`inv_rate_${accountId}`, 10 * 60_000).catch(() => null)) ?? { n: 0, at: Date.now() };
  if (rate.n >= 12) return { ok: false, status: 429, error: "Too many payment requests. Wait a few minutes." };
  await store.cacheSet(`inv_rate_${accountId}`, { n: rate.n + 1, at: rate.at });
  const now = Date.now(), block = await client().getBlockNumber().catch(() => null); if (block == null) return { ok: false, status: 503, error: "Robinhood Chain cannot be reached right now. Try again in a minute." };
  for (let i = 0; i < 25; i++) {
    const tail = BigInt(1 + Math.floor(Math.random() * TAIL)), amount = (base + tail * tailUnit(slot)).toString();
    const held = await store.getDoc<{ id: string; until: number }>(amountKey(slot, amount)); if (held && held.until > now) continue;
    const id = "inv_" + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    const from = (block > 20n ? block - 20n : 0n).toString();
    const inv: Invoice = { id, accountId, credits, slot, symbol: slot === "eth" ? "ETH" : tokenOf(slot).symbol, decimals: slot === "eth" ? 18 : tokenOf(slot).decimals, amount, to, usd: +(credits * s.usdPerCredit).toFixed(2), createdAt: new Date(now).toISOString(), expiresAt: new Date(now + PAY_WINDOW_MS).toISOString(), fromBlock: from, scanned: from, logScanned: from, status: "open" };
    await store.putDoc(amountKey(slot, amount), { id, until: now + MATCH_MS }); await store.putDoc(invKey(id), inv);
    return { ok: true, invoice: inv };
  }
  return { ok: false, status: 503, error: "Could not make a payment request. Try again." };
}
export const getInvoice = (id: string) => (/^inv_[0-9a-f]{24}$/.test(id) ? store.getDoc<Invoice>(invKey(id)) : Promise.resolve(null));

/** one call to the chain, waiting and trying again when the public node says too many requests */
async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  for (let k = 0; ; k++) {
    const r = await fetch(serverRpc(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store" });
    const j = (await r.json().catch(() => null)) as { result?: T; error?: { code: number; message: string } } | null;
    if (j && "result" in j) return j.result as T;
    if (k < 3 && (r.status === 429 || j?.error?.code === 429)) { await new Promise((w) => setTimeout(w, 400 * (k + 1))); continue; }
    throw new Error(j?.error?.message || `rpc ${r.status}`);
  }
}
const hex = (n: bigint) => "0x" + n.toString(16);
/**
 * ETH sent to the treasury, found without reading every block: the treasury's balance is read each look; when it moved since the last
 * look, the block where it moved is found by halving (about a dozen reads), and that block's transactions to the treasury are matched to
 * payment requests by their exact amount. The node keeps recent state only, so a gap longer than WATCH_BLOCKS (nobody looking for about
 * eight minutes) is skipped: such a payment is claimed with its transaction hash.
 */
const WATCH = "invoices/eth-watch.json", watchBlocks = () => (privateRpc() ? 800_000n : 4000n); // a private node keeps old state (archive): a day of blocks
export async function watchEth(): Promise<void> {
  const T = treasury(); if (!T) return;
  const prev = await store.getDoc<{ block: string; balance: string; at: number }>(WATCH); if (prev && Date.now() - prev.at < 2500) return;
  const latest = BigInt(await rpc<string>("eth_blockNumber", [])), bal = BigInt(await rpc<string>("eth_getBalance", [T, hex(latest)]));
  if (prev && BigInt(prev.balance) !== bal && latest > BigInt(prev.block) && latest - BigInt(prev.block) <= watchBlocks()) {
    let lo = BigInt(prev.block), loBal = BigInt(prev.balance);
    for (let k = 0; k < 6 && loBal !== bal; k++) {
      let a = lo, b = latest; while (b - a > 1n) { const mid = (a + b) / 2n, v = BigInt(await rpc<string>("eth_getBalance", [T, hex(mid)])); if (v === loBal) a = mid; else b = mid; }
      const blk = await rpc<{ transactions: { hash: string; to: string | null; value: string }[] } | null>("eth_getBlockByNumber", [hex(b), true]);
      for (const t of blk?.transactions ?? []) if ((t.to ?? "").toLowerCase() === T && BigInt(t.value) > 0n) await matchPayment("eth", t.hash as Hex, BigInt(t.value)).catch(() => {});
      lo = b; loBal = BigInt(await rpc<string>("eth_getBalance", [T, hex(b)]));
    }
  }
  await store.putDoc(WATCH, { block: latest.toString(), balance: bal.toString(), at: Date.now() });
}
/** a payment found onchain goes to the request holding its exact amount; one that matches none is kept for Promis to see */
async function matchPayment(slot: InvoiceSlot, hash: Hex, value: bigint): Promise<void> {
  const held = await store.getDoc<{ id: string; until: number }>(amountKey(slot, value.toString())), inv = held ? await getInvoice(held.id) : null;
  if (!inv || inv.status !== "open") { await store.putDoc(`invoices/unmatched/${hash.toLowerCase()}.json`, { slot, hash, value: value.toString(), at: new Date().toISOString() }); return; }
  const v = await verifyTx(inv, hash); if (v.ok) await settleInvoice(inv, hash, v.block, v.payer);
}
/** USDG transferred to the treasury with exactly this amount, from its Transfer logs since the last look */
async function scanUsdg(inv: Invoice, latest: bigint): Promise<{ hash: Hex; block: bigint } | { scanned: bigint }> {
  let from = BigInt(inv.logScanned) + 1n; const c = client(), want = BigInt(inv.amount);
  for (let k = 0; k < 12 && from <= latest; k++) {
    const to = latest < from + 19_999n ? latest : from + 19_999n;
    const q = { address: tokenOf(inv.slot).address as Hex, event: TRANSFER, args: { to: inv.to as Hex }, fromBlock: from, toBlock: to } as const;
    /* a private plan may cap how many blocks one log query covers: the public node answers then */
    const logs = await c.getLogs(q).catch(() => publicClient().getLogs(q));
    for (const l of logs) if (l.args.value === want && l.transactionHash) return { hash: l.transactionHash, block: l.blockNumber ?? to };
    from = to + 1n;
  }
  return { scanned: from - 1n };
}
/** checks a transaction against an order: it succeeded after the order was made and moved exactly the amount to the treasury */
export async function verifyTx(inv: Invoice, hash: Hex): Promise<{ ok: true; block: bigint; payer: string } | { ok: false; status: number; error: string }> {
  const c = client(), [tx, rc] = await Promise.all([c.getTransaction({ hash }).catch(() => null), c.getTransactionReceipt({ hash }).catch(() => null)]);
  if (!tx || !rc) return { ok: false, status: 404, error: "Transaction not found on Robinhood Chain yet. Try again in a moment." };
  if (rc.status !== "success") return { ok: false, status: 400, error: "The transaction failed onchain. Nothing was paid." };
  if (rc.blockNumber < BigInt(inv.fromBlock)) return { ok: false, status: 400, error: "This transaction was made before this payment request." };
  const want = BigInt(inv.amount), to = inv.to.toLowerCase();
  if (inv.slot === "eth") { if ((tx.to ?? "").toLowerCase() !== to || tx.value !== want) return { ok: false, status: 400, error: "This transaction did not send the exact amount of ETH to the Promis address." }; return { ok: true, block: rc.blockNumber, payer: tx.from.toLowerCase() }; }
  const pad = (a: string) => "0x" + a.toLowerCase().replace(/^0x/, "").padStart(64, "0"), TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const T = tokenOf(inv.slot), hit = rc.logs.find((l) => l.address.toLowerCase() === T.address.toLowerCase() && l.topics[0] === TOPIC && (l.topics[2] ?? "").toLowerCase() === pad(to) && BigInt(l.data) === want);
  if (!hit) return { ok: false, status: 400, error: `This transaction did not send the exact amount of ${T.symbol} to the ${inv.slot === "promis" ? "burn" : "Promis"} address.` };
  return { ok: true, block: rc.blockNumber, payer: ("0x" + (hit.topics[1] ?? "").slice(26)).toLowerCase() };
}
/** credits the order's account for a verified transaction, once */
export async function settleInvoice(inv: Invoice, hash: Hex, block: bigint, payer: string): Promise<{ ok: true; credits: number; invoice: Invoice } | { ok: false; status: number; error: string }> {
  const existing = await store.getDoc<Payment>(payKey(hash, 0));
  if (existing && existing.accountId !== inv.accountId) return { ok: false, status: 400, error: "This transaction was already counted for another account." };
  let applied = false;
  await store.updateAccount(inv.accountId, (acc) => { const r = append(acc.ledger, { key: `buy:${hash}:0`, type: "purchase", amount: inv.credits, note: `Bought ${inv.credits} credits with ${inv.symbol}` }); applied = r.applied; if (!r.applied) return false; acc.ledger = r.entries; });
  if (!existing) await store.putDoc(payKey(hash, 0), { id: `${hash}:0`, at: new Date().toISOString(), accountId: inv.accountId, txHash: hash, logIndex: 0, slot: inv.slot, symbol: inv.symbol, decimals: inv.decimals, payer, received: inv.amount, burned: "0", credits: inv.credits, perCredit: (BigInt(inv.amount) / BigInt(inv.credits)).toString(), usd: inv.usd } satisfies Payment);
  const done: Invoice = { ...inv, status: "paid", txHash: hash, block: block.toString(), paidAt: new Date().toISOString() };
  await store.putDoc(invKey(inv.id), done);
  return { ok: true, credits: applied ? inv.credits : 0, invoice: done };
}
/** looks for the order's payment onchain (at most once every few seconds per order) */
export async function checkInvoice(inv: Invoice): Promise<Invoice> {
  if (inv.status !== "open") return inv;
  const now = Date.now(); if (now - new Date(inv.createdAt).getTime() > MATCH_MS) { const x: Invoice = { ...inv, status: "expired" }; await store.putDoc(invKey(inv.id), x); return x; }
  if (inv.checkedAt && now - inv.checkedAt < 3000) return inv;
  const latest = await client().getBlockNumber().catch(() => null); if (latest == null) return inv;
  if (inv.slot === "eth") { await watchEth().catch(() => {}); const again = await getInvoice(inv.id); return again ?? inv; }
  const found = await scanUsdg(inv, latest).catch(() => null); if (!found) return inv;
  if ("hash" in found) { const v = await verifyTx(inv, found.hash); if (v.ok) { const r = await settleInvoice(inv, found.hash, v.block, v.payer); if (r.ok) return r.invoice; } return inv; }
  const next: Invoice = { ...inv, checkedAt: now, logScanned: found.scanned.toString() };
  const now2 = await store.getDoc<Invoice>(invKey(inv.id)); if (now2 && now2.status !== "open") return now2; // settled meanwhile by another look
  await store.putDoc(invKey(inv.id), next); return next;
}
export const publicInvoice = (i: Invoice) => ({ id: i.id, credits: i.credits, slot: i.slot, symbol: i.symbol, decimals: i.decimals, amount: i.amount, to: i.to, usd: i.usd, createdAt: i.createdAt, expiresAt: i.expiresAt, status: i.status, txHash: i.txHash ?? null, block: i.block ?? null, chainId: robinhood.id });

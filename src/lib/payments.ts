import { createPublicClient, http, keccak256, parseEventLogs, toHex, erc20Abi, type Address, type Hex } from "viem";
import { robinhood, serverRpc } from "./chain";
import { PAY, PAY_ETH } from "./contracts";
import { quotes } from "./prices";
import { MARKET_TOKENS } from "./kit";
import { store } from "./store";
import { append } from "./ledger";
import { getSettings, type PayMethod, type Settings } from "./settings";

/**
 * Buying credits onchain. The buyer's wallet calls PromisPay.pay(amount, ref) where ref is a hash of their account id.
 * The server never trusts the browser: it reads the receipt from Robinhood Chain and credits exactly what the Paid event says arrived.
 */
export type Slot = "stable" | "promis" | "eth";
const SLOTS: Slot[] = ["stable", "promis", "eth"], ZERO = "0x0000000000000000000000000000000000000000";
export interface Payment { id: string; at: string; accountId: string; txHash: string; logIndex: number; slot: Slot; symbol: string; decimals: number; payer: string; received: string; burned: string; credits: number; perCredit: string; usd: number | null }
export const refFor = (accountId: string): Hex => keccak256(toHex(`promis:${accountId}`));
const client = () => createPublicClient({ chain: robinhood, transport: http(serverRpc()) });

/** Token units for one credit, as an exact integer. */
export function perCredit(s: Settings, slot: Exclude<Slot, "eth">): bigint | null {
  const m = s.pay[slot]; if (!m) return null;
  const price = slot === "stable" ? s.usdPerCredit : s.promisPerCredit;
  if (!(price > 0)) return null;
  // Six decimals of price precision, then scaled to the token's decimals without floating point.
  const micro = BigInt(Math.round(price * 1e6));
  return m.decimals >= 6 ? micro * 10n ** BigInt(m.decimals - 6) : micro / 10n ** BigInt(6 - m.decimals);
}
/**
 * The price of ETH in dollars that payments are counted at: the onchain pool price, which may move at most 5% from the price last used
 * while that one is younger than six hours. A pool pushed far off for a moment therefore cannot buy credits cheaply.
 */
export function steadyPrice(now: number, last: { usd: number; at: number } | null, at: number): number {
  if (!(now > 0)) return 0; if (!last || !(last.usd > 0) || at - last.at > 6 * 3600_000) return now;
  return Math.min(last.usd * 1.05, Math.max(last.usd * 0.95, now));
}
export async function ethUsd(): Promise<number> {
  const q = await quotes().catch(() => null); if (!q || !(q.ethUsd > 0)) return 0;
  const last = await store.cacheGet<{ usd: number; at: number }>("pay_eth_usd", 6 * 3600_000).catch(() => null), now = Date.now();
  const usd = steadyPrice(q.ethUsd, last, now);
  if (!last || now - last.at > 60_000) await store.cacheSet("pay_eth_usd", { usd, at: now });
  return usd;
}
/* ---------- $PROMIS at its market price ----------
   The token trades on its Uniswap v4 pool against ETH (pool found from its swaps on 12 Dec 2026; currency0 is ETH, currency1 $PROMIS).
   Its price in dollars is the pool's PROMIS per ETH against the ETH price payments already use. A moment's pump cannot make credits
   cheap: the price used is the lower of now and the last ten minutes, so a spike is charged at the price before it. */
export const PROMIS_POOL = "0x84e565da0a83af664b7e6a7814373b53be49bd97a05d9bcbf5c14ec3b636859e" as Hex;
const STATE_VIEW = "0xF3334192D15450CdD385c8B70e03f9A6bD9E673b" as Address;
const slot0Abi = [{ type: "function", name: "getSlot0", stateMutability: "view", inputs: [{ name: "poolId", type: "bytes32" }], outputs: [{ name: "sqrtPriceX96", type: "uint160" }, { name: "tick", type: "int24" }, { name: "protocolFee", type: "uint24" }, { name: "lpFee", type: "uint24" }] }] as const;
/** $PROMIS per ETH from a pool's sqrtPriceX96 (both 18 decimals): (sqrtP / 2^96)^2 */
export const promisPerEthOf = (sqrtPriceX96: bigint): number => { const r = Number(sqrtPriceX96) / 2 ** 96; return r * r; };
export function guardedPromisUsd(now: number, samples: { usd: number; at: number }[], at: number): number {
  if (!(now > 0)) return 0; const recent = samples.filter((x) => x.usd > 0 && at - x.at <= 10 * 60_000).map((x) => x.usd); return Math.min(now, ...recent);
}
export async function promisUsd(): Promise<number> {
  try {
    const [s0, eth] = await Promise.all([client().readContract({ address: STATE_VIEW, abi: slot0Abi, functionName: "getSlot0", args: [PROMIS_POOL] }), ethUsd()]);
    const per = promisPerEthOf(s0[0]); if (!(per > 0) || !(eth > 0)) return 0; const now = eth / per, at = Date.now();
    const samples = (await store.cacheGet<{ usd: number; at: number }[]>("pay_promis_usd", 15 * 60_000).catch(() => null)) ?? [];
    const usd = guardedPromisUsd(now, samples, at);
    if (!samples.length || at - samples[samples.length - 1].at > 30_000) await store.cacheSet("pay_promis_usd", [...samples.filter((x) => at - x.at <= 10 * 60_000), { usd: now, at }].slice(-40)).catch(() => {});
    return usd;
  } catch (e) { console.warn(`[promis-price] ${(e as Error).message?.slice(0, 160)}`); return 0; }
}
/** $PROMIS for one credit: the dollar price of a credit, less the $PROMIS discount, at the token's market price. 0 when no price can be read. */
export function promisPerCreditAt(usdPerCredit: number, discountPct: number, usd: number): number {
  if (!(usdPerCredit > 0) || !(usd > 0)) return 0; const v = (usdPerCredit * (1 - Math.min(90, Math.max(0, discountPct)) / 100)) / usd; return Math.ceil(v * 1e6) / 1e6;
}
/** The settings with $PROMIS priced from the market now (when promisLive is on). */
export async function withLivePromis(s: Settings): Promise<Settings> { if (!s.promisLive) return s; return { ...s, promisPerCredit: promisPerCreditAt(s.usdPerCredit, s.promisDiscountPct, await promisUsd()) }; }
/** Wei for one credit at a price of ETH in dollars, as an exact integer. */
export function weiPerCredit(usdPerCredit: number, usd: number): bigint | null {
  if (!(usdPerCredit > 0) || !(usd > 0)) return null;
  const wei = (BigInt(Math.round(usdPerCredit * 1e6)) * 10n ** 18n) / BigInt(Math.round(usd * 1e6)); return wei > 0n ? wei : null;
}
async function priceOf(s: Settings, slot: Slot): Promise<bigint | null> { return slot === "eth" ? (s.pay.eth ? weiPerCredit(s.usdPerCredit, await ethUsd()) : null) : perCredit(s, slot); }

/**
 * Paying straight to Promis's own wallet, with no contract in between: ETH is sent to the wallet, USDG is transferred to it. The payment
 * says whose it is in its own data (the account's ref, 32 bytes: the whole data of an ETH payment, the tail of a USDG transfer), so the
 * server credits the right account from what is onchain and nobody can claim someone else's payment by knowing its hash.
 * The wallet is PROMIS_TREASURY (an address, not a secret). A slot that has a payment contract linked uses the contract instead.
 */
export const treasury = (env: Record<string, string | undefined> = process.env): string | null => { const a = (env.PROMIS_TREASURY ?? "").trim().toLowerCase(); return /^0x[0-9a-f]{40}$/.test(a) && a !== ZERO ? a : null; };
export const USDG = MARKET_TOKENS.find((t) => t.symbol === "USDG")!, TRANSFER_SIG = "0xa9059cbb", TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const directPrice = async (s: Settings, slot: "eth" | "stable"): Promise<bigint | null> => { if (!(s.usdPerCredit > 0)) return null; return slot === "eth" ? weiPerCredit(s.usdPerCredit, await ethUsd()) : BigInt(Math.round(s.usdPerCredit * 1e6)) * 10n ** BigInt(USDG.decimals - 6); };
/** What a transaction paid straight to the wallet, read from the transaction itself: null when it is not such a payment for this ref. */
export function readDirect(tx: { to: string | null; from: string; input: string; value: bigint }, logs: { address: string; topics: readonly string[]; data: string }[], wallet: string, ref: string): { slot: "eth" | "stable"; received: bigint } | { wrongRef: true } | null {
  const to = (tx.to ?? "").toLowerCase(), input = tx.input.toLowerCase(), r = ref.toLowerCase().replace(/^0x/, ""), pad = (a: string) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  if (to === wallet && tx.value > 0n) return input === "0x" + r ? { slot: "eth", received: tx.value } : { wrongRef: true };
  if (to === USDG.address.toLowerCase() && input.startsWith(TRANSFER_SIG) && input.slice(10, 74) === pad(wallet)) {
    if (input.length !== 10 + 64 * 3 || input.slice(138) !== r) return { wrongRef: true };
    /* what arrived is what the token itself says moved from the payer to the wallet, not what the call asked for */
    let got = 0n; for (const l of logs) if (l.address.toLowerCase() === to && l.topics[0] === TRANSFER_TOPIC && l.topics[1]?.toLowerCase() === "0x" + pad(tx.from) && l.topics[2]?.toLowerCase() === "0x" + pad(wallet)) got += BigInt(l.data);
    return got > 0n ? { slot: "stable", received: got } : null;
  }
  return null;
}
async function claimDirect(accountId: string, txHash: Hex, s: Settings, receipt: { logs: { address: string; topics: readonly string[]; data: string }[] }): Promise<{ ok: true; credits: number; payments: Payment[] } | { ok: false; status: number; error: string } | null> {
  const wallet = treasury(); if (!wallet) return null;
  const tx = await client().getTransaction({ hash: txHash }).catch(() => null); if (!tx) return null;
  const d = readDirect({ to: tx.to, from: tx.from, input: tx.input, value: tx.value }, receipt.logs as never, wallet, refFor(accountId)); if (!d) return null;
  if ("wrongRef" in d) return { ok: false, status: 400, error: "This payment does not say which account it is for, or it was made for a different account. Contact Promis with the transaction hash." };
  if (s.pay[d.slot]) return { ok: false, status: 400, error: "Payments in this currency go through the payment contract." };
  if (!(await store.findAccount(accountId))) return { ok: false, status: 401, error: "Sign in first." };
  const existing = await store.getDoc<Payment>(payKey(txHash, 0)), pc = existing ? BigInt(existing.perCredit) : await directPrice(s, d.slot), symbol = d.slot === "eth" ? "ETH" : USDG.symbol, decimals = d.slot === "eth" ? 18 : USDG.decimals;
  if (!pc || pc <= 0n) return { ok: false, status: 503, error: `${symbol} payments are switched off right now. Your payment is onchain: contact Promis with the transaction hash.` };
  const credits = existing ? existing.credits : Number(d.received / pc);
  if (credits < 1) return { ok: false, status: 400, error: "This payment is smaller than the price of one credit." };
  const p: Payment = existing ?? { id: `${txHash}:0`, at: new Date().toISOString(), accountId, txHash, logIndex: 0, slot: d.slot, symbol, decimals, payer: tx.from.toLowerCase(), received: d.received.toString(), burned: "0", credits, perCredit: pc.toString(), usd: +(credits * s.usdPerCredit).toFixed(2) };
  if (p.accountId !== accountId) return { ok: false, status: 400, error: "This payment was made for a different account." };
  let applied = false;
  await store.updateAccount(accountId, (acc) => { const r = append(acc.ledger, { key: `buy:${txHash}:0`, type: "purchase", amount: p.credits, note: `Bought ${p.credits} credits with ${symbol}` }); applied = r.applied; if (!r.applied) return false; acc.ledger = r.entries; });
  if (!existing) await store.putDoc(payKey(txHash, 0), p);
  return { ok: true, credits: applied ? p.credits : 0, payments: [p] };
}
export async function methods(s0: Settings) {
  const s = await withLivePromis(s0);
  const out: { slot: Slot; symbol: string; decimals: number; token: string; contract: string; burnBps: number; perCredit: string; direct?: boolean }[] = []; const wallet = treasury();
  for (const slot of SLOTS) { const m = s.pay[slot], pc = m ? await priceOf(s, slot) : null; if (m && pc && pc > 0n) out.push({ slot, symbol: m.symbol, decimals: m.decimals, token: m.token, contract: m.contract, burnBps: m.burnBps, perCredit: pc.toString() });
    else if (!m && slot === "promis" && s.promisPerCredit > 0) out.push({ slot, symbol: "PROMIS", decimals: 18, token: "0xaeb60473d69b26ef599356799a21a572b7a85490", contract: "0x000000000000000000000000000000000000dead", burnBps: 10000, perCredit: (BigInt(Math.round(s.promisPerCredit * 1e6)) * 10n ** 12n).toString(), direct: true }); /* $PROMIS: sent to the burn address, all of it burned */
    else if (!m && wallet && slot !== "promis") { const dp = await directPrice(s, slot); if (dp && dp > 0n) out.push({ slot, symbol: slot === "eth" ? "ETH" : USDG.symbol, decimals: slot === "eth" ? 18 : USDG.decimals, token: slot === "eth" ? ZERO : USDG.address.toLowerCase(), contract: wallet, burnBps: 0, perCredit: dp.toString(), direct: true }); } }
  return out;
}

/** Reads a deployed PromisPay and checks it is the tested template, byte for byte. */
export async function inspectPay(txHash: Hex, deployer: string, slot: Slot = "stable"): Promise<{ ok: true; method: PayMethod } | { ok: false; error: string }> {
  const c = client();
  const receipt = await c.getTransactionReceipt({ hash: txHash }).catch(() => null);
  if (!receipt) return { ok: false, error: "Transaction not found on Robinhood Chain yet. Try again in a moment." };
  if (receipt.status !== "success" || receipt.to || !receipt.contractAddress) return { ok: false, error: "This transaction did not create a contract." };
  if (receipt.from.toLowerCase() !== deployer) return { ok: false, error: "This contract was deployed by a different wallet." };
  const address = receipt.contractAddress;
  const code = await c.getCode({ address }).catch(() => null);
  if (slot === "eth") {
    if (!code || code.toLowerCase() !== PAY_ETH.deployedBytecode.toLowerCase()) return { ok: false, error: "The deployed code is not the PromisPayEth template, so it was not linked." };
    const reserve = (await c.readContract({ address, abi: PAY_ETH.abi, functionName: "reserve" })) as Address;
    return { ok: true, method: { contract: address.toLowerCase(), token: ZERO, symbol: "ETH", decimals: 18, burnBps: 0, reserve: reserve.toLowerCase(), linkedAt: new Date().toISOString(), txHash } };
  }
  if (!code || code.toLowerCase() !== PAY.deployedBytecode.toLowerCase()) return { ok: false, error: "The deployed code is not the PromisPay template, so it was not linked." };
  const rd = <T>(functionName: string) => c.readContract({ address, abi: PAY.abi, functionName }) as Promise<T>;
  const [token, reserve, burnBps] = await Promise.all([rd<Address>("token"), rd<Address>("reserve"), rd<bigint>("burnBps")]);
  const [symbol, decimals] = await Promise.all([c.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }).catch(() => null), c.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }).catch(() => null)]);
  if (symbol == null || decimals == null) return { ok: false, error: "The payment token is not a readable ERC-20 on Robinhood Chain." };
  return { ok: true, method: { contract: address.toLowerCase(), token: token.toLowerCase(), symbol: String(symbol).slice(0, 16), decimals: Number(decimals), burnBps: Number(burnBps), reserve: reserve.toLowerCase(), linkedAt: new Date().toISOString(), txHash } };
}

export const payKey = (tx: string, i: number) => `payments/${tx.toLowerCase().replace(/^0x/, "")}_${i}.json`;
/** Credits an account for a payment transaction. Safe to call twice: each Paid event is credited once, ever. */
export async function claimPayment(accountId: string, txHash: Hex): Promise<{ ok: true; credits: number; payments: Payment[] } | { ok: false; status: number; error: string }> {
  const s = await getSettings(true);
  const bySlot = SLOTS.flatMap((slot) => (s.pay[slot] ? [{ slot, m: s.pay[slot]! }] : []));
  if (!bySlot.length && !treasury()) return { ok: false, status: 503, error: "Payments are not set up yet." };
  const receipt = await client().getTransactionReceipt({ hash: txHash }).catch(() => null);
  if (!receipt) return { ok: false, status: 404, error: "Transaction not found on Robinhood Chain yet. Try again in a moment." };
  if (receipt.status !== "success") return { ok: false, status: 400, error: "The transaction reverted. Nothing was paid." };
  const ref = refFor(accountId);
  const logs = parseEventLogs({ abi: PAY.abi, eventName: "Paid", logs: receipt.logs }) as unknown as { address: string; logIndex: number; args: { payer: string; ref: Hex; received: bigint; burned: bigint } }[];
  const mine = logs.flatMap((l) => { const hit = bySlot.find((x) => x.m.contract === l.address.toLowerCase()); return hit && l.args.ref === ref ? [{ l, ...hit }] : []; });
  if (!mine.length) { const direct = await claimDirect(accountId, txHash, s, receipt as never); if (direct) return direct; }
  if (!mine.length) return { ok: false, status: 400, error: logs.length ? "This payment was made for a different account." : "This transaction is not a Promis payment." };

  if (!(await store.findAccount(accountId))) return { ok: false, status: 401, error: "Sign in first." };
  const out: Payment[] = []; let total = 0;
  for (const { l, slot, m } of mine) {
    const pc = await priceOf(s, slot);
    const existing = await store.getDoc<Payment>(payKey(txHash, l.logIndex));
    if (!existing && (!pc || pc <= 0n)) return { ok: false, status: 503, error: `${m.symbol} payments are switched off right now. Your payment is onchain: contact Promis with the transaction hash.` };
    const credits = existing ? existing.credits : Number(l.args.received / pc!);
    const p: Payment = existing ?? { id: `${txHash}:${l.logIndex}`, at: new Date().toISOString(), accountId, txHash, logIndex: l.logIndex, slot, symbol: m.symbol, decimals: m.decimals, payer: l.args.payer.toLowerCase(), received: l.args.received.toString(), burned: l.args.burned.toString(), credits, perCredit: pc!.toString(), usd: slot === "stable" ? Number(l.args.received) / 10 ** m.decimals : slot === "eth" && pc ? +((Number(l.args.received) / Number(pc)) * s.usdPerCredit).toFixed(2) : null };
    // The ledger key makes this exact payment count once, however many requests or retries arrive.
    let applied = false;
    await store.updateAccount(accountId, (acc) => { const r = append(acc.ledger, { key: `buy:${txHash}:${l.logIndex}`, type: "purchase", amount: p.credits, note: `Bought ${p.credits} credits with ${m.symbol}` }); applied = r.applied; if (!r.applied) return false; acc.ledger = r.entries; });
    if (!existing) await store.putDoc(payKey(txHash, l.logIndex), p);
    if (applied) total += p.credits;
    out.push(p);
  }
  return { ok: true, credits: total, payments: out };
}
export async function listPayments(limit = 300): Promise<Payment[]> {
  const keys = (await store.listDocs("payments/")).slice(-2000);
  const all: Payment[] = [];
  for (let i = 0; i < keys.length; i += 40) all.push(...(await Promise.all(keys.slice(i, i + 40).map((k) => store.getDoc<Payment>(k)))).filter((p): p is Payment => !!p));
  return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

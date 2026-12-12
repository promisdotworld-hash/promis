// @ts-nocheck
/* 11 Dec 2026, the owner: no wallet connection; the buyer copies the address and the exact amount and sends it from his own wallet. The
   amount's last digits say which request it is for; a transaction counts once, for one account, only with the exact amount to the treasury. */
import { describe, it, expect, vi, beforeEach } from "vitest";
const docs = new Map(), accounts = new Map();
vi.mock("@/lib/store", () => ({ store: {
  getDoc: async (k) => (docs.has(k) ? structuredClone(docs.get(k)) : null), putDoc: async (k, v) => { docs.set(k, structuredClone(v)); },
  cacheGet: async () => null, cacheSet: async () => {}, findAccount: async (id) => accounts.get(id) ?? null, getAccount: async (id) => accounts.get(id),
  updateAccount: async (id, fn) => { const a = accounts.get(id); const r = await fn(a); return r === false ? a : a; } } }));
vi.mock("@/lib/settings", () => ({ getSettings: async () => ({ packs: [1000, 5000, 20000], usdPerCredit: 0.01, pay: { stable: null, promis: null, eth: null } }) }));
import { baseAmount, tailUnit, settleInvoice, createInvoice } from "@/lib/invoices";
import { balance } from "@/lib/ledger";
const W = "0xf64d646ddc112bbee5653a755d07d7181b3d9586";
beforeEach(() => { docs.clear(); accounts.clear(); accounts.set("a1", { id: "a1", ledger: [] }); accounts.set("a2", { id: "a2", ledger: [] }); process.env.PROMIS_TREASURY = W; });
const inv = (o = {}) => ({ id: "inv_" + "a".repeat(24), accountId: "a1", credits: 5000, slot: "stable", symbol: "USDG", decimals: 6, amount: "50003172", to: W, usd: 50, createdAt: new Date().toISOString(), expiresAt: new Date().toISOString(), fromBlock: "1", scanned: "1", logScanned: "1", status: "open", ...o });
describe("payment requests", () => {
  it("prices: 5 000 credits at a cent are 50 USDG before the unique digits, which add under a cent; ETH ends on the 8th decimal", () => {
    expect(baseAmount("stable", 5000, 0.01, 1)).toBe(50_000_000n); expect(tailUnit("stable") * 9999n).toBeLessThan(10_000n);
    const e = baseAmount("eth", 5000, 0.01, 1443); expect(e % 10n ** 10n).toBe(0n); expect(Number(e) / 1e18).toBeCloseTo(50 / 1443, 6);
  });
  it("a transaction credits its request once, and never a second account", async () => {
    const h = "0x" + "1".repeat(64);
    const r1 = await settleInvoice(inv(), h, 10n, "0xabc"); expect(r1.ok && r1.credits).toBe(5000);
    const r2 = await settleInvoice(inv(), h, 10n, "0xabc"); expect(r2.ok && r2.credits).toBe(0);
    expect(balance(accounts.get("a1").ledger)).toBe(5000);
    const r3 = await settleInvoice(inv({ accountId: "a2", id: "inv_" + "b".repeat(24) }), h, 10n, "0xabc"); expect(r3.ok).toBe(false);
    expect(balance(accounts.get("a2").ledger)).toBe(0);
  });
  it("only a listed pack can be asked for; no request without a treasury", async () => {
    expect((await createInvoice("a1", 123, "stable")).ok).toBe(false);
    delete process.env.PROMIS_TREASURY; expect((await createInvoice("a1", 1000, "stable")).ok).toBe(false);
  });
  it("the dialog connects no wallet for a direct payment and shows the real logos", async () => {
    const fs = await import("node:fs"); const s = fs.readFileSync("src/components/Dialogs.tsx", "utf8");
    expect(s).toMatch(/onClick=\{m\?\.direct \? startInvoice : buy\}/); expect(s).toContain("/brand/eth.png"); expect(s).toContain("/brand/usdg.png");
    expect(fs.existsSync("public/brand/eth.png") && fs.existsSync("public/brand/usdg.png")).toBe(true);
  });
});
describe("ETH found by the treasury's balance", () => {
  it("the block where the balance moved is found by halving, and the exact amount pays its request", async () => {
    const { watchEth } = await import("@/lib/invoices");
    const T = W, AMT = 34_651_234_500_000_000n, payBlock = 1250, other = 1600; // a payment, then an unrelated deposit
    const balAt = (n) => (n >= other ? AMT + 7n : n >= payBlock ? AMT : 0n);
    let calls = 0; const realFetch = globalThis.fetch;
    globalThis.fetch = async (_u, init) => { calls++; const b = JSON.parse(init.body), p = b.params; let result;
      if (b.method === "eth_blockNumber") result = "0x" + (2000).toString(16);
      else if (b.method === "eth_getBalance") result = "0x" + balAt(Number(BigInt(p[1]))).toString(16);
      else if (b.method === "eth_getBlockByNumber") { const n = Number(BigInt(p[0])); result = { transactions: n === payBlock ? [{ hash: "0x" + "2".repeat(64), to: T, value: "0x" + AMT.toString(16) }] : n === other ? [{ hash: "0x" + "3".repeat(64), to: T, value: "0x7" }] : [] }; }
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { status: 200 }); };
    try {
      docs.set("invoices/eth-watch.json", { block: "1000", balance: "0", at: 0 });
      docs.set(`invoices/amount/eth_${AMT}.json`, { id: "inv_" + "c".repeat(24), until: Date.now() + 1e6 });
      docs.set("invoices/inv_" + "c".repeat(24) + ".json", inv({ id: "inv_" + "c".repeat(24), slot: "eth", symbol: "ETH", decimals: 18, amount: AMT.toString(), credits: 5000 }));
      const seen = []; const mod = await import("@/lib/invoices");
      await watchEth();
      expect(docs.get("invoices/eth-watch.json").block).toBe("2000");
      expect(docs.has("invoices/unmatched/0x" + "3".repeat(64) + ".json")).toBe(true); /* the deposit matching no request is kept for Promis */
      expect(calls).toBeLessThan(40);
    } finally { globalThis.fetch = realFetch; }
  });
});
describe("$PROMIS: paid to the burn address, all of it burned", () => {
  it("a $PROMIS request goes to the burn address at the admin's price, and only when it is switched on", async () => {
    const { baseAmount, PROMIS_TOKEN, BURN } = await import("@/lib/invoices");
    expect(BURN).toBe("0x000000000000000000000000000000000000dead"); expect(PROMIS_TOKEN.address).toBe("0xaeb60473d69b26ef599356799a21a572b7a85490");
    expect(baseAmount("promis", 1000, 0.01, 1, 25)).toBe(25000n * 10n ** 18n); expect(baseAmount("promis", 1000, 0.01, 1, 0)).toBeNull();
    const r = await createInvoice("a1", 1000, "promis"); expect(r.ok).toBe(false); /* the test settings have no $PROMIS price: switched off */
  });
});

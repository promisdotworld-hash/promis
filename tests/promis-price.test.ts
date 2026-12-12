import { describe, it, expect } from "vitest";
import { promisPerEthOf, guardedPromisUsd, promisPerCreditAt, PROMIS_POOL } from "@/lib/payments";
import { baseAmount } from "@/lib/invoices";

describe("$PROMIS at its market price", () => {
  it("reads PROMIS per ETH from the pool's sqrtPriceX96", () => {
    expect(promisPerEthOf(575019124236993728481443468614908n)).toBeGreaterThan(5.2e7);
    expect(promisPerEthOf(575019124236993728481443468614908n)).toBeLessThan(5.3e7);
    expect(PROMIS_POOL).toMatch(/^0x[0-9a-f]{64}$/);
  });
  it("charges a spike at the price before it", () => {
    const at = 1_000_000_000;
    expect(guardedPromisUsd(0.00007, [{ usd: 0.00003, at: at - 60_000 }], at)).toBe(0.00003);
    expect(guardedPromisUsd(0.00002, [{ usd: 0.00003, at: at - 60_000 }], at)).toBe(0.00002);
    expect(guardedPromisUsd(0.00007, [{ usd: 0.00003, at: at - 20 * 60_000 }], at)).toBe(0.00007);
    expect(guardedPromisUsd(0, [], at)).toBe(0);
  });
  it("prices a credit in tokens, with the discount", () => {
    const usd = 0.0000284; // $28.4k market cap on 1B supply
    const full = promisPerCreditAt(0.01, 0, usd), off = promisPerCreditAt(0.01, 20, usd);
    expect(full).toBeGreaterThan(352); expect(full).toBeLessThan(353);
    expect(off).toBeCloseTo(full * 0.8, 0);
    expect(promisPerCreditAt(0.01, 20, 0)).toBe(0);
    const amt = baseAmount("promis", 1000, 0.01, 0, off)!; expect(Number(amt / 10n ** 18n)).toBeGreaterThanOrEqual(281000);
  });
});

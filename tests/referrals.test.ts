import { describe, expect, it } from "vitest";
import { MAX_PCT, REFERRAL_DEFAULTS, commissionCents, inWindow, normalizeReferral, tierFor } from "../src/lib/referral-settings";
import { applyPayment, availableCents, cleanCode, type RefDoc } from "../src/lib/referrals";

const T = REFERRAL_DEFAULTS.tiers;
const doc = (over: Partial<RefDoc> = {}): RefDoc => ({ id: "u_aaaaaaaaaaaaaaaaaa", currency: "usd", signups: [], paying: [], earnedCents: 0, paidCents: 0, entries: [], seen: [], pending: null, payouts: [], ...over });
const pay = (key: string, buyer: string, amountCents: number) => ({ key, buyer, amountCents, currency: "usd", at: "2026-11-22T00:00:00.000Z" });

describe("creator program", () => {
  it("is off by default and survives bad settings", () => {
    expect(normalizeReferral(undefined).enabled).toBe(false);
    const n = normalizeReferral({ enabled: true, tiers: [{ name: "B", at: 10, pct: 999 }, { name: "A", at: 3, pct: -5 }, { name: "Dup", at: 10, pct: 12 }, { name: "", at: 1, pct: 5 }], minPayoutCents: -1, months: 9999 });
    expect(n.tiers.map((t) => t.name)).toEqual(["A", "B"]); expect(n.tiers[0].at).toBe(0); expect(n.tiers[0].pct).toBe(0); expect(n.tiers[1].pct).toBe(MAX_PCT);
    expect(n.minPayoutCents).toBe(100); expect(n.months).toBe(120);
    expect(normalizeReferral({ tiers: [] }).tiers).toEqual(T);
  });
  it("moves up a tier exactly at each threshold", () => {
    expect(tierFor(T, 0).tier.name).toBe("Scout"); expect(tierFor(T, 4).tier.name).toBe("Scout"); expect(tierFor(T, 5).tier.name).toBe("Recruiter"); expect(tierFor(T, 20).tier.name).toBe("Ambassador");
    expect(tierFor(T, 5000)).toMatchObject({ index: 3, next: null }); expect(tierFor(T, 4).next!.at).toBe(5);
  });
  it("rounds a share down to whole cents and never pays more than the cap", () => {
    expect(commissionCents(999, 10)).toBe(99); expect(commissionCents(1000, 15)).toBe(150); expect(commissionCents(1, 10)).toBe(0); expect(commissionCents(-500, 10)).toBe(0); expect(commissionCents(1000, 90)).toBe(1000 * MAX_PCT / 100);
  });
  it("counts a payment once, however often it is delivered", () => {
    const a = applyPayment(doc(), pay("card:cs_1", "u_b", 2000), T)!;
    expect(a.earnedCents).toBe(200); expect(a.paying).toEqual(["u_b"]); expect(a.entries[0]).toMatchObject({ cents: 200, pct: 10, tier: "Scout" });
    expect(applyPayment(a, pay("card:cs_1", "u_b", 2000), T)).toBeNull();
    const b = applyPayment(a, pay("card:cs_2", "u_b", 1000), T)!; expect(b.earnedCents).toBe(300); expect(b.paying).toEqual(["u_b"]);
  });
  it("pays the higher share from the payment that reaches the next tier", () => {
    const four = doc({ paying: ["u_1", "u_2", "u_3", "u_4"] });
    const fifth = applyPayment(four, pay("card:cs_9", "u_5", 1000), T)!;
    expect(fifth.paying.length).toBe(5); expect(fifth.entries[0]).toMatchObject({ pct: 15, cents: 150, tier: "Recruiter" });
  });
  it("holds back what is already requested or paid", () => {
    expect(availableCents(doc({ earnedCents: 5000, paidCents: 1000, pending: { at: "x", cents: 1500 } }))).toBe(2500); expect(availableCents(doc({ earnedCents: 100, paidCents: 400 }))).toBe(0);
  });
  it("stops counting payments after the window, and never when the window is open ended", () => {
    const since = "2026-01-15T00:00:00.000Z";
    expect(inWindow(since, 12, Date.parse("2027-01-14T00:00:00.000Z"))).toBe(true); expect(inWindow(since, 12, Date.parse("2027-01-16T00:00:00.000Z"))).toBe(false); expect(inWindow(since, 0, Date.parse("2040-01-01T00:00:00.000Z"))).toBe(true);
  });
  it("cleans a link code down to what a name or an account id can be", () => { expect(cleanCode("  Zeo<script> ")).toBe("zeoscript"); expect(cleanCode(null)).toBe(""); });
});

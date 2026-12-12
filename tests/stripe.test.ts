import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { verifyStripe, applyStripeEvent, packCents } from "@/lib/stripe";
import { store } from "@/lib/store";
import { balance } from "@/lib/ledger";
import { DEFAULTS } from "@/lib/settings";

const secret = "whsec_test_only";
const sign = (raw: string, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex")}`;

describe("card payments (Stripe)", () => {
  it("accepts only bodies signed with the webhook secret, recently", () => {
    const raw = JSON.stringify({ type: "checkout.session.completed" });
    expect(verifyStripe(raw, sign(raw), secret)).toBe(true);
    expect(verifyStripe(raw + " ", sign(raw), secret)).toBe(false); // body changed
    expect(verifyStripe(raw, sign(raw), "whsec_other")).toBe(false); // wrong secret
    expect(verifyStripe(raw, sign(raw, Math.floor(Date.now() / 1000) - 3600), secret)).toBe(false); // replayed an hour later
    expect(verifyStripe(raw, null, secret)).toBe(false);
  });
  it("prices packs from the operator settings", () => {
    expect(packCents({ ...DEFAULTS, usdPerCredit: 0.2 }, 50)).toBe(1000);
  });
  it("adds the credits of a paid session once, however often Stripe retries, and ignores unpaid ones", async () => {
    const id = `acc_${crypto.randomBytes(9).toString("hex")}`;
    await store.saveAccount({ id, createdAt: new Date().toISOString(), ledger: [], budgetCap: null, kind: "email", email: "t@example.com" });
    const ev = (status: string, sid = `cs_test_${id}`) => ({ type: "checkout.session.completed", data: { object: { id: sid, payment_status: status, amount_total: 1000, currency: "usd", metadata: { account: id, credits: "50" } } } });
    expect((await applyStripeEvent(ev("unpaid"))).credited).toBe(0);
    expect((await applyStripeEvent(ev("paid"))).credited).toBe(50);
    expect((await applyStripeEvent(ev("paid"))).credited).toBe(0);
    expect(balance((await store.findAccount(id))!.ledger)).toBe(50);
    expect((await applyStripeEvent({ type: "charge.succeeded", data: { object: {} } })).credited).toBe(0);
  });
});

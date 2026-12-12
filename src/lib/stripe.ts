import crypto from "node:crypto";
import { store } from "./store";
import { append } from "./ledger";
import type { Settings } from "./settings";
import { creditReferrer } from "./referrals";

/**
 * Card payments for credits through Stripe Checkout. Promis never sees card details: the buyer pays on Stripe's own page and
 * Stripe tells Promis through a signed webhook. Credits are added only from that verified webhook, never from the browser's
 * return to the site, and the ledger key makes each Checkout session count once however many times Stripe retries.
 * Keys live only in the server environment: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET. Without both, card payments stay off.
 */
/** Card payments open only with both Stripe keys and a PostgreSQL ledger: on the file or blob store two servers writing one account at
 *  the same moment can lose a write, and a paid credit must never be lost. */
export const stripeReady = () => !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_WEBHOOK_SECRET && !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);

export interface CardPayment { id: string; at: string; accountId: string; credits: number; amountCents: number; currency: string; refunded?: boolean }
const payKey = (sessionId: string) => `card-payments/${sessionId.replace(/[^A-Za-z0-9_]/g, "").slice(0, 80)}.json`;

/** Price of a pack in cents, from the operator's settings (the same price per credit the admin page shows). */
export const packCents = (s: Settings, credits: number) => Math.round(credits * s.usdPerCredit * 100);

async function stripe(path: string, form: Record<string, string>): Promise<Record<string, unknown>> {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message || `Stripe answered ${r.status}`);
  return j;
}

/** Starts a Stripe Checkout session for one of the operator's packs. Returns the URL of Stripe's payment page. */
export async function startCheckout(o: { accountId: string; email?: string; credits: number; settings: Settings; origin: string }): Promise<string> {
  if (!o.settings.packs.includes(o.credits)) throw new Error("Unknown pack");
  const cents = packCents(o.settings, o.credits);
  if (cents < 50) throw new Error("This pack is below the card minimum");
  const s = await stripe("checkout/sessions", {
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(cents),
    "line_items[0][price_data][product_data][name]": `${o.credits} Promis credits`,
    "line_items[0][price_data][product_data][description]": "Credits to create and change games on Promis",
    client_reference_id: o.accountId,
    "metadata[account]": o.accountId,
    "metadata[credits]": String(o.credits),
    "payment_intent_data[metadata][account]": o.accountId,
    "payment_intent_data[metadata][credits]": String(o.credits),
    ...(o.email ? { customer_email: o.email } : {}),
    success_url: `${o.origin}/projects?credits=paid`,
    cancel_url: `${o.origin}/projects?credits=cancelled`,
  });
  if (typeof s.url !== "string") throw new Error("Stripe returned no payment page");
  return s.url;
}

/** Checks the Stripe-Signature header against the raw body (HMAC SHA-256 with the webhook secret, five minute tolerance). */
export function verifyStripe(raw: string, header: string | null, secret = process.env.STRIPE_WEBHOOK_SECRET ?? "", now = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1], sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || !/^\d+$/.test(t) || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const good = crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  return sigs.some((s) => s.length === good.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good)));
}

/** Applies a verified Stripe event. Paid Checkout sessions add credits once; everything else is acknowledged and ignored. */
export async function applyStripeEvent(e: { type?: string; data?: { object?: Record<string, unknown> } }): Promise<{ credited: number }> {
  const o = e.data?.object ?? {};
  if (e.type !== "checkout.session.completed" && e.type !== "checkout.session.async_payment_succeeded") return { credited: 0 };
  if (o.payment_status !== "paid") return { credited: 0 }; // a delayed method finishes later with async_payment_succeeded
  const id = String(o.id ?? ""), meta = (o.metadata ?? {}) as Record<string, string>, accountId = String(meta.account ?? ""), credits = Math.round(Number(meta.credits));
  if (!/^cs_/.test(id) || !accountId || !(credits > 0)) return { credited: 0 };
  if (!(await store.findAccount(accountId))) return { credited: 0 };
  let applied = false;
  await store.updateAccount(accountId, (acc) => { const r = append(acc.ledger, { key: `card:${id}`, type: "purchase", amount: credits, note: `Bought ${credits} credits by card` }); applied = r.applied; if (!r.applied) return false; acc.ledger = r.entries; });
  if (applied) {
    const amountCents = Number(o.amount_total ?? 0), currency = String(o.currency ?? "usd");
    await store.putDoc(payKey(id), { id, at: new Date().toISOString(), accountId, credits, amountCents, currency } satisfies CardPayment);
    // The creator program: whoever brought this buyer earns their share. A failure here must never undo or repeat the credit.
    await creditReferrer({ paymentId: id, accountId, amountCents, currency }).catch((e) => console.error("[referral] credit", (e as Error).message));
  }
  return { credited: applied ? credits : 0 };
}

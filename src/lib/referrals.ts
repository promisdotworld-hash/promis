import { store, type Account } from "./store";
import { NAME, nameOwner } from "./accounts";
import { getSettings } from "./settings";

/**
 * The creator program. A creator shares a link; someone who signs up through it is theirs, and every time that person buys credits
 * by card the creator earns a share of the payment. The share grows in tiers with the number of people they brought who have paid.
 *
 * Money is only ever counted from a payment Stripe has confirmed, in whole cents, once per payment, and never from the creator's
 * own purchases. What is owed is paid out by the Promis team after the creator asks for it; this file records the request and the
 * payment, it does not move money. Every rate and limit is an operator setting, and the program is off until switched on in /admin.
 */
import { type Tier, commissionCents, inWindow, tierFor } from "./referral-settings";
export * from "./referral-settings";

export interface Earning { key: string; at: string; amountCents: number; cents: number; pct: number; tier: string }
export interface Payout { at: string; cents: number; note?: string; paidAt?: string; by?: string }
/** One creator's side of the program. */
export interface RefDoc { id: string; currency: string; signups: { id: string; at: string }[]; paying: string[]; earnedCents: number; paidCents: number; entries: Earning[]; seen: string[]; pending: Payout | null; payouts: Payout[] }
const key = (id: string) => `referrals/${id.replace(/[^a-z0-9_]/g, "").slice(0, 48)}.json`;
const blank = (id: string): RefDoc => ({ id, currency: "usd", signups: [], paying: [], earnedCents: 0, paidCents: 0, entries: [], seen: [], pending: null, payouts: [] });
export const availableCents = (d: RefDoc) => Math.max(0, d.earnedCents - d.paidCents - (d.pending?.cents ?? 0));

/** Records one confirmed payment by a referred creator. Pure: returns the document after it, or null when the payment was counted before. */
export function applyPayment(doc: RefDoc, p: { key: string; buyer: string; amountCents: number; currency: string; at: string }, tiers: Tier[]): RefDoc | null {
  if (doc.seen.includes(p.key)) return null;
  const paying = doc.paying.includes(p.buyer) ? doc.paying : [...doc.paying, p.buyer];
  const { tier } = tierFor(tiers, paying.length), cents = commissionCents(p.amountCents, tier.pct);
  return { ...doc, currency: doc.earnedCents ? doc.currency : p.currency, paying, earnedCents: doc.earnedCents + cents, seen: [p.key, ...doc.seen].slice(0, 5000), entries: [{ key: p.key, at: p.at, amountCents: p.amountCents, cents, pct: tier.pct, tier: tier.name }, ...doc.entries].slice(0, 200) };
}

/** The cookie a creator's link leaves in the visitor's browser, read once at sign up. */
export const REF_COOKIE = "promis_ref";
export const cleanCode = (v: string | null | undefined) => (v ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
/** Whose link this is: a creator name, or an account id for creators who have not claimed a name. */
export async function referrerOf(code: string): Promise<string | null> {
  const c = cleanCode(code); if (!c) return null;
  if (/^u_[a-f0-9]{18}$/.test(c)) return (await store.findAccount(c)) ? c : null;
  return NAME.test(c) ? nameOwner(c) : null;
}
export const codeOf = (a: Pick<Account, "id" | "name">) => a.name || a.id;

/** A new account that arrived through a creator's link becomes theirs. Never the creator's own account, and only once. */
export async function attribute(account: Account, code: string | null | undefined): Promise<boolean> {
  if (!code || account.ref || !(await getSettings()).referral.enabled) return false;
  const by = await referrerOf(code); if (!by || by === account.id) return false;
  const ref = await store.findAccount(by); if (!ref || ref.blocked) return false;
  const at = new Date().toISOString(); let set = false;
  await store.updateAccount(account.id, (a) => { if (a.ref) return false; a.ref = { by, at }; set = true; });
  if (set) await store.mutateDoc<RefDoc>(key(by), (cur) => { const d = cur ?? blank(by); return d.signups.some((s) => s.id === account.id) ? null : { ...d, signups: [{ id: account.id, at }, ...d.signups].slice(0, 5000) }; });
  return set;
}

/** Called once a card payment is confirmed and credited. Returns what the referrer earned from it, in cents. */
export async function creditReferrer(p: { paymentId: string; accountId: string; amountCents: number; currency: string }): Promise<number> {
  const s = (await getSettings()).referral; if (!s.enabled || !(p.amountCents > 0)) return 0;
  const buyer = await store.findAccount(p.accountId); if (!buyer?.ref || buyer.ref.by === buyer.id || !inWindow(buyer.ref.at, s.months)) return 0;
  const by = buyer.ref.by, at = new Date().toISOString(); let earned = 0;
  await store.mutateDoc<RefDoc>(key(by), (cur) => { const before = cur ?? blank(by), after = applyPayment(before, { key: `card:${p.paymentId}`, buyer: buyer.id, amountCents: p.amountCents, currency: p.currency, at }, s.tiers); if (!after) return null; earned = after.earnedCents - before.earnedCents; return after; });
  return earned;
}

export async function referralDoc(id: string): Promise<RefDoc> { return { ...blank(id), ...((await store.getDoc<RefDoc>(key(id))) ?? {}) }; }
/** The creator asks to be paid what is available. One request at a time, and never below the operator's minimum. */
export async function requestPayout(id: string, note: string): Promise<{ ok: true; doc: RefDoc } | { ok: false; error: string }> {
  const s = (await getSettings()).referral; let error = "Nothing to pay out.";
  const doc = await store.mutateDoc<RefDoc>(key(id), (cur) => {
    if (!cur) return null; if (cur.pending) { error = "A payout is already requested."; return null; }
    const cents = availableCents(cur); if (cents < s.minPayoutCents) { error = "You have not reached the smallest payout yet."; return null; }
    return { ...cur, pending: { at: new Date().toISOString(), cents, note: note.trim().slice(0, 300) || undefined } };
  });
  return doc?.pending ? { ok: true, doc } : { ok: false, error };
}
/** The operator has sent the money: the request is closed and the amount counted as paid. */
export async function markPaid(id: string, by: string): Promise<RefDoc | null> {
  return store.mutateDoc<RefDoc>(key(id), (cur) => (cur?.pending ? { ...cur, paidCents: cur.paidCents + cur.pending.cents, payouts: [{ ...cur.pending, paidAt: new Date().toISOString(), by }, ...cur.payouts].slice(0, 200), pending: null } : null));
}
/** Every creator with anyone signed up, for the admin page. */
export async function allReferrers(): Promise<RefDoc[]> {
  const keys = await store.listDocs("referrals/"), out: RefDoc[] = [];
  for (const k of keys.slice(0, 2000)) { const d = await store.getDoc<RefDoc>(k); if (d) out.push({ ...blank(d.id), ...d }); }
  return out.sort((a, b) => (b.pending ? 1 : 0) - (a.pending ? 1 : 0) || b.earnedCents - a.earnedCents);
}

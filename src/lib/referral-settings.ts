/**
 * The creator program's settings and arithmetic: tiers, shares and the payment window. Pure, with no storage, so the settings file
 * and the tests can use it without pulling in the rest. The program itself is in referrals.ts.
 */
export interface Tier { name: string; /** paying creators brought, from this many */ at: number; /** share of each payment, in percent */ pct: number }
export interface ReferralSettings { enabled: boolean; tiers: Tier[]; /** smallest amount that can be requested, in cents */ minPayoutCents: number; /** how long after sign up a referred creator's payments count; 0 = for as long as they pay */ months: number }
export const REFERRAL_DEFAULTS: ReferralSettings = { enabled: false, tiers: [{ name: "Scout", at: 0, pct: 10 }, { name: "Recruiter", at: 5, pct: 15 }, { name: "Ambassador", at: 20, pct: 20 }, { name: "Partner", at: 50, pct: 25 }], minPayoutCents: 2000, months: 12 };
/** The most a tier may ever pay, whatever is typed into the admin page: a typo must not give the business away. */
export const MAX_PCT = 50;

const fin = (v: unknown, d: number, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
export function normalizeReferral(raw: Partial<ReferralSettings> | null | undefined): ReferralSettings {
  const r = raw ?? {}, D = REFERRAL_DEFAULTS;
  let tiers = (Array.isArray(r.tiers) ? r.tiers : D.tiers).filter((t) => t && typeof t.name === "string" && t.name.trim()).map((t) => ({ name: t.name.trim().slice(0, 24), at: Math.round(fin(t.at, 0, 0, 1e6)), pct: Math.round(fin(t.pct, 0, 0, MAX_PCT) * 10) / 10 })).sort((a, b) => a.at - b.at).slice(0, 6);
  tiers = tiers.filter((t, i) => i === 0 || t.at > tiers[i - 1].at); // one tier per threshold
  if (!tiers.length) tiers = D.tiers; else tiers[0] = { ...tiers[0], at: 0 }; // everyone starts in the first tier
  return { enabled: r.enabled === true, tiers, minPayoutCents: Math.round(fin(r.minPayoutCents, D.minPayoutCents, 100, 1e8)), months: Math.round(fin(r.months, D.months, 0, 120)) };
}
/** The tier a creator is in with this many paying creators brought, and the one after it. */
export function tierFor(tiers: Tier[], paying: number): { index: number; tier: Tier; next: Tier | null } {
  let i = 0; while (i + 1 < tiers.length && paying >= tiers[i + 1].at) i++;
  return { index: i, tier: tiers[i], next: tiers[i + 1] ?? null };
}
/** A share of a payment in whole cents, always rounded down. */
export const commissionCents = (amountCents: number, pct: number) => Math.max(0, Math.floor((Math.max(0, amountCents) * Math.min(MAX_PCT, Math.max(0, pct))) / 100));
/** Whether a payment made at `now` by someone referred at `since` still counts. */
export const inWindow = (since: string, months: number, now = Date.now()) => { if (!months) return true; const d = new Date(since); d.setMonth(d.getMonth() + months); return now <= d.getTime(); };

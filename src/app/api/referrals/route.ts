import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount } from "@/lib/accounts";
import { availableCents, codeOf, referralDoc, requestPayout, tierFor } from "@/lib/referrals";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
async function view(req: Request) {
  const s = (await getSettings()).referral, account = await currentAccount();
  if (!s.enabled) return { open: false as const };
  if (!account) return { open: true as const, signedIn: false as const, tiers: s.tiers, months: s.months, minPayoutCents: s.minPayoutCents };
  const d = await referralDoc(account.id), t = tierFor(s.tiers, d.paying.length), code = codeOf(account);
  return { open: true as const, signedIn: true as const, code, named: !!account.name, link: `${new URL(req.url).origin}/?ref=${code}`, tiers: s.tiers, tier: t.index, months: s.months, minPayoutCents: s.minPayoutCents, currency: d.currency,
    signups: d.signups.length, paying: d.paying.length, earnedCents: d.earnedCents, paidCents: d.paidCents, availableCents: availableCents(d), pending: d.pending, entries: d.entries.slice(0, 25).map(({ at, amountCents, cents, pct, tier }) => ({ at, amountCents, cents, pct, tier })), payouts: d.payouts.slice(0, 10) };
}
/** The signed in creator's side of the creator program: their link, their tier and what they have earned. */
export async function GET(req: Request) { return NextResponse.json(await view(req)); }

const Body = z.object({ action: z.literal("payout"), note: z.string().max(300).optional() });
/** Ask to be paid what is available. The Promis team sends the money and marks it paid. */
export async function POST(req: Request) {
  const account = await currentAccount(); if (!account) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!(await getSettings()).referral.enabled) return NextResponse.json({ error: "The creator program is not open." }, { status: 403 });
  const body = Body.safeParse(await req.json().catch(() => null)); if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const r = await requestPayout(account.id, body.data.note ?? ""); if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  return NextResponse.json(await view(req));
}

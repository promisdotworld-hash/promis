import { PAY } from "@/lib/web3";
import { NextResponse } from "next/server";
import { currentAccount, publicAccount } from "@/lib/accounts";
import { getSettings } from "@/lib/settings";
import { methods, refFor, treasury, withLivePromis } from "@/lib/payments";
import { stripeReady, packCents } from "@/lib/stripe";
export const dynamic = "force-dynamic";
/** What credits cost and how they can be paid for. */
export async function GET() {
  const [account, s] = await Promise.all([currentAccount(), getSettings()]);
  return NextResponse.json({ account: account ? publicAccount(account) : null, ref: account ? refFor(account.id) : null, prices: s.prices, packs: s.packs, usdPerCredit: s.usdPerCredit, promisPerCredit: (await withLivePromis(s)).promisPerCredit, promisDiscountPct: s.promisLive ? s.promisDiscountPct : 0, methods: PAY || treasury() ? await methods(s) : [], card: stripeReady() ? { currency: "usd", packs: s.packs.map((n) => ({ credits: n, cents: packCents(s, n) })) } : null, ledger: account ? account.ledger.filter((e) => e.type !== "reserve" && e.type !== "release").slice(-30).reverse().map(({ id, type, amount, note, at }) => ({ id, type, amount, note, at })) : [] });
}

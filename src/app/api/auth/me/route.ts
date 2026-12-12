import { NextResponse } from "next/server";
import { getWallet, walletAuthAvailable } from "@/lib/session";
import { currentAccount, publicAccount } from "@/lib/accounts";
import { getSettings } from "@/lib/settings";
import { providers } from "@/lib/oauth";
export const dynamic = "force-dynamic";
export async function GET() {
  const [account, address, s] = await Promise.all([currentAccount(), getWallet(), getSettings()]);
  return NextResponse.json({ account: account ? publicAccount(account) : null, address, available: walletAuthAvailable(), signupCredits: s.signupCredits, providers: providers(), program: s.referral.enabled, prices: s.prices });
}

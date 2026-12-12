import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/accounts";
import { progressOf, statsOf } from "@/lib/progress";
import { store } from "@/lib/store";
import { referralDoc } from "@/lib/referrals";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
/** The signed in creator's level, experience and quests, counted from their own projects. */
export async function GET() {
  const account = await currentAccount();
  if (!account) return NextResponse.json({ progress: null });
  const projects = await store.projectStats(account.id);
  const referred = (await getSettings()).referral.enabled ? (await referralDoc(account.id)).paying.length : 0;
  return NextResponse.json({ progress: progressOf(statsOf(projects, { named: !!account.name, welcomed: account.welcome?.done === true, referred }), projects[0]?.id ?? null) });
}

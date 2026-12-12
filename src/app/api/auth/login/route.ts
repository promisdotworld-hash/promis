import { NextResponse } from "next/server";
import { z } from "zod";
import { walletAuthAvailable, setUserSession, clearWalletSession } from "@/lib/session";
import { accountByEmail, checkPassword, claimGuest, publicAccount, throttled, strike, normEmail } from "@/lib/accounts";

export const dynamic = "force-dynamic";
const Body = z.object({ email: z.string().trim().max(254), password: z.string().min(1).max(200) });

export async function POST(req: Request) {
  if (!walletAuthAvailable()) return NextResponse.json({ error: "Accounts are not configured on this host." }, { status: 503 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  const email = normEmail(body.data.email);
  if (await throttled(`login:${email}`)) return NextResponse.json({ error: "Too many attempts. Wait 15 minutes and try again." }, { status: 429 });
  const account = await accountByEmail(email);
  // The password is always checked, so a missing account and a wrong password take the same time and give the same answer.
  if (!checkPassword(body.data.password, account?.pass) || !account) { await strike(`login:${email}`); return NextResponse.json({ error: "Wrong email or password." }, { status: 401 }); }
  if (account.blocked) return NextResponse.json({ error: "This account is suspended." }, { status: 403 });
  await clearWalletSession(); await setUserSession(account.id);
  return NextResponse.json({ account: publicAccount(account), claimed: await claimGuest(account.id) });
}

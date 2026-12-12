import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { attribute, REF_COOKIE } from "@/lib/referrals";
import { z } from "zod";
import { walletAuthAvailable, setUserSession, clearWalletSession } from "@/lib/session";
import { EMAIL, adminEmail, accountByEmail, createAccount, claimGuest, publicAccount, clientIp, throttled, strike } from "@/lib/accounts";

export const dynamic = "force-dynamic";
const Body = z.object({ email: z.string().trim().max(254), password: z.string().min(8, "Use at least 8 characters").max(200) });

/** Email sign up. The address is not verified by mail yet, so it only identifies the account: it proves nothing about who owns the inbox. */
export async function POST(req: Request) {
  if (!walletAuthAvailable()) return NextResponse.json({ error: "Accounts are not configured on this host (PROMIS_SESSION_SECRET)." }, { status: 503 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const email = body.data.email.toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  /* An address on the admin list unlocks the admin pages, and a password sign up proves nothing about the inbox: such an address can only
     sign up through Google or Discord, which vouch for it, so nobody can claim an admin address before its owner does. */
  if (adminEmail(email)) return NextResponse.json({ error: "Sign up with Google or Discord for this address." }, { status: 403 });
  const ip = (await clientIp()) ?? "unknown";
  if (await throttled(`signup:${ip}`, 10, 60 * 60 * 1000)) return NextResponse.json({ error: "Too many attempts from this network. Try again in an hour." }, { status: 429 });
  await strike(`signup:${ip}`, 60 * 60 * 1000);
  if (await accountByEmail(email)) return NextResponse.json({ error: "An account with this email already exists. Log in instead." }, { status: 409 });
  const r = await createAccount({ kind: "email", email, password: body.data.password });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  await clearWalletSession(); await setUserSession(r.account.id);
  const claimed = await claimGuest(r.account.id);
  await attribute(r.account, (await cookies()).get(REF_COOKIE)?.value).catch(() => false);
  return NextResponse.json({ account: publicAccount(r.account), warning: r.warning, claimed });
}

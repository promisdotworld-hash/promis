import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { setUserSession, clearWalletSession } from "@/lib/session";
import { EMAIL, accountByEmail, createAccount, claimGuest, clientIp, throttled, strike } from "@/lib/accounts";
import { attribute, REF_COOKIE } from "@/lib/referrals";
import { identity, isProvider, providers, safeNext, sameState } from "@/lib/oauth";

export const dynamic = "force-dynamic";
const PROD = process.env.NODE_ENV === "production";
const OAUTH_COOKIE = PROD ? "__Host-promis_oauth" : "promis_oauth";

/**
 * The provider sends the visitor back here. The state must match the one this browser was given, the provider must vouch for the
 * email address, and then the visitor is signed in: into their account if they have one, otherwise a new one with the free credits.
 *
 * An email account made with a password is never opened this way. Its address was not confirmed when it was made, so whoever made
 * it may not own the inbox; letting a provider sign in to it would hand the real owner an account someone else holds the password to.
 */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params, url = new URL(req.url), jar = await cookies();
  let saved: { state?: string; next?: string; provider?: string } = {};
  try { saved = JSON.parse(jar.get(OAUTH_COOKIE)?.value ?? "{}"); } catch {}
  jar.set(OAUTH_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: PROD, path: "/", maxAge: 0 });
  const next = safeNext(saved.next);
  const back = (q: string) => NextResponse.redirect(new URL(`${next}${next.includes("?") ? "&" : "?"}${q}`, url.origin));
  const fail = (error: string) => back(`auth_error=${encodeURIComponent(error)}`);
  if (!isProvider(provider) || !providers().includes(provider)) return fail("That sign in method is not available.");
  if (url.searchParams.get("error")) return fail("Sign in was cancelled.");
  const code = url.searchParams.get("code");
  if (!code || saved.provider !== provider || !sameState(url.searchParams.get("state"), saved.state)) return fail("That sign in link has expired. Try again.");
  const who = await identity(provider, code, url.origin);
  if (!who.ok) return fail(who.error);
  if (!EMAIL.test(who.email)) return fail("That email address cannot be used.");

  let account = await accountByEmail(who.email), fresh = false, warning: string | null = null;
  if (account) {
    if (account.blocked) return fail("This account is suspended.");
    if (!account.via) return fail("This email already has a Promis account with a password. Log in with your email and password.");
  } else {
    const ip = (await clientIp()) ?? "unknown";
    if (await throttled(`signup:${ip}`, 10, 60 * 60 * 1000)) return fail("Too many attempts from this network. Try again in an hour.");
    await strike(`signup:${ip}`, 60 * 60 * 1000);
    const r = await createAccount({ kind: "email", email: who.email, via: provider });
    if (!r.ok) return fail(r.error);
    account = r.account; fresh = true; warning = r.warning;
    await attribute(account, jar.get(REF_COOKIE)?.value).catch(() => false);
  }
  await clearWalletSession(); await setUserSession(account.id); await claimGuest(account.id);
  return back(`auth=${fresh ? "new" : "ok"}${warning ? `&auth_note=${encodeURIComponent(warning)}` : ""}`);
}

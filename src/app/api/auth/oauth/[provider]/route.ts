import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { walletAuthAvailable } from "@/lib/session";
import { authUrl, isProvider, newState, providers, safeNext } from "@/lib/oauth";

export const dynamic = "force-dynamic";
const PROD = process.env.NODE_ENV === "production";
const OAUTH_COOKIE = PROD ? "__Host-promis_oauth" : "promis_oauth";

/** Starts a sign in with Google or Discord: remembers a one-time state and where to come back to, then hands over to the provider. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params, url = new URL(req.url), next = safeNext(url.searchParams.get("next"));
  const back = (error: string) => NextResponse.redirect(new URL(`${next}${next.includes("?") ? "&" : "?"}auth_error=${encodeURIComponent(error)}`, url.origin));
  if (!walletAuthAvailable()) return back("Accounts are not configured on this host.");
  if (!isProvider(provider) || !providers().includes(provider)) return back("That sign in method is not available.");
  const state = newState();
  (await cookies()).set(OAUTH_COOKIE, JSON.stringify({ state, next, provider }), { httpOnly: true, sameSite: "lax", secure: PROD, path: "/", maxAge: 600 });
  return NextResponse.redirect(authUrl(provider, url.origin, state));
}

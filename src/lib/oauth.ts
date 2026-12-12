import crypto from "node:crypto";

/**
 * Sign in with Google or Discord (the OAuth 2 authorization code flow). A provider is offered only when its client id and secret are
 * set, so a deployment without keys simply shows email sign up. Promis asks each provider for one thing: an email address the
 * provider itself has confirmed. Nothing else is read and no token is kept after the sign in.
 *
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET      redirect URI: https://<host>/api/auth/oauth/google/callback
 *   DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET    redirect URI: https://<host>/api/auth/oauth/discord/callback
 */
export type ProviderId = "google" | "discord";
type Env = Record<string, string | undefined>;
const SPEC: Record<ProviderId, { auth: string; token: string; me: string; scope: string; id: string; secret: string }> = {
  google: { auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", me: "https://openidconnect.googleapis.com/v1/userinfo", scope: "openid email profile", id: "GOOGLE_CLIENT_ID", secret: "GOOGLE_CLIENT_SECRET" },
  discord: { auth: "https://discord.com/oauth2/authorize", token: "https://discord.com/api/oauth2/token", me: "https://discord.com/api/users/@me", scope: "identify email", id: "DISCORD_CLIENT_ID", secret: "DISCORD_CLIENT_SECRET" },
};
export const isProvider = (p: unknown): p is ProviderId => p === "google" || p === "discord";
export const providers = (env: Env = process.env): ProviderId[] => (Object.keys(SPEC) as ProviderId[]).filter((p) => !!env[SPEC[p].id] && !!env[SPEC[p].secret]);
export const redirectUri = (p: ProviderId, origin: string) => `${origin}/api/auth/oauth/${p}/callback`;
export const newState = () => crypto.randomBytes(24).toString("hex");
export const sameState = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Where the visitor goes back to afterwards: a path on Promis itself, never another site. */
export const safeNext = (v: string | null | undefined) => (v && /^\/(?!\/)[\w\-./?=&%]*$/.test(v) && v.length < 300 ? v : "/");

export function authUrl(p: ProviderId, origin: string, state: string, env: Env = process.env): string {
  const u = new URL(SPEC[p].auth);
  u.search = new URLSearchParams({ client_id: env[SPEC[p].id] ?? "", redirect_uri: redirectUri(p, origin), response_type: "code", scope: SPEC[p].scope, state, ...(p === "google" ? { prompt: "select_account" } : { prompt: "none" }) }).toString();
  return u.toString();
}

export type Identity = { ok: true; email: string } | { ok: false; error: string };
/** Trades the code for the visitor's confirmed email address. An address the provider has not confirmed is refused. */
export async function identity(p: ProviderId, code: string, origin: string, o: { env?: Env; fetcher?: typeof fetch } = {}): Promise<Identity> {
  const env = o.env ?? process.env, f = o.fetcher ?? fetch, name = p === "google" ? "Google" : "Discord";
  try {
    const t = await f(SPEC[p].token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams({ client_id: env[SPEC[p].id] ?? "", client_secret: env[SPEC[p].secret] ?? "", code, grant_type: "authorization_code", redirect_uri: redirectUri(p, origin) }) });
    const tok = (await t.json().catch(() => null)) as { access_token?: string } | null;
    if (!t.ok || !tok?.access_token) return { ok: false, error: `${name} did not complete the sign in. Try again.` };
    const m = await f(SPEC[p].me, { headers: { authorization: `Bearer ${tok.access_token}`, accept: "application/json" } });
    const me = (await m.json().catch(() => null)) as { email?: string; email_verified?: boolean; verified?: boolean } | null;
    if (!m.ok || !me?.email) return { ok: false, error: `${name} did not share an email address. Sign up with email instead.` };
    if (!(p === "google" ? me.email_verified === true : me.verified === true)) return { ok: false, error: `Confirm your email address with ${name} first, then try again.` };
    return { ok: true, email: me.email.trim().toLowerCase() };
  } catch { return { ok: false, error: `${name} could not be reached. Try again.` }; }
}

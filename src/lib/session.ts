import { cookies } from "next/headers";
import crypto from "node:crypto";
import { newId } from "./store";

/**
 * Identity. A signed wallet session (Sign-In with Ethereum style) owns projects by address.
 * Without a wallet, an anonymous guest cookie keeps the first run frictionless; signing in claims the guest's projects.
 */
// In production the cookies carry the __Host- prefix: the browser then refuses any copy that was not set by this exact host,
// so a published site on a subdomain can never plant a session for the app. The old names are honoured only until a sites domain exists.
const PROD = process.env.NODE_ENV === "production";
const GUEST = PROD ? "__Host-promis_guest" : "core_session", WALLET = PROD ? "__Host-promis_wallet" : "promis_wallet", USER = PROD ? "__Host-promis_user" : "promis_user";
const LEGACY = { [GUEST]: "core_session", [WALLET]: "promis_wallet" } as Record<string, string>;
const OPTS = { httpOnly: true, sameSite: "lax" as const, secure: PROD, path: "/" };
async function readCookie(name: string, maxAge: number): Promise<string | undefined> {
  const jar = await cookies();
  const v = jar.get(name)?.value;
  if (v || !PROD || process.env.PROMIS_SITES_DOMAIN) return v;
  const old = jar.get(LEGACY[name])?.value;
  if (old) try { jar.set(name, old, { ...OPTS, maxAge }); } catch {} // move it to the protected name where the context allows writing
  return old;
}
const secret = () => process.env.PROMIS_SESSION_SECRET || (process.env.VERCEL ? "" : "dev-only-secret-not-for-production");
export const walletAuthAvailable = () => !!secret();
const sign = (v: string) => crypto.createHmac("sha256", secret()).update(v).digest("hex");
export const walletOwner = (address: string) => `w_${address.toLowerCase().replace(/^0x/, "")}`;

export async function setWalletSession(address: string) {
  const body = `${address.toLowerCase()}.${Date.now() + 1000 * 60 * 60 * 24 * 30}`;
  (await cookies()).set(WALLET, `${body}.${sign(body)}`, { ...OPTS, maxAge: 60 * 60 * 24 * 30 });
}
export async function clearWalletSession() { const jar = await cookies(); jar.set(WALLET, "", { ...OPTS, maxAge: 0 }); if (LEGACY[WALLET] !== WALLET) jar.delete(LEGACY[WALLET]); }

/** The signed in wallet address, or null. */
export async function getWallet(): Promise<string | null> {
  if (!secret()) return null;
  const v = await readCookie(WALLET, 60 * 60 * 24 * 30);
  if (!v) return null;
  const [address, exp, mac] = v.split(".");
  if (!address || !exp || !mac || !/^0x[a-f0-9]{40}$/.test(address) || Number(exp) < Date.now()) return null;
  const good = sign(`${address}.${exp}`);
  return mac.length === good.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good)) ? address : null;
}
export async function getGuest(): Promise<string | null> {
  const v = await readCookie(GUEST, 60 * 60 * 24 * 365);
  return v && /^acc_[a-f0-9]{18}$/.test(v) ? v : null;
}
/** Email accounts: the cookie carries the account id, signed the same way as a wallet session. */
export async function setUserSession(id: string) {
  const body = `${id}.${Date.now() + 1000 * 60 * 60 * 24 * 30}`;
  (await cookies()).set(USER, `${body}.${sign(body)}`, { ...OPTS, maxAge: 60 * 60 * 24 * 30 });
}
export async function clearUserSession() { (await cookies()).set(USER, "", { ...OPTS, maxAge: 0 }); }
export async function getUser(): Promise<string | null> {
  if (!secret()) return null;
  const v = (await cookies()).get(USER)?.value;
  if (!v) return null;
  const [id, exp, mac] = v.split(".");
  if (!id || !exp || !mac || !/^u_[a-f0-9]{18}$/.test(id) || Number(exp) < Date.now()) return null;
  const good = sign(`${id}.${exp}`);
  return mac.length === good.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good)) ? id : null;
}
/** The signed in account id (wallet or email), or null for a visitor. */
export async function getAccountId(): Promise<string | null> {
  const wallet = await getWallet();
  return wallet ? walletOwner(wallet) : getUser();
}
/** Owner id for storage: the wallet when signed in, otherwise a guest id (created on first use). */
export async function getSession(): Promise<string> {
  const account = await getAccountId();
  if (account) return account;
  const guest = await getGuest();
  if (guest) return guest;
  const id = newId("acc");
  (await cookies()).set(GUEST, id, { ...OPTS, maxAge: 60 * 60 * 24 * 365 });
  return id;
}

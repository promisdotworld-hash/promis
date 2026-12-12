import crypto from "node:crypto";
import { headers } from "next/headers";
import { store, newId, type Account } from "./store";
import { append, balance } from "./ledger";
import { getSettings } from "./settings";
import { getGuest, getAccountId } from "./session";

/**
 * Accounts. An account is created by signing in with a wallet for the first time, or by signing up with email and password.
 * Creating one grants the free credits once, and is limited per network address so the grant cannot be farmed.
 */
const secret = () => process.env.PROMIS_SESSION_SECRET || "dev-only-secret-not-for-production";
const hmac = (v: string) => crypto.createHmac("sha256", secret()).update(v).digest("hex");
export const normEmail = (e: string) => e.trim().toLowerCase();
export const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/;

// ---- passwords: scrypt with a per account salt ----
export function hashPassword(pw: string): string { const salt = crypto.randomBytes(16); return `s1$${salt.toString("hex")}$${crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 }).toString("hex")}`; }
export function checkPassword(pw: string, stored: string | undefined): boolean {
  const [v, salt, hash] = (stored ?? "").split("$");
  if (v !== "s1" || !salt || !hash) { crypto.scryptSync(pw, "0000000000000000", 32); return false; } // same work either way
  const got = crypto.scryptSync(pw, Buffer.from(salt, "hex"), 32, { N: 16384, r: 8, p: 1 });
  return got.length === hash.length / 2 && crypto.timingSafeEqual(got, Buffer.from(hash, "hex"));
}

// ---- network address: only a keyed hash is stored, never the address itself ----
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const ip = (h.get("x-real-ip") || h.get("x-vercel-forwarded-for") || h.get("x-forwarded-for") || "").split(",")[0].trim();
  return ip || null;
}
const ipKey = (ip: string) => `ips/${hmac(`ip:${ip}`).slice(0, 40)}.json`;
type IpDoc = { accounts: { id: string; at: string }[] };
export interface IpCheck { allowed: boolean; used: number; max: number; warning: string | null }
/** How many accounts this network address has created. The second one gets a warning, the one past the limit is refused. */
export async function checkIp(ip: string | null): Promise<IpCheck> {
  const max = (await getSettings()).maxAccountsPerIp;
  if (!ip) return { allowed: true, used: 0, max, warning: null };
  const used = ((await store.getDoc<IpDoc>(ipKey(ip)))?.accounts ?? []).length;
  return { allowed: used < max, used, max, warning: used >= 1 && used < max ? `An account has already been created from this network. This is number ${used + 1} of ${max} allowed.` : null };
}
async function recordIp(ip: string | null, id: string) {
  if (!ip) return;
  await store.mutateDoc<IpDoc>(ipKey(ip), (cur) => { const doc = cur ?? { accounts: [] }; if (doc.accounts.some((a) => a.id === id)) return null; doc.accounts.push({ id, at: new Date().toISOString() }); return doc; });
}

const emailKey = (email: string) => `emails/${hmac(`email:${email}`).slice(0, 40)}.json`;
export async function accountByEmail(email: string): Promise<Account | null> {
  const ref = await store.getDoc<{ id: string }>(emailKey(normEmail(email)));
  return ref ? store.findAccount(ref.id) : null;
}

export type CreateResult = { ok: true; account: Account; warning: string | null } | { ok: false; status: number; error: string };
/** Creates an account, grants the signup credits (to the first account of a network address only) and counts it against the address. */
export async function createAccount(a: { kind: "wallet"; wallet: string; id: string } | { kind: "email"; email: string; password: string } | { kind: "email"; email: string; via: "google" | "discord" }): Promise<CreateResult> {
  const s = await getSettings();
  if (!s.signupsEnabled) return { ok: false, status: 503, error: "New accounts are paused right now. Try again later." };
  const ip = await clientIp();
  const check = await checkIp(ip);
  if (!check.allowed) return { ok: false, status: 403, error: `This network has already created ${check.max} accounts, which is the limit. Sign in to one of them.` };
  const now = new Date().toISOString();
  const id = a.kind === "wallet" ? a.id : newId("u");
  const account: Account = { id, createdAt: now, budgetCap: null, ledger: [], kind: a.kind, lastSeen: now, ...(a.kind === "wallet" ? { wallet: a.wallet.toLowerCase() } : "via" in a ? { email: normEmail(a.email), via: a.via } : { email: normEmail(a.email), pass: hashPassword(a.password) }) };
  /* the free credits are given once per network address: enough for one world. Whoever signs up from the same address later starts at zero and builds with credits they buy. */
  const free = check.used === 0;
  if (s.signupCredits > 0 && free) account.ledger = append(account.ledger, { key: "grant:signup", type: "grant", amount: s.signupCredits, note: `Welcome: ${s.signupCredits} free credits` }).entries;
  await store.saveAccount(account);
  if (a.kind === "email") await store.putDoc(emailKey(account.email!), { id });
  await recordIp(ip, id);
  return { ok: true, account, warning: !free && s.signupCredits > 0 ? "The free credits for this network have already been used. Buy credits to build." : check.warning };
}

/** Projects made before signing in follow the visitor into the account. */
export async function claimGuest(id: string): Promise<number> {
  const guest = await getGuest();
  return guest && guest !== id ? store.claimProjects(guest, id).catch(() => 0) : 0;
}

// ---- creator names: one per account, unique, kept as a keyed hash like emails ----
export const NAME = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set(["promis", "admin", "support", "team", "official", "staff", "moderator", "system", "null", "undefined"]);
const nameKey = (n: string) => `names/${hmac(`name:${n}`).slice(0, 40)}.json`;
export const nameAllowed = (n: string) => NAME.test(n) && !RESERVED.has(n);
export async function nameOwner(name: string): Promise<string | null> { return (await store.getDoc<{ id: string }>(nameKey(name)))?.id ?? null; }
/** Takes `name` for this account if nobody else holds it. Two people asking for the same name at once: one of them gets it. */
export async function claimName(id: string, name: string): Promise<boolean> {
  if (!nameAllowed(name)) return false;
  const got = await store.mutateDoc<{ id: string }>(nameKey(name), (cur) => (cur && cur.id !== id ? null : { id })).catch(() => null);
  return got?.id === id;
}

// ---- login throttle: per email, shared across instances ----
const throttleKey = (k: string) => `throttle/${hmac(`t:${k}`).slice(0, 40)}.json`;
export async function throttled(k: string, max = 8, windowMs = 15 * 60 * 1000): Promise<boolean> {
  const d = await store.getDoc<{ at: number[] }>(throttleKey(k));
  return (d?.at ?? []).filter((t) => Date.now() - t < windowMs).length >= max;
}
export async function strike(k: string, windowMs = 15 * 60 * 1000) {
  await store.mutateDoc<{ at: number[] }>(throttleKey(k), (d) => ({ at: [...(d?.at ?? []).filter((t) => Date.now() - t < windowMs), Date.now()].slice(-30) })).catch(() => {});
}

/** The signed in account, or null for a visitor. */
export async function currentAccount(): Promise<Account | null> {
  const id = await getAccountId();
  return id ? store.findAccount(id) : null;
}
export const publicAccount = (a: Account) => ({ id: a.id, kind: a.kind ?? "guest", label: a.email ?? (a.wallet ? `${a.wallet.slice(0, 6)}…${a.wallet.slice(-4)}` : "Guest"), wallet: a.wallet ?? null, email: a.email ?? null, balance: balance(a.ledger), createdAt: a.createdAt, name: a.name ?? null, onboarded: a.welcome?.done === true });

// ---- spending guards ----
export type Op = "build" | "change" | "redesign" | "advice" | "contract" | "models" | "marketing";
export type Gate = { ok: true; account: Account; price: number } | { ok: false; status: number; code: string; error: string };
/** Everything that must be true before Promis spends provider money for someone. */
export async function gate(op: Op, opts: { free?: boolean; unlimited?: boolean } = {}): Promise<Gate> {
  const account = await currentAccount();
  if (!account) return { ok: false, status: 401, code: "auth", error: "Create an account to build. You get free credits to start." };
  if (account.blocked) return { ok: false, status: 403, code: "blocked", error: "This account is suspended. Contact Promis if you think that is a mistake." };
  const s = await getSettings();
  if (!s.buildsEnabled) return { ok: false, status: 503, code: "paused", error: "Building is paused for maintenance. Your projects are safe. Try again soon." };
  if (s.dailyBudgetUsd > 0 && (await spentToday()) >= s.dailyBudgetUsd) return { ok: false, status: 503, code: "capacity", error: "Promis is at capacity for today. Try again tomorrow." };
  /* The hourly limit counts what the creator starts (a build, a change, a redesign, the marketing pages). What follows on its own from
     one of those (the next-step advice, the game's 3D models, a design review, an automatic fix) is counted apart with a far higher
     ceiling, so one build is never several operations against the limit. Admins are never limited. */
  const own = BUILD_OPS.has(op), recent = ((own ? account.recent : account.recentAux) ?? []).filter((t) => Date.now() - t < 3600_000), cap = own ? s.opsPerHour : s.opsPerHour * 6;
  if (recent.length >= cap && !opts.unlimited && !adminEmail(account.email)) return { ok: false, status: 429, code: "rate", error: own ? `You have started ${s.opsPerHour} builds in an hour. Take a short break and continue.` : "That is a lot of requests in an hour. Take a short break and continue." };
  const price = opts.free ? 0 : s.prices[op];
  if (price > 0 && balance(account.ledger) < price) return { ok: false, status: 402, code: "credits", error: `This costs ${price} credit${price === 1 ? "" : "s"} and you have ${balance(account.ledger)}. Buy credits to continue.` };
  return { ok: true, account, price };
}
/** Counts an operation against the hourly limit. */
export async function touch(id: string, op: Op = "build") {
  await store.updateAccount(id, (a) => { if (BUILD_OPS.has(op)) a.recent = [...(a.recent ?? []).filter((t) => Date.now() - t < 3600_000), Date.now()].slice(-200); else a.recentAux = [...(a.recentAux ?? []).filter((t) => Date.now() - t < 3600_000), Date.now()].slice(-400); a.lastSeen = new Date().toISOString(); });
}
const BUILD_OPS = new Set<Op>(["build", "change", "redesign", "marketing"]);
/** Whether this email is one of the deployment's admins (PROMIS_ADMIN_EMAILS). */
export const adminEmail = (email: string | null | undefined): boolean => !!email && (process.env.PROMIS_ADMIN_EMAILS ?? "").toLowerCase().split(/[\s,]+/).includes(email.toLowerCase());

// ---- platform wide provider spend per day ----
const dayKey = (d = new Date()) => `counters/spend-${d.toISOString().slice(0, 10)}.json`;
export async function spentToday(): Promise<number> { return (await store.getDoc<{ usd: number }>(dayKey()))?.usd ?? 0; }
export async function addSpend(usd: number) {
  if (!(usd > 0)) return;
  await store.mutateDoc<{ usd: number; ops: number }>(dayKey(), (d) => ({ usd: Math.round(((d?.usd ?? 0) + usd) * 1e6) / 1e6, ops: (d?.ops ?? 0) + 1 })).catch(() => {});
}

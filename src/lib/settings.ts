import { store } from "./store";
import { REFERRAL_DEFAULTS, normalizeReferral, type ReferralSettings } from "./referral-settings";

/**
 * Operator settings: prices, limits and switches. Stored as one document and edited from /admin, so nothing here needs a deploy.
 * Credits are flat units: an operation costs a fixed number of credits, whatever the provider charged us for it.
 */
export interface PayMethod { contract: string; token: string; symbol: string; decimals: number; burnBps: number; reserve: string; linkedAt: string; txHash: string }
export interface Settings {
  signupCredits: number;
  prices: { build: number; change: number; redesign: number; advice: number; contract: number; models: number; marketing: number }; // marketing: a game's marketing site, docs and whitepaper, built when its creator asks
  models3d: "off" | "team" | "all"; // who may have a game's own 3D models made: nobody, the Promis team only, or every account
  creation: "off" | "team" | "all"; // the Creation Director in the Lab (one conversation for worlds, pictures, models, placing and live edits): migration flag, rolled out from the team to everyone
  usdPerCredit: number; // price of one credit in the stable token
  promisPerCredit: number; // price of one credit in $PROMIS. 0 switches the method off. With promisLive on, this is set from the market price at each payment
  promisLive: boolean; // $PROMIS priced from its Uniswap v4 pool, at the moment each invoice is made
  promisDiscountPct: number; // how much cheaper credits are when paid in $PROMIS (with promisLive)
  packs: number[];
  maxAccountsPerIp: number;
  opsPerHour: number; // paid operations per account per hour
  maxConcurrentBuilds: number; // emergency brake only: 0 (the default) means no limit and no waiting. Every build starts at once.
  buildsPerAccount: number; // builds one account can run at the same time
  aiMessagesPerCredit: number; // site assistants on Promis AI: how many visitor messages one of the owner's credits buys
  dailyBudgetUsd: number; // provider spend ceiling per day across the platform. 0 = no ceiling.
  buildsEnabled: boolean; signupsEnabled: boolean;
  testTier: boolean; // TESTMODE: an admin's new worlds are made by the cheapest makers (src/lib/assets/test-tier.ts). Never anyone else's.
  pay: { stable: PayMethod | null; promis: PayMethod | null; /** ETH itself, through PromisPayEth; priced from usdPerCredit at the live ETH price */ eth: PayMethod | null };
  referral: ReferralSettings; // the creator program: off until switched on
  updatedAt?: string; updatedBy?: string;
}
export const DEFAULTS: Settings = {
  signupCredits: 300, prices: { build: 200, change: 100, redesign: 200, advice: 0, contract: 300, models: 100, marketing: 200 }, models3d: "team", creation: "team", usdPerCredit: 0.01, promisPerCredit: 0, promisLive: true, promisDiscountPct: 20, packs: [1000, 5000, 20000], /* one credit is one cent: big round numbers to hold, the same money and the same margin as before */
  maxAccountsPerIp: 3, opsPerHour: 20, maxConcurrentBuilds: 0, buildsPerAccount: 5, aiMessagesPerCredit: 1, dailyBudgetUsd: 50, buildsEnabled: true, signupsEnabled: true, testTier: false, pay: { stable: null, promis: null, eth: null }, referral: REFERRAL_DEFAULTS,
};
const KEY = "config/settings.json";
let cache: { at: number; value: Settings } | null = null;

const num = (v: unknown, d: number, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
/** Never trust the stored shape: every field is clamped to a sane range. */
export function normalize(raw: Partial<Settings> | null | undefined): Settings {
  const r = raw ?? {}, p = (r.prices ?? {}) as Partial<Settings["prices"]>, D = DEFAULTS;
  return {
    signupCredits: Math.round(num(r.signupCredits, D.signupCredits, 0, 100000)),
    prices: { build: num(p.build, D.prices.build, 0, 100000), change: num(p.change, D.prices.change, 0, 100000), redesign: num(p.redesign, D.prices.redesign, 0, 100000), advice: num(p.advice, D.prices.advice, 0, 100000), contract: num(p.contract, D.prices.contract, 0, 100000), models: num(p.models, D.prices.models, 0, 100000) , marketing: num(p.marketing, D.prices.marketing, 0, 100000) }, models3d: r.models3d === "all" || r.models3d === "off" ? r.models3d : "team", creation: r.creation === "all" || r.creation === "off" ? r.creation : "team",
    usdPerCredit: num(r.usdPerCredit, D.usdPerCredit, 0.01, 10000), promisPerCredit: num(r.promisPerCredit, D.promisPerCredit, 0, 1e12), promisLive: r.promisLive !== false, promisDiscountPct: num(r.promisDiscountPct, D.promisDiscountPct, 0, 90),
    packs: Array.isArray(r.packs) && r.packs.length ? [...new Set(r.packs.map((n) => Math.round(Number(n))).filter((n) => n >= 1 && n <= 10000000))].sort((a, b) => a - b).slice(0, 6) : D.packs,
    maxAccountsPerIp: Math.round(num(r.maxAccountsPerIp, D.maxAccountsPerIp, 1, 1000)), opsPerHour: Math.round(num(r.opsPerHour, D.opsPerHour, 1, 10000)), maxConcurrentBuilds: Math.round(num(r.maxConcurrentBuilds, D.maxConcurrentBuilds, 0, 5000)), buildsPerAccount: Math.round(num(r.buildsPerAccount, D.buildsPerAccount, 1, 50)), aiMessagesPerCredit: Math.round(num(r.aiMessagesPerCredit, D.aiMessagesPerCredit, 1, 10000)), dailyBudgetUsd: num(r.dailyBudgetUsd, D.dailyBudgetUsd, 0, 1e7),
    buildsEnabled: r.buildsEnabled !== false, signupsEnabled: r.signupsEnabled !== false, testTier: r.testTier === true,
    pay: { stable: r.pay?.stable ?? null, promis: r.pay?.promis ?? null, eth: r.pay?.eth ?? null }, referral: normalizeReferral(r.referral), updatedAt: r.updatedAt, updatedBy: r.updatedBy,
  };
}
export async function getSettings(fresh = false): Promise<Settings> {
  if (!fresh && cache && Date.now() - cache.at < 15000) return cache.value;
  const value = normalize(await store.getDoc<Settings>(KEY));
  cache = { at: Date.now(), value };
  return value;
}
export async function saveSettings(patch: Omit<Partial<Settings>, "prices" | "referral"> & { prices?: Partial<Settings["prices"]>; referral?: Partial<ReferralSettings> }, by: string): Promise<Settings> {
  const cur = await getSettings(true);
  const next = normalize({ ...cur, ...patch, prices: { ...cur.prices, ...(patch.prices ?? {}) }, pay: { ...cur.pay, ...(patch.pay ?? {}) }, referral: { ...cur.referral, ...(patch.referral ?? {}) }, updatedAt: new Date().toISOString(), updatedBy: by });
  await store.putDoc(KEY, next);
  cache = { at: Date.now(), value: next };
  return next;
}

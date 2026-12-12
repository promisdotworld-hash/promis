import { store } from "@/lib/store";
import { FIRST_GEN_USD } from "./library";

/**
 * What a world's first generation may spend. A new creator's free first world: FIRST_GEN_USD. An admin, or a creator who has bought
 * credits and still has some, has no cap: their world is made whole, every model it asks for. Read from the owner's own ledger.
 */
export async function budgetFor(ownerId: string, env: Record<string, string | undefined> = process.env): Promise<number> { return capFor(await store.findAccount(ownerId).catch(() => null), env); }
export function capFor(a: { email?: string; wallet?: string; ledger?: { type: string; amount: number }[] } | null, env: Record<string, string | undefined> = process.env): number {
  if (!a) return FIRST_GEN_USD;
  const admins = (env.PROMIS_ADMIN_EMAILS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean), wallets = (env.PROMIS_ADMIN_WALLETS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean);
  if ((a.email && admins.includes(a.email.toLowerCase())) || (a.wallet && wallets.includes(a.wallet.toLowerCase()))) return Infinity;
  const ledger = a.ledger ?? [], paid = ledger.some((e) => e.type === "purchase" && e.amount > 0), left = ledger.reduce((t, e) => t + e.amount, 0);
  return paid && left > 0 ? Infinity : FIRST_GEN_USD;
}

/**
 * Credit ledger. Append only, idempotent by key. Balance is always derived from entries.
 * Long running work reserves first, then settles the real cost and releases the rest.
 */
export type EntryType = "grant" | "purchase" | "reserve" | "settle" | "release" | "refund";
export interface LedgerEntry {
  id: string; key: string; type: EntryType; amount: number; // positive adds to balance, negative removes
  projectId?: string; buildId?: string; note: string; at: string;
  meta?: { inputTokens?: number; outputTokens?: number; providerCostUsd?: number | null; model?: string };
}
export interface Pricing { inputPerMTok: number; outputPerMTok: number; creditsPerUsd: number; margin: number }

export function parsePricing(raw: string | undefined): Pricing | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if ([p.inputPerMTok, p.outputPerMTok, p.creditsPerUsd].every((n) => typeof n === "number" && n >= 0))
      return { inputPerMTok: p.inputPerMTok, outputPerMTok: p.outputPerMTok, creditsPerUsd: p.creditsPerUsd, margin: typeof p.margin === "number" ? p.margin : 0 };
  } catch {}
  return null;
}
export function costUsd(p: Pricing, inTok: number, outTok: number) { return (inTok * p.inputPerMTok + outTok * p.outputPerMTok) / 1e6; }
export function creditsFor(p: Pricing, inTok: number, outTok: number) { return Math.ceil(costUsd(p, inTok, outTok) * (1 + p.margin) * p.creditsPerUsd * 100) / 100; }

export function balance(entries: LedgerEntry[]): number { return Math.round(entries.reduce((s, e) => s + e.amount, 0) * 100) / 100; }

/** Append unless an entry with the same key exists. Returns the list and whether it was applied. */
export function append(entries: LedgerEntry[], e: Omit<LedgerEntry, "id" | "at">, now = new Date()): { entries: LedgerEntry[]; applied: boolean } {
  if (entries.some((x) => x.key === e.key)) return { entries, applied: false };
  return { entries: [...entries, { ...e, id: `le_${entries.length + 1}_${now.getTime().toString(36)}`, at: now.toISOString() }], applied: true };
}

export function reserve(entries: LedgerEntry[], buildId: string, amount: number, projectId: string) {
  if (amount > balance(entries)) return { entries, ok: false as const };
  const r = append(entries, { key: `reserve:${buildId}`, type: "reserve", amount: -amount, buildId, projectId, note: "Reserved for build" });
  return { entries: r.entries, ok: true as const };
}

/** Settle a reservation at the real cost. Never charges more than was reserved. */
export function settle(entries: LedgerEntry[], buildId: string, actual: number, meta: LedgerEntry["meta"], projectId: string) {
  const res = entries.find((e) => e.key === `reserve:${buildId}`);
  if (!res) return entries;
  const reserved = -res.amount;
  const charged = Math.min(actual, reserved);
  /* already refunded (a build thought lost that finished after all): the reservation came back once, it is never released a second time;
     only what the work really cost is charged. Without this a late finish released the hold again and made credits from nothing. */
  if (entries.some((e) => e.key === `refund:${buildId}`)) return charged > 0 ? append(entries, { key: `settle:${buildId}`, type: "settle", amount: -charged, buildId, projectId, note: "Charged after the hold was returned", meta }).entries : entries;
  let out = append(entries, { key: `release:${buildId}`, type: "release", amount: reserved, buildId, projectId, note: "Reservation released" }).entries;
  out = append(out, { key: `settle:${buildId}`, type: "settle", amount: -charged, buildId, projectId, note: "Charged", meta }).entries;
  return out;
}

export function refund(entries: LedgerEntry[], buildId: string, projectId: string, note = "Build failed or canceled, reservation refunded") {
  const res = entries.find((e) => e.key === `reserve:${buildId}`);
  if (!res || entries.some((e) => e.key === `release:${buildId}`)) return entries;
  return append(entries, { key: `refund:${buildId}`, type: "refund", amount: -res.amount, buildId, projectId, note }).entries;
}

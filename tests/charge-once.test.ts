/* Money, review B: an approval is charged once, even sent twice (two clicks, two tabs, a replayed request); a retry after a failure is a new try. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { LedgerEntry } from "@/lib/ledger";

const acct = { id: "a1", ledger: [] as LedgerEntry[] };
vi.mock("@/lib/store", () => ({ store: { updateAccount: async (_id: string, fn: (a: typeof acct) => unknown) => { await fn(acct); return acct; } } }));
vi.mock("@/lib/settings", () => ({ getSettings: async () => ({ prices: { build: 10, change: 2 } }) }));
vi.mock("@/lib/accounts", () => ({ gate: async () => ({ ok: true, price: 1, account: acct }), touch: async () => {} }));

import { charge } from "@/lib/creation/charge";
import { balance } from "@/lib/ledger";
import type { CreationJob } from "@/lib/creation/director";

const job = (): CreationJob => ({ id: "job1", projectId: "p1", owner: "a1", message: "x", intent: { mode: "world" } as never, steps: [{ id: "s1", cap: "world.fromText", label: "x", state: "queued", needs: [], input: { needsApproval: true }, usd: 0, estUsd: 0, tries: 0, at: "" }],
  state: "awaiting-approval", quote: { credits: 3, directUsd: 0 }, charged: 0, spentUsd: 0, versionBefore: 0, versions: [], log: [], createdAt: "", updatedAt: "", qaBudget: 0 });
const reserves = () => acct.ledger.filter((e) => e.type === "reserve");

describe("an approval is charged exactly once", () => {
  beforeEach(() => { acct.ledger = [{ id: "g", key: "grant:1", type: "grant", amount: 100, at: "" } as LedgerEntry]; });
  it("the same job approved twice in parallel (both read the job before either saved) holds once", async () => {
    const a = job(), b = job();
    expect((await charge(a)).ok).toBe(true); expect((await charge(b)).ok).toBe(true);
    expect(reserves()).toHaveLength(1); expect(balance(acct.ledger)).toBe(87); expect(a.chargeId).toBe(b.chargeId);
  });
  it("a replay after the balance went below the price is still the same hold, not a 402", async () => {
    const a = job(); await charge(a); acct.ledger.push({ id: "s", key: "spend:x", type: "settle", amount: -85, at: "" } as LedgerEntry);
    expect((await charge(job())).ok).toBe(true); expect(reserves()).toHaveLength(1);
  });
  it("a retry after a failure (logged Tried again.) is a new try and holds again", async () => {
    await charge(job()); const r = job(); r.log.push({ at: "", msg: "Tried again." });
    await charge(r); expect(reserves()).toHaveLength(2);
  });
  it("a second approval (the world's models) sent twice holds once and lists its charge once", async () => {
    acct.ledger.push({ id: "p", key: "buy:1", type: "purchase", amount: 50, at: "" } as LedgerEntry); // a creator who has bought credits pays for the models
    const a = job(); a.chargeId = "create_job1_t0"; a.approved = ["s1"]; a.steps.push({ ...a.steps[0], id: "m1" }); a.quote = { credits: 5, directUsd: 0 };
    const b = structuredClone(a);
    await charge(a); await charge(b); await charge(b);
    expect(reserves()).toHaveLength(1); expect(b.charges).toHaveLength(1); expect(new Set(b.approved).size).toBe(b.approved!.length);
  });
  it("a new creator's first world comes with its own models: nothing is held, once per account", async () => {
    const a = job(); a.chargeId = "create_job1_t0"; a.approved = ["s1"]; a.steps.push({ ...a.steps[0], id: "m1" }); a.quote = { credits: 5, directUsd: 0 };
    expect((await charge(a)).ok).toBe(true); expect(reserves()).toHaveLength(0); expect(a.approved).toContain("m1"); expect(balance(acct.ledger)).toBe(100);
    const again = structuredClone(a); again.approved = ["s1"]; expect((await charge(again)).ok).toBe(true); expect(reserves()).toHaveLength(0); // the same world asked again: still its free models
    const b = job(); b.id = "job2"; b.chargeId = "create_job2_t0"; b.approved = ["s1"]; b.steps.push({ ...b.steps[0], id: "m1" }); b.quote = { credits: 5, directUsd: 0 };
    expect((await charge(b)).ok).toBe(true); expect(reserves()).toHaveLength(1); // the second world's models are paid
  });
});

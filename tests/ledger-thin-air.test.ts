/* No credits from thin air (11 Dec 2026): every way the ledger can move is played in every order; the balance never ends above what was granted or bought. */
import { describe, it, expect } from "vitest";
import { append, reserve, settle, refund, balance, type LedgerEntry } from "@/lib/ledger";
import { readDirect, refFor } from "@/lib/payments";

const start = (): LedgerEntry[] => append([], { key: "grant:signup", type: "grant", amount: 300, note: "" }).entries;
describe("no credits from thin air", () => {
  it("reserve, settle, refund in any order and any number of times never give more back than was held", () => {
    const orders = [["settle", "refund"], ["refund", "settle"], ["refund", "refund", "settle", "settle"], ["settle", "settle", "refund"], ["refund", "settle", "refund"]];
    for (const o of orders) { let l = reserve(start(), "b1", 100, "p").entries;
      for (const op of o) l = op === "settle" ? settle(l, "b1", 40, undefined, "p") : refund(l, "b1", "p");
      expect(balance(l), o.join(",")).toBeLessThanOrEqual(300); expect(balance(l), o.join(",")).toBeGreaterThanOrEqual(200); }
    const late = settle(refund(reserve(start(), "b2", 100, "p").entries, "b2", "p"), "b2", 40, undefined, "p"); expect(balance(late)).toBe(260); /* the late finish pays only for its work */
  });
  it("a reservation larger than the balance is refused; the same purchase key counts once", () => {
    expect(reserve(start(), "b", 301, "p").ok).toBe(false);
    let l = start(); for (let i = 0; i < 3; i++) l = append(l, { key: "buy:0xabc:0", type: "purchase", amount: 1000, note: "" }).entries; expect(balance(l)).toBe(1300);
  });
  it("a payment straight to the wallet counts only for the account it names, only to that wallet, and only what the token says arrived", () => {
    const W = "0xf64d646ddc112bbee5653a755d07d7181b3d9586", ref = refFor("acc_1"), other = refFor("acc_2");
    expect(readDirect({ to: W, from: "0x1", input: ref, value: 10n }, [], W, ref)).toEqual({ slot: "eth", received: 10n });
    expect(readDirect({ to: W, from: "0x1", input: other, value: 10n }, [], W, ref)).toEqual({ wrongRef: true });
    expect(readDirect({ to: "0x0000000000000000000000000000000000000001", from: "0x1", input: ref, value: 10n }, [], W, ref)).toBeNull(); /* paid to someone else */
    expect(readDirect({ to: W, from: "0x1", input: ref, value: 0n }, [], W, ref)).toBeNull(); /* nothing sent */
  });
});

import { describe, expect, it } from "vitest";
import { readDirect, refFor, treasury } from "@/lib/payments";

const W = "0x00000000000000000000000000000000000fee01", ME = "0x1111111111111111111111111111111111111111", USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168";
const REF = refFor("u_me"), OTHER = refFor("u_someone_else"), pad = (a: string) => a.replace(/^0x/, "").padStart(64, "0");
const TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const transfer = (to: string, amount: bigint, tail = "") => "0xa9059cbb" + pad(to) + amount.toString(16).padStart(64, "0") + tail.replace(/^0x/, "");
const log = (from: string, to: string, amount: bigint, address = USDG) => ({ address, topics: [TOPIC, "0x" + pad(from), "0x" + pad(to)], data: "0x" + amount.toString(16).padStart(64, "0") });

describe("a payment sent straight to Promis's wallet", () => {
  it("the wallet is an address from the environment, or nothing", () => {
    expect(treasury({ PROMIS_TREASURY: " 0x00000000000000000000000000000000000FEE01 " })).toBe(W);
    expect(treasury({})).toBeNull(); expect(treasury({ PROMIS_TREASURY: "0x123" })).toBeNull(); expect(treasury({ PROMIS_TREASURY: "0x" + "0".repeat(40) })).toBeNull();
  });
  it("ETH counts when it went to the wallet with this account's ref as its data", () => {
    expect(readDirect({ to: W, from: ME, input: REF, value: 5n }, [], W, REF)).toEqual({ slot: "eth", received: 5n });
    expect(readDirect({ to: W, from: ME, input: "0x", value: 5n }, [], W, REF)).toEqual({ wrongRef: true }); // a plain transfer names nobody
    expect(readDirect({ to: W, from: ME, input: OTHER, value: 5n }, [], W, REF)).toEqual({ wrongRef: true }); // someone else's payment cannot be claimed
    expect(readDirect({ to: ME, from: ME, input: REF, value: 5n }, [], W, REF)).toBeNull(); // not to the wallet
    expect(readDirect({ to: W, from: ME, input: REF, value: 0n }, [], W, REF)).toBeNull();
  });
  it("USDG counts what the token says arrived, when the transfer carries this account's ref", () => {
    const input = transfer(W, 10_000_000n, REF);
    expect(readDirect({ to: USDG, from: ME, input, value: 0n }, [log(ME, W, 10_000_000n)], W, REF)).toEqual({ slot: "stable", received: 10_000_000n });
    expect(readDirect({ to: USDG, from: ME, input, value: 0n }, [log(ME, W, 9_000_000n)], W, REF)).toEqual({ slot: "stable", received: 9_000_000n }); // a fee on the way: what arrived
    expect(readDirect({ to: USDG, from: ME, input, value: 0n }, [], W, REF)).toBeNull(); // nothing moved
    expect(readDirect({ to: USDG, from: ME, input, value: 0n }, [log(ME, W, 10_000_000n, "0x" + "9".repeat(40))], W, REF)).toBeNull(); // another token's event does not count
    expect(readDirect({ to: USDG, from: ME, input, value: 0n }, [log("0x" + "7".repeat(40), W, 10_000_000n)], W, REF)).toBeNull(); // somebody else's transfer in the same transaction
    expect(readDirect({ to: USDG, from: ME, input: transfer(W, 10_000_000n), value: 0n }, [log(ME, W, 10_000_000n)], W, REF)).toEqual({ wrongRef: true });
    expect(readDirect({ to: USDG, from: ME, input: transfer(W, 10_000_000n, OTHER), value: 0n }, [log(ME, W, 10_000_000n)], W, REF)).toEqual({ wrongRef: true });
    expect(readDirect({ to: USDG, from: ME, input: transfer(ME, 10_000_000n, REF), value: 0n }, [log(ME, ME, 10_000_000n)], W, REF)).toBeNull(); // sent elsewhere
  });
});

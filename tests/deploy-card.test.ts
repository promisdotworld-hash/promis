import { describe, it, expect } from "vitest";
import { cardOf, cardProblems } from "@/lib/deploy-card";

const T = "0x" + "a".repeat(40), W = "0x" + "b".repeat(40);
const ctx = (o: Partial<Parameters<typeof cardOf>[1]> = {}) => ({ name: "Halo Protocol", token: T, has: { staking: false, nft: false, vestings: 0 }, maxVestings: 12, ...o });

describe("deploy cards", () => {
  it("fills staking with the project's token", () => {
    const c = cardOf({ kind: "staking" }, ctx())!;
    expect(c.v).toEqual({ stakingToken: T, rewardsToken: T });
    expect(cardProblems(c)).toEqual([]);
    expect(c.after).toMatch(/staking section/);
  });
  it("waits for the token when there is none", () => {
    const c = cardOf({ kind: "staking" }, ctx({ token: null }))!;
    expect(c.v.stakingToken).toBe("");
    expect(cardProblems(c).length).toBeGreaterThan(0);
  });
  it("clamps and cleans an NFT proposal", () => {
    const c = cardOf({ kind: "nft", name: "Halo <Genesis>", symbol: "ha-lo!", supply: 999999, price_eth: "0,05", per_wallet: 0, reserved: 5 }, ctx())!;
    expect(c.v).toMatchObject({ name: "Halo Genesis", symbol: "HALO", supply: "100000", price: "0.05", perWallet: "1", reserved: "5" });
    expect(cardProblems(c)).toEqual([]);
  });
  it("never invents a beneficiary", () => {
    const c = cardOf({ kind: "vesting", label: "Team tokens", cliff_days: 400, duration_days: 365, beneficiary: "me" }, ctx())!;
    expect(c.v.beneficiary).toBe("");
    expect(c.v.cliffDays).toBe("365");
    expect(cardProblems(c)).toContain("Say which wallet receives the tokens.");
    expect(cardProblems({ ...c, v: { ...c.v, beneficiary: W } })).toEqual([]);
  });
  it("a lock has no vesting length", () => {
    const c = cardOf({ kind: "vesting", lock_kind: "lock", cliff_days: 180, beneficiary: W }, ctx())!;
    expect(c.v).toMatchObject({ lockKind: "lock", cliffDays: "180", durationDays: "0" });
    expect(cardProblems(c)).toEqual([]);
  });
  it("drops what the project already has or does not know", () => {
    expect(cardOf({ kind: "staking" }, ctx({ has: { staking: true, nft: false, vestings: 0 } }))).toBeNull();
    expect(cardOf({ kind: "nft" }, ctx({ has: { staking: false, nft: true, vestings: 0 } }))).toBeNull();
    expect(cardOf({ kind: "vesting" }, ctx({ has: { staking: false, nft: false, vestings: 12 } }))).toBeNull();
    expect(cardOf({ kind: "token" }, ctx())).toBeNull();
    expect(cardOf(undefined, ctx())).toBeNull();
  });
  it("keeps only real wallets in an airdrop list", () => {
    const c = cardOf({ kind: "airdrop", list: `${W}, 100\nsomeone, 5\n${T} 2.5`, days: 1000 }, ctx())!;
    expect(c.v).toEqual({ token: T, days: "729", list: `${W}, 100\n${T} 2.5` });
    expect(cardProblems(c)).toEqual([]);
    expect(cardOf({ kind: "airdrop" }, ctx({ has: { staking: false, nft: false, vestings: 0, airdrop: true } }))).toBeNull();
  });
  it("a custom contract needs a real description", () => {
    expect(cardOf({ kind: "studio", request: "a vote" }, ctx())).toBeNull();
    expect(cardOf({ kind: "studio", blueprint: "fairlaunch" }, ctx())!.v.blueprint).toBe("fairlaunch"); // a ready made contract needs no request
    expect(cardOf({ kind: "studio", blueprint: "rugpull" }, ctx())).toBeNull();
    const c = cardOf({ kind: "studio", request: "A crowdfund in ETH with a goal and a deadline and refunds." }, ctx())!;
    expect(cardProblems(c)).toEqual([]);
  });
  it("prepares the launch only while there is no token", () => {
    expect(cardOf({ kind: "token" }, ctx())).toBeNull();
    const c = cardOf({ kind: "token", symbol: "$halo!", tax_percent: 0.5 }, ctx({ token: null, description: "A protocol." }))!;
    expect(c.v).toEqual({ name: "Halo Protocol", symbol: "HALO", tax: "0.5", description: "A protocol." });
    expect(cardProblems(c)).toEqual([]);
  });
});

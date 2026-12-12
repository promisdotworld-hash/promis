// Runs against a local chain: npm run test:contracts (starts `hardhat node`, runs this file, stops the node).
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPublicClient, createTestClient, createWalletClient, http, parseEther, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";

const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex; deployedBytecode: Hex };
const staking = load("src/contracts/PromisStaking.json");
const mock = load("contracts/test/artifacts/MockToken.json");
const evil = load("contracts/test/artifacts/ReentrantToken.json");

const transport = http("http://127.0.0.1:8545");
const pub = createPublicClient({ chain: hardhat, transport });
const test = createTestClient({ chain: hardhat, transport, mode: "hardhat" });
// Well known public hardhat dev keys. They hold nothing outside a local test chain.
const keys: Hex[] = ["0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a", "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"];
const [owner, alice, bob, mallory] = keys.map((k) => createWalletClient({ account: privateKeyToAccount(k), chain: hardhat, transport }));
const E = parseEther;
const DAY = 86400n;

async function deploy(art: { abi: any[]; bytecode: Hex }, args: unknown[], from = owner): Promise<Address> {
  const hash = await from.deployContract({ abi: art.abi, bytecode: art.bytecode, args });
  return (await pub.waitForTransactionReceipt({ hash })).contractAddress as Address;
}
async function send(from: typeof owner, address: Address, abi: any[], functionName: string, args: unknown[] = []) {
  const hash = await from.writeContract({ address, abi, functionName, args });
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error("reverted");
  return r;
}
const read = (address: Address, abi: any[], functionName: string, args: unknown[] = []) => pub.readContract({ address, abi, functionName, args }) as Promise<any>;
const warp = async (s: bigint) => { await test.increaseTime({ seconds: Number(s) }); await test.mine({ blocks: 1 }); };
const near = (a: bigint, b: bigint, tol: bigint) => expect(a > b ? a - b : b - a, `${a} vs ${b}`).toBeLessThanOrEqual(tol);
const fails = async (p: Promise<unknown>, name: string) => { await expect(p).rejects.toThrow(name); };

let S: Address, stk: Address, rwd: Address, snapshot: Hex;
async function setup(stakeFee = 0n, same = false) {
  stk = await deploy(mock, ["Stake", "STK", stakeFee]);
  rwd = same ? stk : await deploy(mock, ["Reward", "RWD", 0n]);
  S = await deploy(staking, [stk, rwd, owner.account.address]);
  for (const w of [owner, alice, bob, mallory]) {
    await send(owner, stk, mock.abi, "mint", [w.account.address, E("1000000")]);
    await send(w, stk, mock.abi, "approve", [S, 2n ** 256n - 1n]);
  }
  if (!same) { await send(owner, rwd, mock.abi, "mint", [owner.account.address, E("1000000")]); await send(owner, rwd, mock.abi, "approve", [S, 2n ** 256n - 1n]); }
}
const stake = (w: typeof owner, n: string) => send(w, S, staking.abi, "stake", [E(n)]);
const call = (w: typeof owner, fn: string, args: unknown[] = []) => send(w, S, staking.abi, fn, args);
const bal = (t: Address, a: Address) => read(t, mock.abi, "balanceOf", [a]) as Promise<bigint>;

describe("PromisStaking", () => {
  beforeAll(async () => { await setup(); snapshot = await test.snapshot(); });
  beforeEach(async () => { await test.revert({ id: snapshot }); snapshot = await test.snapshot(); });

  it("deployed bytecode matches the artifact exactly (no immutables)", async () => {
    expect(await pub.getCode({ address: S })).toBe(staking.deployedBytecode);
  });

  it("a single staker earns the whole funded amount", async () => {
    await call(owner, "fund", [E("7000"), 7n * DAY]);
    await stake(alice, "100");
    await warp(8n * DAY);
    const before = await bal(rwd, alice.account.address);
    await call(alice, "claim");
    const got = (await bal(rwd, alice.account.address)) - before;
    near(got, E("7000"), E("1")); // minus the seconds before alice staked
    expect(got).toBeLessThanOrEqual(E("7000"));
  });

  it("splits rewards by stake and time", async () => {
    await stake(alice, "100");
    await call(owner, "fund", [E("1000"), 10n * DAY]);
    await warp(5n * DAY);
    await stake(bob, "300");
    await warp(6n * DAY);
    const a = await read(S, staking.abi, "earned", [alice.account.address]);
    const b = await read(S, staking.abi, "earned", [bob.account.address]);
    near(a, E("625"), E("0.05")); // 500 alone + a quarter of 500
    near(b, E("375"), E("0.05"));
    expect(a + b).toBeLessThanOrEqual(E("1000"));
  });

  it("stays solvent: everyone can exit and claim, nothing is left owed", async () => {
    await call(owner, "fund", [E("5000"), 3n * DAY]);
    await stake(alice, "10"); await warp(DAY); await stake(bob, "777"); await warp(DAY / 2n);
    await call(alice, "withdraw", [E("4")]); await warp(DAY); await stake(mallory, "1"); await warp(2n * DAY);
    for (const w of [alice, bob, mallory]) await call(w, "exit");
    expect(await read(S, staking.abi, "totalStaked")).toBe(0n);
    expect(await bal(stk, S)).toBe(0n);
    const left = await bal(rwd, S);
    const sw = await read(S, staking.abi, "sweepable"); // only the undistributed remainder is left, plus rounding dust
    expect(left).toBeGreaterThanOrEqual(sw); expect(left - sw).toBeLessThan(1_000_000n);
    if (sw > 0n) await call(owner, "sweep", [owner.account.address]);
    expect(await bal(rwd, S)).toBeLessThan(1_000_000n);
  });

  it("rewards that tick while nobody stakes go back to the owner, not to the first staker", async () => {
    await call(owner, "fund", [E("1000"), 10n * DAY]);
    await warp(5n * DAY);
    await stake(alice, "1");
    await warp(6n * DAY);
    near(await read(S, staking.abi, "earned", [alice.account.address]), E("500"), E("0.05"));
    near(await read(S, staking.abi, "sweepable"), E("500"), E("0.05"));
    await call(alice, "exit");
    await call(owner, "sweep", [owner.account.address]);
    expect(await bal(rwd, S)).toBeLessThanOrEqual(10n);
  });

  it("sweep can never take scheduled or earned rewards", async () => {
    await call(owner, "fund", [E("1000"), 10n * DAY]);
    await stake(alice, "50");
    await warp(3n * DAY);
    const sw = await read(S, staking.abi, "sweepable");
    expect(sw).toBeLessThan(E("0.01"));
    if (sw > 0n) await call(owner, "sweep", [owner.account.address]);
    await warp(8n * DAY);
    const before = await bal(rwd, alice.account.address);
    await call(alice, "exit");
    near((await bal(rwd, alice.account.address)) - before, E("1000"), E("0.05"));
  });

  it("topping up mid period rolls the remainder into the new rate", async () => {
    await stake(alice, "100");
    await call(owner, "fund", [E("1000"), 10n * DAY]);
    await warp(5n * DAY);
    await call(owner, "fund", [E("500"), 10n * DAY]);
    await warp(11n * DAY);
    near(await read(S, staking.abi, "earned", [alice.account.address]), E("1500"), E("0.05"));
    await call(alice, "exit");
  });

  it("owner cannot touch stakes", async () => {
    await stake(alice, "100");
    await fails(call(owner, "recover", [stk, owner.account.address, E("100")]), "ProtectedToken");
    await fails(call(owner, "recover", [rwd, owner.account.address, 1n]), "ProtectedToken");
    await fails(call(owner, "sweep", [owner.account.address]), "ZeroAmount");
    await call(alice, "withdraw", [E("100")]);
    expect(await bal(stk, alice.account.address)).toBe(E("1000000"));
  });

  it("recovers unrelated tokens sent by mistake", async () => {
    const other = await deploy(mock, ["Other", "OTH", 0n]);
    await send(owner, other, mock.abi, "mint", [S, E("5")]);
    await call(owner, "recover", [other, bob.account.address, E("5")]);
    expect(await bal(other, bob.account.address)).toBe(E("5"));
  });

  it("access control and input checks", async () => {
    await fails(call(mallory, "fund", [E("1"), DAY]), "NotOwner");
    await fails(call(mallory, "sweep", [mallory.account.address]), "NotOwner");
    await fails(call(mallory, "recover", [rwd, mallory.account.address, 1n]), "NotOwner");
    await fails(call(mallory, "transferOwnership", [mallory.account.address]), "NotOwner");
    await fails(call(owner, "fund", [E("1"), 60n]), "BadDuration");
    await fails(call(owner, "fund", [E("1"), 6n * 365n * DAY]), "BadDuration");
    await fails(call(owner, "fund", [100n, DAY]), "RateTooLow");
    await fails(call(alice, "stake", [0n]), "ZeroAmount");
    await fails(call(alice, "withdraw", [1n]), "InsufficientBalance");
    await fails(deploy(staking, ["0x0000000000000000000000000000000000000000", rwd, owner.account.address]), "0xd92e233d"); // ZeroAddress()
  });

  it("two step ownership transfer", async () => {
    await call(owner, "transferOwnership", [bob.account.address]);
    await fails(call(mallory, "acceptOwnership"), "NotOwner");
    await call(bob, "acceptOwnership");
    expect((await read(S, staking.abi, "owner")).toLowerCase()).toBe(bob.account.address.toLowerCase());
    await fails(call(owner, "fund", [E("1"), DAY]), "NotOwner");
  });

  it("withdraw more than staked is impossible even with many stakers", async () => {
    await stake(alice, "100"); await stake(bob, "100");
    await fails(call(mallory, "withdraw", [E("1")]), "InsufficientBalance");
    await fails(call(alice, "withdraw", [E("101")]), "InsufficientBalance");
  });
});

describe("PromisStaking edge tokens", () => {
  it("same token for staking and rewards: rewards never eat into stakes", async () => {
    await setup(0n, true);
    await stake(alice, "1000"); await stake(bob, "1000");
    await call(owner, "fund", [E("500"), DAY]);
    await warp(2n * DAY);
    const a0 = await bal(stk, alice.account.address);
    await call(alice, "exit");
    near((await bal(stk, alice.account.address)) - a0, E("1250"), E("0.01"));
    expect(await bal(stk, S)).toBeGreaterThanOrEqual(E("1000") + (await read(S, staking.abi, "earned", [bob.account.address])));
    await call(bob, "exit");
    expect(await read(S, staking.abi, "totalStaked")).toBe(0n);
    const dust = (await bal(stk, S)) - (await read(S, staking.abi, "sweepable"));
    expect(dust).toBeGreaterThanOrEqual(0n); expect(dust).toBeLessThan(1_000_000n); // rounding dust only, in wei
  });

  it("fee on transfer token: credits what arrived, stays solvent", async () => {
    await setup(500n, false); // 5% burned on every transfer
    await stake(alice, "100");
    expect(await read(S, staking.abi, "balanceOf", [alice.account.address])).toBe(E("95"));
    expect(await bal(stk, S)).toBe(E("95"));
    await stake(bob, "200");
    await call(alice, "withdraw", [E("95")]);
    await call(bob, "withdraw", [E("190")]);
    expect(await bal(stk, S)).toBe(0n);
  });

  it("blocks reentrancy from a hostile reward token", async () => {
    stk = await deploy(mock, ["Stake", "STK", 0n]);
    rwd = await deploy(evil, []);
    S = await deploy(staking, [stk, rwd, owner.account.address]);
    await send(owner, stk, mock.abi, "mint", [alice.account.address, E("10")]);
    await send(alice, stk, mock.abi, "approve", [S, E("10")]);
    await send(owner, rwd, mock.abi, "mint", [owner.account.address, E("1000")]);
    await send(owner, rwd, mock.abi, "approve", [S, E("1000")]);
    await call(owner, "fund", [E("1000"), DAY]);
    await stake(alice, "10");
    await warp(DAY / 2n);
    await send(owner, rwd, evil.abi, "arm", [S]);
    await fails(call(alice, "claim"), "TransferFailed"); // inner call hits the guard, the transfer fails, everything reverts
    await send(owner, rwd, evil.abi, "arm", ["0x0000000000000000000000000000000000000001"]);
    await call(alice, "claim");
  });

  it("randomized run: paid + owed never exceeds funded, balance always covers stakes", async () => {
    await setup();
    let seed = 1337; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    const users = [alice, bob, mallory];
    for (let i = 0; i < 60; i++) {
      const u = users[rnd(3)]; const op = rnd(6);
      try {
        if (op === 0) await call(owner, "fund", [E(String(1 + rnd(900))), BigInt(3600 + rnd(5 * 86400))]);
        else if (op <= 2) await stake(u, String(1 + rnd(5000)));
        else if (op === 3) { const b = await read(S, staking.abi, "balanceOf", [u.account.address]); if (b > 0n) await call(u, "withdraw", [(b * BigInt(1 + rnd(100))) / 100n || 1n]); }
        else if (op === 4) await call(u, "claim");
        else { const s = await read(S, staking.abi, "sweepable"); if (s > 0n && rnd(2)) await call(owner, "sweep", [owner.account.address]); }
      } catch (e) { throw new Error(`op ${op} at step ${i}: ${(e as Error).message.slice(0, 200)}`); }
      await warp(BigInt(rnd(40000)));
      const [funded, paid, swept, total] = await Promise.all(["totalFunded", "totalPaid", "totalSwept", "totalStaked"].map((f) => read(S, staking.abi, f)));
      let owed = 0n; for (const w of users) owed += await read(S, staking.abi, "earned", [w.account.address]);
      expect(paid + owed + swept, `step ${i}`).toBeLessThanOrEqual(funded);
      expect(await bal(stk, S)).toBe(total);
      expect(await bal(rwd, S)).toBe(funded - paid - swept);
    }
    for (const w of users) if ((await read(S, staking.abi, "balanceOf", [w.account.address])) > 0n) await call(w, "exit"); else await call(w, "claim");
    await warp(6n * DAY);
    expect(await bal(stk, S)).toBe(0n);
  }, 120000);
});

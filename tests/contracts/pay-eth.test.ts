// Runs against a local chain: npm run test:contracts
import { describe, expect, it } from "vitest";
import { createPublicClient, createWalletClient, http, keccak256, parseEther, parseEventLogs, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";
import { steadyPrice, weiPerCredit } from "../../src/lib/payments";

const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex; deployedBytecode: Hex };
const pay = load("src/contracts/PromisPayEth.json"), erc = load("src/contracts/PromisPay.json"), noEth = load("contracts/test/artifacts/NoEth.json");
const transport = http("http://127.0.0.1:8545"), pub = createPublicClient({ chain: hardhat, transport });
// Public hardhat dev keys. They hold nothing outside a local test chain.
const [owner, alice, mallory] = (["0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"] as Hex[]).map((k) => createWalletClient({ account: privateKeyToAccount(k), chain: hardhat, transport }));
const RESERVE = "0x00000000000000000000000000000000000Fee01" as Address, E = parseEther, REF = keccak256(toHex("promis:u_account1"));
const deploy = async (a: { abi: any[]; bytecode: Hex }, args: unknown[]) => (await pub.waitForTransactionReceipt({ hash: await owner.deployContract({ abi: a.abi, bytecode: a.bytecode, args }) })).contractAddress as Address;
const fails = async (p: Promise<unknown>, name: string) => { await expect(p).rejects.toThrow(name); };

describe("PromisPayEth", () => {
  it("deployed bytecode matches the artifact exactly", async () => {
    const P = await deploy(pay, [RESERVE, owner.account.address]);
    expect(await pub.getCode({ address: P })).toBe(pay.deployedBytecode);
  });
  it("forwards everything to the reserve in the same transaction and says so in the same event as PromisPay", async () => {
    const P = await deploy(pay, [RESERVE, owner.account.address]), before = await pub.getBalance({ address: RESERVE });
    const r = await pub.waitForTransactionReceipt({ hash: await alice.writeContract({ address: P, abi: pay.abi, functionName: "pay", args: [REF], value: E("0.25") }) });
    expect((await pub.getBalance({ address: RESERVE })) - before).toBe(E("0.25")); expect(await pub.getBalance({ address: P })).toBe(0n);
    const [ev] = parseEventLogs({ abi: erc.abi, eventName: "Paid", logs: r.logs }) as any[]; // read with PromisPay's abi: the server uses one reader for both
    expect(ev.args.payer.toLowerCase()).toBe(alice.account.address.toLowerCase()); expect(ev.args.ref).toBe(REF);
    expect(ev.args.received).toBe(E("0.25")); expect(ev.args.burned).toBe(0n); expect(ev.args.toReserve).toBe(E("0.25"));
  });
  it("refuses an empty payment and a plain transfer", async () => {
    const P = await deploy(pay, [RESERVE, owner.account.address]);
    await fails(alice.writeContract({ address: P, abi: pay.abi, functionName: "pay", args: [REF], value: 0n }), "ZeroAmount");
    await expect(alice.sendTransaction({ to: P, value: E("0.1") })).rejects.toThrow();
    expect(await pub.getBalance({ address: P })).toBe(0n);
  });
  it("reverts the whole payment when the reserve cannot take ETH", async () => {
    const dead = await deploy(noEth, []), P = await deploy(pay, [dead, owner.account.address]);
    await fails(alice.writeContract({ address: P, abi: pay.abi, functionName: "pay", args: [REF], value: E("0.1") }), "TransferFailed");
  });
  it("only the owner can move the reserve, in two step ownership", async () => {
    const P = await deploy(pay, [RESERVE, owner.account.address]);
    await fails(mallory.writeContract({ address: P, abi: pay.abi, functionName: "setReserve", args: [mallory.account.address] }), "NotOwner");
    await fails(mallory.writeContract({ address: P, abi: pay.abi, functionName: "acceptOwnership" }), "NotOwner");
    await pub.waitForTransactionReceipt({ hash: await owner.writeContract({ address: P, abi: pay.abi, functionName: "transferOwnership", args: [alice.account.address] }) });
    await pub.waitForTransactionReceipt({ hash: await alice.writeContract({ address: P, abi: pay.abi, functionName: "acceptOwnership" }) });
    expect(((await pub.readContract({ address: P, abi: pay.abi, functionName: "owner" })) as string).toLowerCase()).toBe(alice.account.address.toLowerCase());
  });
});

describe("the price ETH payments are counted at", () => {
  it("one credit in wei is exact", () => {
    expect(weiPerCredit(1, 4000)).toBe(250_000_000_000_000n); expect(weiPerCredit(0.2, 2500)).toBe(80_000_000_000_000n);
    expect(weiPerCredit(1, 0)).toBeNull(); expect(weiPerCredit(0, 4000)).toBeNull();
  });
  it("a pool pushed far off for a moment moves the price at most 5%", () => {
    const t = 1_800_000_000_000;
    expect(steadyPrice(4000, null, t)).toBe(4000);
    expect(steadyPrice(40000, { usd: 4000, at: t - 60_000 }, t)).toBeCloseTo(4200); // pumped tenfold: credits would have cost a tenth
    expect(steadyPrice(400, { usd: 4000, at: t - 60_000 }, t)).toBeCloseTo(3800);
    expect(steadyPrice(4100, { usd: 4000, at: t - 60_000 }, t)).toBe(4100);
    expect(steadyPrice(9000, { usd: 4000, at: t - 7 * 3600_000 }, t)).toBe(9000); // nothing recent to hold on to
    expect(steadyPrice(0, { usd: 4000, at: t }, t)).toBe(0);
  });
});

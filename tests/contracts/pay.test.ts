// Runs against a local chain: npm run test:contracts
import { describe, expect, it } from "vitest";
import { createPublicClient, createWalletClient, http, keccak256, parseEther, parseEventLogs, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";

const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex; deployedBytecode: Hex };
const pay = load("src/contracts/PromisPay.json"), mock = load("contracts/test/artifacts/MockToken.json"), evil = load("contracts/test/artifacts/ReentrantPayToken.json");
const transport = http("http://127.0.0.1:8545");
const pub = createPublicClient({ chain: hardhat, transport });
// Public hardhat dev keys. They hold nothing outside a local test chain.
const [owner, alice, reserve, mallory] = (["0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a", "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"] as Hex[]).map((k) => createWalletClient({ account: privateKeyToAccount(k), chain: hardhat, transport }));
const DEAD = "0x000000000000000000000000000000000000dEaD" as Address, E = parseEther, REF = keccak256(toHex("u_account1"));
const deploy = async (a: { abi: any[]; bytecode: Hex }, args: unknown[]) => (await pub.waitForTransactionReceipt({ hash: await owner.deployContract({ abi: a.abi, bytecode: a.bytecode, args }) })).contractAddress as Address;
const send = async (from: typeof owner, address: Address, abi: any[], functionName: string, args: unknown[] = []) => { const r = await pub.waitForTransactionReceipt({ hash: await from.writeContract({ address, abi, functionName, args }) }); if (r.status !== "success") throw new Error("reverted"); return r; };
const bal = (t: Address, a: Address) => pub.readContract({ address: t, abi: mock.abi, functionName: "balanceOf", args: [a] }) as Promise<bigint>;
const fails = async (p: Promise<unknown>, name: string) => { await expect(p).rejects.toThrow(name); };
async function setup(burnBps: bigint, fee = 0n) {
  const token = await deploy(mock, ["Promis", "PROMIS", fee]);
  const P = await deploy(pay, [token, reserve.account.address, burnBps, owner.account.address]);
  await send(owner, token, mock.abi, "mint", [alice.account.address, E("1000")]);
  await send(alice, token, mock.abi, "approve", [P, 2n ** 256n - 1n]);
  return { token, P };
}

describe("PromisPay", () => {
  it("deployed bytecode matches the artifact exactly", async () => {
    const { P } = await setup(5000n);
    expect(await pub.getCode({ address: P })).toBe(pay.deployedBytecode);
  });

  it("burns half and sends half to the reserve in the same transaction, keeping nothing", async () => {
    const { token, P } = await setup(5000n);
    const r = await send(alice, P, pay.abi, "pay", [E("100"), REF]);
    expect(await bal(token, DEAD)).toBe(E("50")); expect(await bal(token, reserve.account.address)).toBe(E("50")); expect(await bal(token, P)).toBe(0n);
    const [ev] = parseEventLogs({ abi: pay.abi, eventName: "Paid", logs: r.logs }) as any[];
    expect(ev.args.payer.toLowerCase()).toBe(alice.account.address.toLowerCase()); expect(ev.args.ref).toBe(REF);
    expect(ev.args.received).toBe(E("100")); expect(ev.args.burned).toBe(E("50")); expect(ev.args.toReserve).toBe(E("50"));
    expect(await pub.readContract({ address: P, abi: pay.abi, functionName: "totalBurned" })).toBe(E("50"));
  });

  it("odd amounts: the burn rounds down, every unit is accounted for", async () => {
    const { token, P } = await setup(5000n);
    await send(alice, P, pay.abi, "pay", [7n, REF]);
    expect(await bal(token, DEAD)).toBe(3n); expect(await bal(token, reserve.account.address)).toBe(4n); expect(await bal(token, P)).toBe(0n);
  });

  it("with a zero burn share everything goes to the reserve (stablecoin payments)", async () => {
    const { token, P } = await setup(0n);
    await send(alice, P, pay.abi, "pay", [E("25"), REF]);
    expect(await bal(token, DEAD)).toBe(0n); expect(await bal(token, reserve.account.address)).toBe(E("25"));
  });

  it("fee on transfer token: reports and splits what actually arrived", async () => {
    const { token, P } = await setup(5000n, 1000n); // 10% fee on every transfer
    const r = await send(alice, P, pay.abi, "pay", [E("100"), REF]);
    const [ev] = parseEventLogs({ abi: pay.abi, eventName: "Paid", logs: r.logs }) as any[];
    expect(ev.args.received).toBe(E("90")); expect(ev.args.burned).toBe(E("45")); expect(await bal(token, P)).toBe(0n);
  });

  it("rejects bad input", async () => {
    const { token, P } = await setup(5000n);
    await fails(send(alice, P, pay.abi, "pay", [0n, REF]), "ZeroAmount");
    await fails(send(mallory, P, pay.abi, "pay", [E("1"), REF]), "TransferFailed"); // no balance, no approval
    await fails(deploy(pay, [token, reserve.account.address, 10001n, owner.account.address]), "0x");
    await fails(deploy(pay, ["0x0000000000000000000000000000000000000000", reserve.account.address, 5000n, owner.account.address]), "0x");
  });

  it("only the owner can move the reserve, and the burn share has no setter at all", async () => {
    const { token, P } = await setup(5000n);
    await fails(send(mallory, P, pay.abi, "setReserve", [mallory.account.address]), "NotOwner");
    await fails(send(mallory, P, pay.abi, "flush"), "NotOwner");
    await fails(send(mallory, P, pay.abi, "transferOwnership", [mallory.account.address]), "NotOwner");
    await fails(send(owner, P, pay.abi, "setReserve", ["0x0000000000000000000000000000000000000000"]), "ZeroAddress");
    expect(pay.abi.filter((x) => x.type === "function" && x.stateMutability !== "view" && x.stateMutability !== "pure").map((x) => x.name).sort()).toEqual(["acceptOwnership", "flush", "pay", "setReserve", "transferOwnership"]);
    await send(owner, P, pay.abi, "setReserve", [mallory.account.address]);
    await send(alice, P, pay.abi, "pay", [E("10"), REF]);
    expect(await bal(token, mallory.account.address)).toBe(E("5")); expect(await bal(token, DEAD)).toBe(E("5"));
  });

  it("tokens sent directly by mistake can be flushed to the reserve, never elsewhere", async () => {
    const { token, P } = await setup(5000n);
    await send(alice, token, mock.abi, "transfer", [P, E("3")]);
    await send(owner, P, pay.abi, "flush");
    expect(await bal(token, reserve.account.address)).toBe(E("3")); expect(await bal(token, P)).toBe(0n);
    await fails(send(owner, P, pay.abi, "flush"), "ZeroAmount");
  });

  it("two step ownership", async () => {
    const { P } = await setup(5000n);
    await send(owner, P, pay.abi, "transferOwnership", [alice.account.address]);
    await fails(send(mallory, P, pay.abi, "acceptOwnership"), "NotOwner");
    await send(alice, P, pay.abi, "acceptOwnership");
    await fails(send(owner, P, pay.abi, "setReserve", [owner.account.address]), "NotOwner");
  });

  it("blocks reentrancy from a hostile token", async () => {
    const token = await deploy(evil, []);
    const P = await deploy(pay, [token, reserve.account.address, 5000n, owner.account.address]);
    await send(owner, token, mock.abi, "mint", [alice.account.address, E("10")]);
    await send(alice, token, mock.abi, "approve", [P, E("10")]);
    await send(owner, token, evil.abi, "arm", [P]);
    await fails(send(alice, P, pay.abi, "pay", [E("1"), REF]), "TransferFailed");
  });
});

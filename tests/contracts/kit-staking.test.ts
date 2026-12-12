// The kit that ships in generated sites, driven against a real PromisStaking deployment on the local chain.
import { describe, expect, it } from "vitest";
import { createPublicClient, createTestClient, createWalletClient, http, parseEther, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";
import { KIT_RUNTIME, kitConfig } from "../../src/lib/kit";

const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex };
const staking = load("src/contracts/PromisStaking.json"), mock = load("contracts/test/artifacts/MockToken.json");
const RPC = "http://127.0.0.1:8545", transport = http(RPC);
const pub = createPublicClient({ chain: hardhat, transport }), test = createTestClient({ chain: hardhat, transport, mode: "hardhat" });
const owner = createWalletClient({ account: privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"), chain: hardhat, transport });
const USER = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8" as Address; // hardhat dev account 1, unlocked on the local node
const deploy = async (a: { abi: any[]; bytecode: Hex }, args: unknown[]) => (await pub.waitForTransactionReceipt({ hash: await owner.deployContract({ abi: a.abi, bytecode: a.bytecode, args }) })).contractAddress as Address;
const send = async (address: Address, abi: any[], functionName: string, args: unknown[]) => pub.waitForTransactionReceipt({ hash: await owner.writeContract({ address, abi, functionName, args }) });

describe("kit staking against a real contract", () => {
  it("reads state, approves the exact amount, stakes, earns, claims and exits", async () => {
    const token = await deploy(mock, ["Ribbit", "RBT", 0n]);
    const S = await deploy(staking, [token, token, owner.account.address]);
    await send(token, mock.abi, "mint", [USER, parseEther("1000")]);
    await send(token, mock.abi, "mint", [owner.account.address, parseEther("3650")]);
    await send(token, mock.abi, "approve", [S, parseEther("3650")]);
    await send(S, staking.abi, "fund", [parseEther("3650"), 365n * 86400n]);

    const ref = { address: token, symbol: "RBT", decimals: 18 };
    const cfg = JSON.parse(kitConfig(null, { address: S, owner: owner.account.address, txHash: "0x", deployedAt: "", stakingToken: ref, rewardsToken: ref }).split("window.PROMIS = ")[1].replace(/;\s*$/, ""));
    expect(cfg.staking.address).toBe(S);
    cfg.rpc = RPC; cfg.chainId = 31337;
    const sent: any[] = [];
    const provider = { request: async ({ method, params }: { method: string; params?: any[] }) => {
      if (method === "eth_requestAccounts") return [USER];
      if (method === "wallet_switchEthereumChain") return null;
      if (method === "eth_sendTransaction") sent.push(params![0]);
      const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? [] }) }).then((x) => x.json());
      if (r.error) throw new Error(r.error.message); return r.result;
    } };
    const win: any = { PROMIS: cfg, ethereum: provider, addEventListener() {}, dispatchEvent() {} };
    const doc = { readyState: "complete", addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
    new Function("window", "document", "fetch", "Event", "setTimeout", KIT_RUNTIME)(win, doc, fetch, class {}, (f: () => void) => setTimeout(f, 50));
    const P = win.Promis;
    await P.connect();

    let i = await P.staking();
    expect(i.totalStaked).toBe(0n); expect(i.active).toBe(true); expect(i.perDayText).toBe("9.99 RBT") /* the per second rate rounds down */; expect(i.apr).toBe(null);
    await expect(P.stake("5000")).rejects.toThrow("Not enough RBT");
    const steps: string[] = [];
    await P.waitFor(await P.stake("100", (t: string) => steps.push(t)));
    expect(steps.length).toBe(2);
    expect(sent.length).toBe(2);
    expect(sent[0].to).toBe(token); expect(BigInt("0x" + sent[0].data.slice(-64))).toBe(parseEther("100")); // approval for exactly 100, not unlimited
    i = await P.staking();
    expect(i.staked).toBe(parseEther("100")); expect(i.stakedText).toBe("100 RBT"); expect(i.allowance).toBe(0n);
    expect(i.apr).toBeCloseTo(3650, 0); // 3650 a year on 100 staked, same token

    await test.increaseTime({ seconds: 86400 }); await test.mine({ blocks: 1 });
    i = await P.staking();
    expect(Number(i.earned) / 1e18).toBeCloseTo(10, 1);
    await P.waitFor(await P.claim());
    const bal = await pub.readContract({ address: token, abi: mock.abi, functionName: "balanceOf", args: [USER] }) as bigint;
    expect(Number(bal) / 1e18).toBeCloseTo(910, 1);
    await P.waitFor(await P.unstake("40"));
    await expect(P.unstake("61")).rejects.toThrow(); // dry run reverts, so the wallet is never asked
    const before = sent.length;
    await P.waitFor(await P.exitStaking());
    expect(sent.length).toBe(before + 1);
    i = await P.staking();
    expect(i.staked).toBe(0n); expect(i.totalStaked).toBe(0n);
  });
});

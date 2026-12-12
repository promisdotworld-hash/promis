// The kit that ships in generated sites, driven against real NFT, airdrop and vesting deployments on the local chain.
import { describe, expect, it } from "vitest";
import { createPublicClient, createTestClient, createWalletClient, http, parseEther, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";
import { KIT_RUNTIME, kitConfig } from "../../src/lib/kit";
import { buildTree } from "../../src/lib/merkle";
import { templateOf } from "../../src/lib/contracts";

const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex };
const [nft, airdrop, vesting] = ["PromisNFT", "PromisAirdrop", "PromisVesting"].map((n) => load(`src/contracts/${n}.json`)), mock = load("contracts/test/artifacts/MockToken.json");
const RPC = "http://127.0.0.1:8545", transport = http(RPC);
const pub = createPublicClient({ chain: hardhat, transport }), test = createTestClient({ chain: hardhat, transport, mode: "hardhat" });
const owner = createWalletClient({ account: privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"), chain: hardhat, transport });
const USER = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8" as Address, OTHER = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc" as Address; // hardhat dev accounts, unlocked on the local node
const deploy = async (a: { abi: any[]; bytecode: Hex }, args: unknown[]) => (await pub.waitForTransactionReceipt({ hash: await owner.deployContract({ abi: a.abi, bytecode: a.bytecode, args }) })).contractAddress as Address;
const send = async (address: Address, abi: any[], functionName: string, args: unknown[] = []) => pub.waitForTransactionReceipt({ hash: await owner.writeContract({ address, abi, functionName, args }) });
const read = (address: Address, abi: any[], functionName: string, args: unknown[] = []) => pub.readContract({ address, abi, functionName, args }) as Promise<any>;

/** Boots the kit the way a published page would, with a wallet that signs as USER and a backend that serves airdrop proofs. */
function boot(linked: Parameters<typeof kitConfig>[1], backend: (path: string) => unknown = () => ({})) {
  const cfg = JSON.parse(kitConfig(null, linked).split("window.PROMIS = ")[1].replace(/;\s*$/, ""));
  cfg.rpc = RPC; cfg.chainId = 31337;
  const sent: any[] = [];
  const provider = { request: async ({ method, params }: { method: string; params?: any[] }) => {
    if (method === "eth_requestAccounts") return [USER];
    if (method === "wallet_switchEthereumChain") return null;
    if (method === "eth_sendTransaction") sent.push(params![0]);
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? [] }) }).then((x) => x.json());
    if (r.error) throw new Error(r.error.message); return r.result;
  } };
  const net = (url: string, init?: any) => (String(url).startsWith("/api/") ? Promise.resolve(Response.json(backend(String(url).slice(5)))) : fetch(url, init));
  const win: any = { PROMIS: cfg, ethereum: provider, location: { protocol: "https:", origin: "https://frog.promis.test" }, addEventListener() {}, dispatchEvent() {} };
  const doc = { readyState: "complete", addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
  new Function("window", "document", "fetch", "Event", "setTimeout", KIT_RUNTIME)(win, doc, net, class {}, (f: () => void) => setTimeout(f, 50));
  return { P: win.Promis, sent, cfg };
}
const base = { owner: owner.account.address, txHash: "0x", deployedAt: "" };

describe("kit against real template contracts", () => {
  it("recognises each template from its deployed code, and nothing else", async () => {
    const token = await deploy(mock, ["T", "T", 0n]);
    const n = await deploy(nft, ["Frogs", "FROG", "", 5n, 0n, 2n, 0n, owner.account.address]);
    const v = await deploy(vesting, [token, USER, 0n, 0n, 86400n]);
    const a = await deploy(airdrop, [token, `0x${"11".repeat(32)}`, (await pub.getBlock()).timestamp + 5n * 86400n, owner.account.address]);
    expect(templateOf(await pub.getCode({ address: n }))).toBe("nft"); expect(templateOf(await pub.getCode({ address: v }))).toBe("vesting"); expect(templateOf(await pub.getCode({ address: a }))).toBe("airdrop");
    expect(templateOf(await pub.getCode({ address: token }))).toBeNull(); expect(templateOf(null)).toBeNull(); expect(templateOf("0x")).toBeNull();
  });

  it("NFT: reads the sale, pays the exact price, respects the limit per wallet", async () => {
    const price = parseEther("0.01");
    const C = await deploy(nft, ["Frogs", "FROG", "https://frog.promis.test/api/nft/", 5n, price, 3n, 1n, owner.account.address]);
    const { P, sent } = boot({ nft: { ...base, address: C, name: "Frogs", symbol: "FROG", maxSupply: 5, maxPerWallet: 3, reserved: 1 } });
    let i = await P.nft(); // before a wallet is connected
    expect(i).toMatchObject({ minted: 0, maxSupply: 5, remaining: 4, priceText: "0.01 ETH", open: false, state: "Not open yet", owned: 0 });
    await P.connect();
    await expect(P.mint(1)).rejects.toThrow("not open");
    await send(C, nft.abi, "setSaleOpen", [true]);
    await expect(P.mint(0)).rejects.toThrow("how many"); await expect(P.mint(4)).rejects.toThrow("You can mint 3 more");
    await P.waitFor(await P.mint(2));
    expect(sent).toHaveLength(1); expect(BigInt(sent[0].value)).toBe(price * 2n); expect(sent[0].to).toBe(C);
    expect(await read(C, nft.abi, "ownerOf", [2n])).toMatch(new RegExp(USER, "i")); expect(await pub.getBalance({ address: C })).toBe(price * 2n);
    i = await P.nft();
    expect(i).toMatchObject({ minted: 2, remaining: 2, owned: 2, mintedByMe: 2, canMint: 1, state: "Minting now" });
    await expect(P.mint(2)).rejects.toThrow("You can mint 1 more");
    await P.waitFor(await P.mint(1)); await expect(P.mint(1)).rejects.toThrow("reached its limit");
    expect(sent).toHaveLength(2); // a mint that would fail never reaches the wallet
    expect((await P.nft()).remaining).toBe(1);
  });

  it("airdrop: finds the wallet's amount and proof, claims once, and tells a stranger no", async () => {
    const list = [{ account: USER, amount: parseEther("120.5") }, { account: OTHER, amount: parseEther("30") }, { account: "0x00000000000000000000000000000000000000a1", amount: parseEther("5") }];
    const tree = buildTree(list), token = await deploy(mock, ["Drop", "DROP", 0n]);
    const deadline = Number((await pub.getBlock()).timestamp) + 10 * 86400;
    const D = await deploy(airdrop, [token, tree.root, BigInt(deadline), owner.account.address]);
    await send(token, mock.abi, "mint", [D, tree.total]);
    const backend = (path: string) => { const who = new URL(`https://x/${path}`).searchParams.get("address")!, hit = tree.proofOf(who); return hit ? { live: true, eligible: true, amount: hit.amount.toString(), proof: hit.proof } : { live: true, eligible: false }; };
    const { P, sent } = boot({ airdrop: { ...base, address: D, token: { address: token, symbol: "DROP", decimals: 18 }, root: tree.root, deadline, total: tree.total.toString(), recipients: 3 } }, backend);
    expect(await P.airdrop()).toMatchObject({ state: "disconnected", totalText: "155.5", token: "DROP", recipients: 3, claims: 0 });
    expect(await P.airdrop("0x000000000000000000000000000000000000beef")).toMatchObject({ state: "not-listed", eligible: false });
    expect(await P.airdrop(OTHER)).toMatchObject({ state: "eligible", amountText: "30" });
    await P.connect();
    expect(await P.airdrop()).toMatchObject({ state: "eligible", amountText: "120.5", claimed: false });
    await P.waitFor(await P.claimAirdrop());
    expect(await read(token, mock.abi, "balanceOf", [USER])).toBe(parseEther("120.5")); expect(sent).toHaveLength(1); expect(sent[0].value).toBeUndefined();
    expect(await P.airdrop()).toMatchObject({ state: "claimed", claimed: true, claims: 1, claimedTotalText: "120.5" });
    await expect(P.claimAirdrop()).rejects.toThrow("Already claimed"); expect(sent).toHaveLength(1);
    await test.increaseTime({ seconds: 11 * 86400 }); await test.mine({ blocks: 1 });
  });

  it("a Studio contract: the generic reader and caller work against the real thing, with an exact approval", async () => {
    const { compile, ready, siteSurface } = await import("../../src/lib/studio"); await ready();
    const source = readFileSync("tests/studio.test.ts", "utf8").split("const JAR = `")[1].split("`;")[0].replace(/\$\{COMPILER\}/g, "0.8.28");
    const c = compile(source, "SavingsJar"); if (!c.ok) throw new Error(c.errors.join("\n"));
    const token = await deploy(mock, ["Save", "SAVE", 0n]), J = await deploy({ abi: c.out.abi as any[], bytecode: c.out.bytecode }, [token, 3600n, owner.account.address]);
    expect(await pub.getCode({ address: J })).toBe(c.out.deployedBytecode); // what the Studio compiled is what is onchain
    await send(token, mock.abi, "mint", [USER, parseEther("500")]);
    const surface = siteSurface(c.out.abi, [{ fn: "totalDeposits", label: "Total", format: "units:18" }, { fn: "balanceOf", label: "Yours", format: "units:18", args: ["$account"] }, { fn: "lockTime", label: "Lock", format: "duration" }, { fn: "owner", label: "Owner", format: "address" }], [{ fn: "deposit", label: "Deposit", help: "", approve: { tokenFn: "asset", amountArg: "amount" } }, { fn: "withdraw", label: "Withdraw", help: "" }]);
    const { P, sent, cfg } = boot({ custom: [{ id: "sc_0000000000000000", name: "SavingsJar", summary: "", address: J, owner: owner.account.address, txHash: "0x", deployedAt: "", ...surface }] });
    expect(cfg.custom[0].fns.map((f: any) => f.name).sort()).toEqual(["asset", "balanceOf", "deposit", "lockTime", "owner", "totalDeposits", "withdraw"]); expect(JSON.stringify(cfg.custom[0])).not.toContain("txHash");
    const jar = P.contract("SavingsJar");
    expect(jar.live).toBe(true); expect(P.contract("Nope").live).toBe(false); await expect(P.contract("Nope").read("x", [])).rejects.toThrow("not live");
    expect(await jar.read("totalDeposits", [])).toBe(0n); expect(await jar.read("lockTime", [])).toBe(3600n); expect((await jar.read("owner", [])).toLowerCase()).toBe(owner.account.address.toLowerCase());
    await expect(jar.read("balanceOf", ["$account"])).rejects.toThrow("Connect a wallet"); await expect(jar.read("ghost", [])).rejects.toThrow("Unknown function");
    await P.connect();
    const steps: string[] = [];
    await P.waitFor(await jar.write("deposit", [parseEther("120").toString()], null, (t: string) => steps.push(t)));
    expect(steps).toHaveLength(2); expect(sent).toHaveLength(2); expect(sent[0].to).toBe(token); expect(BigInt("0x" + sent[0].data.slice(-64))).toBe(parseEther("120")); // approval for exactly the amount
    expect(await jar.read("balanceOf", ["$account"])).toBe(parseEther("120")); expect(await jar.read("totalDeposits", [])).toBe(parseEther("120"));
    await expect(jar.write("withdraw", [parseEther("120").toString()])).rejects.toThrow(); expect(sent).toHaveLength(2); // still locked: the dry run stops it before the wallet
    await expect(jar.write("deposit", ["abc"])).rejects.toThrow("whole number"); await expect(jar.write("totalDeposits", [])).rejects.toThrow("Unknown action"); await expect(jar.write("deposit", ["5"], "0.1")).rejects.toThrow("does not take ETH");
    await test.increaseTime({ seconds: 3700 }); await test.mine({ blocks: 1 });
    await P.waitFor(await jar.write("withdraw", [parseEther("20").toString()]));
    expect(await jar.read("balanceOf", ["$account"])).toBe(parseEther("100")); expect(await read(token, mock.abi, "balanceOf", [USER])).toBe(parseEther("400"));
    await P.waitFor(await jar.write("deposit", [parseEther("5").toString()])); expect(sent).toHaveLength(5); // a new approval each time: nothing was left over
  });

  it("vesting: shows what is locked, released and when it unlocks, read from chain", async () => {
    const token = await deploy(mock, ["Team", "TEAM", 0n]);
    const start = Number((await pub.getBlock()).timestamp);
    const V = await deploy(vesting, [token, USER, BigInt(start), 0n, 100n * 86400n]), L = await deploy(vesting, [token, OTHER, BigInt(start), 30n * 86400n, 0n]);
    await send(token, mock.abi, "mint", [V, parseEther("1000")]); await send(token, mock.abi, "mint", [L, parseEther("500")]);
    const ref = { address: token, symbol: "TEAM", decimals: 18 }, lock = { txHash: "0x", deployedAt: "", token: ref, start };
    const { P } = boot({ vesting: [{ ...lock, address: V, label: "Team", beneficiary: USER, cliff: 0, duration: 100 * 86400 }, { ...lock, address: L, label: "Treasury", beneficiary: OTHER, cliff: 30 * 86400, duration: 0 }] });
    let rows = await P.vesting();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ label: "Team", kind: "Vesting", locked: "1,000", released: "0", total: "1,000", token: "TEAM", done: false });
    expect(rows[1]).toMatchObject({ label: "Treasury", kind: "Lock", locked: "500", claimable: "0", percent: "0%" });
    await test.increaseTime({ seconds: 50 * 86400 }); await test.mine({ blocks: 1 });
    await send(V, vesting.abi, "release"); await send(L, vesting.abi, "release");
    rows = await P.vesting();
    expect(Number(rows[0].released.replace(/[^\d.]/g, ""))).toBeCloseTo(500, 0); expect(rows[1]).toMatchObject({ locked: "0", released: "500" });
  });
});

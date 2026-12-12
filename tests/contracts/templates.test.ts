// NFT collection, airdrop and vesting templates on a local chain: npm run test:contracts
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPublicClient, createTestClient, createWalletClient, http, parseEther, getAddress, toFunctionSelector, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";
import { buildTree, leafOf, parseRecipients } from "@/lib/merkle";

const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex; deployedBytecode: Hex };
const [nft, airdrop, vesting] = ["PromisNFT", "PromisAirdrop", "PromisVesting"].map((n) => load(`src/contracts/${n}.json`));
const [mock, good, bad, noEth] = ["MockToken", "GoodReceiver", "BadReceiver", "NoEth"].map((n) => load(`contracts/test/artifacts/${n}.json`));
const transport = http("http://127.0.0.1:8545");
const pub = createPublicClient({ chain: hardhat, transport });
const test = createTestClient({ chain: hardhat, transport, mode: "hardhat" });
// Well known public hardhat dev keys. They hold nothing outside a local test chain.
const keys: Hex[] = ["0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a", "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"];
const [owner, alice, bob, mallory] = keys.map((k) => createWalletClient({ account: privateKeyToAccount(k), chain: hardhat, transport }));
const A = (w: typeof owner) => w.account.address;
const E = parseEther, DAY = 86400n;
async function deploy(art: { abi: any[]; bytecode: Hex }, args: unknown[] = [], from = owner): Promise<Address> {
  const hash = await from.deployContract({ abi: art.abi, bytecode: art.bytecode, args });
  return (await pub.waitForTransactionReceipt({ hash })).contractAddress as Address;
}
async function send(from: typeof owner, address: Address, abi: any[], functionName: string, args: unknown[] = [], value?: bigint) {
  const hash = await from.writeContract({ address, abi, functionName, args, value });
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error("reverted");
  return r;
}
const read = (address: Address, abi: any[], functionName: string, args: unknown[] = []) => pub.readContract({ address, abi, functionName, args }) as Promise<any>;
const now = async () => (await pub.getBlock()).timestamp;
const warp = async (s: bigint) => { await test.increaseTime({ seconds: Number(s) }); await test.mine({ blocks: 1 }); };
// A revert inside a constructor comes back as raw data, so a custom error is recognised by its name or by its selector.
const fails = async (p: Promise<unknown>, name: string) => {
  const e = await p.then(() => null, (x: Error) => x);
  if (!e) throw new Error(`expected a revert with ${name}, but it went through`);
  const text = String(e.message);
  if (!text.includes(name) && !text.includes(toFunctionSelector(`${name}()`))) throw new Error(`expected ${name}, got: ${text.slice(0, 200)}`);
};
let snapshot: Hex;
beforeAll(async () => { snapshot = await test.snapshot(); });
beforeEach(async () => { await test.revert({ id: snapshot }); snapshot = await test.snapshot(); });

describe("PromisNFT", () => {
  const PRICE = E("0.01");
  const make = (o: { max?: bigint; perWallet?: bigint; reserved?: bigint; base?: string } = {}) => deploy(nft, ["Frogs", "FROG", o.base ?? "https://frogs.test/api/nft/", o.max ?? 10n, PRICE, o.perWallet ?? 3n, o.reserved ?? 2n, A(owner)]);
  const mint = (w: typeof owner, c: Address, q: bigint, value = PRICE * q) => send(w, c, nft.abi, "mint", [q], value);

  it("the deployed code is the same whatever the collection is called", async () => {
    const a = await make(), b = await deploy(nft, ["Something else entirely", "ELSE", "", 777n, 5n, 1n, 0n, A(alice)]);
    expect(await pub.getCode({ address: a })).toBe(nft.deployedBytecode); expect(await pub.getCode({ address: b })).toBe(nft.deployedBytecode);
  });
  it("rejects impossible collections", async () => {
    await fails(deploy(nft, ["x", "X", "", 0n, 0n, 1n, 0n, A(owner)]), "BadSupply");
    await fails(deploy(nft, ["x", "X", "", 100001n, 0n, 1n, 0n, A(owner)]), "BadSupply");
    await fails(deploy(nft, ["x", "X", "", 10n, 0n, 1n, 11n, A(owner)]), "BadSupply");
    await fails(deploy(nft, ["x", "X", "", 10n, 0n, 0n, 0n, A(owner)]), "BadQuantity");
    await fails(deploy(nft, ["x", "X", "", 10n, 0n, 1n, 0n, "0x0000000000000000000000000000000000000000"]), "ZeroAddress");
  });
  it("mints only while the sale is open, for the exact price, with sequential ids", async () => {
    const c = await make();
    await fails(mint(alice, c, 1n), "SaleClosed");
    await fails(send(mallory, c, nft.abi, "setSaleOpen", [true]), "NotOwner");
    await send(owner, c, nft.abi, "setSaleOpen", [true]);
    await fails(mint(alice, c, 2n, PRICE), "WrongPayment"); await fails(mint(alice, c, 1n, PRICE + 1n), "WrongPayment"); await fails(mint(alice, c, 0n, 0n), "BadQuantity");
    await mint(alice, c, 2n);
    expect(await read(c, nft.abi, "totalSupply")).toBe(2n); expect(await read(c, nft.abi, "balanceOf", [A(alice)])).toBe(2n);
    expect(await read(c, nft.abi, "ownerOf", [1n])).toBe(A(alice)); expect(await read(c, nft.abi, "ownerOf", [2n])).toBe(A(alice));
    await fails(read(c, nft.abi, "ownerOf", [0n]), "NoToken"); await fails(read(c, nft.abi, "ownerOf", [3n]), "NoToken");
    expect(await read(c, nft.abi, "tokenURI", [2n])).toBe("https://frogs.test/api/nft/2");
    expect(await pub.getBalance({ address: c })).toBe(PRICE * 2n);
  });
  it("enforces the limit per wallet, the supply and the owner's reserve", async () => {
    const c = await make(); await send(owner, c, nft.abi, "setSaleOpen", [true]);
    await mint(alice, c, 3n); await fails(mint(alice, c, 1n), "WalletLimit");
    await mint(bob, c, 3n);
    expect(await read(c, nft.abi, "publicRemaining")).toBe(2n); // 10 total, 2 held back for the owner, 6 minted
    await fails(mint(mallory, c, 3n), "SoldOut"); await mint(mallory, c, 2n); await fails(mint(owner, c, 1n), "SoldOut");
    await fails(send(mallory, c, nft.abi, "ownerMint", [A(mallory), 1n]), "NotOwner");
    await fails(send(owner, c, nft.abi, "ownerMint", [A(owner), 3n]), "ReserveExhausted");
    await send(owner, c, nft.abi, "ownerMint", [A(owner), 2n]); await fails(send(owner, c, nft.abi, "ownerMint", [A(owner), 1n]), "ReserveExhausted");
    expect(await read(c, nft.abi, "totalSupply")).toBe(10n); expect(await read(c, nft.abi, "ownerOf", [10n])).toBe(A(owner));
    // A transfer does not give a wallet a new allowance.
    await send(alice, c, nft.abi, "transferFrom", [A(alice), A(bob), 1n]); await fails(mint(alice, c, 1n), "SoldOut");
    const big = await make({ max: 100n, perWallet: 50n, reserved: 0n }); await send(owner, big, nft.abi, "setSaleOpen", [true]);
    await fails(mint(alice, big, 21n), "BadQuantity"); await mint(alice, big, 20n);
  });
  it("a new price applies to later mints only, and only the owner withdraws the proceeds", async () => {
    const c = await make(); await send(owner, c, nft.abi, "setSaleOpen", [true]); await mint(alice, c, 1n);
    await fails(send(mallory, c, nft.abi, "setPrice", [0n]), "NotOwner");
    await send(owner, c, nft.abi, "setPrice", [PRICE * 2n]);
    await fails(mint(bob, c, 1n, PRICE), "WrongPayment"); await mint(bob, c, 1n, PRICE * 2n);
    await fails(send(mallory, c, nft.abi, "withdraw", [A(mallory)]), "NotOwner");
    const refuses = await deploy(noEth); await fails(send(owner, c, nft.abi, "withdraw", [refuses]), "TransferFailed");
    const before = await pub.getBalance({ address: A(bob) });
    await send(owner, c, nft.abi, "withdraw", [A(bob)]);
    expect((await pub.getBalance({ address: A(bob) })) - before).toBe(PRICE * 3n); expect(await pub.getBalance({ address: c })).toBe(0n);
  });
  it("moves tokens only for the holder or someone the holder approved", async () => {
    const c = await make(); await send(owner, c, nft.abi, "setSaleOpen", [true]); await mint(alice, c, 3n);
    await fails(send(mallory, c, nft.abi, "transferFrom", [A(alice), A(mallory), 1n]), "NotAuthorized");
    await fails(send(owner, c, nft.abi, "transferFrom", [A(alice), A(owner), 1n]), "NotAuthorized"); // the collection owner has no power over holders
    await fails(send(alice, c, nft.abi, "transferFrom", [A(bob), A(alice), 1n]), "WrongFrom");
    await fails(send(alice, c, nft.abi, "transferFrom", [A(alice), "0x0000000000000000000000000000000000000000", 1n]), "ZeroAddress");
    await fails(send(mallory, c, nft.abi, "approve", [A(mallory), 1n]), "NotAuthorized");
    await send(alice, c, nft.abi, "approve", [A(bob), 1n]); expect(await read(c, nft.abi, "getApproved", [1n])).toBe(A(bob));
    await send(bob, c, nft.abi, "transferFrom", [A(alice), A(bob), 1n]);
    expect(await read(c, nft.abi, "ownerOf", [1n])).toBe(A(bob)); expect(await read(c, nft.abi, "getApproved", [1n])).toBe("0x0000000000000000000000000000000000000000");
    expect(await read(c, nft.abi, "balanceOf", [A(alice)])).toBe(2n); expect(await read(c, nft.abi, "balanceOf", [A(bob)])).toBe(1n);
    await fails(send(bob, c, nft.abi, "transferFrom", [A(alice), A(bob), 2n]), "NotAuthorized"); // the approval was for one token
    await send(alice, c, nft.abi, "setApprovalForAll", [A(mallory), true]); await send(mallory, c, nft.abi, "transferFrom", [A(alice), A(mallory), 2n]);
    await send(alice, c, nft.abi, "setApprovalForAll", [A(mallory), false]); await fails(send(mallory, c, nft.abi, "transferFrom", [A(alice), A(mallory), 3n]), "NotAuthorized");
  });
  it("a safe transfer refuses contracts that cannot hold NFTs", async () => {
    const c = await make(); await send(owner, c, nft.abi, "setSaleOpen", [true]); await mint(alice, c, 2n);
    const ok = await deploy(good), wrong = await deploy(bad), blind = await deploy(noEth);
    await send(alice, c, nft.abi, "safeTransferFrom", [A(alice), ok, 1n]); expect(await read(c, nft.abi, "ownerOf", [1n])).toBe(getAddress(ok));
    await fails(send(alice, c, nft.abi, "safeTransferFrom", [A(alice), wrong, 2n]), "UnsafeRecipient");
    await fails(send(alice, c, nft.abi, "safeTransferFrom", [A(alice), blind, 2n]), "UnsafeRecipient");
    expect(await read(c, nft.abi, "ownerOf", [2n])).toBe(A(alice));
    for (const id of ["0x01ffc9a7", "0x80ac58cd", "0x5b5e139f"]) expect(await read(c, nft.abi, "supportsInterface", [id])).toBe(true);
    expect(await read(c, nft.abi, "supportsInterface", ["0xffffffff"])).toBe(false);
  });
  it("metadata can be moved until it is frozen, then never again", async () => {
    const c = await make(); await send(owner, c, nft.abi, "ownerMint", [A(owner), 1n]);
    await fails(send(mallory, c, nft.abi, "setBaseURI", ["https://evil.test/"]), "NotOwner");
    await send(owner, c, nft.abi, "setBaseURI", ["ipfs://bafy/"]); expect(await read(c, nft.abi, "tokenURI", [1n])).toBe("ipfs://bafy/1");
    await fails(send(mallory, c, nft.abi, "freezeMetadata"), "NotOwner");
    await send(owner, c, nft.abi, "freezeMetadata"); await fails(send(owner, c, nft.abi, "setBaseURI", ["https://changed.test/"]), "Frozen");
    expect(await read(c, nft.abi, "tokenURI", [1n])).toBe("ipfs://bafy/1");
  });
  it("ownership moves in two steps", async () => {
    const c = await make(); await send(owner, c, nft.abi, "transferOwnership", [A(alice)]);
    await fails(send(mallory, c, nft.abi, "acceptOwnership"), "NotOwner"); expect(await read(c, nft.abi, "owner")).toBe(A(owner));
    await send(alice, c, nft.abi, "acceptOwnership"); await fails(send(owner, c, nft.abi, "setSaleOpen", [true]), "NotOwner"); await send(alice, c, nft.abi, "setSaleOpen", [true]);
  });
});

describe("PromisAirdrop", () => {
  const list = [{ account: A(alice), amount: E("100") }, { account: A(bob), amount: E("250.5") }, { account: A(mallory), amount: E("1") }, { account: "0x000000000000000000000000000000000000dEaD", amount: E("7") }, { account: "0x00000000000000000000000000000000000000A1", amount: E("9") }];
  const tree = buildTree(list);
  let token: Address, drop: Address;
  const setup = async (fund = tree.total) => {
    token = await deploy(mock, ["Drop", "DROP", 0n]);
    drop = await deploy(airdrop, [token, tree.root, (await now()) + 30n * DAY, A(owner)]);
    await send(owner, token, mock.abi, "mint", [drop, fund]);
  };
  const claim = (w: typeof owner, account: Address, amount: bigint, proof: Hex[]) => send(w, drop, airdrop.abi, "claim", [account, amount, proof]);
  const bal = (a: Address) => read(token, mock.abi, "balanceOf", [a]);

  it("the list reader sums duplicates and explains mistakes", () => {
    const ok = parseRecipients(`address,amount\n${A(alice)}, 100\n# a comment\n${A(bob)}\t250.5\n${A(alice).toLowerCase()} 1.5\n`, 18);
    expect(ok).toEqual({ ok: true, list: [{ account: A(alice).toLowerCase(), amount: E("101.5") }, { account: A(bob).toLowerCase(), amount: E("250.5") }] });
    expect(parseRecipients(`${A(alice)}, 1\nnot-an-address, 5`, 18)).toMatchObject({ ok: false, error: expect.stringContaining("Line 2") });
    expect(parseRecipients(`${A(alice)}, -5`, 18)).toMatchObject({ ok: false }); expect(parseRecipients(`${A(alice)}, 1e18`, 18)).toMatchObject({ ok: false });
    expect(parseRecipients(`${A(alice)}, 0`, 18)).toMatchObject({ ok: false }); expect(parseRecipients(`${A(alice)}, 0.1234567`, 6)).toMatchObject({ ok: false });
    expect(parseRecipients(`${A(alice)}`, 18)).toMatchObject({ ok: false }); expect(parseRecipients("\n\n", 18)).toMatchObject({ ok: false });
    expect(parseRecipients(`0x0000000000000000000000000000000000000000, 5`, 18)).toMatchObject({ ok: false });
  });
  it("every listed wallet claims exactly its amount, once, and anyone may submit it for them", async () => {
    await setup();
    expect(await pub.getCode({ address: drop })).toBe(airdrop.deployedBytecode);
    for (const r of list) {
      const p = tree.proofOf(r.account)!; expect(p.amount).toBe(r.amount);
      expect(await read(drop, airdrop.abi, "canClaim", [r.account, r.amount, p.proof])).toBe(true);
      await claim(mallory, r.account as Address, r.amount, p.proof); // mallory pays the gas, the listed wallet gets the tokens
      expect(await bal(r.account as Address)).toBe(r.amount);
      await fails(claim(alice, r.account as Address, r.amount, p.proof), "AlreadyClaimed");
    }
    expect(await bal(drop)).toBe(0n); expect(await read(drop, airdrop.abi, "totalClaimed")).toBe(tree.total); expect(await read(drop, airdrop.abi, "claimCount")).toBe(5n);
  });
  it("works for lists of every small size, including one wallet", async () => {
    for (const n of [1, 2, 3, 6, 7, 8, 9]) {
      const l = Array.from({ length: n }, (_, i) => ({ account: `0x${(i + 1).toString(16).padStart(40, "0")}`, amount: BigInt(i + 1) * 10n }));
      const t = buildTree(l); token = await deploy(mock, ["Drop", "DROP", 0n]);
      drop = await deploy(airdrop, [token, t.root, (await now()) + 2n * DAY, A(owner)]); await send(owner, token, mock.abi, "mint", [drop, t.total]);
      for (const r of l) await claim(alice, r.account as Address, r.amount, t.proofOf(r.account)!.proof);
      expect(await bal(drop)).toBe(0n);
    }
  });
  it("rejects a wrong amount, a wallet that is not listed, a borrowed proof and an inner node posing as a leaf", async () => {
    await setup(); const pa = tree.proofOf(A(alice))!, pb = tree.proofOf(A(bob))!;
    await fails(claim(alice, A(alice), E("101"), pa.proof), "NotInList");
    await fails(claim(owner, A(owner), E("100"), pa.proof), "NotInList");
    await fails(claim(alice, A(alice), E("100"), pb.proof), "NotInList");
    await fails(claim(alice, A(alice), E("100"), []), "NotInList");
    expect(await read(drop, airdrop.abi, "canClaim", [A(owner), E("100"), pa.proof])).toBe(false);
    expect(leafOf(A(alice), E("100"))).not.toBe(tree.root);
    expect(tree.proofOf(A(owner))).toBeNull();
  });
  it("cannot pay out more than it holds, and a later top up lets the rest claim", async () => {
    await setup(E("100")); const pa = tree.proofOf(A(alice))!, pb = tree.proofOf(A(bob))!;
    await claim(alice, A(alice), pa.amount, pa.proof);
    await expect(claim(bob, A(bob), pb.amount, pb.proof)).rejects.toThrow(); expect(await read(drop, airdrop.abi, "claimed", [A(bob)])).toBe(false);
    await send(owner, token, mock.abi, "mint", [drop, E("250.5")]); await claim(bob, A(bob), pb.amount, pb.proof);
  });
  it("the owner cannot take anything before the deadline, and claims stop after it", async () => {
    await setup(); const pa = tree.proofOf(A(alice))!, pb = tree.proofOf(A(bob))!;
    await fails(send(owner, drop, airdrop.abi, "sweep", [A(owner)]), "NotEnded");
    await claim(alice, A(alice), pa.amount, pa.proof);
    await warp(30n * DAY + 60n);
    await fails(claim(bob, A(bob), pb.amount, pb.proof), "Ended"); expect(await read(drop, airdrop.abi, "canClaim", [A(bob), pb.amount, pb.proof])).toBe(false);
    await fails(send(mallory, drop, airdrop.abi, "sweep", [A(mallory)]), "NotOwner");
    await send(owner, drop, airdrop.abi, "sweep", [A(owner)]);
    expect(await bal(A(owner))).toBe(tree.total - E("100")); expect(await bal(drop)).toBe(0n);
  });
  it("refuses a deadline that is too close or too far, an empty list and a token that is not a contract", async () => {
    token = await deploy(mock, ["Drop", "DROP", 0n]); const t = await now();
    await fails(deploy(airdrop, [token, tree.root, t + 3600n, A(owner)]), "BadDeadline");
    await fails(deploy(airdrop, [token, tree.root, t + 731n * DAY, A(owner)]), "BadDeadline");
    await fails(deploy(airdrop, [token, `0x${"00".repeat(32)}`, t + 30n * DAY, A(owner)]), "BadRoot");
    await fails(deploy(airdrop, [A(alice), tree.root, t + 30n * DAY, A(owner)]), "ZeroAddress");
  });
});

describe("PromisVesting", () => {
  let token: Address, v: Address;
  const YEAR = 365n * DAY;
  const setup = async (cliff: bigint, duration: bigint, amount = E("1000"), start = 0n) => {
    token = await deploy(mock, ["Team", "TEAM", 0n]);
    v = await deploy(vesting, [token, A(alice), start, cliff, duration]);
    if (amount) await send(owner, token, mock.abi, "mint", [v, amount]);
    return read(v, vesting.abi, "start") as Promise<bigint>;
  };
  const bal = (a: Address) => read(token, mock.abi, "balanceOf", [a]);
  const release = (w = mallory) => send(w, v, vesting.abi, "release");
  const near = (a: bigint, b: bigint, tol: bigint) => expect(a > b ? a - b : b - a, `${a} vs ${b}`).toBeLessThanOrEqual(tol);

  it("releases nothing before the cliff, then in a straight line, then everything", async () => {
    const start = await setup(90n * DAY, YEAR);
    expect(await pub.getCode({ address: v })).toBe(vesting.deployedBytecode);
    expect(await read(v, vesting.abi, "end")).toBe(start + YEAR);
    await warp(89n * DAY); expect(await read(v, vesting.abi, "releasable")).toBe(0n); await fails(release(), "NothingToRelease");
    await warp(2n * DAY); // day 91
    await release(); near(await bal(A(alice)), (E("1000") * 91n) / 365n, E("0.01")); // anyone triggers, the beneficiary receives
    expect(await bal(A(mallory))).toBe(0n);
    await warp(91n * DAY + 43200n); await release(); near(await bal(A(alice)), E("500"), E("0.01"));
    await warp(YEAR); await release();
    expect(await bal(A(alice))).toBe(E("1000")); expect(await bal(v)).toBe(0n); await fails(release(), "NothingToRelease");
  });
  it("with no duration it is a plain lock: all or nothing at the unlock time", async () => {
    const start = await setup(180n * DAY, 0n);
    expect(await read(v, vesting.abi, "end")).toBe(start + 180n * DAY);
    await warp(179n * DAY); expect(await read(v, vesting.abi, "vestedAt", [start + 180n * DAY - 1n])).toBe(0n); await fails(release(), "NothingToRelease");
    await warp(DAY + 60n); await release(); expect(await bal(A(alice))).toBe(E("1000"));
  });
  it("nobody can take the tokens out early, not even the beneficiary", async () => {
    await setup(90n * DAY, YEAR);
    for (const w of [owner, alice, mallory]) await fails(release(w), "NothingToRelease");
    await fails(send(alice, v, vesting.abi, "recover", [token, A(alice), E("1000")]), "ProtectedToken");
    await fails(send(owner, v, vesting.abi, "recover", [token, A(owner), 1n]), "NotBeneficiary");
    const names = vesting.abi.filter((x: any) => x.type === "function" && x.stateMutability !== "view" && x.stateMutability !== "pure").map((x: any) => x.name).sort();
    expect(names).toEqual(["acceptBeneficiary", "recover", "release", "transferBeneficiary"]); // no owner, no cancel, no withdraw
    expect(await bal(v)).toBe(E("1000"));
  });
  it("tokens added later follow the same schedule", async () => {
    await setup(0n, 100n * DAY, E("100"));
    await warp(50n * DAY); await release(); near(await bal(A(alice)), E("50"), E("0.001"));
    await send(owner, token, mock.abi, "mint", [v, E("100")]); // total is now 200, half the time has passed
    await release(); near(await bal(A(alice)), E("100"), E("0.001"));
    await warp(51n * DAY); await release(); expect(await bal(A(alice))).toBe(E("200"));
  });
  it("a schedule can start in the future, and one that started in the past counts from then", async () => {
    const t = await now();
    await setup(0n, 100n * DAY, E("100"), t + 10n * DAY);
    await warp(9n * DAY); await fails(release(), "NothingToRelease");
    await warp(51n * DAY); await release(); near(await bal(A(alice)), E("50"), E("0.01"));
    await setup(0n, 100n * DAY, E("100"), (await now()) - 50n * DAY);
    await release(); near(await bal(A(alice)), E("50"), E("0.01"));
  });
  it("the beneficiary hands the position over in two steps and can rescue other tokens", async () => {
    await setup(0n, 100n * DAY, E("100"));
    await fails(send(mallory, v, vesting.abi, "transferBeneficiary", [A(mallory)]), "NotBeneficiary");
    await send(alice, v, vesting.abi, "transferBeneficiary", [A(bob)]); await fails(send(mallory, v, vesting.abi, "acceptBeneficiary"), "NotBeneficiary");
    await send(bob, v, vesting.abi, "acceptBeneficiary"); await warp(100n * DAY); await release();
    expect(await bal(A(bob))).toBe(E("100")); expect(await bal(A(alice))).toBe(0n);
    const other = await deploy(mock, ["Other", "OTH", 0n]); await send(owner, other, mock.abi, "mint", [v, E("5")]);
    await fails(send(alice, v, vesting.abi, "recover", [other, A(alice), E("5")]), "NotBeneficiary");
    await send(bob, v, vesting.abi, "recover", [other, A(bob), E("5")]); expect(await read(other, mock.abi, "balanceOf", [A(bob)])).toBe(E("5"));
  });
  it("rejects schedules that make no sense", async () => {
    token = await deploy(mock, ["Team", "TEAM", 0n]); const t = await now();
    await fails(deploy(vesting, [token, A(alice), 0n, 0n, 0n]), "BadSchedule");
    await fails(deploy(vesting, [token, A(alice), 0n, 200n * DAY, 100n * DAY]), "BadSchedule");
    await fails(deploy(vesting, [token, A(alice), 0n, 0n, 11n * YEAR]), "BadSchedule");
    await fails(deploy(vesting, [token, A(alice), t + 6n * YEAR, 0n, YEAR]), "BadSchedule");
    await fails(deploy(vesting, [token, "0x0000000000000000000000000000000000000000", 0n, 0n, YEAR]), "ZeroAddress");
    await fails(deploy(vesting, [A(bob), A(alice), 0n, 0n, YEAR]), "ZeroAddress");
  });
});

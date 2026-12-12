// The server side of buying credits, against a real PromisPay on the local chain: npm run test:contracts
import { beforeAll, describe, expect, it } from "vitest";
import { createPublicClient, createWalletClient, http, parseEther, parseUnits, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

process.env.NEXT_PUBLIC_PROMIS_RPC_URL = "http://127.0.0.1:8545"; // read before the chain module loads
process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-pay-"); delete process.env.BLOB_READ_WRITE_TOKEN;
const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as { abi: any[]; bytecode: Hex };
const pay = load("src/contracts/PromisPay.json"), mock = load("contracts/test/artifacts/MockToken.json");
const transport = http("http://127.0.0.1:8545"), pub = createPublicClient({ chain: hardhat, transport });
const [admin, buyer, thief] = (["0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"] as Hex[]).map((k) => createWalletClient({ account: privateKeyToAccount(k), chain: hardhat, transport }));
const RESERVE = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address;
const tx = async (from: typeof admin, address: Address, abi: any[], functionName: string, args: unknown[]) => { const hash = await from.writeContract({ address, abi, functionName, args }); await pub.waitForTransactionReceipt({ hash }); return hash; };
const deployTx = async (a: { abi: any[]; bytecode: Hex }, args: unknown[]) => { const hash = await admin.deployContract({ abi: a.abi, bytecode: a.bytecode, args }); return { hash, address: (await pub.waitForTransactionReceipt({ hash })).contractAddress as Address }; };

describe("buying credits", () => {
  let P: typeof import("../../src/lib/payments"), S: typeof import("../../src/lib/settings"), store: typeof import("../../src/lib/store")["store"], L: typeof import("../../src/lib/ledger");
  let token: Address, contract: Address, deployHash: Hex;
  beforeAll(async () => {
    P = await import("../../src/lib/payments"); S = await import("../../src/lib/settings"); store = (await import("../../src/lib/store")).store; L = await import("../../src/lib/ledger");
    token = (await deployTx(mock, ["Promis", "PROMIS", 0n])).address;
    const d = await deployTx(pay, [token, RESERVE, 5000n, admin.account.address]); contract = d.address; deployHash = d.hash;
    await tx(admin, token, mock.abi, "mint", [buyer.account.address, parseEther("100000")]);
    await tx(buyer, token, mock.abi, "approve", [contract, 2n ** 256n - 1n]);
    for (const id of ["u_aaaaaaaaaaaaaaaaaa", "u_bbbbbbbbbbbbbbbbbb"]) await store.saveAccount({ id, createdAt: new Date().toISOString(), budgetCap: null, ledger: [], kind: "email" });
  });

  it("links only the tested template, deployed by the admin, with the right burn share", async () => {
    const bad = await P.inspectPay(deployHash, thief.account.address.toLowerCase());
    expect(bad.ok).toBe(false);
    const notPay = await deployTx(mock, ["X", "X", 0n]);
    expect((await P.inspectPay(notPay.hash, admin.account.address.toLowerCase())).ok).toBe(false);
    const r = await P.inspectPay(deployHash, admin.account.address.toLowerCase());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.method).toMatchObject({ contract: contract.toLowerCase(), token: token.toLowerCase(), symbol: "PROMIS", decimals: 18, burnBps: 5000, reserve: RESERVE.toLowerCase() });
    await S.saveSettings({ promisPerCredit: 250, pay: { promis: r.method } as never }, "test");
  });

  it("prices credits exactly, for 18 and 6 decimal tokens", async () => {
    const s = await S.getSettings(true);
    expect(P.perCredit(s, "promis")).toBe(parseEther("250"));
    expect(P.perCredit(s, "stable")).toBe(null); // not linked, so not offered
    const usd = S.normalize({ ...s, usdPerCredit: 1.5, pay: { ...s.pay, stable: { ...s.pay.promis!, decimals: 6, symbol: "USDG", burnBps: 0 } } });
    expect(P.perCredit(usd, "stable")).toBe(parseUnits("1.5", 6));
    expect((await P.methods(usd)).map((m) => m.slot)).toEqual(["stable", "promis"]);
    expect(await P.methods(S.normalize({ ...s, promisPerCredit: 0 }))).toEqual([]); // a zero price switches the method off
  });

  it("credits the account the payment was made for, once, from what the chain says arrived", async () => {
    const A = "u_aaaaaaaaaaaaaaaaaa", B = "u_bbbbbbbbbbbbbbbbbb";
    const hash = await tx(buyer, contract, pay.abi, "pay", [parseEther("2500"), P.refFor(A)]); // 10 credits at 250
    const stolen = await P.claimPayment(B, hash);
    expect(stolen.ok).toBe(false); if (!stolen.ok) expect(stolen.error).toMatch(/different account/);
    const first = await P.claimPayment(A, hash);
    expect(first).toMatchObject({ ok: true, credits: 10 });
    const again = await P.claimPayment(A, hash);
    expect(again).toMatchObject({ ok: true, credits: 0 }); // replay adds nothing
    expect(L.balance((await store.getAccount(A)).ledger)).toBe(10); expect(L.balance((await store.getAccount(B)).ledger)).toBe(0);
    const [p] = await P.listPayments();
    expect(p).toMatchObject({ accountId: A, slot: "promis", symbol: "PROMIS", credits: 10, received: parseEther("2500").toString(), burned: parseEther("1250").toString(), usd: null });
  });

  it("rounds down to whole credits and rejects transactions that are not payments", async () => {
    const A = "u_aaaaaaaaaaaaaaaaaa";
    const hash = await tx(buyer, contract, pay.abi, "pay", [parseEther("999"), P.refFor(A)]); // 3.996 credits
    expect(await P.claimPayment(A, hash)).toMatchObject({ ok: true, credits: 3 });
    const plain = await tx(buyer, token, mock.abi, "transfer", [RESERVE, parseEther("5000")]); // a bare transfer is not a payment
    const r = await P.claimPayment(A, plain);
    expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(/not a Promis payment/);
    // A look alike contract that is not the linked one earns nothing.
    const fake = await deployTx(pay, [token, thief.account.address, 5000n, admin.account.address]);
    await tx(buyer, token, mock.abi, "approve", [fake.address, parseEther("2500")]);
    const viaFake = await tx(buyer, fake.address, pay.abi, "pay", [parseEther("2500"), P.refFor(A)]);
    expect((await P.claimPayment(A, viaFake)).ok).toBe(false);
    expect(L.balance((await store.getAccount(A)).ledger)).toBe(13);
  });
});

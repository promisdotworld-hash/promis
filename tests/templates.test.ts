// Contract templates outside the chain: the airdrop list and its proofs, NFT metadata and art, and what a published site serves for them.
import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseEther, keccak256, concat, type Hex } from "viem";

process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-tpl-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
const { handleCloud } = await import("@/lib/cloud");
const { airdrops } = await import("@/lib/airdrop");
const { buildTree, leafOf, parseRecipients } = await import("@/lib/merkle");
const { nftArt } = await import("@/lib/nft-art");
const { kitConfig, KIT_RUNTIME, KIT_DOCS } = await import("@/lib/kit");
const { SELECTORS } = await import("@/lib/kit-contracts");
const { NFT, AIRDROP, VESTING, STAKING, templateOf } = await import("@/lib/contracts");
const { scaffold } = await import("@/lib/scaffold");

const PID = "prj_tpl000000001", HOST = "frog.promis.test", OWNER = "u_tplowner0000000000";
const A = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8", B = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc", TOKEN = "0x" + "ab".repeat(20), NFT_AT = "0x" + "cd".repeat(20), DROP_AT = "0x" + "ef".repeat(20);
const ref = { address: TOKEN, symbol: "RBT", decimals: 18 }, base = { owner: A, txHash: "0x" + "11".repeat(32), deployedAt: "2026-11-11T00:00:00.000Z" };
const get = async (site: unknown, path: string) => { const res = await handleCloud(new Request(`https://${HOST}/api/${path}`, { headers: { host: HOST } }), site as never, HOST, path.split("?")[0]); return { status: res.status, headers: res.headers, text: await res.clone().text(), json: await res.json().catch(() => null) as any }; };
const verify = (root: string, account: string, amount: bigint, proof: Hex[]) => proof.reduce<Hex>((node, p) => keccak256(node.toLowerCase() <= p.toLowerCase() ? concat([node, p]) : concat([p, node])), leafOf(account, amount)) === root;

describe("airdrop list", () => {
  it("every wallet in a list of any size gets a proof that leads to the root, and nobody else does", () => {
    for (const n of [1, 2, 3, 5, 8, 13, 100, 1001]) {
      const list = Array.from({ length: n }, (_, i) => ({ account: `0x${(i + 1).toString(16).padStart(40, "0")}`, amount: BigInt(i + 1) * 10n ** 18n }));
      const t = buildTree(list);
      for (const r of n > 100 ? [list[0], list[500], list[n - 1]] : list) { const p = t.proofOf(r.account)!; expect(p.amount).toBe(r.amount); expect(verify(t.root, r.account, r.amount, p.proof)).toBe(true); expect(verify(t.root, r.account, r.amount + 1n, p.proof)).toBe(false); }
      expect(t.proofOf("0x" + "ff".repeat(20))).toBeNull(); expect(t.total).toBe(list.reduce((s, r) => s + r.amount, 0n));
    }
    expect(() => buildTree([])).toThrow();
    // The same list in another order is the same tree.
    const l = [{ account: A, amount: 5n }, { account: B, amount: 7n }];
    expect(buildTree(l).root).toBe(buildTree([...l].reverse()).root);
  });
  it("a draft only goes live for a contract that holds exactly that list and token", async () => {
    const parsed = parseRecipients(`${A}, 100\n${B}, 250.5`, 18); if (!parsed.ok) throw new Error(parsed.error);
    const draft = await airdrops.saveDraft(PID, ref, parsed.list);
    expect(draft.total).toBe(parseEther("350.5").toString());
    expect(await airdrops.promote(PID, "0x" + "00".repeat(32), TOKEN)).toBeNull(); expect(await airdrops.promote(PID, draft.root, "0x" + "99".repeat(20))).toBeNull();
    expect(await airdrops.live(PID)).toBeNull();
    expect(await airdrops.promote(PID, draft.root.toUpperCase().replace("0X", "0x"), TOKEN)).not.toBeNull();
    // A new draft afterwards does not change the live list.
    await airdrops.saveDraft(PID, ref, [{ account: A, amount: 1n }]);
    expect((await airdrops.live(PID))!.root).toBe(draft.root);
  });
});

describe("what a published site serves", () => {
  const tree = buildTree([{ account: A, amount: parseEther("100") }, { account: B, amount: parseEther("250.5") }]);
  const linked = { nft: { ...base, address: NFT_AT, name: "Frogs", symbol: "FROG", maxSupply: 50, maxPerWallet: 3, reserved: 0 }, airdrop: { ...base, address: DROP_AT, token: ref, root: tree.root, deadline: 1900000000, total: tree.total.toString(), recipients: 2 } };
  const site = (c: Parameters<typeof kitConfig>[1]) => ({ slug: "frog", projectId: PID, ownerId: OWNER, name: "Frog", version: 1, publishedAt: "", files: { "index.html": "<html></html>", "assets/js/promis.config.js": kitConfig(null, c) } });

  it("gives a listed wallet its amount and a working proof, and tells others they are not listed", async () => {
    const hit = await get(site(linked), `airdrop?address=${A.toUpperCase().replace("0X", "0x")}`);
    expect(hit.json).toMatchObject({ live: true, eligible: true, amount: parseEther("100").toString() });
    expect(verify(tree.root, A, parseEther("100"), hit.json.proof)).toBe(true);
    expect((await get(site(linked), `airdrop?address=0x${"77".repeat(20)}`)).json).toEqual({ live: true, eligible: false });
    expect((await get(site(linked), "airdrop?address=nope")).status).toBe(400);
    expect((await get(site({}), `airdrop?address=${A}`)).json).toEqual({ live: false });
    // A site built for another list never hands out this project's proofs.
    expect((await get(site({ airdrop: { ...linked.airdrop, root: "0x" + "12".repeat(32) } }), `airdrop?address=${A}`)).status).toBe(503);
  });
  it("serves metadata and art for the collection's tokens only", async () => {
    const meta = await get(site(linked), "nft/7");
    expect(meta.json).toMatchObject({ name: "Frogs #7", image: `https://${HOST}/api/nft/7/image`, external_url: `https://${HOST}` }); expect(meta.json.attributes.length).toBeGreaterThan(2);
    expect(meta.headers.get("access-control-allow-origin")).toBe("*");
    const img = await get(site(linked), "nft/7/image");
    expect(img.headers.get("content-type")).toBe("image/svg+xml"); expect(img.text.startsWith("<svg")).toBe(true); expect(img.text).not.toMatch(/<script|onload=|href=/i);
    for (const bad of ["nft/0", "nft/51", "nft/abc", "nft/7/other", "nft/-1"]) expect((await get(site(linked), bad)).status).toBe(404);
    expect((await get(site({}), "nft/1")).status).toBe(404);
  });
  it("draws the same piece for the same token and a different one for the next", () => {
    const a = nftArt(NFT_AT, 1), again = nftArt(NFT_AT.toUpperCase().replace("0X", "0x"), 1), b = nftArt(NFT_AT, 2), other = nftArt(DROP_AT, 1);
    expect(a.svg).toBe(again.svg); expect(a.svg).not.toBe(b.svg); expect(a.svg).not.toBe(other.svg);
    const all = new Set(Array.from({ length: 300 }, (_, i) => nftArt(NFT_AT, i + 1).svg.replace(/#\d+<\/text>/, "")));
    expect(all.size).toBe(300);
  });
});

describe("kit and export", () => {
  it("tells the page which contracts exist, and stays valid script", () => {
    const cfg = JSON.parse(kitConfig(null, { nft: { ...base, address: NFT_AT, name: "Frogs", symbol: "FROG", maxSupply: 50, maxPerWallet: 3, reserved: 0 }, vesting: [{ address: DROP_AT, txHash: "0x", deployedAt: "", label: "Team", token: ref, beneficiary: A, start: 1, cliff: 2, duration: 3 }] }).split("window.PROMIS = ")[1].replace(/;\s*$/, ""));
    expect(cfg.nft).toEqual({ address: NFT_AT, name: "Frogs", symbol: "FROG", maxSupply: 50, maxPerWallet: 3 }); expect(cfg.airdrop).toBeNull(); expect(cfg.staking).toBeNull(); expect(cfg.vesting).toHaveLength(1);
    expect(JSON.stringify(cfg)).not.toContain(base.txHash); // nothing the page does not need
    const empty = JSON.parse(kitConfig(null).split("window.PROMIS = ")[1].replace(/;\s*$/, ""));
    expect(empty).toMatchObject({ nft: null, airdrop: null, vesting: [] });
    expect(() => new Function(KIT_RUNTIME)).not.toThrow();
    for (const name of ["mint-form", "nft-gallery", "claim-airdrop", "airdrop-check", "vesting-list"]) { expect(KIT_RUNTIME).toContain(name); expect(KIT_DOCS).toContain(name); }
  });
  it("uses selectors that exist in the templates' ABIs", () => {
    const names = (abi: readonly unknown[]) => new Set((abi as { type: string; name?: string }[]).filter((x) => x.type === "function").map((x) => x.name));
    const nft = names(NFT.abi), drop = names(AIRDROP.abi), lock = names(VESTING.abi);
    for (const f of ["totalSupply", "price", "saleOpen", "publicRemaining", "mintedBy", "balanceOf", "mint"]) expect(nft.has(f), f).toBe(true);
    for (const f of ["claimed", "totalClaimed", "claimCount", "claim"]) expect(drop.has(f), f).toBe(true);
    for (const f of ["locked", "released", "releasable"]) expect(lock.has(f), f).toBe(true);
    expect(SELECTORS.mint).toBe("0xa0712d68"); expect(SELECTORS.balanceOf).toBe("0x70a08231"); expect(new Set(Object.values(SELECTORS)).size).toBe(Object.keys(SELECTORS).length);
    // Four different templates, each recognisable by its code alone.
    const codes = [STAKING, NFT, AIRDROP, VESTING].map((t) => t.deployedBytecode); expect(new Set(codes).size).toBe(4);
    expect(codes.map((c) => templateOf(c))).toEqual(["staking", "nft", "airdrop", "vesting"]); expect(templateOf(NFT.deployedBytecode.slice(0, -2) + "00")).toBeNull();
  });
  it("puts the source and address of every deployed template in the export", () => {
    const files = scaffold({ id: PID, ownerId: OWNER, name: "Frog", prompt: "", createdAt: "", updatedAt: "", dna: null, messages: [], versions: [{ n: 1, at: "", summary: "", files: { "index.html": "<!doctype html><html><head><title>x</title></head><body></body></html>" } }], current: 1, activity: [],
      contracts: { nft: { ...base, address: NFT_AT, name: "Frogs", symbol: "FROG", maxSupply: 50, maxPerWallet: 3, reserved: 0 }, vesting: [{ address: DROP_AT, txHash: "0x", deployedAt: "", label: "Team", token: ref, beneficiary: A, start: 1, cliff: 2, duration: 3 }] } } as never);
    expect(files["contracts/PromisNFT.sol"]).toContain("contract PromisNFT"); expect(files["contracts/PromisVesting.sol"]).toContain("contract PromisVesting"); expect(files["contracts/PromisAirdrop.sol"]).toBeUndefined();
    expect(files["contracts/README.md"]).toContain(NFT_AT); expect(files["contracts/README.md"]).toContain("not been independently audited");
    expect(JSON.parse(files["contracts/deployments.json"])).toHaveLength(2);
  });
});

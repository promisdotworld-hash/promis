import { WEB3, web3Off } from "@/lib/web3";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createPublicClient, http, erc20Abi, type Abi, type Address } from "viem";
import { getSession, getWallet } from "@/lib/session";
import { store, newId, type Project } from "@/lib/store";
import { robinhood } from "@/lib/chain";
import { STAKING, NFT, AIRDROP, VESTING, MAX_VESTINGS, templateOf, type ProjectContracts, type TokenRef } from "@/lib/contracts";
import { kitConfig } from "@/lib/kit";
import { getCloud } from "@/lib/cloud";
import { airdrops } from "@/lib/airdrop";
import { studio, siteSurface } from "@/lib/studio";
import { MAX_CUSTOM, type ProjectCustom } from "@/lib/contracts";

export const dynamic = "force-dynamic";

/** A contract from the Studio: linked only when the code onchain is exactly what this project's Studio compiled and examined. */
async function linkCustom(project: Project, o: { address: string; txHash: string; wallet: string; code: string }) {
  const doc = o.code.length > 2 ? (await studio.list(project.id)).find((c) => c.deployedBytecode.toLowerCase() === o.code) : null;
  if (!doc) return NextResponse.json({ error: "The deployed code is neither a Promis template nor a contract from this project's Studio, so it was not linked." }, { status: 400 });
  if (!doc.report.passed) return NextResponse.json({ error: "This contract did not pass its checks in the Studio, so it was not linked." }, { status: 400 });
  if (doc.deployed) return NextResponse.json({ error: "This Studio contract is already deployed and linked. Write a new one to deploy again." }, { status: 409 });
  if ((project.contracts?.custom?.length ?? 0) >= MAX_CUSTOM) return NextResponse.json({ error: `A project can link ${MAX_CUSTOM} custom contracts.` }, { status: 409 });
  const at = new Date().toISOString(), surface = siteSurface(doc.abi, doc.reads, doc.actions);
  const custom: ProjectCustom = { id: doc.id, name: doc.name, summary: doc.summary.slice(0, 400), address: o.address, owner: o.wallet, txHash: o.txHash, deployedAt: at, fns: surface.fns, reads: surface.reads, actions: surface.actions };
  await studio.put(project.id, { ...doc, deployed: { address: o.address, txHash: o.txHash, deployedAt: at, deployer: o.wallet } });
  const cloud = await getCloud(project.id, true).catch(() => null);
  let contracts: ProjectContracts = {};
  await store.updateProject(project.id, project.ownerId, (p: Project) => {
    p.contracts = contracts = { ...(p.contracts ?? {}), custom: [...(p.contracts?.custom ?? []).filter((x) => x.id !== custom.id), custom] };
    const current = p.versions.find((v) => v.n === p.current), cfgPath = current && Object.keys(current.files).find((k) => k.endsWith("promis.config.js"));
    if (current && cfgPath) { const n = (p.versions.at(-1)?.n ?? 0) + 1; p.versions.push({ ...current, n, at, summary: `Custom contract linked: ${doc.name}`, files: { ...current.files, [cfgPath]: kitConfig(p.token ?? null, contracts, cloud) } }); p.current = n; }
    if (p.dna) p.dna = { ...p.dna, revision: p.dna.revision + 1, decisions: [...p.dna.decisions, { at, decision: `Custom contract deployed on Robinhood Chain: ${doc.name}`, rationale: `Written in the Contract Studio at ${o.address}. The code onchain equals what the Studio compiled and ran ${doc.report.scenarios.length} scenarios against. ${doc.origin === "blueprint" ? "A Promis blueprint." : "AI written."} Not audited.` }].slice(-60) };
    p.messages.push({ id: newId("msg"), role: "core", text: `${doc.name} is deployed at ${o.address}. I checked the code onchain: it is exactly what the Studio compiled and tested. ${doc.origin === "blueprint" ? "It is a Promis blueprint: tested, but not audited." : "It was written by AI and has not been audited, so treat it accordingly."}`, at });
  });
  return NextResponse.json({ kind: "custom", contracts, staking: contracts.staking });
}
const Body = z.object({ txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/), label: z.string().trim().max(40).optional() });
const NOT_AUDITED = "Bytecode verified against the tested template. Not independently audited.";

/**
 * Links a contract to a project. Only the transaction hash comes from the browser. Everything else is read from Robinhood Chain:
 * the transaction must be a contract creation sent by the signed in wallet, and the code at the new address must equal one of the
 * Promis templates byte for byte. A modified contract can never be linked, so generated sites only ever talk to tested templates.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) { if (!WEB3) return web3Off();
  const wallet = await getWallet();
  if (!wallet) return NextResponse.json({ error: "Sign in with your wallet first." }, { status: 401 });
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid transaction hash" }, { status: 400 });
  const txHash = body.data.txHash;

  const client = createPublicClient({ chain: robinhood, transport: http() });
  const receipt = await client.getTransactionReceipt({ hash: txHash as `0x${string}` }).catch(() => null);
  if (!receipt) return NextResponse.json({ error: "Transaction not found on Robinhood Chain yet. Try again in a moment." }, { status: 404 });
  if (receipt.status !== "success") return NextResponse.json({ error: "The transaction reverted. No contract was created." }, { status: 400 });
  if (receipt.to || !receipt.contractAddress) return NextResponse.json({ error: "This transaction did not create a contract." }, { status: 400 });
  if (receipt.from.toLowerCase() !== wallet) return NextResponse.json({ error: "This contract was deployed by a different wallet." }, { status: 403 });
  const address = receipt.contractAddress;
  const code = await client.getCode({ address }).catch(() => null);
  const kind = templateOf(code);
  if (!kind) return linkCustom(project, { address, txHash, wallet, code: (code ?? "").toLowerCase() });

  const have = project.contracts ?? {};
  if (kind !== "vesting" && have[kind]) return NextResponse.json({ error: `This project already has ${kind === "airdrop" ? "an airdrop" : kind === "nft" ? "an NFT collection" : "a staking contract"}.` }, { status: 409 });
  if (kind === "vesting" && (have.vesting?.length ?? 0) >= MAX_VESTINGS) return NextResponse.json({ error: `A project can link ${MAX_VESTINGS} locks.` }, { status: 409 });
  if (kind === "vesting" && have.vesting?.some((v) => v.address.toLowerCase() === address.toLowerCase())) return NextResponse.json({ error: "This lock is already linked." }, { status: 409 });

  const abi: Abi = kind === "staking" ? STAKING.abi : kind === "nft" ? NFT.abi : kind === "airdrop" ? AIRDROP.abi : VESTING.abi;
  const rd = <T,>(functionName: string) => client.readContract({ address, abi, functionName }) as Promise<T>;
  const ref = async (a: Address): Promise<TokenRef | null> => {
    const [symbol, decimals] = await Promise.all([client.readContract({ address: a, abi: erc20Abi, functionName: "symbol" }).catch(() => null), client.readContract({ address: a, abi: erc20Abi, functionName: "decimals" }).catch(() => null)]);
    return symbol == null || decimals == null ? null : { address: a, symbol: String(symbol).slice(0, 16), decimals: Number(decimals) };
  };
  const at = new Date().toISOString(), base = { address, txHash, deployedAt: at };
  let patch: (c: ProjectContracts) => ProjectContracts, summary: string, decision: string, rationale: string, message: string;
  try {
    if (kind === "staking") {
      const [stk, rwd, owner] = await Promise.all([rd<Address>("stakingToken"), rd<Address>("rewardsToken"), rd<Address>("owner")]);
      const [stakingToken, rewardsToken] = await Promise.all([ref(stk), ref(rwd)]);
      if (!stakingToken || !rewardsToken) return NextResponse.json({ error: "The staking or rewards address is not a readable ERC-20 token on Robinhood Chain." }, { status: 400 });
      const staking = { ...base, owner: owner.toLowerCase(), stakingToken, rewardsToken };
      patch = (c) => ({ ...c, staking }); summary = "Staking contract linked"; decision = "Staking contract deployed on Robinhood Chain";
      rationale = `PromisStaking template at ${address}. Stake ${stakingToken.symbol}, earn ${rewardsToken.symbol}. ${NOT_AUDITED}`;
      message = `Staking is deployed at ${address}. I checked the code onchain: it is the tested PromisStaking template, byte for byte. No rewards are running until you fund a period in the Contracts tab.`;
    } else if (kind === "nft") {
      const [name, symbol, maxSupply, maxPerWallet, reserved, owner] = await Promise.all([rd<string>("name"), rd<string>("symbol"), rd<bigint>("maxSupply"), rd<bigint>("maxPerWallet"), rd<bigint>("reserved"), rd<Address>("owner")]);
      const nft = { ...base, owner: owner.toLowerCase(), name: String(name).slice(0, 60), symbol: String(symbol).slice(0, 16), maxSupply: Number(maxSupply), maxPerWallet: Number(maxPerWallet > 1000000n ? 1000000n : maxPerWallet), reserved: Number(reserved) };
      patch = (c) => ({ ...c, nft }); summary = "NFT collection linked"; decision = "NFT collection deployed on Robinhood Chain";
      rationale = `PromisNFT template at ${address}. ${nft.name} (${nft.symbol}), ${nft.maxSupply} tokens, ${nft.reserved} reserved for the owner. ${NOT_AUDITED}`;
      message = `The ${nft.name} collection is deployed at ${address}. I checked the code onchain: it is the tested PromisNFT template, byte for byte. The sale is closed until you open it in the Contracts tab.`;
    } else if (kind === "airdrop") {
      const [tokenAddr, root, deadline, owner] = await Promise.all([rd<Address>("token"), rd<string>("merkleRoot"), rd<bigint>("deadline"), rd<Address>("owner")]);
      const token = await ref(tokenAddr);
      if (!token) return NextResponse.json({ error: "The airdrop token is not a readable ERC-20 token on Robinhood Chain." }, { status: 400 });
      const list = await airdrops.promote(project.id, root, tokenAddr);
      if (!list) return NextResponse.json({ error: "This airdrop was deployed with a different list than the one saved here, so nobody could get a proof from this site. It was not linked." }, { status: 400 });
      const airdrop = { ...base, owner: owner.toLowerCase(), token, root, deadline: Number(deadline), total: list.total, recipients: list.rows.length };
      patch = (c) => ({ ...c, airdrop }); summary = "Airdrop linked"; decision = "Airdrop deployed on Robinhood Chain";
      rationale = `PromisAirdrop template at ${address}. ${airdrop.recipients} wallets, ${token.symbol}. The list is fixed by its Merkle root. ${NOT_AUDITED}`;
      message = `The airdrop is deployed at ${address} for ${airdrop.recipients} wallets. I checked the code onchain: it is the tested PromisAirdrop template, and its list is the one you saved. Nobody can claim until you send the tokens to the contract from the Contracts tab.`;
    } else {
      const [tokenAddr, beneficiary, start, cliff, duration] = await Promise.all([rd<Address>("token"), rd<Address>("beneficiary"), rd<bigint>("start"), rd<bigint>("cliff"), rd<bigint>("duration")]);
      const token = await ref(tokenAddr);
      if (!token) return NextResponse.json({ error: "The locked token is not a readable ERC-20 token on Robinhood Chain." }, { status: 400 });
      const label = (body.data.label || "Locked tokens").replace(/[<>]/g, "");
      const lock = { ...base, label, token, beneficiary: beneficiary.toLowerCase(), start: Number(start), cliff: Number(cliff), duration: Number(duration) };
      patch = (c) => ({ ...c, vesting: [...(c.vesting ?? []), lock] }); summary = `Token lock linked: ${label}`; decision = `Token lock deployed on Robinhood Chain: ${label}`;
      rationale = `PromisVesting template at ${address}. ${token.symbol} for ${lock.beneficiary}, fully unlocked ${new Date((lock.start + (lock.duration || lock.cliff)) * 1000).toISOString().slice(0, 10)}. Nobody can cancel it. ${NOT_AUDITED}`;
      message = `The lock "${label}" is deployed at ${address}. I checked the code onchain: it is the tested PromisVesting template, byte for byte. It is empty until tokens are sent to it. Whatever is sent can only leave on the schedule, to the beneficiary.`;
    }
  } catch { return NextResponse.json({ error: "The new contract could not be read from Robinhood Chain. Try again in a moment." }, { status: 502 }); }

  const cloud = await getCloud(project.id, true).catch(() => null);
  let contracts: ProjectContracts = {};
  await store.updateProject(project.id, project.ownerId, (p: Project) => {
    p.contracts = contracts = patch(p.contracts ?? {});
    const current = p.versions.find((v) => v.n === p.current);
    const cfgPath = current && Object.keys(current.files).find((k) => k.endsWith("promis.config.js"));
    if (current && cfgPath) { // point the site's kit at the real contract in a new version. Free: no model call.
      const n = (p.versions.at(-1)?.n ?? 0) + 1;
      p.versions.push({ ...current, n, at, summary, files: { ...current.files, [cfgPath]: kitConfig(p.token ?? null, contracts, cloud) } });
      p.current = n;
    }
    if (p.dna) p.dna = { ...p.dna, revision: p.dna.revision + 1, decisions: [...p.dna.decisions, { at, decision, rationale }].slice(-60) };
    p.messages.push({ id: newId("msg"), role: "core", text: message, at });
  });
  return NextResponse.json({ kind, contracts, staking: contracts.staking });
}

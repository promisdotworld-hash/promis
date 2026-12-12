import artifact from "@/contracts/PromisStaking.json";
import payArtifact from "@/contracts/PromisPay.json";
import payEthArtifact from "@/contracts/PromisPayEth.json";
import nftArtifact from "@/contracts/PromisNFT.json";
import airdropArtifact from "@/contracts/PromisAirdrop.json";
import vestingArtifact from "@/contracts/PromisVesting.json";
import type { Abi, Hex } from "viem";

/**
 * Contract templates. These are fixed, tested sources compiled once (npm run contracts), never generated per project:
 * the same bytecode for everyone, so Promis can verify a deployment byte for byte.
 * Status: automated tests on a local chain (npm run test:contracts). NOT independently audited.
 */
export const STAKING = {
  name: artifact.contract, compiler: artifact.compiler, sourceSha256: artifact.sourceSha256,
  abi: artifact.abi as Abi, bytecode: artifact.bytecode as Hex, deployedBytecode: artifact.deployedBytecode as Hex,
  sourcePath: "contracts/PromisStaking.sol", source: artifact.source as string, minDuration: 3600, maxDuration: 5 * 365 * 86400,
} as const;

export interface TokenRef { address: string; symbol: string; decimals: number }
export interface ProjectStaking { address: string; owner: string; txHash: string; deployedAt: string; stakingToken: TokenRef; rewardsToken: TokenRef }
export interface ProjectNft { address: string; owner: string; txHash: string; deployedAt: string; name: string; symbol: string; maxSupply: number; maxPerWallet: number; reserved: number }
export interface ProjectAirdrop { address: string; owner: string; txHash: string; deployedAt: string; token: TokenRef; root: string; deadline: number; total: string; recipients: number }
export interface ProjectVesting { address: string; txHash: string; deployedAt: string; label: string; token: TokenRef; beneficiary: string; start: number; cliff: number; duration: number }
/** A contract written in the Studio for this project (AI written, not audited). Only what a page needs is kept here: the rest lives in the Studio document. */
export interface CustomFn { name: string; sel: string; inputs: { name: string; type: string }[]; outputs: string[]; mutability: string }
export interface ProjectCustom { id: string; name: string; summary: string; address: string; owner: string; txHash: string; deployedAt: string; fns: CustomFn[]; reads: { fn: string; label: string; format: string; args?: string[] }[]; actions: { fn: string; label: string; help: string; approve?: { tokenFn: string; amountArg: string } }[] }
export const MAX_CUSTOM = 4;
export interface ProjectContracts { staking?: ProjectStaking; nft?: ProjectNft; airdrop?: ProjectAirdrop; vesting?: ProjectVesting[]; custom?: ProjectCustom[] }
export const MAX_VESTINGS = 12;

/** Payment splitter: burns a fixed share of every payment and forwards the rest to the reserve wallet. Tested, not audited. */
export const PAY = {
  name: payArtifact.contract, compiler: payArtifact.compiler, sourceSha256: payArtifact.sourceSha256,
  abi: payArtifact.abi as Abi, bytecode: payArtifact.bytecode as Hex, deployedBytecode: payArtifact.deployedBytecode as Hex,
  sourcePath: "contracts/PromisPay.sol", source: payArtifact.source as string,
} as const;

/** The same for ETH itself: everything paid is forwarded to the reserve wallet, nothing is burned. Tested, not audited. */
export const PAY_ETH = {
  name: payEthArtifact.contract, compiler: payEthArtifact.compiler, sourceSha256: payEthArtifact.sourceSha256,
  abi: payEthArtifact.abi as Abi, bytecode: payEthArtifact.bytecode as Hex, deployedBytecode: payEthArtifact.deployedBytecode as Hex,
  sourcePath: "contracts/PromisPayEth.sol", source: payEthArtifact.source as string,
} as const;

type Artifact = { contract: string; compiler: string; sourceSha256: string; abi: unknown; bytecode: string; deployedBytecode: string; source: string };
const template = (a: Artifact) => ({ name: a.contract, compiler: a.compiler, sourceSha256: a.sourceSha256, abi: a.abi as Abi, bytecode: a.bytecode as Hex, deployedBytecode: a.deployedBytecode as Hex, sourcePath: `contracts/${a.contract}.sol`, source: a.source });
/** An NFT collection with a public mint paid in ETH. Tested, not audited. */
export const NFT = template(nftArtifact);
/** A token airdrop to a fixed list of wallets, claimed once each until a deadline. Tested, not audited. */
export const AIRDROP = template(airdropArtifact);
/** A token lock or vesting schedule for one beneficiary, with no way to cancel it. Tested, not audited. */
export const VESTING = template(vestingArtifact);
export type TemplateId = "staking" | "nft" | "airdrop" | "vesting";
/** Which template a piece of deployed code is, if any. This is the only way a contract gets linked to a project. */
export function templateOf(code: string | null | undefined): TemplateId | null {
  const c = (code ?? "").toLowerCase();
  return c === STAKING.deployedBytecode.toLowerCase() ? "staking" : c === NFT.deployedBytecode.toLowerCase() ? "nft" : c === AIRDROP.deployedBytecode.toLowerCase() ? "airdrop" : c === VESTING.deployedBytecode.toLowerCase() ? "vesting" : null;
}

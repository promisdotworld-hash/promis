import { VM } from "@ethereumjs/vm";
import { Common, Hardfork } from "@ethereumjs/common";
import { Block } from "@ethereumjs/block";
import { Account, Address, bytesToHex, hexToBytes } from "@ethereumjs/util";
import { decodeErrorResult, decodeFunctionResult, encodeDeployData, encodeFunctionData, type Abi, type Hex } from "viem";

/**
 * A private, in-memory EVM. Contracts written in the Studio are deployed and exercised here before anyone is asked to sign anything.
 * It runs the same bytecode with the same rules as the chain (the Paris rule set the templates are compiled for), but it is a simulation:
 * it proves that the code behaves as the scenarios say, not that the code is safe.
 */
export const ACTORS = { owner: "0x00000000000000000000000000000000000a11ce", alice: "0x00000000000000000000000000000000000b0b01", bob: "0x00000000000000000000000000000000000b0b02", stranger: "0x00000000000000000000000000000000000bad01" } as const;
export type Actor = keyof typeof ACTORS;
const GAS = 12_000_000n;
export interface CallResult { ok: boolean; error: string | null; gas: bigint; result?: unknown; created?: string }

export class Sandbox {
  private constructor(private vm: VM, private time: number, private number: number) {}
  static async create(startTime = 1_800_000_000): Promise<Sandbox> {
    const common = Common.custom({ chainId: 4663, networkId: 4663, name: "sandbox" }, { hardfork: Hardfork.Paris });
    const vm = await VM.create({ common });
    for (const a of Object.values(ACTORS)) await vm.stateManager.putAccount(Address.fromString(a), Account.fromAccountData({ balance: 10n ** 24n }));
    return new Sandbox(vm, startTime, 1);
  }
  /** Moves the clock forward, like waiting on a real chain. */
  warp(seconds: number) { this.time += Math.max(0, Math.floor(seconds)); this.number += 1; }
  get now() { return this.time; }
  private block() { return Block.fromBlockData({ header: { timestamp: BigInt(this.time), number: BigInt(this.number), gasLimit: 30_000_000n } }, { common: this.vm.common }); }
  private explain(data: Uint8Array, abi?: Abi): string {
    if (!data.length) return "reverted";
    const hex = bytesToHex(data) as Hex;
    if (abi) try { const e = decodeErrorResult({ abi, data: hex }); return `${e.errorName}${e.args?.length ? `(${e.args.map(String).join(", ")})` : ""}`; } catch {}
    try { const e = decodeErrorResult({ abi: [{ type: "error", name: "Error", inputs: [{ type: "string", name: "m" }] }, { type: "error", name: "Panic", inputs: [{ type: "uint256", name: "c" }] }], data: hex }); return e.errorName === "Panic" ? `Panic(${e.args?.[0]})` : String(e.args?.[0] ?? "reverted"); } catch {}
    return `reverted (${hex.slice(0, 10)})`;
  }
  private async run(from: string, to: string | undefined, data: Hex, value: bigint, abi?: Abi): Promise<{ ok: boolean; error: string | null; gas: bigint; ret: Uint8Array; created?: string }> {
    const r = await this.vm.evm.runCall({ caller: Address.fromString(from), origin: Address.fromString(from), to: to ? Address.fromString(to) : undefined, data: hexToBytes(data), value, gasLimit: GAS, block: this.block() });
    const err = r.execResult.exceptionError;
    return { ok: !err, error: err ? (err.error === "revert" ? this.explain(r.execResult.returnValue, abi) : err.error) : null, gas: r.execResult.executionGasUsed, ret: r.execResult.returnValue, created: r.createdAddress?.toString() };
  }
  async deploy(from: string, abi: Abi, bytecode: Hex, args: unknown[] = [], value = 0n): Promise<CallResult> {
    let data: Hex; try { data = encodeDeployData({ abi, bytecode, args }); } catch (e) { return { ok: false, error: `The constructor arguments do not fit: ${(e as Error).message.split("\n")[0]}`, gas: 0n }; }
    const r = await this.run(from, undefined, data, value, abi);
    return { ok: r.ok && !!r.created, error: r.error, gas: r.gas, created: r.created };
  }
  /** Sends a transaction: state changes are kept when it succeeds. */
  async send(from: string, to: string, abi: Abi, functionName: string, args: unknown[] = [], value = 0n): Promise<CallResult> {
    let data: Hex; try { data = encodeFunctionData({ abi, functionName, args }); } catch (e) { return { ok: false, error: `The arguments do not fit ${functionName}: ${(e as Error).message.split("\n")[0]}`, gas: 0n }; }
    const r = await this.run(from, to, data, value, abi);
    let result: unknown; if (r.ok && r.ret.length) try { result = decodeFunctionResult({ abi, functionName, data: bytesToHex(r.ret) as Hex }); } catch {}
    return { ok: r.ok, error: r.error, gas: r.gas, result };
  }
  /** Reads without changing anything. */
  async read(to: string, abi: Abi, functionName: string, args: unknown[] = [], from: string = ACTORS.stranger): Promise<CallResult> {
    await this.vm.stateManager.checkpoint();
    try { return await this.send(from, to, abi, functionName, args); } finally { await this.vm.stateManager.revert(); }
  }
  /** Tries a transaction and undoes it whatever happens. Used to find out who is allowed to do what. */
  async probe(from: string, to: string, abi: Abi, functionName: string, args: unknown[] = [], value = 0n): Promise<CallResult> {
    await this.vm.stateManager.checkpoint();
    try { return await this.send(from, to, abi, functionName, args, value); } finally { await this.vm.stateManager.revert(); }
  }
  /** Sends plain ETH, the way a wallet transfer does. */
  async transfer(from: string, to: string, value: bigint): Promise<CallResult> { const r = await this.run(from, to, "0x", value); return { ok: r.ok, error: r.error, gas: r.gas }; }
  async balance(address: string): Promise<bigint> { return (await this.vm.stateManager.getAccount(Address.fromString(address)))?.balance ?? 0n; }
  async codeSize(address: string): Promise<number> { return (await this.vm.stateManager.getContractCode(Address.fromString(address))).length; }
}

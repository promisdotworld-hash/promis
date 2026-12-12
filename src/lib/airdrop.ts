import { store } from "./store";
import { buildTree, type Recipient } from "./merkle";

/**
 * The list behind a project's airdrop. A draft is saved when the creator pastes the list, and becomes the live list only when a contract
 * holding exactly that list's root is linked. The published site reads proofs from the live list.
 */
export interface AirdropList { root: string; token: string; decimals: number; symbol: string; total: string; rows: [string, string][]; savedAt: string } // rows: [wallet, amount in wei]
const PID = /^[a-z0-9_]{6,48}$/;
const key = (pid: string, which: "draft" | "live") => { if (!PID.test(pid)) throw new Error("invalid id"); return `cloud/${pid}/airdrop-${which}.json`; };
const trees = new Map<string, ReturnType<typeof buildTree>>(); // by root, per instance: building a large tree costs a moment

export const airdrops = {
  async saveDraft(pid: string, token: { address: string; decimals: number; symbol: string }, list: Recipient[]): Promise<AirdropList> {
    const tree = buildTree(list);
    const doc: AirdropList = { root: tree.root, token: token.address.toLowerCase(), decimals: token.decimals, symbol: token.symbol, total: tree.total.toString(), rows: list.map((r) => [r.account.toLowerCase(), r.amount.toString()]), savedAt: new Date().toISOString() };
    await store.putDoc(key(pid, "draft"), doc);
    return doc;
  },
  draft: (pid: string) => store.getDoc<AirdropList>(key(pid, "draft")),
  live: (pid: string) => store.getDoc<AirdropList>(key(pid, "live")),
  /** Called when a deployed contract was read from chain: its root and token must be the draft's. */
  async promote(pid: string, root: string, token: string): Promise<AirdropList | null> {
    const d = await this.draft(pid);
    if (!d || d.root.toLowerCase() !== root.toLowerCase() || d.token !== token.toLowerCase()) return null;
    await store.putDoc(key(pid, "live"), d);
    return d;
  },
  /** A wallet's entry in the live list, with the proof the contract asks for. */
  async entry(pid: string, account: string): Promise<{ list: AirdropList; amount: string; proof: string[] } | { list: AirdropList | null; amount: null }> {
    const list = await this.live(pid);
    if (!list) return { list: null, amount: null };
    let tree = trees.get(list.root);
    if (!tree) { tree = buildTree(list.rows.map(([a, v]) => ({ account: a, amount: BigInt(v) }))); trees.set(list.root, tree); if (trees.size > 20) trees.delete(trees.keys().next().value as string); }
    const hit = tree.proofOf(account);
    return hit ? { list, amount: hit.amount.toString(), proof: hit.proof } : { list, amount: null };
  },
};

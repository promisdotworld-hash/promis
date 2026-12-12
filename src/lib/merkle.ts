import { concat, encodeAbiParameters, isAddress, keccak256, parseUnits, type Hex } from "viem";

/**
 * The airdrop list as a Merkle tree, matching contracts/PromisAirdrop.sol: a leaf is the double hash of (address, amount),
 * pairs are hashed in sorted order, and a node without a partner moves up unchanged.
 */
export interface Recipient { account: string; amount: bigint }
export const MAX_RECIPIENTS = 20000;
export const leafOf = (account: string, amount: bigint): Hex => keccak256(keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account as Hex, amount])));
const pair = (a: Hex, b: Hex): Hex => keccak256(a.toLowerCase() <= b.toLowerCase() ? concat([a, b]) : concat([b, a]));

export function buildTree(list: Recipient[]): { root: Hex; total: bigint; proofOf: (account: string) => { amount: bigint; proof: Hex[] } | null } {
  if (!list.length) throw new Error("The list is empty.");
  const rows = list.map((r) => ({ account: r.account.toLowerCase(), amount: r.amount, leaf: leafOf(r.account, r.amount) })).sort((a, b) => (a.leaf < b.leaf ? -1 : a.leaf > b.leaf ? 1 : 0));
  const layers: Hex[][] = [rows.map((r) => r.leaf)];
  while (layers.at(-1)!.length > 1) {
    const cur = layers.at(-1)!, next: Hex[] = [];
    for (let i = 0; i < cur.length; i += 2) next.push(i + 1 < cur.length ? pair(cur[i], cur[i + 1]) : cur[i]);
    layers.push(next);
  }
  const index = new Map(rows.map((r, i) => [r.account, i]));
  return {
    root: layers.at(-1)![0], total: rows.reduce((s, r) => s + r.amount, 0n),
    proofOf(account) {
      let i = index.get(account.toLowerCase());
      if (i === undefined) return null;
      const amount = rows[i].amount, proof: Hex[] = [];
      for (let l = 0; l < layers.length - 1; l++) { const sib = i ^ 1; if (sib < layers[l].length) proof.push(layers[l][sib]); i >>= 1; }
      return { amount, proof };
    },
  };
}

/** Reads a pasted list: one wallet and one amount per line, separated by a comma, semicolon, tab or space. Amounts are in whole tokens. */
export function parseRecipients(text: string, decimals: number): { ok: true; list: Recipient[] } | { ok: false; error: string } {
  const sums = new Map<string, bigint>(); let n = 0;
  for (const raw of text.split(/\r?\n/)) {
    n++;
    const line = raw.trim();
    if (!line || line.startsWith("#") || /^(address|wallet)\b/i.test(line)) continue;
    const parts = line.split(/[\s,;]+/).filter(Boolean);
    if (parts.length !== 2) return { ok: false, error: `Line ${n}: write a wallet address and an amount.` };
    const [account, amountText] = parts;
    if (!isAddress(account, { strict: false })) return { ok: false, error: `Line ${n}: "${account.slice(0, 50)}" is not a wallet address.` };
    if (!/^\d+(\.\d+)?$/.test(amountText)) return { ok: false, error: `Line ${n}: "${amountText.slice(0, 30)}" is not an amount. Use digits and a dot, like 1500.5` };
    if ((amountText.split(".")[1] ?? "").length > decimals) return { ok: false, error: `Line ${n}: the token has ${decimals} decimals, the amount has more.` };
    const amount = parseUnits(amountText, decimals);
    if (amount <= 0n) return { ok: false, error: `Line ${n}: the amount must be more than zero.` };
    const key = account.toLowerCase();
    if (/^0x0{40}$/.test(key)) return { ok: false, error: `Line ${n}: the zero address cannot receive tokens.` };
    sums.set(key, (sums.get(key) ?? 0n) + amount); // a wallet listed twice gets the sum, once
    if (sums.size > MAX_RECIPIENTS) return { ok: false, error: `A list can hold ${MAX_RECIPIENTS.toLocaleString("en-US")} wallets.` };
  }
  if (!sums.size) return { ok: false, error: "The list is empty." };
  return { ok: true, list: [...sums].map(([account, amount]) => ({ account, amount })) };
}

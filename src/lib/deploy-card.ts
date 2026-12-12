/**
 * Deploy cards: a contract Promis prepares in the chat with concrete values for the project. The creator reviews the values,
 * sees the network fee and signs with their own wallet in the card. Promis never deploys by itself and never holds keys.
 * Shared by the advise route (which writes the card) and the chat (which shows and signs it), so both validate the same way.
 */

/** Contracts Promis wrote and tested ahead of time. A card can hold one of these instead of a request. */
export const READY_MADE = ["fairlaunch", "guardedtoken", "pool", "tokenlock", "crowdfund", "splitter", "raffle"];
export type CardKind = "staking" | "nft" | "vesting" | "airdrop" | "studio" | "token";
export const CARD_KINDS: readonly CardKind[] = ["staking", "nft", "vesting", "airdrop", "studio", "token"];
export interface DeployCard {
  kind: CardKind;
  /** The proposed values, as form text. Keys depend on kind: see FIELDS. */
  v: Record<string, string>;
  /** The change request that binds the contract into the site once it is linked. */
  after: string;
}
export interface CardField { key: string; label: string; hint?: string; mode?: "decimal" | "numeric"; address?: boolean; options?: string[]; area?: boolean; wide?: boolean }

export const FIELDS: Record<CardKind, CardField[]> = {
  staking: [
    { key: "stakingToken", label: "Token people stake", address: true },
    { key: "rewardsToken", label: "Token paid as rewards", address: true },
  ],
  nft: [
    { key: "name", label: "Collection name" },
    { key: "symbol", label: "Symbol" },
    { key: "supply", label: "Supply", mode: "numeric" },
    { key: "price", label: "Price (ETH)", mode: "decimal" },
    { key: "perWallet", label: "Per wallet", mode: "numeric" },
    { key: "reserved", label: "Reserved for you", mode: "numeric" },
  ],
  vesting: [
    { key: "label", label: "Name" },
    { key: "token", label: "Token", address: true },
    { key: "beneficiary", label: "Unlocks to wallet", address: true },
    { key: "lockKind", label: "Type", options: ["vesting", "lock"] },
    { key: "cliffDays", label: "Cliff (days)", mode: "numeric" },
    { key: "durationDays", label: "Vesting (days)", mode: "numeric" },
  ],
  airdrop: [
    { key: "token", label: "Token to give out", address: true },
    { key: "days", label: "Open for (days)", mode: "numeric" },
    { key: "list", label: "Wallets and amounts", area: true, hint: "One wallet and one amount per line, in whole tokens." },
  ],
  studio: [
    { key: "request", label: "What the contract does", area: true },
  ],
  token: [
    { key: "name", label: "Name", wide: true },
    { key: "symbol", label: "Ticker" },
    { key: "tax", label: "Creator tax (%)", mode: "decimal" },
    { key: "description", label: "Description", area: true },
  ],
};

export const TITLE: Record<CardKind, string> = { staking: "Staking", nft: "NFT collection", vesting: "Token lock", airdrop: "Airdrop", studio: "Custom contract", token: "Token launch" };
/** What the owner can and cannot do, in one or two sentences, shown on the card before anyone signs. */
export const POWERS: Record<CardKind, string> = {
  staking: "Stakers can always withdraw. You fund rewards up front and can reclaim rewards nobody earned. Nobody can move, freeze or tax staked tokens.",
  nft: "The sale starts closed. You can open and close it, change the price and withdraw the ETH. Nobody can raise the supply or take anyone's token.",
  vesting: "Whatever is sent to it can only leave on this schedule, to the wallet above. Nobody can cancel it, not even you.",
  airdrop: "Each listed wallet claims its own amount on your site and pays its own fee. The list can never change. After the deadline you can take back what nobody claimed.",
  studio: "Written by AI for this project, compiled and run through scenarios on a private chain before you can deploy it. It has not been audited: passing the checks does not mean it is safe.",
  token: "1,000,000,000 tokens, fixed forever, sold on a Pons bonding curve. Name and ticker can never change. The contracts are Pons V2, not Promis, and Pons says its audits are still in progress.",
};
/** For someone who has never done this: what it is and what will happen, in plain words. */
export const EXPLAIN: Record<CardKind, string> = {
  staking: "Staking lets holders lock your token in a contract and earn more of it over time. You decide how many reward tokens to put in and for how long. It is a common way to reward people who hold instead of sell.",
  nft: "An NFT collection is a set of numbered, unique tokens people can buy (mint) from your site. Each one gets its own artwork. The money from the sale stays in the contract until you withdraw it.",
  vesting: "A token lock keeps tokens out of reach until a date, for example team tokens. Holders can check it onchain, which builds trust because nobody can sell those tokens early.",
  airdrop: "An airdrop gives tokens to a list of wallets for free. You deploy it once and send the tokens to it; each person then claims their share on your site.",
  studio: "A custom contract is a program on the blockchain written for your idea, such as a crowdfund, a membership or a vote. Once deployed, it runs by itself and nobody can change it.",
  token: "Launching creates your token on Robinhood Chain. Anyone can buy it from a bonding curve: the price rises as people buy. When enough has been raised it moves to an open market (graduates). You can earn a small tax on trades if you set one.",
};
/** For someone without a wallet yet. */
export const WALLET_HELP = ["A wallet is a browser extension that holds your account and signs for you. Rabby and MetaMask are common choices.", "Install one, create a new wallet and write the recovery phrase on paper. Never type it into a website, including this one.", "Put a little ETH in it on Robinhood Chain for the network fee. The card shows the exact fee before you sign."];

const ADDR = /^0x[a-fA-F0-9]{40}$/;
const whole = (s: string) => /^\d+$/.test(s);
const num = (s: string) => (whole(s) ? Number(s) : NaN);

/** Problems with the values, in plain words. Empty when the card can be reviewed. */
export function cardProblems(card: DeployCard): string[] {
  const v = card.v, out: string[] = [];
  if (card.kind === "staking") {
    if (!ADDR.test(v.stakingToken ?? "")) out.push("The token people stake needs an address.");
    if (!ADDR.test(v.rewardsToken ?? "")) out.push("The rewards token needs an address.");
  } else if (card.kind === "nft") {
    if (!(v.name ?? "").trim()) out.push("The collection needs a name.");
    if (!/^[A-Za-z0-9]{1,12}$/.test(v.symbol ?? "")) out.push("The symbol is 1 to 12 letters or digits.");
    const s = num(v.supply ?? ""); if (!(s >= 1 && s <= 100000)) out.push("Supply is 1 to 100,000.");
    if (!/^\d*\.?\d+$/.test(v.price ?? "") || (v.price ?? "").replace(".", "").length > 20) out.push("The price is a number of ETH, 0 for free.");
    const w = num(v.perWallet ?? ""); if (!(w >= 1)) out.push("The limit per wallet is at least 1.");
    const r = num(v.reserved ?? ""); if (!(r >= 0) || r > s) out.push("The reserve cannot be larger than the supply.");
  } else if (card.kind === "airdrop") {
    if (!ADDR.test(v.token ?? "")) out.push("The airdrop needs a token address.");
    const d = num(v.days ?? ""); if (!(d >= 2 && d <= 729)) out.push("It can be open for 2 to 729 days.");
    if (!(v.list ?? "").trim()) out.push("Add the wallets and amounts, one per line.");
  } else if (card.kind === "studio") {
    if ((v.request ?? "").trim().length < 12) out.push("Describe what the contract should do in a sentence or more.");
  } else if (card.kind === "token") {
    if (!(v.name ?? "").trim()) out.push("The token needs a name.");
    if (!/^[A-Za-z0-9]{2,10}$/.test(v.symbol ?? "")) out.push("The ticker is 2 to 10 letters or digits.");
    if (!/^\d*\.?\d+$/.test(v.tax ?? "") || Number(v.tax) < 0 || Number(v.tax) > 100) out.push("The tax is a percentage, 0 for none.");
  } else {
    if (!(v.label ?? "").trim()) out.push("The lock needs a name.");
    if (!ADDR.test(v.token ?? "")) out.push("The lock needs a token address.");
    if (!ADDR.test(v.beneficiary ?? "")) out.push("Say which wallet receives the tokens.");
    const c = num(v.cliffDays ?? ""), d = num(v.durationDays ?? "");
    if (v.lockKind === "lock") { if (!(c >= 1 && c <= 3650)) out.push("A lock lasts 1 to 3650 days."); }
    else { if (!(d >= 1 && d <= 3650)) out.push("Vesting runs 1 to 3650 days."); if (!(c >= 0) || c > d) out.push("The cliff cannot be longer than the vesting."); }
  }
  return out;
}

const AFTER: Record<CardKind, string> = {
  staking: "Add a staking section to the site using the kit's real staking bindings: live total staked, rewards per day, period end, the connected wallet's staked balance and earned rewards, stake and unstake forms, claim and unstake all buttons, one status line, plus the designed not live state. Keep the existing art direction and make the section feel like a centerpiece.",
  nft: "Add a mint section for the project's NFT collection using the kit's real NFT bindings: collection name, minted of supply with the nft-progress bar, price, sale state, the mint form with quantity, total cost and one status line (style its open, closed and sold-out states), how many the connected wallet owns, and the nft-gallery of the latest mints with a designed empty state. Include the designed not live state. Keep the existing art direction and make the mint the centerpiece of the page.",
  airdrop: "Add a claim page section for the project's airdrop using the kit's real airdrop bindings: token, total, number of wallets, how much is claimed so far and the deadline; the airdrop-box with a designed look for every state (disconnected, eligible, claimed, not-listed, ended, unavailable), the wallet's amount, the claim button and one status line; plus the airdrop-check form so anyone can look up a wallet without connecting. Include the designed not live state. Keep the existing art direction.",
  studio: "Add the project's custom contract to the site using the kit's contract bindings (contract-live, contract-not-live, contract-read, contract-call): show its values and offer its actions to visitors, on its own page if the home page would get crowded. State next to the actions, in plain words, that the contract was written by AI and has not been audited. Keep the existing art direction.",
  token: "The project's token is live: bind it into the site with the kit's real token bindings (price, bonding curve progress, a buy form, a price chart, recent trades, top holders and holder count), and switch every section that showed a waiting or not live state for the token to live. Keep the existing art direction.",
  vesting: "Add a transparency section that lists every token lock from window.PROMIS.vesting: its name, the token, the wallet it unlocks to, the cliff and full unlock dates computed from start, cliff and duration, and a link to each contract on the explorer, so holders can check that these tokens are locked. Keep the existing art direction.",
};

export interface CardContext { name: string; description?: string; token: string | null; has: { staking: boolean; nft: boolean; vestings: number; airdrop?: boolean; studio?: number }; maxVestings: number; maxStudio?: number }
const str = (x: unknown, max = 60) => (x == null ? "" : String(x)).trim().slice(0, max);
const intIn = (x: unknown, lo: number, hi: number, dflt: number) => { const n = Math.round(Number(x)); return String(Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt); };
const addr = (x: unknown, dflt: string | null) => { const s = str(x, 42); return ADDR.test(s) ? s : dflt ?? ""; };

/**
 * Turns what the model proposed into a card with safe, complete values. Returns null when there is nothing to deploy:
 * an unknown kind, or a template the project already has.
 */
export function cardOf(raw: unknown, ctx: CardContext): DeployCard | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kind = CARD_KINDS.find((k) => k === r.kind);
  if (!kind) return null;
  if ((kind === "staking" && ctx.has.staking) || (kind === "nft" && ctx.has.nft) || (kind === "vesting" && ctx.has.vestings >= ctx.maxVestings)) return null;
  if ((kind === "token" && ctx.token) || (kind === "airdrop" && ctx.has.airdrop) || (kind === "studio" && (ctx.has.studio ?? 0) >= (ctx.maxStudio ?? 4))) return null;
  const after = str(r.after, 900) || AFTER[kind];
  if (kind === "staking") {
    const stakingToken = addr(r.staking_token, ctx.token);
    return { kind, after, v: { stakingToken, rewardsToken: addr(r.rewards_token, stakingToken || ctx.token) } };
  }
  if (kind === "airdrop") {
    const list = String(r.list ?? "").split(/\r?\n/).map((l) => l.trim()).filter((l) => /^0x[a-fA-F0-9]{40}\s*[,;\s]\s*\d+(\.\d+)?$/.test(l)).slice(0, 500).join("\n");
    return { kind, after, v: { token: addr(r.token, ctx.token), days: intIn(r.days, 2, 729, 30), list } };
  }
  if (kind === "studio") {
    const request = str(r.request, 1500), blueprint = READY_MADE.includes(String(r.blueprint ?? "")) ? String(r.blueprint) : "";
    if (blueprint) return { kind, after, v: { request: request || `Promis blueprint: ${blueprint}`, blueprint } };
    return request.length >= 12 ? { kind, after, v: { request } } : null;
  }
  if (kind === "token") {
    const name = (str(r.name, 32) || ctx.name.slice(0, 32)).replace(/[<>"]/g, "");
    const tax = Number(String(r.tax_percent ?? "0").replace(",", "."));
    return { kind, after, v: {
      name, symbol: (str(r.symbol, 10) || name).replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toUpperCase() || "TOKEN",
      tax: String(Number.isFinite(tax) && tax >= 0 ? Math.min(tax, 100) : 0), description: (str(r.description, 280) || (ctx.description ?? "").slice(0, 280)).replace(/[<>]/g, ""),
    } };
  }
  if (kind === "nft") {
    const supply = intIn(r.supply, 1, 100000, 1000), price = str(r.price_eth, 22).replace(",", ".");
    return { kind, after, v: {
      name: (str(r.name, 40) || ctx.name.slice(0, 40)).replace(/[<>"]/g, ""),
      symbol: (str(r.symbol, 12) || ctx.name).replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase() || "NFT",
      supply, price: /^\d*\.?\d+$/.test(price) ? price : "0.01",
      perWallet: intIn(r.per_wallet, 1, 100000, 5), reserved: String(Math.min(Number(supply), Number(intIn(r.reserved, 0, 100000, 0)))),
    } };
  }
  const lockKind = r.lock_kind === "lock" ? "lock" : "vesting";
  const durationDays = lockKind === "lock" ? "0" : intIn(r.duration_days, 1, 3650, 365);
  return { kind, after, v: {
    label: (str(r.label, 40) || "Team tokens").replace(/[<>"]/g, ""), token: addr(r.token, ctx.token), beneficiary: addr(r.beneficiary, null), lockKind,
    cliffDays: lockKind === "lock" ? intIn(r.cliff_days, 1, 3650, 180) : String(Math.min(Number(durationDays), Number(intIn(r.cliff_days, 0, 3650, 90)))),
    durationDays,
  } };
}

/** The tool schema for the model: what it may propose. */
export const DEPLOY_SCHEMA = {
  type: "object",
  description: "When the creator wants something deployed or launched, or asks how to: the values you propose for THIS project. Promis shows them as a card in the chat with the fee and a button; the creator can edit every value and signs with their own wallet. Leave out a value you cannot know (a wallet address the creator never gave). Token addresses default to the project's own token.",
  required: ["kind"],
  properties: {
    kind: { type: "string", enum: [...CARD_KINDS] },
    staking_token: { type: "string", description: "staking: token address, only if it is not the project's token" },
    rewards_token: { type: "string", description: "staking: token address, only if it is not the project's token" },
    name: { type: "string", description: "nft: collection name" }, symbol: { type: "string", description: "nft: 1 to 12 letters" },
    supply: { type: "integer", description: "nft: 1 to 100000" }, price_eth: { type: "string", description: "nft: price per mint in ETH, \"0\" for free" },
    per_wallet: { type: "integer" }, reserved: { type: "integer", description: "nft: tokens reserved for the creator" },
    label: { type: "string", description: "vesting: what is locked, e.g. Team tokens" }, token: { type: "string", description: "vesting: token address, only if not the project's token" },
    beneficiary: { type: "string", description: "vesting: the wallet that receives the tokens, only if the creator gave it" },
    lock_kind: { type: "string", enum: ["vesting", "lock"], description: "vesting unlocks gradually after the cliff, lock releases everything at the end of the cliff" },
    cliff_days: { type: "integer" }, duration_days: { type: "integer" },
    days: { type: "integer", description: "airdrop: how many days wallets can claim, 2 to 729" },
    list: { type: "string", description: "airdrop: only wallets and amounts the creator gave you, one \"0x..., amount\" per line. Never invent wallets." },
    blueprint: { type: "string", enum: READY_MADE, description: "studio: use a ready made, already tested Promis contract when one fits exactly, instead of request. fairlaunch: a token sale nobody can snipe (one window, same price for everyone, cap per wallet, refunds if the minimum is missed). guardedtoken: a fixed supply token with no trading before launch and a wallet limit for the first minutes. pool: a liquidity pool for a token against ETH with a 0.3% fee for providers, no owner, and a built in lock so a project can lock its own liquidity. tokenlock: lock any token until a date (team tokens, treasury). crowdfund: raise ETH toward a goal with refunds. splitter: share incoming ETH between wallets. raffle: tickets and one winner." },
    request: { type: "string", description: "studio: exactly what the custom contract must do, who may do what, limits and edge cases, in plain sentences. Promis writes, compiles and tests it from this." },
    description: { type: "string", description: "token: one or two sentences for the launchpad" },
    tax_percent: { type: "number", description: "token: creator tax on trades in percent, usually 0 to 1. Pons sets the maximum." },
    after: { type: "string", description: "The change request that adds it to the site once deployed, one or two sentences." },
  },
} as const;

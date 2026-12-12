"use client";
import { useCallback, useEffect, useState } from "react";
import { encodeDeployData, erc20Abi, formatEther, isAddress, parseEther, parseUnits, type Abi, type Address, type Hex } from "viem";
import { explorerAddress, explorerTx, short } from "@/lib/chain";
import { NFT, AIRDROP, VESTING, MAX_VESTINGS, type ProjectVesting, type TokenRef } from "@/lib/contracts";
import { connectWallet, publicClient, walletClient, useWallet } from "@/lib/wallet";
import { field, Row, msg, fmt, AUDIT, lookup, TokenField } from "./Contracts";
import type { Project } from "./types";

type PanelProps = { project: Project; onChanged: () => void; onAddToSite: (instruction: string) => void; canBuild: boolean };
type Template = { name: string; abi: Abi; bytecode: Hex; compiler: string };
export const Shell = ({ children }: { children: React.ReactNode }) => <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">{children}</div></div>;
export const Stat = ({ k, children }: { k: string; children: React.ReactNode }) => <div><dt className="label">{k}</dt><dd className="mt-1.5 font-mono text-sm">{children}</dd></div>;
const date = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const whole = (v: string) => /^\d+$/.test(v);

/** The signed in wallet, connected in the browser. Every action in these panels is sent by it. */
export function useAccount() {
  const session = useWallet();
  const account = useCallback(async () => {
    const a = (await connectWallet()) as Address;
    if (session.address !== a.toLowerCase()) { const s = await session.connect(); if (!s) throw new Error("Sign in with this wallet to continue."); }
    return a;
  }, [session]);
  return { address: session.address, account };
}
/** One owner action at a time: simulated first, so a call that would revert never reaches the wallet. */
export function useAct(after: () => void) {
  const { account } = useAccount();
  const [busy, setBusy] = useState<string | null>(null); const [note, setNote] = useState<string | null>(null);
  const run = async (label: string, done: string, call: (a: Address) => Promise<Hex>) => {
    setNote(null);
    try {
      const a = await account(); setBusy(`${label}: confirm in your wallet`);
      const h = await call(a); setBusy("Waiting for confirmation");
      const r = await publicClient.waitForTransactionReceipt({ hash: h });
      if (r.status !== "success") throw new Error("The transaction reverted.");
      setNote(done); after();
    } catch (e) { setNote(msg(e)); } finally { setBusy(null); }
  };
  const write = (address: string, abi: Abi, functionName: string, args: unknown[] = [], value?: bigint) => async (a: Address) => {
    const { request } = await publicClient.simulateContract({ address: address as Address, abi, functionName, args, account: a, value });
    return walletClient(a).writeContract(request);
  };
  return { busy, note, run, write, status: <p role="status" className="mt-4 min-h-5 font-mono text-xs text-dim">{busy ?? note ?? ""}</p> };
}

export type DeployStage = "form" | "confirm" | "wallet" | "mining" | "verifying" | "error";
/** Estimate, deploy from the creator's wallet, then linking: Promis reads the new contract from chain and checks its code. */
export function useDeploy(projectId: string, template: Template, onLinked: (j: { kind?: string; contracts?: unknown }) => void) {
  const { account } = useAccount();
  const [stage, setStage] = useState<DeployStage>("form");
  const [error, setError] = useState<string | null>(null); const [hash, setHash] = useState<string | null>(null); const [cost, setCost] = useState<string | null>(null);
  async function estimate(args: (owner: Address) => unknown[] | Promise<unknown[]>) {
    setError(null);
    try {
      const a = await account();
      const data = encodeDeployData({ abi: template.abi, bytecode: template.bytecode, args: await args(a) });
      const [gas, price, balance] = await Promise.all([publicClient.estimateGas({ account: a, data }), publicClient.getGasPrice(), publicClient.getBalance({ address: a })]);
      if (balance < gas * price) throw new Error(`The network fee is about ${Number(formatEther(gas * price)).toFixed(6)} ETH and this wallet holds ${Number(formatEther(balance)).toFixed(6)} ETH on Robinhood Chain. Add a little ETH to it first.`);
      setCost(formatEther(gas * price)); setStage("confirm");
    } catch (e) { setError(msg(e)); setStage("error"); }
  }
  async function deploy(args: (owner: Address) => unknown[] | Promise<unknown[]>, label?: string) {
    setError(null); setStage("wallet");
    try {
      const a = await account();
      const tx = await walletClient(a).deployContract({ abi: template.abi, bytecode: template.bytecode, args: await args(a) });
      setHash(tx); setStage("mining");
      const receipt = await publicClient.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction reverted. No contract was created.");
      setStage("verifying");
      const res = await fetch(`/api/projects/${projectId}/contracts`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ txHash: tx, label }) });
      const j = await res.json();
      if (!res.ok) throw new Error(`Contract deployed, but linking failed: ${j.error} Transaction ${tx}`);
      setStage("form"); setHash(null); onLinked(j);
    } catch (e) { setError(msg(e)); setStage("error"); }
  }
  return { stage, setStage, error, hash, cost, estimate, deploy };
}

/** Form, review, deploy from the creator's wallet, then linking. */
export function DeployFlow({ project, onChanged, template, args, valid, review, label, button = "Review deployment", children }: { project: Project; onChanged: () => void; template: Template; args: (owner: Address) => unknown[] | Promise<unknown[]>; valid: boolean; review: [string, React.ReactNode][]; label?: string; button?: string; children: React.ReactNode }) {
  const d = useDeploy(project.id, template, () => onChanged());
  const { stage, error, hash, cost, setStage } = d;
  const estimate = () => d.estimate(args), deploy = () => d.deploy(args, label);
  if (stage === "form" || stage === "error") return (
    <form className="mt-9 space-y-5" onSubmit={(e) => { e.preventDefault(); if (valid) estimate(); }}>
      {children}
      {error && <p role="alert" className="break-words text-xs leading-relaxed text-ink">{error}</p>}
      <button className="btn btn-solid" disabled={!valid}>{button}</button>
      <p className="text-xs leading-relaxed text-faint">{AUDIT}</p>
    </form>
  );
  if (stage === "confirm") return (
    <div className="mt-9">
      <dl className="border-t border-line">{review.map(([k, v]) => <Row key={k} k={k}>{v}</Row>)}<Row k="Owner">your wallet</Row><Row k="Network">Robinhood Chain mainnet</Row><Row k="Estimated gas cost">{cost ? `${Number(cost).toFixed(6)} ETH` : "-"}</Row></dl>
      <p className="mt-6 text-xs leading-relaxed text-dim">This is a real mainnet transaction and cannot be undone. {AUDIT}</p>
      <div className="mt-6 flex gap-2"><button className="btn btn-solid" onClick={deploy}>Deploy with my wallet</button><button className="btn" onClick={() => setStage("form")}>Back</button></div>
    </div>
  );
  return (
    <div className="mt-10" role="status">
      <div className="label flex items-center gap-2"><span className="live-dot" />{stage === "wallet" ? "Confirm in your wallet" : stage === "mining" ? "Deploying on Robinhood Chain" : "Verifying the bytecode onchain"}</div>
      {hash && <p className="mt-4 font-mono text-xs text-dim"><a className="underline-offset-4 hover:underline" href={explorerTx(hash)} target="_blank" rel="noreferrer">{hash}</a></p>}
      <p className="mt-4 text-xs text-faint">Keep this tab open.</p>
    </div>
  );
}
export const Text = ({ label, value, onChange, hint, placeholder, mode }: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string; mode?: "decimal" | "numeric" }) => (
  <label className="block"><span className="label">{label}</span><input className={field} value={value} inputMode={mode} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false} />{hint && <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-faint">{hint}</span>}</label>
);
const Verified = ({ name, compiler, children }: { name: string; compiler: string; children: React.ReactNode }) => <p className="mt-8 text-xs leading-relaxed text-faint">Verified onchain by Promis: the code at this address equals the {name} template byte for byte (solc {compiler.split("+")[0]}, optimizer 200, paris). {children} Source and ABI are in the zip export. {AUDIT}</p>;
/** Sends exactly `wei` of a token from the creator's wallet to a contract. */
const transfer = (token: string, to: string, wei: bigint) => async (a: Address) => {
  const bal = await publicClient.readContract({ address: token as Address, abi: erc20Abi, functionName: "balanceOf", args: [a] });
  if (bal < wei) throw new Error("This wallet does not hold that many tokens.");
  return walletClient(a).writeContract({ address: token as Address, abi: erc20Abi, functionName: "transfer", args: [to as Address, wei] });
};

// ---------------- NFT collection ----------------
export function NftPanel({ project, onChanged, onAddToSite, canBuild }: PanelProps) {
  const { address: me } = useAccount();
  const nft = project.contracts?.nft;
  const [siteUrl, setSiteUrl] = useState<string | null>(null);
  useEffect(() => { fetch(`/api/projects/${project.id}/cloud`, { cache: "no-store" }).then((r) => r.json()).then((j) => setSiteUrl(j.url ?? null)).catch(() => {}); }, [project.id, project.site?.slug]);
  const home = siteUrl ? `${siteUrl}/api/nft/` : "";

  const [live, setLive] = useState<{ minted: bigint; price: bigint; open: boolean; left: bigint; reservedMinted: bigint; base: string; frozen: boolean; balance: bigint } | null>(null);
  const read = useCallback(() => {
    if (!nft) return;
    const address = nft.address as Address, c = <T,>(functionName: string) => publicClient.readContract({ address, abi: NFT.abi, functionName }) as Promise<T>;
    Promise.all([c<bigint>("totalSupply"), c<bigint>("price"), c<boolean>("saleOpen"), c<bigint>("publicRemaining"), c<bigint>("reservedMinted"), c<string>("baseURI"), c<boolean>("metadataFrozen"), publicClient.getBalance({ address })])
      .then(([minted, price, open, left, reservedMinted, base, frozen, balance]) => setLive({ minted, price, open, left, reservedMinted, base, frozen, balance })).catch(() => {});
  }, [nft]);
  useEffect(() => { read(); const id = setInterval(read, 15000); return () => clearInterval(id); }, [read]);
  const act = useAct(read);
  const [newPrice, setNewPrice] = useState(""); const [to, setTo] = useState(""); const [qty, setQty] = useState("1"); const [base, setBase] = useState("");

  // deploy form
  const [name, setName] = useState(project.name.slice(0, 40)); const [symbol, setSymbol] = useState(project.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase() || "NFT");
  const [supply, setSupply] = useState("1000"); const [price, setPrice] = useState("0.01"); const [perWallet, setPerWallet] = useState("5"); const [reserved, setReserved] = useState("0");
  const okPrice = /^\d*\.?\d+$/.test(price) && price.replace(".", "").length <= 20;
  const valid = name.trim().length > 0 && /^[A-Za-z0-9]{1,12}$/.test(symbol) && whole(supply) && Number(supply) >= 1 && Number(supply) <= 100000 && okPrice && whole(perWallet) && Number(perWallet) >= 1 && whole(reserved) && Number(reserved) <= Number(supply);

  if (nft) {
    const isOwner = me === nft.owner, reserveLeft = live ? BigInt(nft.reserved) - live.reservedMinted : 0n;
    const wrongHome = !!live && !!home && live.base !== home && !live.frozen && /\/api\/nft\/$/.test(live.base);
    const okNew = /^\d*\.?\d+$/.test(newPrice), okMint = isAddress(to) && whole(qty) && Number(qty) >= 1 && Number(qty) <= 100 && BigInt(qty) <= reserveLeft;
    return (
      <Shell>
        <div className="label">NFT collection · live on Robinhood Chain</div>
        <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">{nft.name}, <em>{nft.maxSupply.toLocaleString("en-US")} pieces.</em></h3>
        <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
          <Stat k="Minted">{live ? `${live.minted} / ${nft.maxSupply}` : "-"}</Stat><Stat k="Sale">{live ? (live.left === 0n ? "Sold out" : live.open ? "Open" : "Closed") : "-"}</Stat>
          <Stat k="Price">{live ? (live.price === 0n ? "Free" : `${formatEther(live.price)} ETH`) : "-"}</Stat><Stat k="Proceeds held">{live ? `${Number(formatEther(live.balance)).toFixed(4)} ETH` : "-"}</Stat>
        </dl>
        {isOwner && live ? (
          <div className="mt-10 space-y-7 border-t border-line pt-7">
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn btn-solid" disabled={!!act.busy || live.left === 0n} onClick={() => act.run(live.open ? "Close the sale" : "Open the sale", live.open ? "The sale is closed." : "The sale is open. Anyone can mint.", act.write(nft.address, NFT.abi, "setSaleOpen", [!live.open]))}>{live.open ? "Close the sale" : "Open the sale"}</button>
              <button className="btn" disabled={!!act.busy || live.balance === 0n} onClick={() => act.run("Withdraw", "Proceeds sent to your wallet.", async (a) => act.write(nft.address, NFT.abi, "withdraw", [a])(a))}>Withdraw proceeds</button>
            </div>
            <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (okNew && !act.busy) act.run("New price", "The price is updated for future mints.", act.write(nft.address, NFT.abi, "setPrice", [parseEther(newPrice)])); }}>
              <Text label="New price (ETH)" value={newPrice} onChange={setNewPrice} mode="decimal" placeholder={formatEther(live.price)} /><button className="btn h-11" disabled={!okNew || !!act.busy}>Set price</button>
            </form>
            {nft.reserved > 0 && <form className="grid gap-3 sm:grid-cols-[1fr_6rem_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (okMint && !act.busy) act.run("Mint from the reserve", "Minted from your reserve.", act.write(nft.address, NFT.abi, "ownerMint", [to, BigInt(qty)])); }}>
              <Text label={`Mint from your reserve (${reserveLeft} of ${nft.reserved} left)`} value={to} onChange={(v) => setTo(v.trim())} placeholder="Wallet that receives them, 0x…" /><Text label="How many" value={qty} onChange={setQty} mode="numeric" /><button className="btn h-11" disabled={!okMint || !!act.busy}>Mint</button>
            </form>}
            <div>
              <div className="label">Artwork and metadata</div>
              <p className="mt-2 break-all text-xs leading-relaxed text-dim">{live.base ? <>Read from <span className="font-mono">{live.base}</span>{live.frozen ? ", frozen forever." : "."}</> : "No location is set yet, so wallets show nothing for these tokens."} {!live.frozen && (home ? "Promis draws one generative piece per token on your published site. To use your own art, upload it to permanent storage (for example IPFS) and point the collection at it." : "Publish the site to get Promis generative art, one unique piece per token.")}</p>
              {wrongHome && <p className="mt-2 text-xs leading-relaxed text-ink">The site address has changed since this was set. Update the location below or wallets will not find the art.</p>}
              {!live.frozen && <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); const v = base.trim() || home; if (v && !act.busy) act.run("Metadata location", "The metadata location is updated.", act.write(nft.address, NFT.abi, "setBaseURI", [v])); }}>
                <Text label="Location (token id is added at the end)" value={base} onChange={setBase} placeholder={home || "ipfs://…/"} /><button className="btn h-11" disabled={!!act.busy || !(base.trim() || home)}>Set</button>
                <button type="button" className="btn h-11" disabled={!!act.busy || !live.base} onClick={() => { if (window.confirm("Freeze the metadata location forever? This cannot be undone, and the art can never be moved again.")) act.run("Freeze", "The metadata is frozen forever.", act.write(nft.address, NFT.abi, "freezeMetadata")); }}>Freeze</button>
              </form>}
            </div>
            {act.status}
          </div>
        ) : <p className="mt-10 border-t border-line pt-7 text-xs leading-relaxed text-dim">Sign in with the owner wallet ({short(nft.owner)}) to open the sale, change the price and withdraw.</p>}
        <div className="mt-8 flex flex-wrap gap-2">
          <button className="btn btn-solid" disabled={!canBuild} onClick={() => onAddToSite("Add a mint section for the project's NFT collection using the kit's real NFT bindings: collection name, minted of supply with the nft-progress bar, price, sale state, the mint form with quantity, total cost and one status line (style its open, closed and sold-out states), how many the connected wallet owns, and the nft-gallery of the latest mints with a designed empty state. Include the designed not live state. Keep the existing art direction and make the mint the centerpiece of the page.")}>Add the mint to the site</button>
          <a className="btn" href={explorerAddress(nft.address)} target="_blank" rel="noreferrer">View on explorer</a>
        </div>
        <dl className="mt-8 border-t border-line">
          <Row k="Contract"><a className="underline-offset-4 hover:underline" href={explorerAddress(nft.address)} target="_blank" rel="noreferrer">{nft.address}</a></Row>
          <Row k="Supply">{nft.maxSupply.toLocaleString("en-US")} · {nft.reserved} reserved for the owner</Row><Row k="Limit per wallet">{nft.maxPerWallet}</Row><Row k="Owner">{nft.owner}</Row>
          <Row k="Deploy transaction"><a className="underline-offset-4 hover:underline" href={explorerTx(nft.txHash)} target="_blank" rel="noreferrer">{short(nft.txHash)}</a></Row>
        </dl>
        <Verified name="PromisNFT" compiler={NFT.compiler}>The owner can open and close the sale, change the price for future mints, withdraw proceeds, mint the reserve and move the metadata until it is frozen. The owner cannot raise the supply, mint beyond the reserve or touch a holder&apos;s token.</Verified>
      </Shell>
    );
  }
  return (
    <Shell>
      <div className="label">NFT collection · Robinhood Chain mainnet</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">A real <em>mint.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">One transaction from your wallet deploys an NFT collection you own. People mint from your site and the ETH goes to the contract, where only you can withdraw it.</p>
      <DeployFlow project={project} onChanged={onChanged} template={NFT} valid={valid} args={(a) => [name.trim(), symbol.toUpperCase(), home, BigInt(supply), parseEther(price), BigInt(perWallet), BigInt(reserved), a]}
        review={[["Collection", `${name.trim()} (${symbol.toUpperCase()})`], ["Supply", `${Number(supply).toLocaleString("en-US")}, ${reserved} reserved for you`], ["Price", Number(price) === 0 ? "Free" : `${price} ETH`], ["Limit per wallet", perWallet], ["Artwork", home ? "Promis generative art on your site" : "Not set yet"]]}>
        <div className="grid gap-5 sm:grid-cols-[1fr_8rem]"><Text label="Collection name" value={name} onChange={(v) => setName(v.slice(0, 40))} /><Text label="Symbol" value={symbol} onChange={(v) => setSymbol(v.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase())} /></div>
        <div className="grid gap-5 sm:grid-cols-2"><Text label="Total supply" value={supply} onChange={setSupply} mode="numeric" hint="1 to 100,000. Fixed forever." /><Text label="Price per mint (ETH)" value={price} onChange={setPrice} mode="decimal" hint="Use 0 for a free mint. You can change it later." /></div>
        <div className="grid gap-5 sm:grid-cols-2"><Text label="Limit per wallet" value={perWallet} onChange={setPerWallet} mode="numeric" hint="Fixed forever." /><Text label="Reserved for you" value={reserved} onChange={setReserved} mode="numeric" hint="Tokens only you can mint, for the team or giveaways. Fixed forever." /></div>
        <ul className="space-y-2 border-t border-line pt-5 text-xs leading-relaxed text-dim">
          <li>The sale starts closed. You open it when you are ready.</li>
          <li>{home ? "Every token gets its own generative artwork, served from your published site. You can move to your own art later and then freeze it." : "The site is not published yet, so the collection starts without artwork. Publish first to get generative art from the start, or set a location later."}</li>
          <li>You cannot raise the supply or take anyone&apos;s token. Nobody can.</li>
        </ul>
      </DeployFlow>
    </Shell>
  );
}

// ---------------- Airdrop ----------------
interface Draft { root: string; token: string; symbol: string; decimals: number; total: string; totalText: string; recipients: number }
export function AirdropPanel({ project, onChanged, onAddToSite, canBuild }: PanelProps) {
  const { address: me } = useAccount();
  const drop = project.contracts?.airdrop;
  const [token, setToken] = useState(project.token?.address ?? ""); const [tokenT, setTokenT] = useState<TokenRef | null | undefined>(undefined);
  useEffect(() => { let on = true; setTokenT(undefined); lookup(token).then((t) => on && setTokenT(t)); return () => { on = false; }; }, [token]);
  const [list, setList] = useState(""); const [days, setDays] = useState("30"); const [draft, setDraft] = useState<Draft | null>(null); const [checking, setChecking] = useState(false); const [listError, setListError] = useState<string | null>(null);
  useEffect(() => { if (!drop) fetch(`/api/projects/${project.id}/airdrop`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j.draft) { setDraft(j.draft); setToken((t) => t || j.draft.token); } }).catch(() => {}); }, [project.id, drop]);
  const check = async () => {
    setChecking(true); setListError(null);
    try { const r = await fetch(`/api/projects/${project.id}/airdrop`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, list }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Failed"); setDraft(j.draft); }
    catch (e) { setListError((e as Error).message); setDraft(null); } finally { setChecking(false); }
  };
  const okDays = whole(days) && Number(days) >= 2 && Number(days) <= 729, ready = !!draft && !!tokenT && draft.token === token.toLowerCase() && okDays;

  const [live, setLive] = useState<{ claimed: bigint; claims: bigint; balance: bigint } | null>(null);
  const read = useCallback(() => {
    if (!drop) return;
    const address = drop.address as Address, c = (functionName: string) => publicClient.readContract({ address, abi: AIRDROP.abi, functionName }) as Promise<bigint>;
    Promise.all([c("totalClaimed"), c("claimCount"), publicClient.readContract({ address: drop.token.address as Address, abi: erc20Abi, functionName: "balanceOf", args: [address] })]).then(([claimed, claims, balance]) => setLive({ claimed, claims, balance })).catch(() => {});
  }, [drop]);
  useEffect(() => { read(); const id = setInterval(read, 15000); return () => clearInterval(id); }, [read]);
  const act = useAct(read);

  if (drop) {
    const d = drop.token.decimals, total = BigInt(drop.total), ended = Date.now() / 1000 > drop.deadline, isOwner = me === drop.owner;
    const owed = live ? total - live.claimed : 0n, missing = live && owed > live.balance ? owed - live.balance : 0n;
    return (
      <Shell>
        <div className="label">Airdrop · live on Robinhood Chain</div>
        <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">{fmt(total, d, 2)} {drop.token.symbol} <em>to {drop.recipients.toLocaleString("en-US")} wallets.</em></h3>
        <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
          <Stat k="Claimed">{live ? `${fmt(live.claimed, d, 2)}` : "-"}</Stat><Stat k="Wallets claimed">{live ? `${live.claims} / ${drop.recipients}` : "-"}</Stat>
          <Stat k="Held by contract">{live ? fmt(live.balance, d, 2) : "-"}</Stat><Stat k={ended ? "Ended" : "Open until"}>{date(drop.deadline)}</Stat>
        </dl>
        {isOwner && live ? (
          <div className="mt-10 border-t border-line pt-7">
            {!ended && missing > 0n ? <><div className="label">Fund the airdrop</div>
              <p className="mt-2 max-w-lg text-xs leading-relaxed text-dim">The contract holds {fmt(live.balance, d, 2)} {drop.token.symbol} and still owes {fmt(owed, d, 2)}. Claims fail until the difference is there. The tokens cannot be taken back before {date(drop.deadline)}.</p>
              <button className="btn btn-solid mt-4" disabled={!!act.busy} onClick={() => act.run("Fund", "The airdrop is fully funded.", transfer(drop.token.address, drop.address, missing))}>Send {fmt(missing, d, 4)} {drop.token.symbol}</button></>
              : !ended ? <p className="text-xs leading-relaxed text-dim">Fully funded. Listed wallets can claim on your site until {date(drop.deadline)}.</p>
              : live.balance > 0n ? <><p className="text-xs leading-relaxed text-dim">The airdrop has ended. {fmt(live.balance, d, 2)} {drop.token.symbol} was not claimed.</p><button className="btn btn-solid mt-4" disabled={!!act.busy} onClick={() => act.run("Take back", "Unclaimed tokens returned to your wallet.", async (a) => act.write(drop.address, AIRDROP.abi, "sweep", [a])(a))}>Return unclaimed tokens to my wallet</button></>
              : <p className="text-xs leading-relaxed text-dim">The airdrop has ended and the contract is empty.</p>}
            {act.status}
          </div>
        ) : <p className="mt-10 border-t border-line pt-7 text-xs leading-relaxed text-dim">Sign in with the owner wallet ({short(drop.owner)}) to fund the airdrop.</p>}
        <div className="mt-8 flex flex-wrap gap-2">
          <button className="btn btn-solid" disabled={!canBuild} onClick={() => onAddToSite("Add a claim page section for the project's airdrop using the kit's real airdrop bindings: token, total, number of wallets, how much is claimed so far and the deadline; the airdrop-box with a designed look for every state (disconnected, eligible, claimed, not-listed, ended, unavailable), the wallet's amount, the claim button and one status line; plus the airdrop-check form so anyone can look up a wallet without connecting. Include the designed not live state. Keep the existing art direction.")}>Add the claim page to the site</button>
          <a className="btn" href={explorerAddress(drop.address)} target="_blank" rel="noreferrer">View on explorer</a>
        </div>
        {!project.site && <p className="mt-4 text-xs leading-relaxed text-ink">Publish the site: wallets get their proof from the published address, so nobody can claim before that.</p>}
        <dl className="mt-8 border-t border-line">
          <Row k="Contract"><a className="underline-offset-4 hover:underline" href={explorerAddress(drop.address)} target="_blank" rel="noreferrer">{drop.address}</a></Row>
          <Row k="Token">{drop.token.symbol} · {drop.token.address}</Row><Row k="List (Merkle root)">{drop.root}</Row><Row k="Owner">{drop.owner}</Row>
          <Row k="Deploy transaction"><a className="underline-offset-4 hover:underline" href={explorerTx(drop.txHash)} target="_blank" rel="noreferrer">{short(drop.txHash)}</a></Row>
        </dl>
        <Verified name="PromisAirdrop" compiler={AIRDROP.compiler}>The list is fixed by its Merkle root: nobody can add, remove or change an entry. The owner cannot withdraw before the deadline and can take back what is unclaimed after it.</Verified>
      </Shell>
    );
  }
  return (
    <Shell>
      <div className="label">Airdrop · Robinhood Chain mainnet</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Reward <em>your people.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">Give a token to a list of wallets. Each wallet claims its own amount on your site and pays its own gas, so a list of thousands costs you one deployment and one transfer.</p>
      <DeployFlow project={project} onChanged={onChanged} template={AIRDROP} valid={ready} args={async (a) => [token, draft!.root, BigInt(Math.floor(Date.now() / 1000) + Number(days) * 86400), a]}
        review={[["Token", `${tokenT?.symbol} · ${token}`], ["Wallets", draft?.recipients.toLocaleString("en-US")], ["Total", `${draft?.totalText} ${draft?.symbol}`], ["Open for", `${days} days`], ["List (Merkle root)", draft?.root]]}>
        <TokenField label="Token to give out" value={token} onChange={(v) => { setToken(v); setDraft(null); }} token={tokenT} hint={project.token ? "Filled with this project's token. Any ERC-20 on Robinhood Chain works." : "Paste any ERC-20 address on Robinhood Chain."} />
        <label className="block"><span className="flex items-baseline justify-between"><span className="label">The list</span><label className="cursor-pointer font-mono text-[0.6875rem] text-dim underline underline-offset-4 hover:text-ink">load a .csv file<input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) f.text().then((t) => { setList(t.slice(0, 2_400_000)); setDraft(null); }); e.target.value = ""; }} /></label></span>
          <textarea className={`${field} h-40 py-3 leading-relaxed`} value={list} onChange={(e) => { setList(e.target.value); setDraft(null); }} placeholder={"0x1234…abcd, 1500\n0x9876…ef01, 250.5"} spellCheck={false} />
          <span className="mt-1.5 block text-[0.6875rem] leading-relaxed text-faint">One wallet and one amount per line, in whole tokens. Up to 20,000 wallets. A wallet listed twice gets the sum.</span></label>
        <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-end"><Text label="Open for (days)" value={days} onChange={setDays} mode="numeric" hint="2 to 729. After that, claims stop and you can take back what is left." />
          <button type="button" className="btn h-11" disabled={!tokenT || !list.trim() || checking} onClick={check}>{checking ? "Reading the list" : "Check the list"}</button></div>
        {listError && <p role="alert" className="text-xs leading-relaxed text-ink">{listError}</p>}
        {draft && draft.token === token.toLowerCase() && <dl className="border-t border-line"><Row k="Wallets">{draft.recipients.toLocaleString("en-US")}</Row><Row k="Total to give out">{draft.totalText} {draft.symbol}</Row><Row k="List (Merkle root)">{draft.root}</Row></dl>}
        <ul className="space-y-2 border-t border-line pt-5 text-xs leading-relaxed text-dim">
          <li>The list is permanent once deployed. To change it you deploy a new airdrop.</li>
          <li>After deploying you send the total to the contract. Until the deadline it can only leave through claims.</li>
          <li>Wallets get their proof from your published site, so the site must be published for people to claim.</li>
        </ul>
      </DeployFlow>
    </Shell>
  );
}

// ---------------- Token locks and vesting ----------------
function Lock({ lock, me }: { lock: ProjectVesting; me: string | null }) {
  const [live, setLive] = useState<{ locked: bigint; released: bigint; releasable: bigint } | null>(null);
  const read = useCallback(() => {
    const c = (functionName: string) => publicClient.readContract({ address: lock.address as Address, abi: VESTING.abi, functionName }) as Promise<bigint>;
    Promise.all([c("locked"), c("released"), c("releasable")]).then(([locked, released, releasable]) => setLive({ locked, released, releasable })).catch(() => {});
  }, [lock.address]);
  useEffect(() => { read(); const id = setInterval(read, 20000); return () => clearInterval(id); }, [read]);
  const act = useAct(read); const [amount, setAmount] = useState("");
  const d = lock.token.decimals, end = lock.start + (lock.duration || lock.cliff), okAmount = /^\d*\.?\d+$/.test(amount) && Number(amount) > 0;
  return (
    <li className="border-b py-6" style={{ borderColor: "var(--line-soft)" }}>
      <div className="flex flex-wrap items-baseline justify-between gap-3"><span className="text-sm">{lock.label}</span><a className="font-mono text-[0.6875rem] text-dim underline-offset-4 hover:underline" href={explorerAddress(lock.address)} target="_blank" rel="noreferrer">{short(lock.address)}</a></div>
      <p className="mt-1 text-xs leading-relaxed text-dim">{lock.duration ? `Releases evenly from ${date(lock.start)} to ${date(end)}${lock.cliff ? `, nothing before ${date(lock.start + lock.cliff)}` : ""}.` : `Everything unlocks on ${date(end)}.`} Goes to {short(lock.beneficiary)}{me === lock.beneficiary ? " (you)" : ""}.</p>
      <dl className="mt-4 grid grid-cols-3 gap-4"><Stat k="Locked">{live ? `${fmt(live.locked, d, 2)} ${lock.token.symbol}` : "-"}</Stat><Stat k="Released">{live ? fmt(live.released, d, 2) : "-"}</Stat><Stat k="Ready now">{live ? fmt(live.releasable, d, 2) : "-"}</Stat></dl>
      <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (okAmount && !act.busy && window.confirm(`Lock ${amount} ${lock.token.symbol}? Once sent they can only leave on the schedule, to ${short(lock.beneficiary)}. This cannot be undone.`)) act.run("Lock tokens", "Tokens locked.", transfer(lock.token.address, lock.address, parseUnits(amount, d))).then(() => setAmount("")); }}>
        <Text label={`Add ${lock.token.symbol} to the lock`} value={amount} onChange={setAmount} mode="decimal" placeholder="0" /><button className="btn h-11" disabled={!okAmount || !!act.busy}>Lock</button>
        <button type="button" className="btn h-11" disabled={!live || live.releasable === 0n || !!act.busy} onClick={() => act.run("Release", "Unlocked tokens sent to the beneficiary.", act.write(lock.address, VESTING.abi, "release"))}>Release</button>
      </form>
      {act.status}
    </li>
  );
}
export function VestingPanel({ project, onChanged, onAddToSite, canBuild }: PanelProps) {
  const { address: me } = useAccount();
  const locks = project.contracts?.vesting ?? [];
  const [adding, setAdding] = useState(locks.length === 0);
  const [label, setLabel] = useState("Team tokens"); const [token, setToken] = useState(project.token?.address ?? ""); const [tokenT, setTokenT] = useState<TokenRef | null | undefined>(undefined);
  useEffect(() => { let on = true; setTokenT(undefined); lookup(token).then((t) => on && setTokenT(t)); return () => { on = false; }; }, [token]);
  const [who, setWho] = useState(""); const [kind, setKind] = useState<"lock" | "vesting">("vesting"); const [cliff, setCliff] = useState("90"); const [span, setSpan] = useState("365");
  useEffect(() => { if (me && !who) setWho(me); }, [me, who]);
  const c = Number(cliff), s = Number(span);
  const valid = label.trim().length > 0 && !!tokenT && isAddress(who) && whole(cliff) && c <= 3650 && (kind === "lock" ? c >= 1 : whole(span) && s >= 1 && s <= 3650 && c <= s);
  const sentence = kind === "lock" ? `Everything unlocks ${c || "…"} days after deployment.` : `Releases evenly over ${s || "…"} days${c ? `, with nothing before day ${c}` : ""}.`;
  return (
    <Shell>
      <div className="label">Token locks · Robinhood Chain mainnet</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Locked, <em>provably.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">Lock team, treasury or partner tokens in a contract that releases them on a schedule. Nobody can cancel it or take the tokens out early, including you. That is the point: holders can check it themselves.</p>
      {locks.length > 0 && <ul className="mt-8 border-t border-line">{locks.map((l) => <Lock key={l.address} lock={l} me={me} />)}</ul>}
      {locks.length > 0 && <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn btn-solid" disabled={!canBuild} onClick={() => onAddToSite("Add a transparency section about locked tokens using the kit's real vesting bindings: the vesting-list with, for each lock, its label, kind, locked amount and token, released amount, unlock date, the progress bar, the beneficiary and a link to the contract. Explain in one or two sentences that these contracts cannot be cancelled and that anyone can verify them onchain. Include the designed not live state. Keep the existing art direction.")}>Show the locks on the site</button>
        {!adding && locks.length < MAX_VESTINGS && <button className="btn" onClick={() => setAdding(true)}>New lock</button>}
      </div>}
      {adding && locks.length < MAX_VESTINGS && (
        <DeployFlow project={project} onChanged={() => { setAdding(false); onChanged(); }} template={VESTING} valid={valid} label={label.trim()} args={() => [token, who, 0n, BigInt(c * 86400), kind === "lock" ? 0n : BigInt(s * 86400)]}
          review={[["Name", label.trim()], ["Token", `${tokenT?.symbol} · ${token}`], ["Goes to", who], ["Schedule", sentence], ["Can be cancelled", "No, by nobody"]]}>
          <Text label="Name shown to holders" value={label} onChange={(v) => setLabel(v.slice(0, 40))} placeholder="Team tokens" />
          <TokenField label="Token to lock" value={token} onChange={setToken} token={tokenT} hint={project.token ? "Filled with this project's token. Any ERC-20 on Robinhood Chain works." : "Paste any ERC-20 address on Robinhood Chain."} />
          <Text label="Wallet that receives the tokens when they unlock" value={who} onChange={(v) => setWho(v.trim().toLowerCase())} placeholder="0x…" hint="Check this twice. Only this wallet can hand the position to another one." />
          <div className="flex gap-2" role="radiogroup" aria-label="Schedule">{(["vesting", "lock"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`rounded-lg border px-4 py-2.5 text-left text-xs transition-colors ${kind === k ? "border-ink bg-raised text-ink" : "border-line text-dim hover:border-dim"}`}>{k === "vesting" ? "Vesting: released gradually" : "Lock: all at once on a date"}</button>)}</div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Text label={kind === "lock" ? "Locked for (days)" : "Cliff (days, 0 for none)"} value={cliff} onChange={setCliff} mode="numeric" />
            {kind === "vesting" && <Text label="Fully released after (days)" value={span} onChange={setSpan} mode="numeric" />}
          </div>
          <p className="text-xs leading-relaxed text-dim">{sentence} The clock starts when the contract is deployed. The contract starts empty: you send the tokens to it afterwards, and can add more at any time.</p>
        </DeployFlow>
      )}
      {locks.length > 0 && <Verified name="PromisVesting" compiler={VESTING.compiler}>These contracts have no owner and no way to cancel, pause or withdraw early. Anyone can trigger a release, and the tokens always go to the beneficiary.</Verified>}
    </Shell>
  );
}

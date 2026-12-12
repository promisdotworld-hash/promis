"use client";
import { useCallback, useEffect, useState } from "react";
import { createPublicClient, createWalletClient, custom, http, type Address } from "viem";
import { robinhood } from "./chain";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Provider = { request(a: { method: string; params?: unknown[] }): Promise<any> };
const announced: Provider[] = [];
let chosen: Provider | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (e: any) => { if (e.detail?.provider && !announced.includes(e.detail.provider)) announced.push(e.detail.provider); });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}
const getProvider = (): Provider | null => chosen ?? announced[0] ?? (window as any).ethereum ?? null;
const HEX = `0x${robinhood.id.toString(16)}`;
/** Whether this browser has a wallet at all, so the chat can explain what one is before asking for a signature. */
export const hasWallet = () => typeof window !== "undefined" && !!getProvider();

/** A phone or tablet: no browser extensions, so a wallet lives in its own app. */
export const onPhone = () => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches;
/** Links that open this exact page inside a wallet app's browser, where signing works. */
export const walletApps = () => { const here = location.host + location.pathname + location.search; return [{ name: "MetaMask", href: `https://link.metamask.io/dapp/${here}` }, { name: "Coinbase Wallet", href: `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(location.href)}` }]; };

export const publicClient = createPublicClient({ chain: robinhood, transport: http() });
export function walletClient(account: Address) {
  const p = getProvider(); if (!p) throw new Error("No wallet found.");
  return createWalletClient({ account, chain: robinhood, transport: custom(p) });
}

/** Ask the wallet for an account and make sure it is on Robinhood Chain. */
export async function connectWallet(): Promise<Address> {
  const p = getProvider();
  if (!p) {
    if (onPhone()) { window.dispatchEvent(new CustomEvent("promis:need-wallet")); throw new Error("This browser has no wallet. Open Promis inside your wallet app to sign."); } // a phone browser has no extensions: the wallet app's own browser does
    throw new Error("No wallet found. Install a wallet extension such as MetaMask or Rabby.");
  }
  chosen = p;
  const [account] = await p.request({ method: "eth_requestAccounts" });
  try { await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEX }] }); }
  catch (e: any) {
    if (e?.code !== 4902) throw e;
    await p.request({ method: "wallet_addEthereumChain", params: [{ chainId: HEX, chainName: robinhood.name, rpcUrls: robinhood.rpcUrls.default.http, blockExplorerUrls: [robinhood.blockExplorers.default.url], nativeCurrency: robinhood.nativeCurrency }] });
  }
  return account as Address;
}

/** Set when the last sign in created an account from a network that already had one. */
export let lastWarning: string | null = null;
async function signIn(address: Address): Promise<string> {
  const n = await fetch("/api/auth/nonce", { cache: "no-store" }); const nj = await n.json();
  if (!n.ok) throw new Error(nj.error || "Sign in is unavailable");
  const message = `${location.host} wants you to sign in with your Ethereum account:\n${address}\n\nSign in to Promis. This does not send a transaction or cost gas.\n\nURI: ${location.origin}\nVersion: 1\nChain ID: 4663\nNonce: ${nj.nonce}\nIssued At: ${new Date().toISOString()}\n`;
  const signature = await getProvider()!.request({ method: "personal_sign", params: [message, address] });
  const v = await fetch("/api/auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, message, signature }) });
  const vj = await v.json();
  if (!v.ok) throw new Error(vj.error || "Sign in failed");
  lastWarning = vj.warning ?? null;
  return vj.address;
}

const EVT = "promis:auth";
/** Signed in wallet session, shared across components. */
export function useWallet() {
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((j) => setAddress(j.address)).catch(() => {}), []);
  useEffect(() => { refresh(); addEventListener(EVT, refresh); return () => removeEventListener(EVT, refresh); }, [refresh]);
  const connect = useCallback(async () => {
    setBusy(true); setError(null);
    try { const a = await connectWallet(); await signIn(a); dispatchEvent(new Event(EVT)); return a; }
    catch (e: any) { setError(e?.shortMessage || e?.message || "Could not connect"); return null; }
    finally { setBusy(false); }
  }, []);
  const disconnect = useCallback(async () => { await fetch("/api/auth/logout", { method: "POST" }); dispatchEvent(new Event(EVT)); }, []);
  return { address, busy, error, connect, disconnect };
}

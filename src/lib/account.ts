"use client";
import { useCallback, useEffect, useState } from "react";

/** The signed in account, shared across components. Wallet and email accounts look the same from here. */
export interface AccountInfo { id: string; kind: "wallet" | "email" | "guest"; label: string; wallet: string | null; email: string | null; balance: number; createdAt: string; /** the creator name picked at sign up */ name?: string | null; onboarded?: boolean }
export type Provider = "google" | "discord";
export interface Me { account: AccountInfo | null; signupCredits: number; /** sign in providers this deployment has keys for */ providers: Provider[]; /** the creator program (referrals) is open */ program: boolean; prices: { build: number; change: number; redesign: number; advice: number; models?: number; marketing?: number } }
const EVT = "promis:auth";
export const authChanged = () => dispatchEvent(new Event(EVT));
/** Ask the global dialogs to open. `then` runs once the visitor is signed in. */
let pending: (() => void) | null = null;
export function openAuth(then?: () => void, mode: "signup" | "login" = "signup") { pending = then ?? null; dispatchEvent(new CustomEvent("promis:open-auth", { detail: { mode } })); }
export function takePending() { const p = pending; pending = null; return p; }
export function openBuy() { dispatchEvent(new CustomEvent("promis:open-buy")); }

/** The name shown for an account: its creator name, or the start of its email. */
export const displayName = (a: AccountInfo) => a.name || (a.email ? a.email.split("@")[0] : a.label);
/** Whether someone is signed in is written where the next page load can read it before it paints (see the script in the root layout). */
function markSigned(on: boolean) { try { if (on) { localStorage.setItem("promis:in", "1"); document.documentElement.dataset.in = "1"; } else { localStorage.removeItem("promis:in"); delete document.documentElement.dataset.in; } } catch {} }
/** A first run after sign up: the welcome steps open, then `then` runs. */
export function openWelcome(step = 0) { dispatchEvent(new CustomEvent("promis:open-welcome", { detail: { step } })); }
/** Ask the world sheet to open for one world. */
export function openWorld(w: import("./catalog").World) { dispatchEvent(new CustomEvent("promis:open-world", { detail: w })); }
/** Play a world straight away, opening out of `from` (the place on screen it was shown), the way a portal opens. */
export function playWorld(w: import("./catalog").World, from?: DOMRect | null) { dispatchEvent(new CustomEvent("promis:play-world", { detail: { w, from: from ? { x: from.left, y: from.top, w: from.width, h: from.height } : null } })); }
export function openSearch() { dispatchEvent(new CustomEvent("promis:open-search")); }

export function useAccount() {
  const [me, setMe] = useState<Me | null>(null);
  const refresh = useCallback(() => fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((j) => { setMe({ account: j.account ?? null, signupCredits: j.signupCredits ?? 0, providers: j.providers ?? [], program: j.program === true, prices: j.prices }); markSigned(!!j.account); return j.account as AccountInfo | null; }).catch(() => null), []);
  useEffect(() => { refresh(); addEventListener(EVT, refresh); addEventListener("promis:credits", refresh); return () => { removeEventListener(EVT, refresh); removeEventListener("promis:credits", refresh); }; }, [refresh]);
  const logout = useCallback(async () => { await fetch("/api/auth/logout", { method: "POST" }); markSigned(false); authChanged(); }, []);
  return { me, account: me?.account ?? null, loaded: me !== null, refresh, logout };
}

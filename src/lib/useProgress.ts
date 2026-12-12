"use client";
import { useEffect, useState } from "react";
import type { Progress } from "./progress";

/** Creator progress, fetched once and shared by everything that shows it (the rail, home, the celebration). */
let cache: Progress | null = null, loaded = false, flying: Promise<void> | null = null;
const subs = new Set<() => void>();
export function refreshProgress(): Promise<void> {
  flying ??= fetch("/api/auth/progress", { cache: "no-store" }).then((r) => r.json()).then((j: { progress: Progress | null }) => { cache = j.progress ?? null; loaded = true; }).catch(() => {}).finally(() => { flying = null; subs.forEach((f) => f()); });
  return flying;
}
if (typeof window !== "undefined") { addEventListener("promis:auth", () => { cache = null; loaded = false; void refreshProgress(); }); addEventListener("promis:credits", () => { void refreshProgress(); }); }
export function useProgress(): { progress: Progress | null; loaded: boolean } {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); subs.add(f); if (!loaded) void refreshProgress(); return () => { subs.delete(f); }; }, []);
  return { progress: cache, loaded };
}

const PLAYED = "promis:played";
/** Worlds this browser has played, newest first. Kept on the device: it is a convenience, not a record. */
export const playedIds = (): string[] => { try { return JSON.parse(localStorage.getItem(PLAYED) ?? "[]").filter((x: unknown) => typeof x === "string").slice(0, 12); } catch { return []; } };
export function markPlayed(id: string) { try { localStorage.setItem(PLAYED, JSON.stringify([id, ...playedIds().filter((x) => x !== id)].slice(0, 12))); dispatchEvent(new Event("promis:played")); } catch {} }

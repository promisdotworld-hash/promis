"use client";
import { useEffect, useState } from "react";
import { fromShowcase, type World } from "./catalog";
import type { ShowcaseItem } from "./showcase";

/** What creators have published, as worlds. Null while loading. */
export function useCommunity(): World[] | null {
  const [items, setItems] = useState<World[] | null>(null);
  useEffect(() => { fetch("/api/showcase").then((r) => r.json()).then((j: { items?: ShowcaseItem[] }) => setItems((j.items ?? []).map(fromShowcase))).catch(() => setItems([])); }, []);
  return items;
}
export interface ProjectItem { id: string; name: string; prompt: string; updatedAt: string; current: number }
/** The signed in creator's projects, newest first. Null while loading. */
export function useProjects(on = true): { items: ProjectItem[] | null; failed: boolean } {
  const [items, setItems] = useState<ProjectItem[] | null>(null); const [failed, setFailed] = useState(false);
  useEffect(() => { if (!on) return; fetch("/api/projects", { cache: "no-store" }).then((r) => r.json()).then((j) => setItems(j.projects ?? [])).catch(() => setFailed(true)); }, [on]);
  return { items, failed };
}
/** A colour that belongs to a name: the same name always gets the same one. */
export const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 43200 ? `${Math.round(m / 1440)} d ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };

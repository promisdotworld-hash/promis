import { createHash } from "node:crypto";
import { z } from "zod";
import { store } from "@/lib/store";
import type { ModelCall } from "@/lib/anthropic";
import { recordUsage } from "@/lib/usage";
import { blueprintOf } from "@/lib/visual/world";
import { budgetFor } from "@/lib/visual/budget";
import { talk, publicAllowance, hasPeople } from "@/lib/creation/talk";

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
/** Where a visitor comes from, kept only as a hash for the daily allowance (no address is stored). */
export const visitorKey = (req: Request) => createHash("sha256").update((req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0] || "unknown").trim()).digest("hex").slice(0, 24);

/** POST /api/talk on a published site: a person in the published world answers a player who is not the owner. Read from the published files
    only (the version the site shows), limited per visitor and per game a day, and the reply falls back to the person's own lines. */
export async function publicTalk(req: Request, site: { projectId: string; ownerId: string; name?: string; files: Record<string, string> }, o: { now?: number; call?: Parameters<typeof talk>[3]["call"]; env?: Record<string, string | undefined> } = {}): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = z.object({ npc: z.string().min(1).max(80), text: z.string().max(300).optional(), turn: z.number().int().min(0).max(1000).optional() }).safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Say who and what." }, 400);
  const bp = blueprintOf(site.files); if (!bp || !hasPeople(bp)) return json({ error: "This world has no people." }, 404);
  const now = o.now ?? Date.now(), gk = `talk-public/${site.projectId.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`, ik = `talk-visitor/${visitorKey(req)}.json`;
  const capped = Number.isFinite(await budgetFor(site.ownerId, o.env ?? process.env).catch(() => 1.5));
  const a = publicAllowance((await store.getDoc<number[]>(gk).catch(() => null)) ?? [], (await store.getDoc<number[]>(ik).catch(() => null)) ?? [], now, capped);
  if (a.ok) { await store.putDoc(gk, a.gameLog).catch(() => {}); await store.putDoc(ik, a.ipLog).catch(() => {}); }
  const sink: ModelCall[] = [], r = await talk(bp, b.data.npc, b.data.text ?? "hello", { sink, allowed: a.ok, turn: b.data.turn, call: o.call, env: o.env });
  if (!r) return json({ error: "No one by that name here." }, 404);
  if (sink.length) await recordUsage({ kind: "change", ok: !r.fallback, owner: site.ownerId, projectId: site.projectId, projectName: site.name ?? "", calls: sink, startedAt: now, note: "a person talks (published)" }).catch(() => {});
  return json({ npc: b.data.npc, text: r.text, ...(r.fallback ? { fallback: true } : {}) });
}

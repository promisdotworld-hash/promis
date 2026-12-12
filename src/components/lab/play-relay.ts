/* The Lab's side of the authority: the world in the preview frame cannot call /api/play itself (its frame has no origin and no cookies),
   so it asks (promis-play-call) and the Lab, signed in as the creator, calls the world's own game and answers (promis-play-reply). Only
   the calls a world may make are passed on, and only to this project's game. */
export const PLAY_CALLS = ["GET state", "GET catalog", "POST start", "POST finish", "POST craft", "GET save", "POST save"] as const;
export const worldGameId = (projectId: string) => `w-${String(projectId).toLowerCase().replace(/^prj_/, "").replace(/[^a-z0-9]/g, "").slice(0, 36)}`;
export interface PlayReply { type: "promis-play-reply"; id: unknown; ok: boolean; status: number; data: unknown; failure: unknown }
export async function relayPlay(projectId: string, d: { id?: unknown; call?: unknown; req?: unknown }, f: typeof fetch = fetch): Promise<PlayReply | null> {
  const call = String(d?.call ?? ""); if (!(PLAY_CALLS as readonly string[]).includes(call)) return null; const [method, action] = call.split(" "), base = `/api/play/${worldGameId(projectId)}/${action}`;
  try { const body = JSON.stringify(d.req ?? {}); if (body.length > 6000) return { type: "promis-play-reply", id: d.id, ok: false, status: 413, data: null, failure: { error: "Too large", code: "too-large" } };
    const r = await f(base, method === "GET" ? { credentials: "same-origin", cache: "no-store" } : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body }), j = await r.json().catch(() => null);
    return { type: "promis-play-reply", id: d.id, ok: r.ok, status: r.status, data: r.ok ? j : null, failure: r.ok ? null : j ?? { error: "No answer", code: "no-answer" } };
  } catch { return { type: "promis-play-reply", id: d.id, ok: false, status: 0, data: null, failure: { error: "No answer", code: "no-answer" } }; }
}

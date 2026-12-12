/* The authority's contract, for a game's own code: the shapes of /api/play/<game>/<action>. Types only plus one small caller; no secret
   and no rule lives here. Every POST that spends or pays carries a key the client makes up once per intent (8 to 40 of A-Z a-z 0-9 _ -):
   sending the same key again changes nothing and returns repeat: true. */
import type { Amounts, Payout, Recipe, Report, TicketBody } from "./types";
export interface StateView { game: string; pid: string; guest: boolean; currencies: Amounts; points: number; pointsName: string; season: string; items: Amounts; unlocked: string[]; upgrades: Amounts }
export interface Calls {
  "GET state": { req: void; res: StateView };
  "GET catalog": { req: void; res: { recipes: Record<string, Recipe>; currency: string; points: string } };
  "GET island": { req: { owner?: string }; res: { owner: string; mine: boolean; canEdit: boolean; restored: string[]; placed: { id: string; kind: string; x: number; z: number; yaw: number }[]; trusted?: string[]; catalog: { restorables: Record<string, { cost: Amounts; points: number; needs?: string[] }>; structures: Record<string, { cost: Amounts; max: number }> } } };
  "GET community": { req: void; res: { id: string; name: string; total: number; gifts: number; milestones: { at: number; id: string; name: string; reached: boolean }[] } };
  "POST start": { req: { seed: string; party?: string[] }; res: { ticket: string; seed: string; party: string[]; startedAt: number; expiresAt: number; ceiling: TicketBody["c"] } };
  "POST finish": { req: { ticket: string; report: Report }; res: { payout: Payout; repeat: boolean; state: StateView } };
  "POST craft": { req: { recipe: string; key: string }; res: { made: string; repeat: boolean; state: StateView } };
  "POST island": { req: { op: "restore"; owner?: string; id: string } | { op: "place"; owner?: string; kind: string; x: number; z: number; yaw?: number; key: string } | { op: "remove"; id: string } | { op: "trust"; pid: string; on: boolean }; res: { ok: true; repeat?: boolean; id?: string; restored?: string; refunded?: boolean; state?: StateView } };
  "POST contribute": { req: { amount: number; key: string }; res: { ok: true; given: number; repeat: boolean; total: number; reached: string[]; state: StateView } };
}
export interface Failure { error: string; code: string }
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
/** Calls the authority. base is "/api/play/<game>" on Promis itself, or a published site's own "/api/play". */
export async function play<K extends keyof Calls>(base: string, call: K, req?: Calls[K]["req"], f: typeof fetch = fetch): Promise<{ ok: true; data: Calls[K]["res"] } | { ok: false; status: number; failure: Failure }> {
  const [method, action] = (call as string).split(" "), q = method === "GET" && req ? "?" + new URLSearchParams(req as Record<string, string>).toString() : "";
  const r = await f(`${base}/${action}${q}`, method === "GET" ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(req ?? {}) });
  const j = (await r.json().catch(() => ({ error: "No answer", code: "no-answer" }))) as unknown; return r.ok ? { ok: true, data: j as Calls[K]["res"] } : { ok: false, status: r.status, failure: j as Failure };
}

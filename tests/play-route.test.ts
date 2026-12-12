/* The authority's route: who is asking comes from the session, never from the request; bodies are capped; answers are never cached. */
import { describe, it, expect, vi } from "vitest";

const docs = new Map<string, unknown>(); let account: string | null = "u_alice";
vi.mock("@/lib/store", () => ({ store: { getDoc: async (k: string) => (docs.has(k) ? structuredClone(docs.get(k)) : null), mutateDoc: async (k: string, fn: (c: unknown) => unknown) => { const n = await fn(docs.has(k) ? structuredClone(docs.get(k)) : null); if (n == null) return null; docs.set(k, structuredClone(n)); return n; } } }));
vi.mock("@/lib/session", () => ({ getAccountId: async () => account, getSession: async () => account ?? "acc_guest9" }));

import { GET, POST } from "@/app/api/play/[game]/[action]/route";
const P = (game: string, action: string) => ({ params: Promise.resolve({ game, action }) });
const post = (action: string, body: unknown, headers: Record<string, string> = {}) => POST(new Request(`https://promis.world/api/play/patch-zero/${action}`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "9.9.9.9", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }), P("patch-zero", action));
const get = (action: string, q = "") => GET(new Request(`https://promis.world/api/play/patch-zero/${action}${q}`), P("patch-zero", action));

describe("the play route", () => {
  it("gives each session its own state and ignores an id sent in the body", async () => {
    const a = await (await get("state")).json(); account = "u_bob"; const b = await (await get("state")).json(); expect(a.pid).not.toBe(b.pid); expect(a.guest).toBe(false);
    const r = await post("craft", { recipe: "repair-kit", key: "k-00000001", id: "u_alice", account: "u_alice", owner: "u_alice" }); expect(r.status).toBe(200); expect((await r.json()).state.pid).toBe(b.pid); /* bob paid, whatever the body said */
    account = "u_alice"; expect((await (await get("state")).json()).currencies.scrap).toBe(40); account = null; const g = await (await get("state")).json(); expect(g.guest).toBe(true);
  });
  it("starts and finishes an expedition over HTTP, never cached, and refuses a large or broken body and a bad path", async () => {
    account = "u_alice"; const st = await post("start", { seed: "http-1" }); expect(st.status).toBe(200); expect(st.headers.get("cache-control")).toBe("no-store"); const s = await st.json(); expect(typeof s.ticket).toBe("string");
    const fin = await post("finish", { ticket: s.ticket, report: { rooms: 0, foes: 0 } }); expect(fin.status).toBe(200); expect((await fin.json()).payout.pay).toBe(0);
    expect((await post("craft", "x".repeat(9000))).status).toBe(413); expect((await post("craft", "{not json")).status).toBe(400); expect((await post("craft", { recipe: "repair-kit", key: "short" })).status).toBe(400);
    expect((await GET(new Request("https://promis.world/api/play/Bad_Game/state"), P("Bad_Game", "state"))).status).toBe(404); expect((await GET(new Request("https://promis.world/api/play/patch-zero/..%2Fx"), P("patch-zero", "../x"))).status).toBe(404);
    for (const k of docs.keys()) expect(k).toMatch(/^play\/(patch-zero\/(player|exp|island|pid)\/[a-f0-9]+\.json|patch-zero\/community\.json|rate\/[a-f0-9]+\.json)$/);
  });
});

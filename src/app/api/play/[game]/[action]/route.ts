import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAccountId, getSession } from "@/lib/session";
import { playCall } from "@/lib/play/service";
import { storeDb } from "@/lib/play/db";

export const dynamic = "force-dynamic";
/* The authority over HTTP: /api/play/<game>/<action>. Who is asking comes from the session cookie only. POSTs from another site are
   refused by the middleware (same-origin rule for every /api POST), so a published game on its own subdomain reaches this through its
   site's own /api/play, never with the visitor's Promis cookies. */
const NAME = /^[a-z0-9-]{1,40}$/, MAX = 8000;
const ipHash = (req: Request) => crypto.createHash("sha256").update((req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0] || "unknown").trim()).digest("hex").slice(0, 24);
const who = async (req: Request) => { const account = await getAccountId(); return { id: account ?? (await getSession()), guest: !account, ip: ipHash(req) }; };
const send = (r: { status: number; body: Record<string, unknown> }) => NextResponse.json(r.body, { status: r.status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request, { params }: { params: Promise<{ game: string; action: string }> }) {
  const { game, action } = await params; if (!NAME.test(game) || !NAME.test(action)) return send({ status: 404, body: { error: "Not found" } });
  const q = Object.fromEntries([...new URL(req.url).searchParams].slice(0, 8).map(([k, v]) => [k.slice(0, 20), v.slice(0, 60)]));
  return send(await playCall(game, action, "GET", null, q, await who(req), { db: storeDb }));
}
export async function POST(req: Request, { params }: { params: Promise<{ game: string; action: string }> }) {
  const { game, action } = await params; if (!NAME.test(game) || !NAME.test(action)) return send({ status: 404, body: { error: "Not found" } });
  if (Number(req.headers.get("content-length") || 0) > MAX) return send({ status: 413, body: { error: "Too large" } });
  const text = await req.text().catch(() => ""); if (text.length > MAX) return send({ status: 413, body: { error: "Too large" } });
  let body: unknown = null; try { body = text ? JSON.parse(text) : {}; } catch { return send({ status: 400, body: { error: "Invalid request" } }); }
  return send(await playCall(game, action, "POST", body, {}, await who(req), { db: storeDb }));
}

import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getSession, getAccountId } from "@/lib/session";
import { showcase, remix, coverMissing } from "@/lib/showcase";
import { SLUG } from "@/lib/hosts";

export const dynamic = "force-dynamic";
export async function GET() { const items = await showcase(); if (items.some((c) => !c.cover && c.tags.includes("Game"))) after(() => coverMissing(2).catch(() => 0)); /* a game without a cover gets one drawn, once */ return NextResponse.json({ items }, { headers: { "cache-control": "public, max-age=30" } }); }
/** Remix: a copy of a showcased project becomes a new project of the signed in visitor. */
export async function POST(req: Request) {
  if (!(await getAccountId())) return NextResponse.json({ error: "Create an account to remix a project.", code: "auth" }, { status: 401 });
  const body = z.object({ slug: z.string().regex(SLUG) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const r = await remix(body.data.slug, await getSession());
  return r.ok ? NextResponse.json({ id: r.id }) : NextResponse.json({ error: r.error }, { status: r.status });
}

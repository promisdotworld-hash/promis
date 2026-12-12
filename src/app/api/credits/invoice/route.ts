import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount } from "@/lib/accounts";
import { createInvoice, publicInvoice } from "@/lib/invoices";
export const dynamic = "force-dynamic";
const Body = z.object({ credits: z.number().int().positive().max(10_000_000), slot: z.enum(["eth", "stable", "promis"]) });
/** A payment request: Promis's address and the exact amount to send from any wallet. */
export async function POST(req: Request) {
  const account = await currentAccount(); if (!account) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: "Choose a pack and a currency." }, { status: 400 });
  const r = await createInvoice(account.id, b.data.credits, b.data.slot);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ invoice: publicInvoice(r.invoice) });
}

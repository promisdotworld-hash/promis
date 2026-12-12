import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount } from "@/lib/accounts";
import { checkInvoice, getInvoice, publicInvoice, settleInvoice, verifyTx } from "@/lib/invoices";
import { balance } from "@/lib/ledger";
import { store } from "@/lib/store";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const mine = async (id: string) => { const account = await currentAccount(); if (!account) return { error: NextResponse.json({ error: "Sign in first." }, { status: 401 }) } as const; const inv = await getInvoice(id); if (!inv || inv.accountId !== account.id) return { error: NextResponse.json({ error: "Payment request not found." }, { status: 404 }) } as const; return { account, inv } as const; };
const reply = async (accountId: string, inv: Parameters<typeof publicInvoice>[0], credits?: number) => NextResponse.json({ invoice: publicInvoice(inv), credits: credits ?? (inv.status === "paid" ? inv.credits : 0), balance: balance((await store.getAccount(accountId)).ledger) });
/** Looks for the payment onchain. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const m = await mine((await ctx.params).id); if ("error" in m) return m.error;
  return reply(m.account.id, await checkInvoice(m.inv));
}
const Body = z.object({ txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/) });
/** The buyer hands over the transaction hash: it is checked against this request onchain. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const m = await mine((await ctx.params).id); if ("error" in m) return m.error;
  if (m.inv.status === "paid") return reply(m.account.id, m.inv);
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: "That is not a transaction hash." }, { status: 400 });
  const v = await verifyTx(m.inv, b.data.txHash as `0x${string}`); if (!v.ok) return NextResponse.json({ error: v.error }, { status: v.status });
  const r = await settleInvoice(m.inv, b.data.txHash as `0x${string}`, v.block, v.payer); if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return reply(m.account.id, r.invoice, r.credits);
}

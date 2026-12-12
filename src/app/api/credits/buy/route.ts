import { PAY, web3Off } from "@/lib/web3";
import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount } from "@/lib/accounts";
import { claimPayment, treasury } from "@/lib/payments";
import { balance } from "@/lib/ledger";
import { store } from "@/lib/store";
export const dynamic = "force-dynamic";
const Body = z.object({ txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/) });
/** Credits the signed in account for a payment it made. Only the transaction hash comes from the browser. */
export async function POST(req: Request) { if (!PAY && !treasury()) return web3Off();
  const account = await currentAccount();
  if (!account) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid transaction hash" }, { status: 400 });
  const r = await claimPayment(account.id, body.data.txHash as `0x${string}`);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ credits: r.credits, balance: balance((await store.getAccount(account.id)).ledger) });
}

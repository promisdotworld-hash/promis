import { WEB3, web3Off } from "@/lib/web3";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createPublicClient, http, erc20Abi, formatUnits, type Address } from "viem";
import { getSession, getAccountId } from "@/lib/session";
import { store } from "@/lib/store";
import { robinhood } from "@/lib/chain";
import { parseRecipients } from "@/lib/merkle";
import { airdrops, type AirdropList } from "@/lib/airdrop";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ token: z.string().regex(/^0x[a-fA-F0-9]{40}$/), list: z.string().min(1).max(2_500_000) });
const view = (d: AirdropList | null) => (d ? { root: d.root, token: d.token, symbol: d.symbol, decimals: d.decimals, total: d.total, totalText: formatUnits(BigInt(d.total), d.decimals), recipients: d.rows.length, savedAt: d.savedAt } : null);

/** The airdrop list saved for this project (a summary, never the whole list). */
export async function GET(_req: Request, ctx: Ctx) { if (!WEB3) return web3Off();
  const project = await store.getProject((await ctx.params).id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  return NextResponse.json({ draft: view(await airdrops.draft(project.id)) });
}
/** Reads a pasted list, turns it into a Merkle tree and saves it as the draft a new airdrop contract will be deployed with. */
export async function POST(req: Request, ctx: Ctx) { if (!WEB3) return web3Off();
  if (!(await getAccountId())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const project = await store.getProject((await ctx.params).id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Send a token address and a list." }, { status: 400 });
  const client = createPublicClient({ chain: robinhood, transport: http() }), address = body.data.token as Address;
  const [symbol, decimals] = await Promise.all([client.readContract({ address, abi: erc20Abi, functionName: "symbol" }).catch(() => null), client.readContract({ address, abi: erc20Abi, functionName: "decimals" }).catch(() => null)]);
  if (symbol == null || decimals == null) return NextResponse.json({ error: "That address is not a readable ERC-20 token on Robinhood Chain." }, { status: 400 });
  const parsed = parseRecipients(body.data.list, Number(decimals));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  return NextResponse.json({ draft: view(await airdrops.saveDraft(project.id, { address, decimals: Number(decimals), symbol: String(symbol).slice(0, 16) }, parsed.list)) });
}

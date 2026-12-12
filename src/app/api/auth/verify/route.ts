import { PAY } from "@/lib/web3";
import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { createPublicClient, http, verifyMessage } from "viem";
import { robinhood } from "@/lib/chain";
import { setWalletSession, clearUserSession, walletOwner, walletAuthAvailable } from "@/lib/session";
import { createAccount, claimGuest, publicAccount } from "@/lib/accounts";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
const Body = z.object({ address: z.string().regex(/^0x[a-fA-F0-9]{40}$/), message: z.string().max(1200), signature: z.string().regex(/^0x[a-fA-F0-9]+$/).max(4000) });

/** Verifies a signed sign-in message. Signing costs no gas and moves nothing. */
export async function POST(req: Request) {
  if (!walletAuthAvailable()) return NextResponse.json({ error: "Wallet sign in is not configured on this host." }, { status: 503 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { address, message, signature } = body.data;
  const jar = await cookies();
  const nonce = jar.get("promis_nonce")?.value;
  const host = (await headers()).get("host") ?? "";
  const issued = Date.parse(/Issued At: (.+)/.exec(message)?.[1] ?? "");
  // The message must be bound to this site, this address, this chain and the one-time nonce we issued.
  const ok = !!nonce && message.startsWith(`${host} wants you to sign in with your Ethereum account:\n${address}\n`)
    && message.includes(`\nNonce: ${nonce}\n`) && message.includes("\nChain ID: 4663\n") && Math.abs(Date.now() - issued) < 10 * 60 * 1000;
  if (!ok) return NextResponse.json({ error: "Sign in message is not valid for this site. Try again." }, { status: 400 });
  const args = { address: address as `0x${string}`, message, signature: signature as `0x${string}` };
  // Ordinary wallets verify locally with no network call. Smart contract wallets fall back to an onchain check.
  const valid = (await verifyMessage(args).catch(() => false))
    || (await createPublicClient({ chain: robinhood, transport: http() }).verifyMessage(args).catch(() => false));
  if (!valid) return NextResponse.json({ error: "Signature does not match the address." }, { status: 401 });
  jar.delete("promis_nonce");
  // First sign in with this wallet creates the account: free credits once, counted against the network address.
  const id = walletOwner(address);
  let account = await store.findAccount(id), warning: string | null = null;
  if (!account && !PAY) return NextResponse.json({ error: "New accounts use email. Sign up with your email instead." }, { status: 403 });
  if (!account) {
    const r = await createAccount({ kind: "wallet", wallet: address, id });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    account = r.account; warning = r.warning;
  } else if (account.blocked) return NextResponse.json({ error: "This account is suspended." }, { status: 403 });
  else if (!account.kind || account.kind === "guest") { account.kind = "wallet"; account.wallet = address.toLowerCase(); await store.saveAccount(account); }
  await clearUserSession(); await setWalletSession(address);
  const claimed = await claimGuest(id);
  return NextResponse.json({ address: address.toLowerCase(), claimed, warning, account: publicAccount(account) });
}

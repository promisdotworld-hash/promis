import { WEB3, web3Off } from "@/lib/web3";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createPublicClient, http, parseEventLogs, erc20Abi } from "viem";
import { getSession, getWallet } from "@/lib/session";
import { store, newId } from "@/lib/store";
import { robinhood, PONS, ponsAbi, type ProjectToken } from "@/lib/chain";
import { kitConfig } from "@/lib/kit";
import { getCloud } from "@/lib/cloud";

export const dynamic = "force-dynamic";
const Body = z.object({ txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/) });

/**
 * Links a launched token to a project. Nothing is trusted from the browser except the transaction hash:
 * the receipt is read from Robinhood Chain and must contain a TokenLaunched event from the Pons factory, deployed by the signed in wallet.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) { if (!WEB3) return web3Off();
  const wallet = await getWallet();
  if (!wallet) return NextResponse.json({ error: "Sign in with your wallet first." }, { status: 401 });
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (project.token) return NextResponse.json({ error: "This project already has a token." }, { status: 409 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid transaction hash" }, { status: 400 });

  const client = createPublicClient({ chain: robinhood, transport: http() });
  const receipt = await client.getTransactionReceipt({ hash: body.data.txHash as `0x${string}` }).catch(() => null);
  if (!receipt) return NextResponse.json({ error: "Transaction not found on Robinhood Chain yet. Try again in a moment." }, { status: 404 });
  if (receipt.status !== "success") return NextResponse.json({ error: "The transaction reverted. No token was created." }, { status: 400 });
  const logs = parseEventLogs({ abi: ponsAbi, eventName: "TokenLaunched", logs: receipt.logs }).filter((l) => l.address.toLowerCase() === PONS.factory.toLowerCase());
  const ev = logs[0];
  if (!ev) return NextResponse.json({ error: "This transaction is not a Pons token launch." }, { status: 400 });
  if (ev.args.deployer.toLowerCase() !== wallet) return NextResponse.json({ error: "This token was launched by a different wallet." }, { status: 403 });

  const [name, symbol] = await Promise.all([
    client.readContract({ address: ev.args.token, abi: erc20Abi, functionName: "name" }).catch(() => project.name),
    client.readContract({ address: ev.args.token, abi: erc20Abi, functionName: "symbol" }).catch(() => ""),
  ]);
  const token: ProjectToken = { address: ev.args.token, curve: ev.args.curve, deployer: wallet, txHash: body.data.txHash, name, symbol, launchedAt: new Date().toISOString() };
  const cloud = await getCloud(project.id, true).catch(() => null);
  await store.updateProject(project.id, project.ownerId, (p) => {
    p.token = token;
  
    // If the project carries the onchain kit, point it at the real token in a new version. Free: no model call.
    const current = p.versions.find((v) => v.n === p.current);
    const cfgPath = current && Object.keys(current.files).find((k) => k.endsWith("promis.config.js"));
    if (current && cfgPath) {
      const n = (p.versions.at(-1)?.n ?? 0) + 1;
      p.versions.push({ ...current, n, at: token.launchedAt, summary: `Token ${symbol} linked`, files: { ...current.files, [cfgPath]: kitConfig(token, p.contracts ?? null, cloud) } });
      p.current = n;
    }
    if (p.dna) p.dna = { ...p.dna, revision: p.dna.revision + 1, decisions: [...p.dna.decisions, { at: token.launchedAt, decision: `Token ${symbol} launched on Robinhood Chain`, rationale: `Launched through Pons by ${wallet}. Contract ${token.address}.` }].slice(-60) };
    p.messages.push({ id: newId("msg"), role: "core", text: `${name} (${symbol}) is live on Robinhood Chain at ${token.address}. I verified the launch onchain and linked it to this project.`, at: token.launchedAt });
  });
  return NextResponse.json({ token });
}

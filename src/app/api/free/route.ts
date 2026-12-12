import { NextResponse, after } from "next/server";
import { currentAccount } from "@/lib/accounts";
import { adminAccount } from "@/lib/assets/test-tier";
import { hasModel } from "@/lib/anthropic";
import { makeFreeGame } from "@/lib/creation/free-game";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 800; /* the model writes a whole game: minutes */

/** FREE MODE: an admin asks for a game in words; the model writes it in the background; the answer is where it will be played. */
export async function POST(req: Request) {
  const account = await currentAccount();
  if (!adminAccount(account)) return NextResponse.json({ error: "Free mode is for admins while it is an experiment." }, { status: 403 });
  if (!hasModel()) return NextResponse.json({ error: "No model is connected." }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { prompt?: unknown } | null, prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length < 4) return NextResponse.json({ error: "Say what game to make." }, { status: 400 });
  const id = `fg_${randomBytes(8).toString("hex")}`;
  after(() => makeFreeGame(id, prompt, { origin: new URL(req.url).origin }).then(() => undefined));
  return NextResponse.json({ id, play: `/api/free/${id}` });
}

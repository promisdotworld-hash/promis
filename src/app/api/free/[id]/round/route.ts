import { NextResponse, after } from "next/server";
import { improveRound, roundKeyOk } from "@/lib/creation/free-game";

export const dynamic = "force-dynamic";
export const maxDuration = 800; /* one round of the model rewriting a whole game */

/** The next round of improving a free game. Only Promis starts one: the request carries the round key made from the server's secret. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^fg_[a-z0-9]{8,24}$/.test(id) || !roundKeyOk(id, req.headers.get("x-free-round"))) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  after(() => improveRound(id).then(() => undefined).catch((e) => console.warn(`[free] round of ${id} failed: ${String(e).slice(0, 160)}`)));
  return NextResponse.json({ ok: true }, { status: 202 });
}

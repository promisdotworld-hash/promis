import { WEB3, web3Off } from "@/lib/web3";
import { NextResponse } from "next/server";
import { getSnapshot, getInsight } from "@/lib/market";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** Live launch activity from the Pons factory, plus the model's labeled interpretation when a model is connected. */
export async function GET() { if (!WEB3) return web3Off();
  try {
    const snap = await getSnapshot();
    const insight = await getInsight(snap);
    const { sample: _sample, ...pub } = snap; void _sample; // raw third party token names are not sent to the page
    return NextResponse.json({ snapshot: pub, insight });
  } catch (e) {
    return NextResponse.json({ error: `Could not read Robinhood Chain: ${(e as Error).message.slice(0, 140)}` }, { status: 502 });
  }
}

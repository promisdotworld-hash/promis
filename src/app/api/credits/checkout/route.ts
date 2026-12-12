import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount } from "@/lib/accounts";
import { getSettings } from "@/lib/settings";
import { startCheckout, stripeReady } from "@/lib/stripe";
export const dynamic = "force-dynamic";
const Body = z.object({ credits: z.number().int().min(1).max(100000) });
/** Opens Stripe's payment page for one credit pack. Credits arrive only through the verified webhook after Stripe confirms payment. */
export async function POST(req: Request) {
  if (!stripeReady()) return NextResponse.json({ error: "Card payments are not open yet." }, { status: 503 });
  const account = await currentAccount();
  if (!account) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (account.blocked) return NextResponse.json({ error: "This account is suspended." }, { status: 403 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Choose a pack" }, { status: 400 });
  const s = await getSettings(true);
  if (!s.packs.includes(body.data.credits)) return NextResponse.json({ error: "Choose one of the packs" }, { status: 400 });
  try {
    const url = await startCheckout({ accountId: account.id, email: account.email, credits: body.data.credits, settings: s, origin: new URL(req.url).origin });
    return NextResponse.json({ url });
  } catch (e) { console.error("[stripe] checkout", (e as Error).message); return NextResponse.json({ error: "The payment page could not be opened. Try again in a moment." }, { status: 502 }); }
}

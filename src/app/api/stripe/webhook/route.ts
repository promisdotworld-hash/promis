import { NextResponse } from "next/server";
import { verifyStripe, applyStripeEvent } from "@/lib/stripe";
export const dynamic = "force-dynamic";
/** Stripe's signed notifications. The signature is checked on the raw body before anything is read from it. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripe(raw, req.headers.get("stripe-signature"))) return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  let e: { type?: string; data?: { object?: Record<string, unknown> } };
  try { e = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad body" }, { status: 400 }); }
  try { const r = await applyStripeEvent(e); return NextResponse.json({ received: true, credited: r.credited }); }
  catch (err) { console.error("[stripe] webhook", (err as Error).message); return NextResponse.json({ error: "Retry" }, { status: 500 }); } // Stripe retries a failed delivery
}

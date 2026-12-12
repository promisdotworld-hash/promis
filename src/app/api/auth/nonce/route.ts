import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { walletAuthAvailable } from "@/lib/session";

export const dynamic = "force-dynamic";
export async function GET() {
  if (!walletAuthAvailable()) return NextResponse.json({ error: "Wallet sign in is not configured on this host (PROMIS_SESSION_SECRET)." }, { status: 503 });
  const nonce = crypto.randomBytes(16).toString("hex");
  (await cookies()).set("promis_nonce", nonce, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return NextResponse.json({ nonce });
}

import { NextResponse } from "next/server";
import { clearWalletSession, clearUserSession } from "@/lib/session";
export const dynamic = "force-dynamic";
export async function POST() { await clearWalletSession(); await clearUserSession(); return NextResponse.json({ ok: true }); }

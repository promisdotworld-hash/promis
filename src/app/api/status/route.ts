import { NextResponse } from "next/server";
import { hasModel } from "@/lib/anthropic";
import { storageMode } from "@/lib/store";

export const dynamic = "force-dynamic";
/** Honest capability report. The interface reads this instead of assuming. */
export async function GET() {
  return NextResponse.json({
    model: { connected: hasModel() }, // the underlying model is an implementation detail and is not exposed
    storage: storageMode() === "unavailable" ? "unavailable" : "ok", // how things are stored is nobody else's business
  });
}

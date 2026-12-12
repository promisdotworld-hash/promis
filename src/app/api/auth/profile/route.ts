import { NextResponse } from "next/server";
import { z } from "zod";
import { getAccountId } from "@/lib/session";
import { claimName, nameAllowed, nameOwner, publicAccount } from "@/lib/accounts";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";
const clean = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);

/** Is this creator name free? Used while someone types one. */
export async function GET(req: Request) {
  const id = await getAccountId(); if (!id) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const name = clean(new URL(req.url).searchParams.get("name") ?? "");
  if (!nameAllowed(name)) return NextResponse.json({ name, available: false, reason: name.length < 3 ? "Use at least 3 characters." : "That name cannot be used." });
  const owner = await nameOwner(name);
  return NextResponse.json({ name, available: !owner || owner === id });
}

const Body = z.object({ name: z.string().max(40).optional(), interests: z.array(z.string().max(40)).max(12).optional(), heard: z.string().max(40).optional(), done: z.boolean().optional() });
/** Saves what the welcome steps asked: a creator name, what the creator wants to build and where they heard of Promis. */
export async function POST(req: Request) {
  const id = await getAccountId(); if (!id) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const name = body.data.name != null ? clean(body.data.name) : null;
  if (name != null) {
    if (!nameAllowed(name)) return NextResponse.json({ error: "Names are 3 to 20 letters, numbers or underscores." }, { status: 400 });
    if (!(await claimName(id, name))) return NextResponse.json({ error: "That name is taken. Try another." }, { status: 409 });
  }
  const account = await store.updateAccount(id, (a) => {
    if (name) a.name = name;
    if (body.data.interests || body.data.heard || body.data.done != null) a.welcome = { done: body.data.done ?? a.welcome?.done ?? false, interests: body.data.interests ?? a.welcome?.interests, heard: body.data.heard ?? a.welcome?.heard, at: new Date().toISOString() };
  });
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  return NextResponse.json({ account: publicAccount(account) });
}

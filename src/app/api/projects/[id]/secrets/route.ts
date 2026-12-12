import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getAccountId } from "@/lib/session";
import { store } from "@/lib/store";
import { vault } from "@/lib/vault";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const guard = async (ctx: Ctx) => ((await getAccountId()) ? store.getProject((await ctx.params).id, await getSession()).catch(() => null) : null);
const Put = z.object({ name: z.string().trim().max(40), value: z.string().max(4000) });

/** Store or replace a secret. The value is encrypted and can never be read back through any route. */
export async function PUT(req: Request, ctx: Ctx) {
  const project = await guard(ctx);
  if (!project) return NextResponse.json({ error: "Sign in as the project owner." }, { status: 401 });
  const body = Put.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (body.data.name.toUpperCase() === "TELEGRAM_BOT_TOKEN") return NextResponse.json({ error: "Connect the bot under Telegram instead: it also tells Telegram where to deliver messages." }, { status: 400 });
  const r = await vault.set(project.id, body.data.name.toUpperCase(), body.data.value);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ secrets: (await vault.list(project.id)).filter((x) => x.name !== "TELEGRAM_BOT_TOKEN") });
}
export async function DELETE(req: Request, ctx: Ctx) {
  const project = await guard(ctx);
  if (!project) return NextResponse.json({ error: "Sign in as the project owner." }, { status: 401 });
  const name = (new URL(req.url).searchParams.get("name") ?? "").toUpperCase();
  if (name === "TELEGRAM_BOT_TOKEN") return NextResponse.json({ error: "Disconnect the bot under Telegram instead." }, { status: 400 });
  await vault.remove(project.id, name);
  return NextResponse.json({ secrets: (await vault.list(project.id)).filter((x) => x.name !== "TELEGRAM_BOT_TOKEN") });
}

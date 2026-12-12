import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getAccountId } from "@/lib/session";
import { store } from "@/lib/store";
import { telegram } from "@/lib/telegram";
import { vaultAvailable } from "@/lib/vault";
import { sitesDomain } from "@/lib/hosts";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const load = async (ctx: Ctx) => store.getProject((await ctx.params).id, await getSession()).catch(() => null);
const owner = async (ctx: Ctx) => ((await getAccountId()) ? load(ctx) : null);

/** Is a Telegram bot connected, and is Telegram delivering to it? The bot token is never returned. */
export async function GET(_req: Request, ctx: Ctx) {
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  return NextResponse.json({ ...(await telegram.status(project.id)), published: !!project.site, vault: vaultAvailable() });
}
/** Connect a bot made with @BotFather. */
export async function POST(req: Request, ctx: Ctx) {
  const project = await owner(ctx);
  if (!project) return NextResponse.json({ error: "Sign in as the project owner." }, { status: 401 });
  if (!project.site) return NextResponse.json({ error: "Publish the site first. The bot speaks for the published project." }, { status: 400 });
  const body = z.object({ token: z.string().min(20).max(120) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Paste the bot token from @BotFather." }, { status: 400 });
  // Telegram must deliver to the app's permanent address, never to the address of one deployment.
  const seen = req.headers.get("host") ?? new URL(req.url).host, declared = (process.env.PROMIS_APP_HOSTS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean)[0], sd = sitesDomain();
  const host = declared || (seen.endsWith(".vercel.app") && sd && sd !== "localhost" ? sd : seen);
  const origin = `${host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https"}://${host}`;
  const r = await telegram.connect({ id: project.id, ownerId: project.ownerId, slug: project.site.slug }, body.data.token, origin);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ...(await telegram.status(project.id)), published: true, vault: true });
}
export async function DELETE(_req: Request, ctx: Ctx) {
  const project = await owner(ctx);
  if (!project) return NextResponse.json({ error: "Sign in as the project owner." }, { status: 401 });
  await telegram.disconnect(project.id);
  return NextResponse.json({ connected: false, published: !!project.site, vault: vaultAvailable() });
}

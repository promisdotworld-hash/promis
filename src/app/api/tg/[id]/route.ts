import { handleTelegram } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Telegram delivers a connected bot's messages here. The caller proves itself with the secret set when the bot was connected. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handleTelegram((await ctx.params).id, req);
}

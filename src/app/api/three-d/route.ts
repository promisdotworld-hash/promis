import { z } from "zod";
import { currentAccount, throttled, strike } from "@/lib/accounts";
import { isAdmin } from "@/lib/usage";
import { startJob, listJobs, engineStatus } from "@/lib/promis3d-server";
import { imageStatus } from "@/lib/promis3d-image";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const Body = z.object({ image: z.string().min(100).max(4_200_000), mime: z.enum(["image/png", "image/jpeg", "image/webp"]), mode: z.enum(["draft", "standard", "high"]).default("standard"), use: z.enum(["game asset", "character", "environment", "website object"]).default("game asset"), name: z.string().trim().max(120).default(""), model: z.enum(["sf3d", "triposr"]).optional() });

/** Whether generation is available to this visitor, and their finished models. */
export async function GET() {
  const s = engineStatus(), admin = await isAdmin(), me = await currentAccount();
  return Response.json({ connected: s.connected, model: s.provider, textures: s.textures, describe: imageStatus().connected, allowed: s.connected && admin.ok && !!me, reason: !s.connected ? s.reason : !me ? "Sign in to generate." : !admin.ok ? "Generation is open to the Promis team only while the cost of a model is being measured." : null, jobs: admin.ok && me ? await listJobs(me.id) : [] });
}
/** Starts one generation. Each one spends GPU time, so for now only the team may start them, and never more than 20 an hour. */
export async function POST(req: Request) {
  const me = await currentAccount(); if (!me) return Response.json({ error: "Sign in to generate." }, { status: 401 });
  const admin = await isAdmin(); if (!admin.ok) return Response.json({ error: "Generation is open to the Promis team only while the cost of a model is being measured." }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null)); if (!parsed.success) return Response.json({ error: "Send one PNG, JPEG or WebP image under 3 MB." }, { status: 400 });
  if (await throttled(`three-d:${me.id}`, 20, 60 * 60 * 1000)) return Response.json({ error: "That is 20 models this hour. Try again later." }, { status: 429 });
  const r = await startJob(me.id, { ...parsed.data, base64: parsed.data.image.replace(/^data:[^,]+,/, "") });
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
  await strike(`three-d:${me.id}`, 60 * 60 * 1000);
  return Response.json({ job: r.job });
}

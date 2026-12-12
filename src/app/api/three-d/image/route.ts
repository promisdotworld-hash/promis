import { z } from "zod";
import { currentAccount, throttled, strike } from "@/lib/accounts";
import { isAdmin } from "@/lib/usage";
import { drawReference } from "@/lib/promis3d-image";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const Body = z.object({ subject: z.string().trim().min(3).max(300), kind: z.enum(["building", "nature", "prop", "character", "creature"]).default("prop"), style: z.string().max(40).default("dark-magic") });

/** Draws one reference image from a description, in a world's style. Each one costs money at the image model, so for now only the team may ask, and never more than 40 an hour. */
export async function POST(req: Request) {
  const me = await currentAccount(); if (!me) return Response.json({ error: "Sign in to generate." }, { status: 401 });
  const admin = await isAdmin(); if (!admin.ok) return Response.json({ error: "Generation is open to the Promis team only while the cost of a model is being measured." }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null)); if (!parsed.success) return Response.json({ error: "Describe the object in a few words." }, { status: 400 });
  if (await throttled(`three-d-image:${me.id}`, 40, 60 * 60 * 1000)) return Response.json({ error: "That is 40 images this hour. Try again later." }, { status: 429 });
  const r = await drawReference(parsed.data.subject, parsed.data.kind, { style: parsed.data.style });
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
  await strike(`three-d-image:${me.id}`, 60 * 60 * 1000);
  return Response.json({ image: `data:${r.mime};base64,${r.base64}`, mime: r.mime });
}

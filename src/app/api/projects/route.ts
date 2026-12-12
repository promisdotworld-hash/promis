import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store, newId, type Project } from "@/lib/store";
import { nameFrom } from "@/lib/fallback";
import { currentAccount } from "@/lib/accounts";
import { isReference } from "@/lib/references";
import { isCopyable } from "@/lib/creation/copyable";

export const dynamic = "force-dynamic";
const Body = z.object({ prompt: z.string().trim().min(3, "Describe what you want to create").max(8000, "That is longer than 8000 characters. Shorten it a little."), like: z.string().max(40).optional() });

export async function GET() {
  const owner = await getSession();
  return NextResponse.json({ projects: await store.listProjects(owner) });
}

export async function POST(req: Request) {
  const account = await currentAccount();
  if (!account) return NextResponse.json({ error: "Create an account to start building. You get free credits.", code: "auth" }, { status: 401 });
  if (account.blocked) return NextResponse.json({ error: "This account is suspended.", code: "blocked" }, { status: 403 });
  const owner = account.id;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const now = new Date().toISOString();
  const project: Project = {
    id: newId("prj"), ownerId: owner, name: nameFrom(parsed.data.prompt), prompt: parsed.data.prompt, createdAt: now, updatedAt: now, ...(isReference(parsed.data.like) || isCopyable(parsed.data.like) ? { like: parsed.data.like } : {}),
    dna: null, versions: [], current: 0, activity: [],
    messages: [{ id: newId("msg"), role: "user", text: parsed.data.prompt, at: now }],
  };
  try { await store.saveProject(project); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 503 }); }
  return NextResponse.json({ id: project.id });
}

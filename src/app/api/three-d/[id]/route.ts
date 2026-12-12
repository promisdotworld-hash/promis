import { currentAccount } from "@/lib/accounts";
import { readJob } from "@/lib/promis3d-server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentAccount(), { id } = await params; if (!me || !/^j3d_[a-f0-9]{18}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  const r = await readJob(id, me.id); return r ? Response.json(r) : Response.json({ error: "Not found." }, { status: 404 });
}

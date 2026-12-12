import { NextResponse } from "next/server";
import { repairWorldHeader } from "@/lib/visual/world";
import { titleOf } from "@/lib/title";
import { ENGINE_RUNTIME } from "@/lib/engine";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { balance } from "@/lib/ledger";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getSession();
  const { id } = await params;
  const project = await store.getProject(id, owner).catch(() => null);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const account = await store.getAccount(owner);
  const s = await getSettings();
  // The preview runs the current game engine, not the copy stored when the project was last built.
  if (/[\n#]/.test(project.name)) project.name = titleOf(project.name); /* a name taken whole from a markdown brief, shown clean */
  for (const v of (project as { versions?: { files?: Record<string, string> }[] }).versions ?? []) if (v.files?.["assets/js/game.js"]) v.files["assets/js/game.js"] = repairWorldHeader(v.files["assets/js/game.js"]); /* a world whose name once broke its own first line starts again */
  for (const v of (project as { versions?: { files?: Record<string, string> }[] }).versions ?? []) for (const k of Object.keys(v.files ?? {})) if (/(^|\/)promis-game\.js$/.test(k)) v.files![k] = `globalThis.__PROMIS_3D_BASE = ${JSON.stringify(`${new URL(req.url).origin}/api/models/${project.id}/`)};\n` + ENGINE_RUNTIME; // the preview is a sealed frame: it is told where this project's own models are kept
  /* 12 Dec 2026: only the version shown carries its files. Every version held the whole engine (3.4 MB), the Lab fetched the project again at each step of a build,
     and a world with ten versions sent 35 MB each time: a phone's tab ran out of memory and closed. Older versions keep their file names (the list counts them);
     restoring one happens on the server, which reads it whole. */
  for (const v of (project as { versions?: { n: number; files?: Record<string, string> }[] }).versions ?? []) if (v.n !== project.current && v.files) v.files = Object.fromEntries(Object.keys(v.files).map((k) => [k, ""]));
  return NextResponse.json({ project, account: { balance: balance(account.ledger), ledger: account.ledger.slice(-40), budgetCap: account.budgetCap, signedIn: account.kind === "wallet" || account.kind === "email", prices: s.prices } });
}

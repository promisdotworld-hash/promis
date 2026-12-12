import { NextResponse } from "next/server";
import { getSession, getAccountId } from "@/lib/session";
import { store } from "@/lib/store";
import { getCloud, saveCloud, cloudActive } from "@/lib/cloud";
import { vault, vaultAvailable } from "@/lib/vault";
import { getSettings } from "@/lib/settings";
import { siteUrl } from "@/lib/sites";
import { hasModel } from "@/lib/anthropic";
import { kitConfig } from "@/lib/kit";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const load = async (ctx: Ctx) => store.getProject((await ctx.params).id, await getSession()).catch(() => null);

/** The project's backend: configuration, which secrets exist (never their values) and how much the assistant has been used. */
export async function GET(req: Request, ctx: Ctx) {
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const want = new URL(req.url).searchParams.get("rows");
  if (want) { // the owner reads what a collection has gathered
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(want)) return NextResponse.json({ error: "Invalid collection" }, { status: 400 });
    const rows = await store.listRows<{ id: string; at: string; wallet: string | null; data: Record<string, unknown> }>(`cloud/${project.id}/data/${want}/`, 500);
    return NextResponse.json({ rows: rows.sort((a, b) => b.at.localeCompare(a.at)).map((r) => ({ id: r.id, at: r.at, wallet: r.wallet, ...r.data })) });
  }
  const [cloud, secrets, s, meter] = await Promise.all([getCloud(project.id, true), vault.list(project.id), getSettings(), store.getDoc<{ count: number; day: string; today: number }>(`cloud/${project.id}/ai-meter.json`)]);
  const counts: Record<string, number> = {};
  await Promise.all(cloud.collections.map(async (c) => { counts[c.name] = (await store.listDocs(`cloud/${project.id}/data/${c.name}/`)).length; }));
  return NextResponse.json({ cloud, secrets: secrets.filter((x) => x.name !== "TELEGRAM_BOT_TOKEN"), vault: vaultAvailable(), promisAi: hasModel(), aiMessagesPerCredit: s.aiMessagesPerCredit, signedIn: !!(await getAccountId()),
    leaguePlayers: cloud.league.enabled ? (await store.listDocs(`cloud/${project.id}/league/p/`)).length : 0, usage: { messages: meter?.count ?? 0, today: meter && meter.day === new Date().toISOString().slice(0, 10) ? meter.today : 0 }, counts, url: project.site ? siteUrl(project.site.slug) : null, hasToken: !!project.token });
}

/** Save the configuration. It takes effect on the published site within seconds: no rebuild and no republish. */
export async function POST(req: Request, ctx: Ctx) {
  if (!(await getAccountId())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const before = await getCloud(project.id, true);
  const cloud = await saveCloud(project.id, body);
  // The site's config file tells its pages which backend features exist. Keep it current in a new version when that changes.
  const shape = (c: typeof cloud) => JSON.stringify([c.ai.enabled, c.ai.name, c.collections.map((x) => x.name), c.league.enabled, c.league.name, c.league.startCash, c.league.endsAt]);
  if (shape(before) !== shape(cloud)) await store.updateProject(project.id, project.ownerId, (p) => {
    const cur = p.versions.find((v) => v.n === p.current), path = cur && Object.keys(cur.files).find((k) => k.endsWith("promis.config.js"));
    if (!cur || !path) return false;
    const n = (p.versions.at(-1)?.n ?? 0) + 1;
    p.versions.push({ ...cur, n, at: new Date().toISOString(), summary: "Backend settings changed", files: { ...cur.files, [path]: kitConfig(p.token ?? null, p.contracts ?? null, cloud) } });
    p.versions = p.versions.slice(-30); p.current = n;
  });
  return NextResponse.json({ cloud, active: cloudActive(cloud) });
}

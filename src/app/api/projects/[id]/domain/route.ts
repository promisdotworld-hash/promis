import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getAccountId } from "@/lib/session";
import { store } from "@/lib/store";
import { sites, hostApi, domainProblem, customDomainsAvailable } from "@/lib/sites";

export const dynamic = "force-dynamic";
const Body = z.object({ domain: z.string().trim().toLowerCase().max(253) });
type Ctx = { params: Promise<{ id: string }> };
const load = async (ctx: Ctx) => store.getProject((await ctx.params).id, await getSession()).catch(() => null);

/** Live status of the connected domain, read from the host: ownership, DNS and the records to create. */
export async function GET(_req: Request, ctx: Ctx) {
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const d = project.site?.domain;
  if (!d) return NextResponse.json({ domain: null });
  return NextResponse.json({ domain: d, status: await hostApi.status(d.name).catch(() => null) });
}

/** Connect the creator's own domain to the published site. */
export async function POST(req: Request, ctx: Ctx) {
  if (!customDomainsAvailable()) return NextResponse.json({ error: "Custom domains are not set up on this deployment yet." }, { status: 503 });
  if (!(await getAccountId())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!project.site) return NextResponse.json({ error: "Publish the site first." }, { status: 400 });
  if (project.site.domain) return NextResponse.json({ error: "Remove the current domain first." }, { status: 409 });
  const body = Body.safeParse(await req.json().catch(() => null));
  const host = body.success ? body.data.domain.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "") : "";
  const problem = domainProblem(host);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const existing = await sites.domain(host, true);
  if (existing && existing.projectId !== project.id) return NextResponse.json({ error: "That domain is already connected to another Promis site." }, { status: 409 });
  const r = await hostApi.add(host);
  if (!r.ok && r.status !== 409) return NextResponse.json({ error: r.error }, { status: 502 });
  if (!r.ok && !existing) { // 409 without a record of ours: it belongs to something else on the host
    const st = await hostApi.status(host).catch(() => null);
    if (!st) return NextResponse.json({ error: "That domain is already in use elsewhere and cannot be connected." }, { status: 409 });
  }
  const addedAt = new Date().toISOString();
  await sites.putDomain({ host, slug: project.site.slug, projectId: project.id, ownerId: project.ownerId, addedAt });
  await store.updateProject(project.id, project.ownerId, (p) => { if (p.site) p.site = { ...p.site, domain: { name: host, addedAt } }; });
  return NextResponse.json({ domain: { name: host, addedAt }, status: await hostApi.status(host).catch(() => null) });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const d = project.site?.domain;
  if (!project.site || !d) return NextResponse.json({ ok: true });
  await hostApi.remove(d.name).catch(() => null);
  await sites.removeDomain(d.name);
  await store.updateProject(project.id, project.ownerId, (p) => { if (p.site) p.site = { slug: p.site.slug, version: p.site.version, publishedAt: p.site.publishedAt }; });
  return NextResponse.json({ ok: true });
}

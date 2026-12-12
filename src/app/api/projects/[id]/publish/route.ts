import { NextResponse, after } from "next/server";
import { makeCover } from "@/lib/covers";
import { z } from "zod";
import { getSession, getAccountId } from "@/lib/session";
import { store, newId } from "@/lib/store";
import { sites, purgeSite, servable, siteUrl, slugProblem, suggestSlug, publishingAvailable, customDomainsAvailable, hostApi } from "@/lib/sites";
import { sitesDomain } from "@/lib/hosts";

export const dynamic = "force-dynamic";
const Body = z.object({ slug: z.string().trim().toLowerCase().max(40).optional() });
type Ctx = { params: Promise<{ id: string }> };
const load = async (ctx: Ctx) => store.getProject((await ctx.params).id, await getSession()).catch(() => null);

/** Publishing state for the Lab. */
export async function GET(_req: Request, ctx: Ctx) {
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const s = project.site ?? null;
  return NextResponse.json({ available: publishingAvailable(), sitesDomain: sitesDomain(), customDomains: customDomainsAvailable(), signedIn: !!(await getAccountId()), suggested: suggestSlug(project.name), site: s ? { ...s, url: siteUrl(s.slug) } : null, current: project.current });
}

/** Publish the current version, or publish an update. The slug is claimed on first publish and can be changed later. */
export async function POST(req: Request, ctx: Ctx) {
  if (!publishingAvailable()) return NextResponse.json({ error: "Publishing is not set up on this deployment yet (PROMIS_SITES_DOMAIN)." }, { status: 503 });
  if (!(await getAccountId())) return NextResponse.json({ error: "Sign in to publish." }, { status: 401 });
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const version = project.versions.find((v) => v.n === project.current);
  if (!version) return NextResponse.json({ error: "Build the project first." }, { status: 400 });
  if (version.mode !== "model") return NextResponse.json({ error: "This version is a dev fallback draft and cannot be published." }, { status: 400 });
  const body = Body.safeParse(await req.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const slug = body.data.slug || project.site?.slug || suggestSlug(project.name);
  const problem = slug ? slugProblem(slug) : "Choose a name for the address.";
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const taken = await sites.get(slug, true);
  if (taken && taken.projectId !== project.id) return NextResponse.json({ error: `${slug} is taken. Choose another name.` }, { status: 409 });

  const at = new Date().toISOString(), previous = project.site?.slug;
  const files = servable(project);
  await sites.put({ slug, projectId: project.id, ownerId: project.ownerId, name: project.name, version: version.n, publishedAt: at, files, listed: project.site?.listed !== false, remix: project.site?.remix === true });
  if (files["play.html"] && project.site?.listed !== false) after(() => makeCover({ slug, name: project.name, files }).catch(() => null)); // a listed game gets its showcase cover, drawn once
  if (previous && previous !== slug) { // renamed: free the old address and move the domain with the site
    await sites.remove(previous);
    const d = project.site?.domain; if (d) await sites.putDomain({ host: d.name, slug, projectId: project.id, ownerId: project.ownerId, addedAt: d.addedAt });
  }
  const first = !project.site, url = siteUrl(slug);
  const site = { ...project.site, slug, version: version.n, publishedAt: at };
  await store.updateProject(project.id, project.ownerId, (p) => {
    p.site = { ...p.site, ...site };
    p.messages.push({ id: newId("msg"), role: "core", text: first ? `${project.name} is live at ${url}. It shows version ${version.n} until you publish again.` : `Published version ${version.n} to ${url}.`, at });
  });
  await purgeSite(slug); if (previous && previous !== slug) await purgeSite(previous);
  return NextResponse.json({ site: { ...site, url } });
}

/** Take the site offline. The project and all its versions stay. */
/** Whether the site appears in the showcase, and whether others may remix it. Takes effect at once, without publishing again. */
export async function PUT(req: Request, ctx: Ctx) {
  if (!(await getAccountId())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const project = await load(ctx);
  if (!project?.site) return NextResponse.json({ error: "Publish the site first." }, { status: 400 });
  const body = z.object({ listed: z.boolean().optional(), remix: z.boolean().optional() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const live = await sites.get(project.site.slug, true);
  const listed = body.data.listed ?? project.site.listed !== false, remix = body.data.remix ?? project.site.remix === true;
  if (live && live.projectId === project.id) await sites.put({ ...live, listed, remix });
  await store.updateProject(project.id, project.ownerId, (p) => { if (p.site) p.site = { ...p.site, listed, remix }; });
  return NextResponse.json({ listed, remix });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!project.site) return NextResponse.json({ ok: true });
  const { slug, domain } = project.site;
  if (domain) { await hostApi.remove(domain.name).catch(() => null); await sites.removeDomain(domain.name); }
  await sites.remove(slug);
  await store.updateProject(project.id, project.ownerId, (p) => { p.site = null; p.messages.push({ id: newId("msg"), role: "core", text: "The site is offline. Nothing else changed.", at: new Date().toISOString() }); });
  await purgeSite(slug);
  return NextResponse.json({ ok: true });
}

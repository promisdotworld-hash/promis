import { isHomeStub } from "./validate";
import { sites, siteUrl, type PublishedSite } from "./sites";
import { siteConfig } from "./cloud";
import { store, newId, type Project } from "./store";
import { kitConfig } from "./kit";
import { coverSlugs, makeCover } from "./covers";

/**
 * The showcase: published sites whose creators have not switched it off. A card is built only from what the site already serves in public.
 * Remix copies a project's design and pages into a new project of the visitor's own, and only when its creator has allowed that.
 */
export interface ShowcaseItem { slug: string; name: string; url: string; description: string; logo: string | null; tags: string[]; remix: boolean; publishedAt: string; /** a still picture of the game, drawn once and kept */ cover: string | null }
const safeSvg = (svg: string) => (svg.length < 20000 && /^\s*<svg[\s>]/i.test(svg) && !/<script|<foreignObject|on\w+\s*=|href\s*=\s*["'](?!#)/i.test(svg) ? svg : null);
function card(site: PublishedSite): ShowcaseItem | null {
  const url = siteUrl(site.slug); if (!url) return null;
  const html = (isHomeStub(site.files["index.html"]) ? site.files["play.html"] : site.files["index.html"]) ?? "", cfg = siteConfig(site) as { token?: unknown; nft?: unknown; airdrop?: unknown; staking?: unknown; vesting?: unknown[]; custom?: unknown[]; cloud?: { ai?: unknown; league?: unknown } | null };
  const description = (/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,220})/i.exec(html)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const logo = Object.entries(site.files).find(([p]) => p.endsWith("logo.svg"))?.[1] ?? null;
  const tags = [cfg.token && "Token", cfg.nft && "NFT mint", cfg.airdrop && "Airdrop", cfg.staking && "Staking", cfg.vesting?.length && "Locked tokens", cfg.custom?.length && "Custom contract", cfg.cloud?.ai && "AI agent", cfg.cloud?.league && "Trading league", site.files["play.html"] && "Game"].filter((t): t is string => typeof t === "string");
  return { slug: site.slug, name: site.name.slice(0, 60), url, description, logo: logo ? safeSvg(logo) : null, tags, remix: site.remix === true, publishedAt: site.publishedAt, cover: null };
}
let cache: { at: number; items: ShowcaseItem[] } | null = null;
export async function showcase(): Promise<ShowcaseItem[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.items;
  const keys = (await store.listDocs("sites/")).slice(-300);
  const all = await Promise.all(keys.map((k) => store.getDoc<PublishedSite>(k)));
  const have = await coverSlugs();
  const pid = new Map(all.filter((s): s is PublishedSite => !!s).map((s) => [s.slug, s.projectId])); /* 12 Dec 2026: a game's own picture from the Lab (what its creator sees under Keep building) is its cover too */
  const items = all.filter((s): s is PublishedSite => !!s && s.listed !== false).map(card).filter((c): c is ShowcaseItem => !!c).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 120).map((c) => (have.has(c.slug) || have.has(`${pid.get(c.slug)}.still`) ? { ...c, cover: `/api/showcase/cover/${c.slug}` } : c));
  cache = { at: Date.now(), items };
  return items;
}
/** A new project for `owner`, started from a published one. Nothing onchain, no backend settings and no keys come along. */
export async function remix(slug: string, owner: string): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  const site = await sites.get(slug, true);
  if (!site || site.listed === false) return { ok: false, status: 404, error: "That project is not in the showcase." };
  if (site.remix !== true) return { ok: false, status: 403, error: "Its creator has not allowed remixing." };
  const source = await store.getProject(site.projectId, site.ownerId).catch(() => null), v = source?.versions.find((x) => x.n === site.version) ?? source?.versions.find((x) => x.n === source.current);
  if (!source || !v || !source.dna) return { ok: false, status: 404, error: "That project is no longer available." };
  const files = { ...v.files }, cfgPath = Object.keys(files).find((k) => k.endsWith("promis.config.js"));
  if (cfgPath) files[cfgPath] = kitConfig(null, null, null); // the original's token and contracts stay with the original
  const at = new Date().toISOString(), name = `${source.name} remix`.slice(0, 60);
  const project: Project = { id: newId("prj"), ownerId: owner, name, prompt: source.prompt, createdAt: at, updatedAt: at, dna: { ...source.dna, revision: 0, identity: { ...source.dna.identity, name }, decisions: [{ at, decision: `Started as a remix of ${source.name}`, rationale: `Copied from ${siteUrl(slug)} with its creator's permission. The token, contracts and backend of the original were not copied.` }] },
    messages: [{ id: newId("msg"), role: "core", text: `This is your own copy of ${source.name}, remixed from ${siteUrl(slug)}. The design and pages came along. Its token, contracts, agent and data did not: those belong to the original. Tell me what to change.`, at }],
    versions: [{ ...v, n: 1, at, summary: `Remix of ${source.name}`, files }], current: 1, activity: [] };
  await store.saveProject(project);
  return { ok: true, id: project.id };
}
/** Games in the showcase that still have no cover get one drawn, a couple at a time, newest first. */
export async function coverMissing(max = 2): Promise<number> {
  const items = await showcase(), todo = items.filter((c) => !c.cover && c.tags.includes("Game")).slice(0, max); let made = 0;
  for (const c of todo) { const site = await sites.get(c.slug, true).catch(() => null); if (!site) continue; const r = await makeCover(site); if (r.ok) made++; }
  if (made) cache = null; return made;
}

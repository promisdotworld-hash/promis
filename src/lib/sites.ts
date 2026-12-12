import { store, type Project } from "./store";
import { repairFiles } from "./edits";
import { scaffold } from "./scaffold";
import { SLUG, HOSTNAME, isReserved, sitesDomain } from "./hosts";

/**
 * Publishing. A published site is a frozen copy of one version, stored under its slug and served on
 * <slug>.<PROMIS_SITES_DOMAIN> or on the creator's own domain. The Lab keeps working on drafts: nothing goes live until Publish is pressed again.
 */
export interface PublishedSite { slug: string; projectId: string; ownerId: string; name: string; version: number; publishedAt: string; files: Record<string, string>; listed?: boolean; remix?: boolean } // listed: shown in the showcase (on unless switched off). remix: others may copy it (off unless switched on)
export interface ProjectSite { slug: string; version: number; publishedAt: string; listed?: boolean; remix?: boolean; domain?: { name: string; addedAt: string } }
export interface DomainRecord { host: string; slug: string; projectId: string; ownerId: string; addedAt: string }

const siteKey = (slug: string) => { if (!SLUG.test(slug)) throw new Error("invalid slug"); return `sites/${slug}.json`; };
const domainKey = (host: string) => { if (!HOSTNAME.test(host)) throw new Error("invalid domain"); return `domains/${host}.json`; };

export const publishingAvailable = () => !!sitesDomain();
export function siteUrl(slug: string): string | null {
  const d = sitesDomain(); if (!d) return null;
  return d === "localhost" ? `http://${slug}.localhost:${process.env.PORT || 3000}` : `https://${slug}.${d}`;
}
export const suggestSlug = (name: string) => { const s = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28).replace(/-+$/, ""); return SLUG.test(s) && !isReserved(s) ? s : ""; };
export function slugProblem(slug: string): string | null {
  if (!SLUG.test(slug)) return "Use 3 to 32 lowercase letters, numbers and hyphens. It cannot start or end with a hyphen.";
  if (isReserved(slug) || slug.startsWith("xn--")) return "That name is reserved.";
  return null;
}
export function domainProblem(host: string): string | null {
  const d = sitesDomain();
  if (!HOSTNAME.test(host)) return "Enter a domain like example.com or www.example.com, without https:// or a path.";
  if (d && (host === d || host.endsWith(`.${d}`))) return "That is a Promis address. Change the site name instead.";
  if (host.endsWith(".vercel.app") || host.endsWith(".localhost")) return "That domain cannot be connected.";
  const apps = (process.env.PROMIS_APP_HOSTS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (apps.some((a) => host === a || host.endsWith(`.${a}`))) return "That is a Promis address. Change the site name instead."; // the app's own hosts belong to Promis

  return null;
}

/** What visitors can load: the pages, their assets and the few root files browsers ask for. Docs, DNA and repo files stay private. */
const SERVED = /^(?:[\w-]+\.html|assets\/.+|brand\/tokens\.css|robots\.txt|site\.webmanifest)$/;
export function servable(project: Project): Record<string, string> {
  const files = Object.fromEntries(Object.entries(scaffold(project)).filter(([p]) => SERVED.test(p) && !p.includes("..")));
  const older = project.versions.filter((v) => v.n < project.current && v.files).sort((a, b) => b.n - a.n).map((v) => v.files);
  return repairFiles(files, older).files; // never publish a file saved broken when an earlier version has it whole
}

const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, load: () => Promise<T | null>, ttl = 15000): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T | null;
  const value = await load();
  cache.set(key, { at: Date.now(), value }); if (cache.size > 300) cache.delete(cache.keys().next().value as string);
  return value;
}
/** Every response of a site carries this tag, so one call clears the whole site from the CDN. */
export const siteTag = (slug: string) => `site-${slug}`;
/** Drops a site from the CDN cache after a publish, rename, unpublish or takedown, so the change is visible at once. */
export async function purgeSite(slug: string) {
  cache.delete(`s:${slug}`);
  if (!process.env.VERCEL) return;
  try { const { dangerouslyDeleteByTag } = await import("@vercel/functions"); await dangerouslyDeleteByTag(siteTag(slug)); } catch {}
}
export const sites = {
  get: (slug: string, fresh = false) => (SLUG.test(slug) ? (fresh ? store.getDoc<PublishedSite>(siteKey(slug)) : cached(`s:${slug}`, () => store.getDoc<PublishedSite>(siteKey(slug)))) : Promise.resolve(null)),
  async put(site: PublishedSite) { await store.putDoc(siteKey(site.slug), site); cache.delete(`s:${site.slug}`); },
  async remove(slug: string) { await store.delDoc(siteKey(slug)); cache.delete(`s:${slug}`); },
  async list(): Promise<Omit<PublishedSite, "files">[]> {
    const keys = (await store.listDocs("sites/")).slice(-500);
    const all = await Promise.all(keys.map((k) => store.getDoc<PublishedSite>(k)));
    return all.filter((s): s is PublishedSite => !!s).map(({ files, ...rest }) => { void files; return rest; }).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  },
  domain: (host: string, fresh = false) => (HOSTNAME.test(host) ? (fresh ? store.getDoc<DomainRecord>(domainKey(host)) : cached(`d:${host}`, () => store.getDoc<DomainRecord>(domainKey(host)))) : Promise.resolve(null)),
  async putDomain(r: DomainRecord) { await store.putDoc(domainKey(r.host), r); cache.delete(`d:${r.host}`); },
  async removeDomain(host: string) { await store.delDoc(domainKey(host)); cache.delete(`d:${host}`); },
};

// ---- custom domains: attached to the Promis deployment through the host's API ----
const vercel = () => { const token = process.env.PROMIS_VERCEL_TOKEN, project = process.env.PROMIS_VERCEL_PROJECT_ID || process.env.VERCEL_PROJECT_ID; return token && project ? { token, project, team: process.env.PROMIS_VERCEL_TEAM_ID || process.env.VERCEL_TEAM_ID || "" } : null; };
export const customDomainsAvailable = () => !!vercel() && !!(process.env.PROMIS_APP_HOSTS ?? "").trim();
async function api<T>(method: string, pathname: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const v = vercel(); if (!v) return { ok: false, status: 503, data: null, error: "Custom domains are not configured on this deployment." };
  const res = await fetch(`https://api.vercel.com${pathname}${v.team ? `${pathname.includes("?") ? "&" : "?"}teamId=${v.team}` : ""}`, { method, headers: { authorization: `Bearer ${v.token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data: res.ok ? (data as T) : null, error: res.ok ? undefined : (data as { error?: { message?: string } } | null)?.error?.message || `Host API error ${res.status}` };
}
type Challenge = { type: string; domain: string; value: string; reason?: string };
export interface DomainStatus { name: string; verified: boolean; configured: boolean | null; challenges: Challenge[]; records: { type: string; name: string; value: string }[] }
export const hostApi = {
  add: (name: string) => api<{ name: string; verified: boolean; verification?: Challenge[] }>("POST", `/v10/projects/${vercel()?.project}/domains`, { name }),
  remove: (name: string) => api<unknown>("DELETE", `/v9/projects/${vercel()?.project}/domains/${name}`),
  /** Live state from the host: ownership (verified) and DNS (configured). The records to create are the host's own recommendation when it gives one. */
  async status(name: string): Promise<DomainStatus | null> {
    const p = vercel()?.project; if (!p) return null;
    let d = await api<{ name: string; verified: boolean; verification?: Challenge[]; apexName?: string }>("GET", `/v9/projects/${p}/domains/${name}`);
    if (!d.ok || !d.data) return null;
    if (!d.data.verified) { const v = await api<{ name: string; verified: boolean; verification?: Challenge[]; apexName?: string }>("POST", `/v9/projects/${p}/domains/${name}/verify`); if (v.ok && v.data) d = v; }
    const cfg = await api<{ misconfigured?: boolean; recommendedIPv4?: { rank: number; value: string[] }[]; recommendedCNAME?: { rank: number; value: string }[] }>("GET", `/v6/domains/${name}/config`);
    const apex = !d.data!.apexName || d.data!.apexName === name;
    const cname = cfg.data?.recommendedCNAME?.sort((a, b) => a.rank - b.rank)[0]?.value?.replace(/\.$/, "") || "cname.vercel-dns.com";
    const ip = cfg.data?.recommendedIPv4?.sort((a, b) => a.rank - b.rank)[0]?.value?.[0] || "76.76.21.21";
    const sub = apex ? "@" : name.slice(0, -(d.data!.apexName!.length + 1));
    return { name, verified: d.data!.verified, configured: cfg.ok ? cfg.data?.misconfigured === false : null, challenges: d.data!.verification ?? [], records: [apex ? { type: "A", name: "@", value: ip } : { type: "CNAME", name: sub, value: cname }] };
  },
};

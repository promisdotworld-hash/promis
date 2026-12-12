/**
 * Which host is this request for: the Promis app, or a published site? Used by the middleware (edge), so no Node imports.
 *
 * Published sites run code written for other people, so they never share an origin with the app:
 * a site lives on <slug>.<PROMIS_SITES_DOMAIN> or on the creator's own domain, and the app's own routes are unreachable there.
 */
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;
export const HOSTNAME = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const RESERVED = new Set(["www", "app", "api", "admin", "lab", "mail", "smtp", "ftp", "ns1", "ns2", "cdn", "static", "assets", "docs", "help", "support", "status", "blog", "promis", "dashboard", "login", "auth", "account", "billing", "pay", "wallet", "security", "abuse", "root", "test", "staging", "dev"]);
export const isReserved = (slug: string) => RESERVED.has(slug);

export const sitesDomain = (): string | null => (process.env.PROMIS_SITES_DOMAIN || (process.env.NODE_ENV !== "production" ? "localhost" : "")).trim().toLowerCase().replace(/^\*?\./, "") || null;
const appHosts = () => (process.env.PROMIS_APP_HOSTS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean);

export type HostKind = { type: "app" } | { type: "site"; by: "s" | "d"; key: string };
export function classifyHost(rawHost: string | null): HostKind {
  const host = (rawHost ?? "").toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  const sd = sitesDomain(), apps = appHosts();
  if (!host || apps.includes(host)) return { type: "app" };
  if (sd && host.endsWith(`.${sd}`)) {
    const sub = host.slice(0, -(sd.length + 1));
    if (sub !== "www" && SLUG.test(sub)) return { type: "site", by: "s", key: sub };
    return { type: "app" };
  }
  if (host === sd || host === "localhost" || host === "127.0.0.1" || host.endsWith(".vercel.app")) return { type: "app" };
  // Any other host is a creator's own domain. This is only switched on once the app's own hosts are declared,
  // so a domain added to the app can never be mistaken for a site.
  return apps.length && HOSTNAME.test(host) ? { type: "site", by: "d", key: host } : { type: "app" };
}

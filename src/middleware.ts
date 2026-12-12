import { NextResponse, type NextRequest } from "next/server";
import { classifyHost } from "@/lib/hosts";

/**
 * Splits traffic by host. Requests for a published site are rewritten to the site server and can reach nothing else,
 * and the site server cannot be reached on the app's own host, so generated code never runs on the app's origin.
 */
export function middleware(req: NextRequest) {
  const kind = classifyHost(req.headers.get("host")) // the real host only: a forwarded header is client controlled;
  const { pathname } = req.nextUrl;
  if (kind.type === "app") {
    if (pathname.startsWith("/api/site")) return new NextResponse("Not found", { status: 404 });
    /* A published game lives on a subdomain, which browsers count as the same site: its scripts could otherwise send a form-like
       request to the app with the visitor's cookies (spending their credits, changing their projects). Any request that changes
       something must come from the app's own pages. Webhooks and other servers send no Origin and sign their bodies instead. */
    if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.headers.get("origin"), site = req.headers.get("sec-fetch-site");
      const own = origin ? (() => { try { return new URL(origin).host === req.headers.get("host"); } catch { return false; } })() : site == null || site === "same-origin" || site === "none";
      if (!own) return NextResponse.json({ error: "This request must come from Promis itself." }, { status: 403 });
    }
    /* The app's pages can only be framed by the app itself: another site cannot lay the Lab under a fake page (clickjacking) or
       talk to it through a frame. Published sites keep their own headers, so creators can still embed their games. */
    const res = NextResponse.next();
    if (pathname.startsWith("/api/")) return res; // routes set their own headers (a logo's sandbox policy must not be replaced)
    res.headers.set("x-frame-options", "SAMEORIGIN");
    res.headers.set("content-security-policy", "frame-ancestors 'self'");
    res.headers.set("x-content-type-options", "nosniff");
    res.headers.set("referrer-policy", "strict-origin-when-cross-origin");
    return res;
  }
  const url = req.nextUrl.clone();
  url.pathname = `/api/site/${kind.by}/${kind.key}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };

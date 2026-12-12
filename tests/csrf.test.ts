import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const req = (method: string, headers: Record<string, string>, path = "/api/projects/p1/build") => new NextRequest(`https://promis.world${path}`, { method, headers: { host: "promis.world", ...headers } });

describe("requests that change something come from Promis itself", () => {
  it("refuses a published game on a subdomain posting with the visitor's cookies", async () => {
    const r = middleware(req("POST", { origin: "https://evil.promis.world", "sec-fetch-site": "same-site" }));
    expect(r.status).toBe(403);
  });
  it("refuses another site and a sandboxed frame", () => {
    expect(middleware(req("POST", { origin: "https://example.com" })).status).toBe(403);
    expect(middleware(req("DELETE", { origin: "null" })).status).toBe(403);
    expect(middleware(req("POST", { "sec-fetch-site": "same-site" })).status).toBe(403);
  });
  it("lets the app's own pages, reads and webhooks through", () => {
    expect(middleware(req("POST", { origin: "https://promis.world", "sec-fetch-site": "same-origin" })).status).toBe(200);
    expect(middleware(req("GET", { origin: "https://evil.promis.world" })).status).toBe(200);
    expect(middleware(req("POST", {}, "/api/stripe/webhook")).status).toBe(200); // server to server: no Origin, the body is signed
  });
});

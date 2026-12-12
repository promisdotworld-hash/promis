import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const page = (path: string) => new NextRequest(`https://promis.world${path}`, { headers: { host: "promis.world" } });

describe("security audit", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it("app pages refuse to be framed by other sites", () => {
    const r = middleware(page("/lab/prj_0123456789abcdef01"));
    expect(r.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(r.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  });
  it("api routes keep their own headers", () => {
    expect(middleware(page("/api/logo/prj_0123456789abcdef01")).headers.get("content-security-policy")).toBe(null);
  });
  it("the app's own hosts cannot be connected as a creator's domain", async () => {
    vi.stubEnv("PROMIS_APP_HOSTS", "promis.world,www.promis.world"); vi.stubEnv("PROMIS_SITES_DOMAIN", "promis.site");
    const { domainProblem } = await import("@/lib/sites");
    expect(domainProblem("promis.world")).toMatch(/Promis address/);
    expect(domainProblem("x.www.promis.world")).toMatch(/Promis address/);
    expect(domainProblem("example.com")).toBe(null);
  }, 30000);
  it("an admin address cannot be claimed with a password sign up", async () => {
    vi.stubEnv("PROMIS_ADMIN_EMAILS", "boss@example.com"); vi.stubEnv("PROMIS_SESSION_SECRET", "test-secret");
    vi.doMock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
    const { POST } = await import("@/app/api/auth/signup/route");
    const r = await POST(new Request("https://promis.world/api/auth/signup", { method: "POST", body: JSON.stringify({ email: "Boss@Example.com", password: "longenough1" }) }));
    expect(r.status).toBe(403);
    vi.doUnmock("next/headers");
  }, 30000);
});

// Visits, the showcase, remix and the verification page.
import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-reach-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
const { handleCloud } = await import("@/lib/cloud");
const { store } = await import("@/lib/store");
const { sites } = await import("@/lib/sites");
const { showcase, remix } = await import("@/lib/showcase");
const { verifyPage } = await import("@/lib/verify");
const { kitConfig } = await import("@/lib/kit");
const { fallbackDna, fallbackFiles } = await import("@/lib/fallback");

const OWNER = "u_reachowner00000000", PID = "prj_reach00000001", HOST = "frog.promis.test";
const dna = fallbackDna("Frog Markets");
const TK = { address: "0x" + "ab".repeat(20), curve: "0x" + "cd".repeat(20), name: "Frog", symbol: "FROG" };
const files: Record<string, string> = { ...fallbackFiles(dna), "assets/js/promis.config.js": kitConfig(TK as never, null, null), "assets/img/logo.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>' };
files["index.html"] = files["index.html"].replace("<head>", '<head><meta name="description" content="Frogs &amp; markets.">');
const site = (over: object = {}) => ({ slug: "frog", projectId: PID, ownerId: OWNER, name: "Frog Markets", version: 1, publishedAt: "2026-11-01T00:00:00.000Z", files, ...over });
const hit = (page: string, o: { ip?: string; ua?: string } = {}) => handleCloud(new Request(`https://${HOST}/api/hit`, { method: "POST", headers: { host: HOST, origin: `https://${HOST}`, "x-real-ip": o.ip ?? "1.1.1.1", "user-agent": o.ua ?? "Mozilla/5.0 Chrome" }, body: page }), site() as never, HOST, "hit");

describe("visits", () => {
  it("counts views and visitors per day, without keeping who they were, and ignores bots", async () => {
    for (const [p, ip] of [["/", "1.1.1.1"], ["/markets.html", "1.1.1.1"], ["/", "2.2.2.2"], ["/", "2.2.2.2"]]) expect((await hit(p, { ip })).status).toBe(204);
    await hit("/", { ua: "Googlebot/2.1" }); await hit("/<script>alert(1)</script>", { ip: "3.3.3.3" });
    const day = new Date().toISOString().slice(0, 10), s = (await store.getDoc<any>(`cloud/${PID}/stats/${day}.json`))!;
    expect(s.views).toBe(5); expect(s.visitors).toHaveLength(3); expect(s.pages["/"]).toBe(3); expect(s.pages["/markets.html"]).toBe(1);
    expect(JSON.stringify(s)).not.toContain("1.1.1.1"); expect(Object.keys(s.pages).join("")).not.toContain("<");
    // Another site cannot report visits here.
    const cross = await handleCloud(new Request(`https://${HOST}/api/hit`, { method: "POST", headers: { host: HOST, origin: "https://evil.test" }, body: "/" }), site() as never, HOST, "hit");
    expect(cross.status).toBe(403);
  });
});

describe("showcase and remix", () => {
  it("lists what creators have not hidden, built only from what the site already shows", async () => {
    await sites.put(site() as never); await sites.put(site({ slug: "hidden", listed: false }) as never); await sites.put(site({ slug: "evil", name: "Evil", files: { ...files, "assets/img/logo.svg": '<svg onload="alert(1)"><script>1</script></svg>' } }) as never);
    const items = await showcase();
    expect(items.map((i) => i.slug).sort()).toEqual(["evil", "frog"]);
    const frog = items.find((i) => i.slug === "frog")!;
    expect(frog).toMatchObject({ name: "Frog Markets", description: "Frogs & markets.", remix: false }); expect(frog.tags).toContain("Token"); expect(frog.logo).toContain("<circle");
    expect(items.find((i) => i.slug === "evil")!.logo).toBeNull(); // a mark that carries script is not shown
  });
  it("copies a project only when its creator allows it, and never its token, contracts or backend", async () => {
    await store.saveProject({ id: PID, ownerId: OWNER, name: "Frog Markets", prompt: "frogs", createdAt: "", updatedAt: "", dna, messages: [], versions: [{ n: 1, at: "", summary: "v1", files, mode: "model" } as never], current: 1, activity: [], token: TK as never, contracts: { nft: { address: "0x1" } as never }, site: { slug: "frog", version: 1, publishedAt: "" } });
    expect(await remix("frog", "u_someoneelse0000000")).toMatchObject({ ok: false, status: 403 }); expect(await remix("hidden", "u_someoneelse0000000")).toMatchObject({ ok: false, status: 404 }); expect(await remix("nope", "u_x")).toMatchObject({ ok: false, status: 404 });
    await sites.put(site({ remix: true }) as never);
    const r = await remix("frog", "u_someoneelse0000000"); if (!r.ok) throw new Error(r.error);
    const copy = (await store.getProject(r.id, "u_someoneelse0000000"))!;
    expect(copy.name).toBe("Frog Markets remix"); expect(copy.token ?? null).toBeNull(); expect(copy.contracts ?? null).toBeNull(); expect(copy.site ?? null).toBeNull(); expect(copy.current).toBe(1);
    expect(copy.versions[0].files["index.html"]).toBe(files["index.html"]); expect(copy.versions[0].files["assets/js/promis.config.js"]).toContain('"token": null'); expect(copy.versions[0].files["assets/js/promis.config.js"]).not.toContain(TK.address);
    expect(await store.getProject(r.id, OWNER).catch(() => null)).toBeNull(); // it belongs to the person who remixed it
    expect((await store.getProject(PID, OWNER))!.token).toMatchObject({ symbol: "FROG" }); // the original is untouched
  });
});

describe("verification page", () => {
  it("is plain, script free HTML that says what it does not prove", async () => {
    const res = await verifyPage(site({ name: 'Frog <script>alert("x")</script>' }) as never, {}, HOST), html = await res.text();
    expect(res.headers.get("content-type")).toContain("text/html"); expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(html).not.toContain("<script"); expect(html).toContain("Frog &lt;script&gt;"); expect(html).toContain("This project has not launched a token."); expect(html).toContain("This project has linked no contracts.");
    expect(html).toContain("None of these contracts has been independently audited");
  });
});

describe("design review", () => {
  it("sends the pictures to the model as images, before the text", async () => {
    const { callTool } = await import("@/lib/anthropic");
    process.env.ANTHROPIC_API_KEY = "test"; const real = globalThis.fetch; let sent: any = null;
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => { sent = JSON.parse(init.body); return Response.json({ content: [{ type: "tool_use", input: { verdict: "good" } }], usage: { input_tokens: 5000, output_tokens: 100 } }); }) as unknown as typeof fetch;
    try {
      const r = await callTool<{ verdict: string }>({ system: "s", user: "look", images: [{ mediaType: "image/jpeg", data: "AAAA" }, { mediaType: "image/jpeg", data: "BBBB" }], tool: { name: "t", description: "d", input_schema: { type: "object" } } });
      expect(r.input.verdict).toBe("good");
      expect(sent.messages[0].content.map((c: any) => c.type)).toEqual(["image", "image", "text"]); expect(sent.messages[0].content[0].source).toEqual({ type: "base64", media_type: "image/jpeg", data: "AAAA" }); expect(sent.messages[0].content[2].text).toBe("look");
      await callTool({ system: "s", user: "plain", tool: { name: "t", description: "d", input_schema: { type: "object" } } }); expect(sent.messages[0].content).toBe("plain"); // without pictures nothing changes
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
});

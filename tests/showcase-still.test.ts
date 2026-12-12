// @ts-nocheck
/* 12 Dec 2026: published games showed an empty card in "Published by creators" while the creator's own card under Keep building had a
   picture taken from the running game. That picture is now the published game's cover. Fails on the code before it: no cover at all. */
import { describe, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-still-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;

describe("a published game's cover is its picture from the Lab", () => {
  it("shows in the showcase and is served publicly; a game with no picture and no drawn cover stays without one", async () => {
    const { store } = await import("@/lib/store"), { sites } = await import("@/lib/sites"), { coverKey } = await import("@/lib/snapshot");
    const { showcase } = await import("@/lib/showcase"), { GET } = await import("@/app/api/showcase/cover/[slug]/route");
    const files = { "index.html": "<html><head><title>T</title><meta name=\"description\" content=\"a degen world\"></head><body>game</body></html>", "play.html": "<html><body>play</body></html>" };
    const pic = Buffer.from("RIFF0000WEBPVP8 test picture");
    await sites.put({ slug: "degenworld", projectId: "prj_degen01", ownerId: "acc_1", name: "A totally degen world", version: 5, publishedAt: new Date().toISOString(), files });
    await sites.put({ slug: "nopicture", projectId: "prj_nopic01", ownerId: "acc_1", name: "No picture", version: 1, publishedAt: new Date(Date.now() - 1000).toISOString(), files });
    await store.putDoc(coverKey("prj_degen01", "still"), { base64: pic.toString("base64"), at: new Date().toISOString() });
    const items = await showcase(), a = items.find((c) => c.slug === "degenworld"), b = items.find((c) => c.slug === "nopicture");
    expect(a?.cover).toBe("/api/showcase/cover/degenworld"); expect(b?.cover ?? null).toBeNull();
    const r = await GET(new Request("http://x/api/showcase/cover/degenworld"), { params: Promise.resolve({ slug: "degenworld" }) });
    expect(r.status).toBe(200); expect(r.headers.get("content-type")).toBe("image/webp"); expect(Buffer.from(await r.arrayBuffer()).equals(pic)).toBe(true);
    const r2 = await GET(new Request("http://x/api/showcase/cover/nopicture"), { params: Promise.resolve({ slug: "nopicture" }) }); expect(r2.status).toBe(404);
  });
});

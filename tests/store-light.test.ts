// @ts-nocheck
/* 12 Dec 2026: the server ran out of memory reading a creator's projects (every version carried the 3.4 MB engine). The engine is stored
   as a mark and comes back when read; lists read a light index, never every project. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
describe("light project storage", () => {
  it("a saved project's engine is a mark on disk and the engine again when read; lists come from the index", async () => {
    const prev = { d: process.env.CORE_DATA_DIR, b: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-store-"); for (const k of ["BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
    try {
      const { store } = await import("@/lib/store"); const { ENGINE_RUNTIME, ENGINE_PATH } = await import("@/lib/engine");
      const p = { id: "prj_storetest1", ownerId: "acc_storetest", name: "T", prompt: "a test", createdAt: "2026-12-12T00:00:00Z", updatedAt: "x", versions: [{ n: 1, at: "x", summary: "", files: { "index.html": "<html>", [ENGINE_PATH]: ENGINE_RUNTIME } }], current: 1, activity: [], messages: [], dna: null };
      await store.saveProject(p);
      const raw = fs.readFileSync(`${process.env.CORE_DATA_DIR}/projects/acc_storetest/prj_storetest1.json`, "utf8"); expect(raw.length).toBeLessThan(20000); expect(raw).toContain("@promis-engine");
      const back = await store.getProject("prj_storetest1", "acc_storetest"); expect(back.versions[0].files[ENGINE_PATH]).toBe(ENGINE_RUNTIME);
      expect(fs.existsSync(`${process.env.CORE_DATA_DIR}/index/projects/acc_storetest.json`)).toBe(true);
      const list = await store.listProjects("acc_storetest"); expect(list.map((x) => x.id)).toEqual(["prj_storetest1"]);
      await store.updateProject("prj_storetest1", "acc_storetest", (q) => { q.name = "Renamed"; }); expect((await store.listProjects("acc_storetest"))[0].name).toBe("Renamed");
      fs.rmSync(`${process.env.CORE_DATA_DIR}/index/projects/acc_storetest.json`); /* an owner from before the index: rebuilt from the start of each project, never the whole */
      const again = await store.listProjects("acc_storetest"); expect(again).toEqual([expect.objectContaining({ id: "prj_storetest1", name: "Renamed", prompt: "a test" })]);
    } finally { for (const [k, v] of Object.entries({ CORE_DATA_DIR: prev.d, BLOB_READ_WRITE_TOKEN: prev.b, DATABASE_URL: prev.db, POSTGRES_URL: prev.pg })) if (v) process.env[k] = v; else delete process.env[k]; }
  });
});

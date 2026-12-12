// The PostgreSQL backend, run against a real Postgres engine in process (PGlite).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { setDb, getDb, type Q } from "@/lib/db";
import { store, storageMode, type Project } from "@/lib/store";
import { append, balance, reserve } from "@/lib/ledger";
import { jobs, isLive, light, type Job } from "@/lib/jobs";

// Set TEST_DATABASE_URL to run the same suite against a real server through the production driver and connection pool.
const REAL = process.env.TEST_DATABASE_URL;
let pg: PGlite;
const wrap = (x: { query: (t: string, p?: any[]) => Promise<any> }): Q => ({ query: async (t, p) => { const r = await x.query(t, p as any[]); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; } });
const raw = async (sql: string) => (REAL ? (await (await getDb()).query(sql)).rows : (await pg.query(sql)).rows) as any[];
beforeAll(async () => {
  if (REAL) { process.env.DATABASE_URL = REAL; const db = await getDb(); await db.query("truncate docs"); await db.query("truncate versions"); return; }
  pg = new PGlite(); setDb({ ...wrap(pg), tx: (fn) => pg.transaction((t) => fn(wrap(t))) as never });
});
afterAll(async () => { if (!REAL) { setDb(null); await pg.close(); } });

const OWNER = "u_aaaaaaaaaaaaaaaaaa";
const project = (id: string, owner = OWNER, versions = 0): Project => ({ id, ownerId: owner, name: `P ${id}`, prompt: "x", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", dna: null, messages: [], activity: [], current: versions,
  versions: [...Array(versions)].map((_, i) => ({ n: i + 1, at: "2026-11-01T00:00:00Z", summary: `v${i + 1}`, files: { "index.html": `<h1>${i + 1}</h1>`.repeat(50) }, findings: [], mode: "model" as const })) });

describe("postgres storage", () => {
  it("is the active backend", () => { expect(storageMode()).toBe("postgres"); });

  it("stores version files once and loads only the current version's files", async () => {
    await store.saveProject(project("prj_files001", OWNER, 5));
    const p = (await store.getProject("prj_files001", OWNER))!;
    expect(p.versions.map((v) => v.n)).toEqual([1, 2, 3, 4, 5]);
    expect(p.versions.filter((v) => !v.lite).map((v) => v.n)).toEqual([5]); expect(p.versions[4].files["index.html"]).toContain("<h1>5</h1>"); expect(p.versions[0].files).toEqual({});
    const full = (await store.getProject("prj_files001", OWNER, true))!;
    expect(full.versions.every((v) => !v.lite && v.files["index.html"].includes(`<h1>${v.n}</h1>`))).toBe(true);
    // The document itself carries no file contents.
    const doc = (await raw("select data from docs where key like 'projects/%prj_files001%'"))[0].data;
    expect(JSON.stringify(doc)).not.toContain("<h1>"); expect(doc.versions.length).toBe(5);
    // Saving a project loaded without old files must not wipe them, and restoring an old version works.
    await store.updateProject("prj_files001", OWNER, (x) => { x.current = 2; });
    expect((await store.getProject("prj_files001", OWNER))!.versions[1].files["index.html"]).toContain("<h1>2</h1>");
    // Pruned versions are removed from storage.
    await store.updateProject("prj_files001", OWNER, (x) => { x.versions = x.versions.slice(-2); x.current = 5; });
    expect((await raw("select n from versions where project_id = 'prj_files001' order by n")).map((r: any) => r.n)).toEqual([4, 5]);
  });

  it("never lets another owner read or change a project", async () => {
    expect(await store.getProject("prj_files001", "u_bbbbbbbbbbbbbbbbbb")).toBe(null);
    expect(await store.updateProject("prj_files001", "u_bbbbbbbbbbbbbbbbbb", (x) => { x.name = "stolen"; })).toBe(null);
  });

  it("merges concurrent project changes instead of losing them", async () => {
    await store.saveProject(project("prj_race0001", OWNER, 1));
    await Promise.all([...Array(25)].map((_, i) => store.updateProject("prj_race0001", OWNER, (p) => { p.messages.push({ id: `m${i}`, role: "user", text: String(i), at: "" }); })));
    const p = (await store.getProject("prj_race0001", OWNER))!;
    expect(p.messages.length).toBe(25); expect(new Set(p.messages.map((m) => m.id)).size).toBe(25);
  });

  it("two builds finishing at once get two different version numbers", async () => {
    await store.saveProject(project("prj_race0002", OWNER, 1));
    const finish = (tag: string) => store.updateProject("prj_race0002", OWNER, (p) => { const n = (p.versions.at(-1)?.n ?? 0) + 1; p.versions.push({ n, at: "", summary: tag, files: { "index.html": tag }, findings: [], mode: "model" }); p.current = n; });
    await Promise.all([finish("A"), finish("B"), finish("C")]);
    const p = (await store.getProject("prj_race0002", OWNER, true))!;
    expect(p.versions.map((v) => v.n)).toEqual([1, 2, 3, 4]);
    for (const v of p.versions.slice(1)) expect(v.files["index.html"]).toBe(v.summary); // each version kept its own files
  });

  it("keeps every ledger entry when one account is charged from many requests at once", async () => {
    const id = "u_cccccccccccccccccc";
    await store.saveAccount({ id, createdAt: "2026-11-01T00:00:00Z", budgetCap: null, ledger: [], kind: "email" });
    await Promise.all([...Array(40)].map((_, i) => store.updateAccount(id, (a) => { a.ledger = append(a.ledger, { key: `k${i}`, type: "grant", amount: 1, note: "" }).entries; })));
    expect(balance((await store.getAccount(id)).ledger)).toBe(40);
    // The same key applied by many requests still counts once.
    await Promise.all([...Array(10)].map(() => store.updateAccount(id, (a) => { a.ledger = append(a.ledger, { key: "once", type: "grant", amount: 5, note: "" }).entries; })));
    expect(balance((await store.getAccount(id)).ledger)).toBe(45);
    expect(await store.updateAccount("u_doesnotexist00000", () => {})).toBe(null);
  });

  it("creates a document exactly once under a race, then counts correctly", async () => {
    await Promise.all([...Array(20)].map(() => store.mutateDoc<{ n: number }>("counters/test.json", (c) => ({ n: (c?.n ?? 0) + 1 }))));
    expect((await store.getDoc<{ n: number }>("counters/test.json"))!.n).toBe(20);
  });

  it("lists far more than a hundred projects, newest first, and only the owner's", async () => {
    const owner = "u_dddddddddddddddddd";
    for (let i = 0; i < 130; i++) await store.saveProject({ ...project(`prj_list${String(i).padStart(4, "0")}`, owner), name: `N${i}` });
    await store.saveProject(project("prj_other001", "u_eeeeeeeeeeeeeeeeee"));
    const list = await store.listProjects(owner);
    expect(list.length).toBe(130); expect(list.every((p) => p.name.startsWith("N"))).toBe(true);
    expect((await store.listAllProjects(50)).length).toBe(50);
  });

  it("moves a visitor's projects into their account with the files", async () => {
    const guest = "acc_ffffffffffffffffff", user = "u_gggggggggggggggggg".replace(/g/g, "9");
    await store.saveProject(project("prj_claim001", guest, 2));
    expect(await store.claimProjects(guest, user)).toBe(1);
    expect(await store.getProject("prj_claim001", guest)).toBe(null);
    expect((await store.getProject("prj_claim001", user))!.versions[1].files["index.html"]).toContain("<h1>2</h1>");
  });

  it("serves prefixes exactly: an underscore or percent in a key is not a wildcard", async () => {
    await store.putDoc("sites/a_b.json", { v: 1 }); await store.putDoc("sites/axb.json", { v: 2 });
    expect(await store.listDocs("sites/a_")).toEqual(["sites/a_b.json"]);
    await store.delDoc("sites/a_b.json"); expect(await store.getDoc("sites/a_b.json")).toBe(null);
    await store.putUsage("2026-11", "use_000000001", { id: 1 }); await store.putUsage("2026-12", "use_000000002", { id: 2 });
    expect(await store.listUsage("2026-11")).toEqual([{ id: 1 }]);
  });
});

describe("build jobs", () => {
  const job = (id: string, projectId: string, over: Partial<Job> = {}): Job => ({ id, projectId, ownerId: OWNER, kind: "build", status: "running", createdAt: "", heartbeat: Date.now(), payer: null, reserved: null, events: [], ...over });
  it("allows one live build per project and lets a new one take over a dead one", async () => {
    expect(await jobs.claim(job("bld_a00001", "prj_job00001"))).not.toBe(null);
    expect(await jobs.claim(job("bld_a00002", "prj_job00001"))).toBe(null); // already building
    const results = await Promise.all([...Array(8)].map((_, i) => jobs.claim(job(`bld_b0000${i}`, "prj_job00002"))));
    expect(results.filter(Boolean).length).toBe(1); // a race for the lock has exactly one winner
    await store.putDoc("jobs/prj_job00001.json", job("bld_a00001", "prj_job00001", { heartbeat: Date.now() - 120_000 })); // its worker died
    expect(await jobs.claim(job("bld_a00003", "prj_job00001"))).not.toBe(null);
  });
  it("gives the credits back when a build dies without finishing", async () => {
    const payer = "u_hhhhhhhhhhhhhhhhhh".replace(/h/g, "8");
    await store.saveAccount({ id: payer, createdAt: "", budgetCap: null, ledger: append([], { key: "grant:signup", type: "grant", amount: 5, note: "" }).entries, kind: "email" });
    await store.updateAccount(payer, (a) => { a.ledger = reserve(a.ledger, "bld_dead01", 2, "prj_job00003").entries; });
    expect(balance((await store.getAccount(payer)).ledger)).toBe(3);
    await store.putDoc("jobs/prj_job00003.json", job("bld_dead01", "prj_job00003", { payer, reserved: 2, heartbeat: Date.now() - 120_000 }));
    const j = await jobs.reap("prj_job00003");
    expect(j!.status).toBe("failed"); expect(isLive(j)).toBe(false);
    expect(balance((await store.getAccount(payer)).ledger)).toBe(5);
    await jobs.reap("prj_job00003"); expect(balance((await store.getAccount(payer)).ledger)).toBe(5); // never refunded twice
  });
  it("limits how many builds run at once, across the platform and per account", async () => {
    await store.delDoc("jobs-active/all.json");
    const a = "u_owner0000000000aa", b = "u_owner0000000000bb";
    expect((await jobs.acquire("bld_s1", a, 3, 2)).ok).toBe(true); expect((await jobs.acquire("bld_s2", a, 3, 2)).ok).toBe(true);
    expect(await jobs.acquire("bld_s3", a, 3, 2)).toMatchObject({ ok: false, reason: "account" });
    expect((await jobs.acquire("bld_s4", b, 3, 2)).ok).toBe(true);
    expect(await jobs.acquire("bld_s5", b, 3, 2)).toMatchObject({ ok: false, position: 1 }); // full: wait in line
    expect(await jobs.running()).toBe(3);
    await jobs.release("bld_s1");
    expect((await jobs.acquire("bld_s5", b, 3, 2)).ok).toBe(true);
    // The default is no platform limit at all: every build starts at once.
    await store.delDoc("jobs-active/all.json");
    const open = await Promise.all([...Array(40)].map((_, i) => jobs.acquire(`bld_o${i}`, `u_open000000000000${String(i).padStart(2, "0")}`, 0, 5)));
    expect(open.every((r) => r.ok)).toBe(true); expect(await jobs.running()).toBe(40);
    await store.delDoc("jobs-active/all.json"); for (const id of ["bld_s2", "bld_s4", "bld_s5"]) await jobs.acquire(id, id === "bld_s2" ? a : b, 3, 2);
    const race = await Promise.all([...Array(10)].map((_, i) => jobs.acquire(`bld_r${i}`, `u_racer00000000000${i}`, 5, 2)));
    expect(race.filter((r) => r.ok).length).toBe(2); expect(await jobs.running()).toBe(5); // never over the limit, even under a race
  });
  it("carries a cancel request to the worker and stores progress without file contents", async () => {
    const j = job("bld_c00001", "prj_job00004");
    await jobs.claim(j);
    expect(await jobs.beat(j)).toBe(false);
    expect(await jobs.requestCancel("prj_job00004")).toBe(true);
    expect(await jobs.beat(j)).toBe(true);
    expect(light({ type: "file", path: "index.html", content: "<h1>x</h1>", partial: true })).toBe(null);
    expect(light({ type: "file", path: "index.html", content: "<h1>x</h1>", partial: false })).toEqual({ type: "file", path: "index.html", content: "", partial: false });
    j.status = "done"; await jobs.finish(j);
    expect(await jobs.requestCancel("prj_job00004")).toBe(false); // nothing to cancel any more
  });
});

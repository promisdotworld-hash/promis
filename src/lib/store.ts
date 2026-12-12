import { promises as fs } from "node:fs";
import type { DeployCard } from "./deploy-card";
import path from "node:path";
import crypto from "node:crypto";
import type { ProjectDNA } from "./dna";
import type { BuildEvent, Check, Finding } from "./events";
import type { LedgerEntry } from "./ledger";
import type { ProjectToken } from "./chain";
import type { ProjectContracts } from "./contracts";
import type { ProjectSite } from "./sites";
import { getDb, hasDb, like, type Q } from "./db";
import { ENGINE_PATH, ENGINE_RUNTIME } from "./engine";

/* 12 Dec 2026: every version of every project carried its own copy of the engine (3.4 MB), so reading a creator's projects ran the
   server out of memory and builds stalled. The engine is the same file for all of them (it is served fresh anyway): it is stored as a
   mark and put back when read. */
const ENGINE_MARK = "/* @promis-engine */";
const thinEngine = (k: string, v: unknown) => (k === ENGINE_PATH && typeof v === "string" && v.length > 100000 ? ENGINE_MARK : v);
const thickEngine = (k: string, v: unknown) => (k === ENGINE_PATH && v === ENGINE_MARK ? ENGINE_RUNTIME : v);

/**
 * Storage adapter with three backends behind one interface. PostgreSQL (DATABASE_URL) is the production backend: conditional
 * writes, version files stored once, real queries. Vercel Blob is the fallback without a database, and local development writes JSON to disk.
 * Only PostgreSQL makes concurrent writers safe across instances: the other two serialize writers inside one process.
 */
export interface Message { id: string; role: "user" | "core"; text: string; at: string; card?: DeployCard }
export interface Version { n: number; at: string; /** made by an automatic fix, which is never fixed automatically again */ auto?: boolean; summary: string; files: Record<string, string>; findings: Finding[]; mode: "model" | "fallback"; lite?: boolean; check?: Check; quality?: VersionQuality; playtest?: import("./playtest").PlaytestReport; step?: string }
/** The game audit of a version as it was built, kept so every version can be compared with the one before it. */
export interface VersionQuality { score: number; areas: Record<string, number> } // lite: files not loaded (only the current version carries them)
/** One recommended step. go says where it happens: "build" sends the instruction as a change request, anything else opens that place in the Lab. */
export type Go = "build" | "token" | "contracts:staking" | "contracts:nft" | "contracts:airdrop" | "contracts:vesting" | "contracts:studio" | "cloud" | "publish" | "hype";
export interface Step { title: string; why: string; instruction: string; how?: string[]; go?: Go; evidence?: string[]; hypothesis?: string; changes?: string[]; size?: "small" | "medium" | "large"; models?: number; cost?: number }
export interface Project {
  id: string; ownerId: string; name: string; prompt: string; createdAt: string; updatedAt: string;
  /** A demo game this one takes its format from ("Build one like this"). */
  like?: string;
  dna: ProjectDNA | null; messages: Message[]; versions: Version[]; current: number; // current version n, 0 = none
  activity: { at: string; buildId: string; event: BuildEvent }[];
  token?: ProjectToken | null; // set after a verified onchain launch
  site?: ProjectSite | null; // set while the project is published
  contracts?: ProjectContracts; // template contracts deployed by the creator and verified onchain
  /** A world built from reference images (Promis Visual Intelligence Engine): its Visual World DNA, Style Lock and blueprint history. */
  visual?: import("./visual/schema").VisualWorldDNA;
  /** A hard cap in USD on what this project may spend on made assets (models, figures' pictures, rigs), across every session and retry. Unset: no project cap. */
  assetCapUsd?: number;
  /** A large change split into phases: what is left of it. The Lab offers the next phase until the plan is done or replaced. */
  phases?: import("./phases").PhasePlan | null;
  advice?: { coming?: number; next?: Step[]; ready?: { done: string[]; missing: string[] }; audit?: import("./game-audit").GameAudit | null; hype?: { tagline: string; posts: { platform: string; text: string }[] }; at: string };
}
export interface Account {
  id: string; createdAt: string; ledger: LedgerEntry[]; budgetCap: number | null;
  kind?: "wallet" | "email" | "guest"; email?: string; wallet?: string;
  pass?: string; // scrypt hash, never sent to a client
  blocked?: boolean; recent?: number[]; recentAux?: number[]; // timestamps of paid operations in the last hour, for the rate limit
  lastSeen?: string;
  /** The creator whose link this account signed up through. Set once, at sign up. */
  ref?: { by: string; at: string };
  /** Creator name, unique across Promis, picked in the welcome steps. */
  name?: string;
  /** Set when the account was made by signing in with a provider that confirmed the email address. Such an account has no password. */
  via?: "google" | "discord";
  /** What the creator told Promis in the welcome steps. `done` stops the steps from opening again. */
  welcome?: { done: boolean; interests?: string[]; heard?: string; at: string };
}

const root = () => path.resolve(process.cwd(), process.env.CORE_DATA_DIR || ".data");
/** Storage mode. Serverless hosts have no shared disk, so production needs the Blob adapter. */
// Project data lives in the private store behind BLOB_READ_WRITE_TOKEN. The token is passed on every call: a second, public
// store (the model library) may also be connected, and the Blob SDK would otherwise prefer that one (BLOB_STORE_ID with OIDC).
export const blobToken = () => process.env.BLOB_READ_WRITE_TOKEN || undefined;
export const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export const storageMode = (): "postgres" | "blob" | "disk" | "unavailable" => (hasDb() ? "postgres" : useBlob() ? "blob" : process.env.VERCEL ? "unavailable" : "disk");
export const isEphemeral = () => storageMode() === "unavailable";
const safe = (id: string) => { if (!/^[a-z0-9_]{6,48}$/.test(id)) throw new Error("invalid id"); return id; };
export const newId = (p: string) => `${p}_${crypto.randomBytes(9).toString("hex")}`;
// Keys are scoped by owner, so the path itself is the authorization boundary.
const projectKey = (owner: string, id: string) => `projects/${safe(owner)}/${safe(id)}.json`;
const accountKey = (id: string) => `accounts/${safe(id)}.json`;

async function read<T>(key: string): Promise<T | null> {
  if (hasDb()) return ((await (await getDb()).query<{ data: T }>("select data from docs where key = $1", [key])).rows[0]?.data ?? null);
  if (useBlob()) {
    const { get } = await import("@vercel/blob");
    const r = await get(key, { access: "private", useCache: false, token: blobToken() }); // always read the latest write
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return JSON.parse(await new Response(r.stream).text(), thickEngine) as T;
  }
  try { return JSON.parse(await fs.readFile(path.join(root(), key), "utf8"), thickEngine) as T; } catch { return null; }
}
const UPSERT = "insert into docs (key, data) values ($1, $2::jsonb) on conflict (key) do update set data = excluded.data, rev = docs.rev + 1, updated_at = now()";
async function write(key: string, data: unknown) {
  if (hasDb()) { await (await getDb()).query(UPSERT, [key, JSON.stringify(data)]); return; }
  if (useBlob()) {
    const { put } = await import("@vercel/blob");
    await put(key, JSON.stringify(data, thinEngine), { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", token: blobToken() });
    return;
  }
  if (storageMode() === "unavailable") throw new Error("No storage is configured on this host. Connect a Vercel Blob store to the project and redeploy.");
  const f = path.join(root(), key);
  await fs.mkdir(path.dirname(f), { recursive: true });
  const tmp = `${f}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, thinEngine));
  await fs.rename(tmp, f); // atomic replace
}
/** Keys under a prefix including sub folders (projects are stored per owner). */
async function deepKeys(prefix: string): Promise<string[]> {
  if (hasDb()) return keys(prefix, true);
  if (useBlob()) return keys(prefix, true);
  const out: string[] = [];
  const walk = async (dir: string) => { let es: import("node:fs").Dirent[] = []; try { es = await fs.readdir(path.join(root(), dir), { withFileTypes: true }); } catch { return; } for (const e of es) { if (e.isDirectory()) await walk(`${dir}${e.name}/`); else if (e.name.endsWith(".json")) out.push(dir + e.name); } };
  await walk(prefix);
  return out;
}
async function remove(key: string) {
  if (hasDb()) { await (await getDb()).query("delete from docs where key = $1", [key]); return; }
  if (useBlob()) { const { del } = await import("@vercel/blob"); await del(key, { token: blobToken() }).catch(() => {}); return; }
  await fs.rm(path.join(root(), key), { force: true });
}
async function keys(prefix: string, all = false): Promise<string[]> {
  if (hasDb()) return (await (await getDb()).query<{ key: string }>("select key from docs where key like $1 order by key", [like(prefix)])).rows.map((r) => r.key);
  if (useBlob()) {
    const { list } = await import("@vercel/blob");
    if (!all) return (await list({ prefix, limit: 100, token: blobToken() })).blobs.map((b) => b.pathname);
    const out: string[] = []; let cursor: string | undefined;
    for (let i = 0; i < 20; i++) { const r = await list({ prefix, limit: 1000, cursor, token: blobToken() }); out.push(...r.blobs.map((b) => b.pathname)); if (!r.hasMore || !r.cursor) break; cursor = r.cursor; }
    return out;
  }
  try { return (await fs.readdir(path.join(root(), prefix))).filter((n) => n.endsWith(".json")).map((n) => prefix + n); } catch { return []; }
}

/** Every document under a prefix. One query on PostgreSQL, key by key elsewhere. */
async function readPrefix<T>(prefix: string, opts: { limit?: number; newest?: boolean; deep?: boolean } = {}): Promise<T[]> {
  const limit = opts.limit ?? 5000;
  if (hasDb()) return (await (await getDb()).query<{ data: T }>(`select data from docs where key like $1 order by ${opts.newest ? "updated_at desc" : "key"} limit $2`, [like(prefix), limit])).rows.map((r) => r.data);
  const ks = (opts.deep ? await deepKeys(prefix) : await keys(prefix, true)).sort().slice(-limit);
  const out: T[] = [];
  const B = prefix.startsWith("projects/") ? 6 : 40; /* projects are large: a few at a time keeps the memory low */
  for (let i = 0; i < ks.length; i += B) out.push(...(await Promise.all(ks.slice(i, i + B).map((k) => read<T>(k).catch(() => null)))).filter((x): x is Awaited<T> => !!x) as T[]);
  return out;
}

/**
 * Read, change, write, as one step. On PostgreSQL the write only lands if the document is unchanged since it was read,
 * otherwise the change is applied again to the fresh copy: two writers can never silently overwrite each other.
 * Return null from `fn` to leave the document alone.
 */
const locks = new Map<string, Promise<unknown>>();
async function mutate<T>(key: string, fn: (cur: T | null) => T | null | Promise<T | null>): Promise<T | null> {
  if (hasDb()) {
    const db = await getDb();
    for (let attempt = 0; attempt < 10; attempt++) {
      const row = (await db.query<{ data: T; rev: number }>("select data, rev from docs where key = $1", [key])).rows[0];
      const next = await fn(row ? row.data : null);
      if (next == null) return null;
      const r = row ? await db.query("update docs set data = $2::jsonb, rev = rev + 1, updated_at = now() where key = $1 and rev = $3", [key, JSON.stringify(next), row.rev])
        : await db.query("insert into docs (key, data) values ($1, $2::jsonb) on conflict (key) do nothing", [key, JSON.stringify(next)]);
      if (r.rowCount === 1) return next;
      await new Promise((w) => setTimeout(w, 15 + Math.random() * 40 * (attempt + 1)));
    }
    throw new Error("Could not save: the document kept changing. Try again.");
  }
  const run = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => { const next = await fn(await read<T>(key)); if (next != null) await write(key, next); return next; });
  locks.set(key, run); run.finally(() => { if (locks.get(key) === run) locks.delete(key); }).catch(() => {});
  return run;
}

// ---- projects on PostgreSQL: the document holds everything except file contents, which live in `versions` ----
const meta = (p: Project) => ({ ...p, versions: p.versions.map(({ files, lite, ...v }) => { void files; void lite; return v; }) });
async function hydrate(q: Q, m: Project, all: boolean): Promise<Project> {
  const rows = (await q.query<{ n: number; files: Record<string, string> }>("select n, data->'files' as files from versions where project_id = $1 and (n = $2 or $3)", [m.id, m.current, all])).rows;
  const byN = new Map(rows.map((r) => [r.n, r.files ?? {}]));
  return { ...m, versions: (m.versions ?? []).map((v) => (byN.has(v.n) ? { ...v, files: byN.get(v.n)! } : { ...v, files: {}, lite: true })) };
}
async function writeVersions(q: Q, p: Project) {
  for (const v of p.versions) if (!v.lite) await q.query("insert into versions (project_id, n, data) values ($1, $2, $3::jsonb) on conflict (project_id, n) do nothing", [p.id, v.n, JSON.stringify({ files: v.files })]);
  await q.query("delete from versions where project_id = $1 and not (n = any($2::int[]))", [p.id, p.versions.map((v) => v.n)]);
}

/* an owner's projects as light rows, kept beside them, so a list or a count never reads every project with all its versions */
type ProjectRow = { id: string; ownerId: string; name: string; prompt: string; updatedAt: string; current: number; published: boolean; seed?: NonNullable<ProjectDNA["creative"]["seed"]> };
const indexKey = (owner: string) => `index/projects/${safe(owner)}.json`;
const rowOf = (p: Project): ProjectRow => ({ id: p.id, ownerId: p.ownerId, name: p.name, prompt: String(p.prompt ?? "").slice(0, 400), updatedAt: p.updatedAt, current: p.current, published: !!p.site, ...(p.dna?.creative?.seed ? { seed: p.dna.creative.seed } : {}) });
async function indexPut(p: Project) { if (hasDb()) return; await mutate<Record<string, ProjectRow>>(indexKey(p.ownerId), (cur) => ({ ...(cur ?? {}), [p.id]: rowOf(p) })).catch(() => {}); }
/** the start of a stored project, read without loading the whole document (old projects can be tens of megabytes): its id, owner,
 *  name, prompt and dates come first in the document; how many versions and whether it is published are filled in on its next save */
async function headRow(key: string): Promise<ProjectRow | null> {
  let text = "";
  if (useBlob()) { const { get } = await import("@vercel/blob"); const r = await get(key, { access: "private", useCache: false, token: blobToken() }).catch(() => null); if (!r || r.statusCode !== 200 || !r.stream) return null;
    const rd = r.stream.getReader(), dec = new TextDecoder(); try { while (text.length < 65536) { const c = await rd.read(); if (c.done) break; text += dec.decode(c.value, { stream: true }); } } finally { await rd.cancel().catch(() => {}); } }
  else { try { const fh = await fs.open(path.join(root(), key), "r"); try { const b = Buffer.alloc(65536), { bytesRead } = await fh.read(b, 0, 65536, 0); text = b.subarray(0, bytesRead).toString("utf8"); } finally { await fh.close(); } } catch { return null; } }
  const str = (k: string) => { const m = new RegExp(`"${k}":"((?:[^"\\\\]|\\\\.)*)"`).exec(text); if (!m) return null; try { return JSON.parse(`"${m[1]}"`) as string; } catch { return null; } };
  const id = str("id"), ownerId = str("ownerId"); if (!id || !ownerId) return null; const cur = /"current":(\d+)/.exec(text);
  return { id, ownerId, name: str("name") ?? "Untitled", prompt: (str("prompt") ?? "").slice(0, 400), updatedAt: str("updatedAt") ?? str("createdAt") ?? "", current: cur ? +cur[1] : 1, published: /"site":\{/.test(text) };
}
async function ownerRows(ownerId: string): Promise<ProjectRow[]> {
  if (!hasDb()) { const idx = await read<Record<string, ProjectRow>>(indexKey(ownerId)).catch(() => null); if (idx) return Object.values(idx).filter((r) => r.ownerId === ownerId);
    const ks = (await keys(`projects/${safe(ownerId)}/`, true)).slice(-2000), rows: ProjectRow[] = [];
    for (let i = 0; i < ks.length; i += 8) rows.push(...(await Promise.all(ks.slice(i, i + 8).map((k) => headRow(k).catch(() => null)))).filter((r): r is ProjectRow => !!r && r.ownerId === ownerId));
    await write(indexKey(ownerId), Object.fromEntries(rows.map((r) => [r.id, r]))).catch(() => {});
    return rows; }
  const all = (await readPrefix<Project>(`projects/${safe(ownerId)}/`, { limit: 2000 })).filter((p) => p.ownerId === ownerId), rows = all.map(rowOf);
  if (!hasDb()) await write(indexKey(ownerId), Object.fromEntries(rows.map((r) => [r.id, r]))).catch(() => {});
  return rows;
}

export const store = {
  /** Loads a project with the files of its current version. Pass `all` when every version's files are needed. */
  async getProject(id: string, ownerId: string, all = false): Promise<Project | null> {
    const p = await read<Project>(projectKey(ownerId, id));
    if (!p || p.ownerId !== ownerId) return null; // authorization boundary: owners only
    return hasDb() ? hydrate(await getDb(), p, all) : p;
  },
  /** Unconditional save. Use updateProject for anything that reads first, so concurrent changes are merged instead of lost. */
  async saveProject(p: Project) {
    p.updatedAt = new Date().toISOString();
    if (!hasDb()) { await write(projectKey(p.ownerId, p.id), p); await indexPut(p); return; }
    await (await getDb()).tx(async (q) => { await q.query(UPSERT, [projectKey(p.ownerId, p.id), JSON.stringify(meta(p))]); await writeVersions(q, p); });
  },
  /**
   * Applies a change to the latest stored project. If another request saved in between, the change is applied again to the
   * fresh copy. `fn` mutates the project it is given and returns false to cancel.
   */
  async updateProject(id: string, ownerId: string, fn: (p: Project) => void | false | Promise<void | false>): Promise<Project | null> {
    const key = projectKey(ownerId, id);
    if (!hasDb()) {
      let out: Project | null = null;
      await mutate<Project>(key, async (cur) => { if (!cur || cur.ownerId !== ownerId) return null; if ((await fn(cur)) === false) return null; cur.updatedAt = new Date().toISOString(); out = cur; return cur; });
      if (out) await indexPut(out);
      return out;
    }
    const db = await getDb();
    for (let attempt = 0; attempt < 10; attempt++) {
      const row = (await db.query<{ data: Project; rev: number }>("select data, rev from docs where key = $1", [key])).rows[0];
      if (!row || row.data.ownerId !== ownerId) return null;
      const p = await hydrate(db, row.data, false);
      if ((await fn(p)) === false) return null;
      p.updatedAt = new Date().toISOString();
      const won = await db.tx(async (q) => {
        const r = await q.query("update docs set data = $2::jsonb, rev = rev + 1, updated_at = now() where key = $1 and rev = $3", [key, JSON.stringify(meta(p)), row.rev]);
        if (r.rowCount !== 1) return false;
        await writeVersions(q, p); return true;
      });
      if (won) return p;
      await new Promise((w) => setTimeout(w, 15 + Math.random() * 40 * (attempt + 1)));
    }
    throw new Error("Could not save the project: it kept changing. Try again.");
  },
  async listProjects(ownerId: string): Promise<Pick<Project, "id" | "name" | "prompt" | "updatedAt" | "current">[]> {
    return (await ownerRows(ownerId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(({ id, name, prompt, updatedAt, current }) => ({ id, name, prompt, updatedAt, current }));
  },
  /** What an owner's projects amount to, newest first: enough to count creator progress, nothing more. */
  async projectStats(ownerId: string): Promise<{ id: string; current: number; published: boolean }[]> {
    return (await ownerRows(ownerId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((p) => ({ id: p.id, current: p.current, published: p.published }));
  },
  /** Creative draws used by this owner's latest projects (newest first). */
  async recentSeeds(ownerId: string, n = 4): Promise<NonNullable<ProjectDNA["creative"]["seed"]>[]> {
    return (await ownerRows(ownerId)).filter((p) => !!p.seed).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, n).map((p) => p.seed!);
  },
  /** Move a guest's projects to a wallet owner after sign in. */
  async claimProjects(fromOwner: string, toOwner: string): Promise<number> {
    const all = await readPrefix<Project>(`projects/${safe(fromOwner)}/`, { limit: 500 });
    let n = 0;
    for (const p of all) {
      if (!p || p.ownerId !== fromOwner || (await read<Project>(projectKey(toOwner, p.id)))) continue;
      await write(projectKey(toOwner, p.id), { ...p, ownerId: toOwner }); // version files are keyed by project id, so they follow along
      await remove(projectKey(fromOwner, p.id)); n++; if (!hasDb()) { await remove(indexKey(fromOwner)).catch(() => {}); await remove(indexKey(toOwner)).catch(() => {}); } /* rebuilt on the next read */
    }
    return n;
  },
  /** The stored account, or an empty one that is not saved. Accounts are created only by sign up (lib/accounts). */
  async getAccount(id: string): Promise<Account> {
    return (await read<Account>(accountKey(id))) ?? { id, createdAt: new Date().toISOString(), budgetCap: null, ledger: [], kind: "guest" };
  },
  async findAccount(id: string): Promise<Account | null> { return read<Account>(accountKey(id)); },
  /** Newest first. */
  async listAccounts(limit = 500): Promise<Account[]> {
    if (hasDb()) return (await (await getDb()).query<{ data: Account }>("select data from docs where key like $1 order by data->>'createdAt' desc limit $2", [like("accounts/"), limit])).rows.map((r) => r.data);
    return (await readPrefix<Account>("accounts/", { limit: 5000 })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  },
  /** Every project across owners, as light rows, most recently changed first. */
  async listAllProjects(limit = 300): Promise<{ id: string; ownerId: string; name: string; kind: string | null; versions: number; updatedAt: string; createdAt: string; site: string | null; token: string | null; staking: boolean }[]> {
    const all = await readPrefix<Project>("projects/", { limit: hasDb() ? limit : 3000, newest: true, deep: true });
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit).map((p) => ({ id: p.id, ownerId: p.ownerId, name: p.name, kind: p.dna?.technical.kind ?? null, versions: p.versions.length, updatedAt: p.updatedAt, createdAt: p.createdAt, site: p.site?.slug ?? null, token: p.token?.symbol ?? null, staking: !!p.contracts?.staking }));
  },
  /** Changes an account as one step, so two requests touching the same ledger can never drop each other's entries. Return false to cancel. */
  async updateAccount(id: string, fn: (a: Account) => void | false | Promise<void | false>): Promise<Account | null> {
    return mutate<Account>(accountKey(id), async (cur) => { if (!cur) return null; return (await fn(cur)) === false ? null : cur; });
  },
  /** Same for any document. `fn` receives null when it does not exist yet. */
  mutateDoc<T>(key: string, fn: (cur: T | null) => T | null | Promise<T | null>): Promise<T | null> { return mutate<T>(key, fn); },
  async saveAccount(a: Account) { await write(accountKey(a.id), a); },
  /** Published sites and the custom domains that point at them. Keys are validated by the caller (lib/sites). */
  async getDoc<T>(key: string): Promise<T | null> { return read<T>(key).catch(() => null); },
  async putDoc(key: string, data: unknown) { await write(key, data); },
  async delDoc(key: string) { await remove(key); },
  async listDocs(prefix: string): Promise<string[]> { return keys(prefix, true); },
  /** Documents under a prefix, newest first. */
  async listRows<T>(prefix: string, limit = 2000): Promise<T[]> { return readPrefix<T>(prefix, { limit, newest: true }); },
  /** Usage records: one small file per operation, grouped by month. Append only. */
  async putUsage(month: string, id: string, data: unknown) { if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("invalid month"); await write(`usage/${month}/${safe(id)}.json`, data); },
  async listUsage<T>(month: string): Promise<T[]> {
    if (!/^\d{4}-\d{2}$/.test(month)) return [];
    return readPrefix<T>(`usage/${month}/`, { limit: 5000 });
  },
  /** Small shared cache for derived data (market snapshots). Entries carry their own timestamp. */
  async cacheGet<T>(name: string, maxAgeMs: number): Promise<T | null> {
    const e = await read<{ at: number; value: T }>(`cache/${safe(name)}.json`).catch(() => null);
    return e && Date.now() - e.at < maxAgeMs ? e.value : null;
  },
  async cacheSet(name: string, value: unknown) { await write(`cache/${safe(name)}.json`, { at: Date.now(), value }).catch(() => {}); },
};

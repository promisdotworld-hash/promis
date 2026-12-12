/**
 * PostgreSQL. Used when DATABASE_URL (or POSTGRES_URL) is set: it is what makes concurrent writes safe and lists fast.
 * Two tables carry everything:
 *  - docs: every document (projects without their file contents, accounts, sites, settings, usage...) with a revision
 *    number, so a write can be made conditional on nobody else having written first.
 *  - versions: the files of each project version, written once and never changed. A project page loads one of them, not thirty.
 */
export interface Q { query<T = any>(text: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }> } // eslint-disable-line @typescript-eslint/no-explicit-any
export interface Db extends Q { tx<T>(fn: (q: Q) => Promise<T>): Promise<T> }

const SCHEMA = [
  `create table if not exists docs (key text primary key, data jsonb not null, rev integer not null default 1, updated_at timestamptz not null default now())`,
  `create index if not exists docs_key_prefix on docs (key text_pattern_ops)`,
  `create index if not exists docs_updated on docs (updated_at desc)`,
  `create table if not exists versions (project_id text not null, n integer not null, data jsonb not null, created_at timestamptz not null default now(), primary key (project_id, n))`,
];
let db: Db | null = null, ready: Promise<void> | null = null;
export const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
export const hasDb = () => !!db || !!dbUrl();
/** Tests plug in an in-process Postgres here. */
export function setDb(d: Db | null) { db = d; ready = null; }

export async function getDb(): Promise<Db> {
  if (!db) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: dbUrl(), max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
    // On Vercel, let the platform close idle connections before an instance is suspended.
    try { const f = await import("@vercel/functions"); f.attachDatabasePool?.(pool); } catch {}
    db = {
      query: (t, p) => pool.query(t, p as never[]) as never,
      async tx(fn) { const c = await pool.connect(); try { await c.query("begin"); const r = await fn({ query: (t, p) => c.query(t, p as never[]) as never }); await c.query("commit"); return r; } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); } },
    };
  }
  const d = db;
  ready ??= (async () => { for (const s of SCHEMA) await d.query(s); })();
  await ready;
  return d;
}
/** LIKE pattern for a literal prefix. */
export const like = (prefix: string) => prefix.replace(/[\\%_]/g, (c) => `\\${c}`) + "%";

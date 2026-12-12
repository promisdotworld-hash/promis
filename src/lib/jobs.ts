import { store } from "./store";
import { refund } from "./ledger";
import type { BuildEvent } from "./events";

/**
 * Build jobs. A build no longer lives and dies with the browser tab that started it: it is a job with a stored state,
 * a heartbeat and a slot in a platform wide concurrency limit. Any tab can watch it, and a job whose worker died is
 * detected by its missing heartbeat, failed and refunded.
 */
export type JobStatus = "queued" | "running" | "done" | "failed" | "canceled";
export interface Job {
  id: string; projectId: string; ownerId: string; kind: string; status: JobStatus; createdAt: string; heartbeat: number;
  cancel?: boolean; payer: string | null; reserved: number | null; price?: number; events: BuildEvent[]; error?: string; version?: number; position?: number;
}
const STALE = 60_000;
const jobKey = (projectId: string) => { if (!/^[a-z0-9_]{6,48}$/.test(projectId)) throw new Error("invalid id"); return `jobs/${projectId}.json`; };
const ACTIVE = "jobs-active/all.json";
type Active = { jobs: Record<string, { at: number; owner: string }> };
export const isLive = (j: Job | null | undefined): boolean => !!j && (j.status === "running" || j.status === "queued") && Date.now() - j.heartbeat < STALE;
const fresh = (a: Active | null): Active => ({ jobs: Object.fromEntries(Object.entries(a?.jobs ?? {}).filter(([, v]) => Date.now() - v.at < STALE)) });

/** What a watcher needs: progress, not file contents. */
export function light(ev: BuildEvent): BuildEvent | null {
  if (ev.type === "file") return ev.partial ? null : { ...ev, content: "" };
  return ev;
}

export const jobs = {
  get: (projectId: string) => store.getDoc<Job>(jobKey(projectId)),
  /** Takes the project's build lock. Returns null when a live build already holds it. */
  async claim(job: Job): Promise<Job | null> {
    let got = false, stale: Job | null = null;
    await store.mutateDoc<Job>(jobKey(job.projectId), (cur) => { if (isLive(cur)) { got = false; return null; } stale = cur && (cur.status === "running" || cur.status === "queued") ? cur : null; got = true; return job; });
    if (got && stale) await settleDead(stale);
    return got ? job : null;
  },
  /** Writes progress and the heartbeat. Returns true when someone asked for the job to be canceled. */
  async beat(job: Job): Promise<boolean> {
    let cancel = false;
    await store.mutateDoc<Job>(jobKey(job.projectId), (cur) => { if (cur && cur.id !== job.id) return null; cancel = !!cur?.cancel; return { ...job, cancel, heartbeat: Date.now(), events: job.events.slice(-300) }; });
    if (job.status === "running") await store.mutateDoc<Active>(ACTIVE, (a) => { const f = fresh(a); if (!f.jobs[job.id]) return null; f.jobs[job.id].at = Date.now(); return f; }).catch(() => {});
    return cancel;
  },
  async finish(job: Job) { await store.mutateDoc<Job>(jobKey(job.projectId), (cur) => (cur && cur.id !== job.id ? null : { ...job, heartbeat: Date.now(), events: job.events.slice(-300) })); await jobs.release(job.id); },
  async requestCancel(projectId: string): Promise<boolean> {
    let ok = false;
    await store.mutateDoc<Job>(jobKey(projectId), (cur) => { if (!cur || !isLive(cur)) return null; ok = true; return { ...cur, cancel: true }; });
    return ok;
  },
  /** Registers a running build. There is no platform limit unless an admin sets one (max > 0); the per account limit only stops one account from flooding. */
  async acquire(jobId: string, owner: string, max: number, perOwner: number): Promise<{ ok: boolean; position: number; reason?: "account" }> {
    let out: { ok: boolean; position: number; reason?: "account" } = { ok: false, position: 1 };
    await store.mutateDoc<Active>(ACTIVE, (a) => {
      const f = fresh(a);
      if (f.jobs[jobId]) { out = { ok: true, position: 0 }; return null; }
      const running = Object.keys(f.jobs).length, mine = Object.values(f.jobs).filter((v) => v.owner === owner).length;
      if (mine >= perOwner) { out = { ok: false, position: 1, reason: "account" }; return null; }
      if (max > 0 && running >= max) { out = { ok: false, position: running - max + 1 }; return null; } // 0 = no platform limit
      f.jobs[jobId] = { at: Date.now(), owner }; out = { ok: true, position: 0 };
      return f;
    });
    return out;
  },
  async release(jobId: string) { await store.mutateDoc<Active>(ACTIVE, (a) => { const f = fresh(a); if (!f.jobs[jobId] && Object.keys(f.jobs).length === Object.keys(a?.jobs ?? {}).length) return null; delete f.jobs[jobId]; return f; }).catch(() => {}); },
  async running(): Promise<number> { return Object.keys(fresh(await store.getDoc<Active>(ACTIVE)).jobs).length; },
  /** A job whose worker stopped reporting is over: mark it failed and give the credits back. */
  async reap(projectId: string): Promise<Job | null> {
    const cur = await jobs.get(projectId);
    if (!cur || isLive(cur) || (cur.status !== "running" && cur.status !== "queued")) return cur;
    let dead: Job | null = null;
    await store.mutateDoc<Job>(jobKey(projectId), (j) => { if (!j || j.id !== cur.id || isLive(j) || (j.status !== "running" && j.status !== "queued")) return null; dead = { ...j, status: "failed", error: "The build was interrupted before it finished. Your credits were returned." }; return dead; });
    if (dead) await settleDead(dead);
    return dead ?? (await jobs.get(projectId));
  },
};
async function settleDead(j: Job) {
  await jobs.release(j.id);
  if (j.payer && j.reserved != null) await store.updateAccount(j.payer, (a) => { a.ledger = refund(a.ledger, j.id, j.projectId, "Build was interrupted, credits returned"); }).catch(() => {});
}

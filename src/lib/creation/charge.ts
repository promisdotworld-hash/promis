import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { gate, touch } from "@/lib/accounts";
import { append, reserve, settle } from "@/lib/ledger";
import { capFor } from "@/lib/visual/budget";
import type { CreationJob } from "./director";

/** One hold per job and per try: a repeated approval of the same job reuses its key and is never charged twice; a retry after a failure (what was held went back) is a new try and pays again. */
const holdId = (j: CreationJob) => `create_${j.id}_t${j.log.filter((l) => l.msg === "Tried again.").length}`;
/** Holds once per key: a hold already there counts as held (even if the balance has since gone below the amount). */
const holdOnce = (ledger: Parameters<typeof reserve>[0], id: string, amount: number, projectId: string) => ledger.some((e) => e.key === `reserve:${id}`) ? { ok: true as const, entries: ledger } : reserve(ledger, id, amount, projectId);
/** Charges a job's price once, when the creator approves it (or at once when it is free). A world costs what a new build costs, a change to the world what a change costs, and making pictures and models what the providers charge at the platform margin. */
export async function charge(j: CreationJob): Promise<{ ok: true } | { ok: false; status: number; error: string; code?: string }> {
  /* a second approval on the same job (a world's own models, priced once the world was planned): only that part is charged */
  if (j.chargeId || j.versions.length) { const pending = j.steps.filter((x) => x.input.needsApproval && !(j.approved ?? []).includes(x.id)), amount = j.quote.credits;
    if (!pending.length) return { ok: true }; /* already approved (a replayed or late second click): nothing new to hold */ const g = await gate("models"); if (!g.ok) return { ok: false, status: g.status, error: g.error, code: g.code };
    /* a new creator's first world comes whole: its own models are part of the free world (what they may cost Promis is already capped by the first
       world's plan), once per account. Without this the free credits paid for the world and its models then asked for more: an empty world. */
    { const FREE = "free:first-world-models", led = g.account.ledger ?? []; if (g.price > 0 && amount > 0 && Number.isFinite(capFor(g.account)) && (led.some((e) => e.key === `${FREE}:${j.id}`) || !led.some((e) => String(e.key).startsWith(FREE)))) {
        await store.updateAccount(g.account.id, (a) => { const r = append(a.ledger, { key: `${FREE}:${j.id}`, type: "grant", amount: 0, projectId: j.projectId, note: "The first world's own models: included" }); if (!r.applied) return false; a.ledger = r.entries; });
        j.approved = [...new Set([...(j.approved ?? []), ...pending.map((x) => x.id)])]; await touch(g.account.id, "models"); return { ok: true }; } }
    if (g.price > 0 && amount > 0) { const id = `${holdId(j)}_${pending.map((x) => x.id).join("-")}`; /* the same approval sent twice (two clicks, two tabs) holds once: the ledger keeps one entry per key */ let held = false; await store.updateAccount(g.account.id, (a) => { const r = holdOnce(a.ledger, id, amount, j.projectId); if (!r.ok) return false; a.ledger = r.entries; held = true; }); if (!held) return { ok: false, status: 402, error: `This costs ${amount} credits. Buy credits to continue.`, code: "credits" }; if (!(j.charges ?? []).some((c) => c.id === id)) j.charges = [...(j.charges ?? []), { id, amount }]; }
    j.approved = [...new Set([...(j.approved ?? []), ...pending.map((x) => x.id)])]; await touch(g.account.id, "models"); return { ok: true }; }
  const s = await getSettings(), op = j.intent.mode === "world" ? "build" : j.intent.mode === "image" || j.intent.mode === "asset" ? "models" : j.intent.mode === "build" ? null : "change";
  if (!op) return { ok: true }; const g = await gate(op); if (!g.ok) return { ok: false, status: g.status, error: g.error, code: g.code };
  const amount = (j.intent.mode === "world" ? s.prices.build : j.intent.mode === "image" || j.intent.mode === "asset" ? 0 : s.prices.change) + j.quote.credits;
  if (g.price > 0 && amount > 0) { const chargeId = holdId(j); let paid = false; await store.updateAccount(g.account.id, (a) => { const r = holdOnce(a.ledger, chargeId, amount, j.projectId); if (!r.ok) return false; a.ledger = r.entries; paid = true; }); /* held now, settled when the job has made something (finalize) */ if (!paid) return { ok: false, status: 402, error: `This costs ${amount} credit${amount === 1 ? "" : "s"}. Buy credits to continue.`, code: "credits" }; j.chargeId = chargeId; j.charged = amount; }
  j.approved = [...new Set([...(j.approved ?? []), ...j.steps.filter((x) => x.input.needsApproval).map((x) => x.id)])]; await touch(g.account.id, op); return { ok: true };
}
export const priceOf = async (j: CreationJob) => { const s = await getSettings(); if (j.chargeId || j.versions.length) return j.quote.credits; /* a second approval: only its own part */ return (j.intent.mode === "world" ? s.prices.build : j.intent.mode === "image" || j.intent.mode === "asset" || j.intent.mode === "build" ? 0 : s.prices.change) + j.quote.credits; };


/** Settles a job's held credits once it has made what it was paid for, or releases them all when it made nothing (failed or cancelled first). */
export async function finalize(j: CreationJob): Promise<boolean> {
  /* later charges: each is settled with what its steps made (a world's models: any made), or released */
  let any = false; for (const c of j.charges ?? []) { if (c.settled || !["done", "failed", "cancelled", "waiting-client"].includes(j.state)) continue; const made = j.steps.some((x) => (x.cap === "world.models" || x.cap === "world.paint") && x.state === "asset-ready");
    await store.updateAccount(j.owner, (a) => { a.ledger = settle(a.ledger, c.id, made ? c.amount : 0, undefined, j.projectId); }); c.settled = true; if (!made) c.amount = 0; any = true; }
  return (await finalize1(j)) || any;
}
async function finalize1(j: CreationJob): Promise<boolean> {
  if (!j.chargeId || j.settled || !["done", "failed", "cancelled", "waiting-client"].includes(j.state)) return false;
  const made = j.versions.length > 0 || j.steps.some((s) => s.state === "asset-ready" || (s.cap === "image.generate" && s.state === "done")), amount = made ? j.charged : 0;
  await store.updateAccount(j.owner, (a) => { a.ledger = settle(a.ledger, j.chargeId!, amount, undefined, j.projectId); }); j.settled = true; if (!made) j.charged = 0; return true;
}

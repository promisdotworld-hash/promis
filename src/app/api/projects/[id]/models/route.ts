import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { gate, touch, addSpend } from "@/lib/accounts";
import { isAdmin } from "@/lib/usage";
import { settle, reserve } from "@/lib/ledger";
import { readManifest, readStatus, pending, progress, makeModels, markPaid, specHash, modelsConnected, modelsPrice } from "@/lib/game-models";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function load(id: string) {
  const project = await store.getProject(id, await getSession()).catch(() => null), v = project?.versions.find((x) => x.n === project.current);
  const key = v ? Object.keys(v.files).find((k) => /(^|\/)game\.js$/.test(k)) : undefined;
  return { project, manifest: readManifest(key ? v!.files[key] : null) };
}
const view = (man: NonNullable<Awaited<ReturnType<typeof load>>["manifest"]>, st: Awaited<ReturnType<typeof readStatus>>, price: number, open: boolean) => ({ ...progress(man, st), price, open, models: man.models.map((m) => ({ id: m.id, kind: m.kind, state: st.models[m.id]?.hash === specHash(man.style, m) ? st.models[m.id].state : "waiting" })) });

/** Where a game's own models stand: how many it asks for, how many are made. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { project, manifest } = await load(id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!manifest) return NextResponse.json({ total: 0, done: 0, failed: [], unpaid: 0, models: [], open: false, price: 0 });
  const s = await getSettings(), open = s.models3d === "all" || (s.models3d === "team" && (await isAdmin()).ok);
  const st0 = await readStatus(project.id), owed = pending(manifest, st0).filter((m) => !st0.paid.includes(specHash(manifest.style, m)));
  return NextResponse.json(view(manifest, st0, owed.length ? modelsPrice(owed, s.prices.models, s.usdPerCredit) : 0, open));
}

/**
 * Makes the models that are still missing. One charge covers every model waiting at that moment; a model that failed is tried again for nothing.
 * It works for under a minute and answers with where things stand, so the page asks again until nothing is left. Nothing is lost between calls.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { project, manifest } = await load(id);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!manifest) return NextResponse.json({ error: "This game does not ask for models of its own." }, { status: 400 });
  const s = await getSettings(), team = (await isAdmin()).ok;
  if (s.models3d === "off" || (s.models3d === "team" && !team)) return NextResponse.json({ error: "Making a game's own 3D models is not open yet." }, { status: 403 });
  const conn = modelsConnected(); if (!conn.ok) return NextResponse.json({ error: `3D models are not connected on this deployment. Missing: ${conn.missing.join(", ")}.` }, { status: 503 });
  let st = await readStatus(project.id); const unpaid = pending(manifest, st).map((m) => specHash(manifest.style, m)).filter((h) => !st.paid.includes(h));
  if (unpaid.length) {
    const g = await gate("models"); if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
    const price = g.price > 0 ? modelsPrice(manifest.models.filter((m) => unpaid.includes(specHash(manifest.style, m))), g.price, s.usdPerCredit) : 0;
    if (price > 0) { const chargeId = `models_${crypto.randomBytes(6).toString("hex")}`; let paid = false; await store.updateAccount(g.account.id, (a) => { const r = reserve(a.ledger, chargeId, price, project.id); if (!r.ok) return false; a.ledger = settle(r.entries, chargeId, price, undefined, project.id); paid = true; }); if (!paid) return NextResponse.json({ error: `This costs ${price} credit${price === 1 ? "" : "s"}. Buy credits to continue.`, code: "credits" }, { status: 402 }); }
    await touch(g.account.id, "models"); await markPaid(project.id, unpaid);
  }
  const before = (await readStatus(project.id)).spentUsd; st = await makeModels(project.id, manifest, { retry: new URL(req.url).searchParams.get("retry") === "1" });
  await addSpend(Math.max(0, st.spentUsd - before)).catch(() => {});
  return NextResponse.json(view(manifest, st, s.prices.models, true));
}

import { WEB3, web3Off } from "@/lib/web3";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getAccountId } from "@/lib/session";
import { store, newId } from "@/lib/store";
import { gate, touch } from "@/lib/accounts";
import { reserve, settle, refund } from "@/lib/ledger";
import { hasModel, type ModelCall } from "@/lib/anthropic";
import { recordUsage } from "@/lib/usage";
import { author, examine, studio, MAX_STUDIO, type StudioContract } from "@/lib/studio";
import { BLUEPRINTS, blueprint } from "@/lib/blueprints";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ request: z.string().trim().min(12).max(4000), revise: z.string().regex(/^sc_[a-z0-9]{8,24}$/).optional(), card: z.string().max(64).optional() });
const Pick = z.object({ blueprint: z.string().regex(/^[a-z-]{2,30}$/), card: z.string().max(64).optional() });
const load = async (ctx: Ctx) => store.getProject((await ctx.params).id, await getSession()).catch(() => null);
/** What a list shows. The source, ABI and bytecode come with ?id= only. */
const light = (c: StudioContract) => ({ id: c.id, name: c.name, origin: c.origin ?? "ai", createdAt: c.createdAt, summary: c.summary, passed: c.report.passed, scenarios: c.report.scenarios.length, failed: c.report.scenarios.filter((s) => !s.ok).length, deployed: c.deployed ?? null });

export async function GET(req: Request, ctx: Ctx) { if (!WEB3) return web3Off();
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const id = new URL(req.url).searchParams.get("id");
  if (id) { const c = await studio.get(project.id, id); return c ? NextResponse.json({ contract: c }) : NextResponse.json({ error: "Not found" }, { status: 404 }); }
  return NextResponse.json({ contracts: (await studio.list(project.id)).map(light), available: hasModel(), max: MAX_STUDIO, blueprints: BLUEPRINTS.map((b) => ({ id: b.id, title: b.title, pitch: b.pitch })) });
}

/**
 * Writes (or revises) a contract for this project and examines it: Studio rules, the compiler, scenarios on a private chain and a map of who
 * may call what. The result is stored whether it passed or not, so the creator sees exactly what failed. Nothing is deployed here.
 */
export async function POST(req: Request, ctx: Ctx) { if (!WEB3) return web3Off();
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const raw = await req.json().catch(() => null), pick = Pick.safeParse(raw);
  if (pick.success) { // a blueprint: written and tested by Promis ahead of time, so no model is called and nothing is charged
    if (!(await getAccountId())) return NextResponse.json({ error: "Sign in first.", code: "auth" }, { status: 401 });
    const b = blueprint(pick.data.blueprint);
    if (!b) return NextResponse.json({ error: "Unknown blueprint." }, { status: 404 });
    if ((await studio.list(project.id)).length >= MAX_STUDIO) return NextResponse.json({ error: `A project can hold ${MAX_STUDIO} Studio contracts. Remove a draft first.` }, { status: 409 });
    const { compiled, report } = await examine(b.authored);
    if (!compiled || !report.passed) return NextResponse.json({ error: "This blueprint did not pass its checks on this deployment, so it is not offered." }, { status: 500 });
    const doc: StudioContract = { ...studio.make(studio.newId(), `Blueprint: ${b.title}`, b.authored, compiled, report), origin: "blueprint" };
    await studio.put(project.id, doc);
    if (pick.data.card) await store.updateProject(project.id, project.ownerId, (p) => { const m = p.messages.find((x) => x.id === pick.data.card); if (m?.card?.kind === "studio") m.card = { ...m.card, v: { ...m.card.v, id: doc.id } }; }).catch(() => {});
    return NextResponse.json({ contract: doc, charged: 0 });
  }
  if (!hasModel()) return NextResponse.json({ error: "No model provider is connected, so the Studio cannot write contracts." }, { status: 503 });
  const body = Body.safeParse(raw);
  if (!body.success) return NextResponse.json({ error: "Describe what the contract should do, in a sentence or more." }, { status: 400 });
  const existing = await studio.list(project.id), previous = body.data.revise ? existing.find((c) => c.id === body.data.revise) ?? null : null;
  if (body.data.revise && !previous) return NextResponse.json({ error: "That contract no longer exists." }, { status: 404 });
  if (previous?.deployed) return NextResponse.json({ error: "A deployed contract cannot be changed. Write a new one instead." }, { status: 409 });
  if (!previous && existing.length >= MAX_STUDIO) return NextResponse.json({ error: `A project can hold ${MAX_STUDIO} Studio contracts. Remove a draft first.` }, { status: 409 });
  const g = await gate("contract");
  if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
  const chargeId = newId("sc");
  if (g.price > 0) { let held = false; await store.updateAccount(g.account.id, (a) => { const r = reserve(a.ledger, chargeId, g.price, project.id); if (!r.ok) return false; a.ledger = r.entries; held = true; }); if (!held) return NextResponse.json({ error: "Not enough credits.", code: "credits" }, { status: 402 }); }
  await touch(g.account.id, "contract");
  const calls: ModelCall[] = [], startedAt = Date.now(); let ok = false, failure: string | null = null;
  const giveBack = () => (g.price > 0 ? store.updateAccount(g.account.id, (a) => { a.ledger = refund(a.ledger, chargeId, project.id, "The contract was not delivered, reservation refunded"); }) : Promise.resolve());
  try {
    const dna = project.dna;
    const context = [dna ? `About the project: ${dna.identity.description} Audience: ${dna.identity.audience}` : "", project.token ? `The project's own token is live: ${project.token.symbol} at ${project.token.address} (18 decimals, fixed supply 1,000,000,000).` : "The project's own token is not launched yet: take token addresses as constructor parameters.", "Useful addresses on Robinhood Chain: USDG (a dollar stablecoin, 6 decimals) 0x5fc5360d0400a0fd4f2af552add042d716f1d168, WETH 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73. Never hard code an address: take it as a constructor parameter."].filter(Boolean).join("\n");
    const r = await author({ request: body.data.request, project: project.name, context, previous, calls, signal: req.signal });
    if ("error" in r) { failure = r.error; await giveBack(); return NextResponse.json({ error: r.error }, { status: 502 }); }
    if (!r.compiled) { // nothing usable came out: the creator is not charged for it
      failure = "did not compile"; await giveBack();
      return NextResponse.json({ error: "The contract that was written did not pass the compiler or the Studio rules, even after one repair. You were not charged. Try describing it more simply.", problems: r.report.rules.slice(0, 6) }, { status: 422 });
    }
    const doc: StudioContract = { ...studio.make(previous?.id ?? studio.newId(), previous ? `${previous.request}\n\nThen: ${body.data.request}` : body.data.request, r.authored, r.compiled, r.report), origin: "ai" };
    await studio.put(project.id, doc);
    // Written from a card in the chat: the card remembers which contract it holds, so it survives a reload.
    if (body.data.card) await store.updateProject(project.id, project.ownerId, (p) => { const m = p.messages.find((x) => x.id === body.data.card); if (m?.card?.kind === "studio") m.card = { ...m.card, v: { ...m.card.v, id: doc.id } }; }).catch(() => {});
    if (g.price > 0) await store.updateAccount(g.account.id, (a) => { a.ledger = settle(a.ledger, chargeId, g.price, undefined, project.id); });
    ok = true;
    return NextResponse.json({ contract: doc, charged: g.price });
  } catch (e) {
    failure = (e as Error).message; await giveBack().catch(() => {});
    return NextResponse.json({ error: "The Studio could not finish. You were not charged. Try again." }, { status: 502 });
  } finally {
    await recordUsage({ kind: "contract", ok, error: failure ?? undefined, owner: g.account.id, projectId: project.id, projectName: project.name, calls, startedAt }).catch(() => {});
  }
}

export async function DELETE(req: Request, ctx: Ctx) { if (!WEB3) return web3Off();
  if (!(await getAccountId())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const project = await load(ctx);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const id = new URL(req.url).searchParams.get("id") ?? "", c = await studio.get(project.id, id);
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (c.deployed) return NextResponse.json({ error: "A deployed contract stays on record." }, { status: 409 });
  await studio.remove(project.id, id);
  return NextResponse.json({ contracts: (await studio.list(project.id)).map(light) });
}

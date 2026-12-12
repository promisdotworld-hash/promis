import type { ModelCall } from "@/lib/anthropic";
import { getSettings } from "@/lib/settings";
import { recordUsage } from "@/lib/usage";
import { generationsOf, planWorldFromText } from "@/lib/visual/world";
import { buildKit } from "@/lib/visual/kit";
import { skylineFor, applyMotion, firstGeneration } from "@/lib/visual/library";
import { TIERS, type Blueprint } from "@/lib/visual/blueprint";
import { produceQuote } from "@/lib/visual/produce";
import { paintQuote, placeOf } from "@/lib/visual/paint";
import { designPlay, playForBlueprint } from "@/lib/creation/firstplay";
import { newJob, saveJob, jobView, type Step } from "@/lib/creation/director";
import { charge, priceOf } from "@/lib/creation/charge";
import type { Project } from "@/lib/store";

/**
 * Starts the next place of a world: where the way out of this place leads. Shared by the Lab's "Build the next place" button
 * (/api/creation/[id]/next) and the world assistant ("build the next place"). Charged as a new world plus its models.
 */
export async function startNextPlace(project: Project, bp: Blueprint, o: { max?: number } = {}): Promise<{ ok: true; job: ReturnType<typeof jobView> } | { ok: false; error: string; code?: string; status: number; job?: ReturnType<typeof jobView>; price?: unknown }> {
  const sink: ModelCall[] = [], t0 = Date.now(), s = await getSettings(), n = (bp.paint?.place ?? bp.place ?? 1) + 1, pl = placeOf(n), was = bp.play!, lib = !bp.paint && !!bp.skyline;
  const look = project.visual?.merged?.style?.summary ?? "", brief = `${was.next.name}. ${was.next.ask} It is the next place of the same world, in exactly the same look.`;
  const fp = await designPlay({ brief, look }, { sink }), hero = TIERS.standard.hero, horizon = lib || bp.paint!.mode === "horizon";
  /* every place is kept whole in the world, so the way back leads to it as it was */
  const { places: had, ...here } = bp, places = [...(had ?? []), { n: bp.paint?.place ?? bp.place ?? 1, name: bp.name ?? project.name, bp: here }];
  /* a world of its own kit: the next place is laid out anew from what it is, with the same kit (the kinds it shares are not made again), the same hero and the same colours */
  let base = bp; if (horizon) { const plan = await planWorldFromText(brief, { prompt: brief, tier: "standard", gameplay: true }, { sink }); base = { ...plan.blueprint, hero: bp.hero, palette: bp.palette, style: bp.style }; buildKit(base, hero, { lock: project.visual?.lock ?? plan.dna.lock, words: brief }); if (lib) { base = { ...base, skyline: skylineFor(project.visual?.lock ?? plan.dna.lock, brief, `${project.id}-${n}`) }; applyMotion(base, project.visual?.lock ?? plan.dna.lock, brief, `${project.id}-${n}`); } }
  const next = { ...base, ...(lib ? { place: n } : { paint: { ...bp.paint!, pano: `assets/paint/${pl}pano.jpg`, depth: `assets/paint/${pl}depth.png`, meta: `assets/paint/${pl}meta.json`, front: 0.5, place: n } }), play: { ...playForBlueprint(fp, hero), ...(was.weapon ? { weapon: was.weapon } : {}) }, name: was.next.name, places }; /* the hero keeps its weapon from place to place */
  if (lib) firstGeneration(next as never, hero, Infinity); /* its own landmark, stood where the hero first looks; a place the creator asks for is theirs to pay */
  const gens = generationsOf(next).filter((g) => horizon || g.id.startsWith("w-play-")), at = new Date().toISOString();
  const steps: Step[] = [{ id: "s1", cap: "world.paint", label: lib ? `Laying out ${was.next.name}` : `Painting ${was.next.name}`, state: "queued", needs: [], input: { needsApproval: true, from: "words", brief, look, place: pl, next: JSON.stringify(next), name: was.next.name, horizon: false, ...(lib ? { noPaint: true } : {}) }, usd: 0, estUsd: lib ? 0 : paintQuote("words"), tries: 0, at }];
  if (gens.length) steps.push({ id: "s2", cap: "world.models", label: `Making the ${fp.collect.name} and the ${fp.foe.name}`, state: "queued", needs: ["s1"], input: { count: gens.length, needsApproval: true }, usd: 0, estUsd: produceQuote(gens).directUsd, tries: 0, at });
  const j = await newJob(`The next place: ${was.next.name}`, { mode: "world", subject: was.next.name, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "the way on from a finished place" }, steps, { project }, s.usdPerCredit);
  /* the creator said yes to a price: if the plan came out dearer, nothing is charged and the real price is asked for again */
  if (o.max !== undefined) { const price = await priceOf(j); if (price > o.max) { await saveJob(j); return { ok: false, error: `This place costs ${price} credits, more than the ${o.max} shown. Approve again at the new price.`, code: "price", status: 409, job: jobView(j), price }; } }
  const c = await charge(j); if (!c.ok) { await saveJob(j); return { ok: false, error: c.error ?? "Not enough credits", code: c.code, status: c.status ?? 402, job: jobView(j), price: await priceOf(j) }; }
  j.state = "running"; j.log.push({ at, msg: `Building the next place: ${was.next.name}.` }); await saveJob(j);
  if (sink.length) await recordUsage({ kind: "change", ok: true, owner: project.ownerId, projectId: project.id, projectName: project.name, calls: sink, startedAt: t0, note: "next place" }).catch(() => {});
  return { ok: true, job: jobView(j) };
}

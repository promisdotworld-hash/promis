import { CAPABILITIES, RUNTIMES, capability, runtime, type Maturity } from "./engine-registry";
import type { WorldDNA } from "./world-dna";

/**
 * Engine router: given a World DNA, which runtime builds it, which template (if any), and what it asks for that nothing can do yet.
 * It only routes to runtimes that exist; a request for a planned runtime is answered with the nearest working one and the gap is
 * named, never hidden. Pure, so it is tested on its own (tests/world-router.test.ts).
 */
export type ProductionLevel = "playable foundation" | "premium vertical slice" | "expanded production" | "advanced production";
export interface Route { runtime: string; template: string | null; systems: { id: string; status: Maturity | "unknown" }[]; gaps: string[]; reasons: string[]; target?: ProductionLevel; plan?: string[] }

/* systems only a written (kit) game can combine; a template plays its own loop and nothing else */
const KIT_ONLY = new Set(["sim", "fighters", "creatures", "platformer", "actors", "flight", "landscape", "driving", "viewmodel", "melee", "mount", "powers"]);
/* which template plays which loop or genre, when nothing kit-only is asked for */
const TEMPLATE_BY_SYSTEM: Record<string, string> = { farm: "adventure", race: "adventure", waves: "adventure", zone: "shooter", capture: "shooter", vehicles: "city" };
const TEMPLATE_BY_GENRE: Record<string, string> = { rpg: "adventure", adventure: "adventure", survival: "adventure", shooter: "shooter", farming: "adventure", racing: "adventure" };
const ARCADE_GENRES = new Set(["io-arena", "arcade", "platformer", "runner"]), CANVAS_GENRES = new Set(["puzzle", "idle", "party"]);

export function routeWorld(w: WorldDNA): Route { const r = routeCore(w); return { ...r, ...planFor(w, r) }; }

function routeCore(w: WorldDNA): Route {
  const reasons: string[] = [], gaps: string[] = [], sys = w.play.systems;
  const systems = sys.map((id) => ({ id, status: (capability(id)?.status ?? "unknown") as Maturity | "unknown" }));
  for (const s of systems) { const c = capability(s.id); if (s.status === "planned") gaps.push(`${c?.name || s.id} is planned, not built: ${c?.note || ""}`.trim()); }
  if (w.economy.kind === "onchain") gaps.push("Real onchain economies are not offered: the game can read wallets and holder perks, and any token in it stays simulated.");
  if (w.play.online && w.play.players > 8) gaps.push("Persistent worlds with authoritative servers are planned; rooms are peer to peer and tested with two players on one machine.");
  if (w.rendering.fidelity === "native") { gaps.push(`${runtime("native")!.name} is planned, not built. Routed to the nearest browser runtime.`); }

  if (w.world.dimension === "2d") {
    if (CANVAS_GENRES.has(w.play.genre)) { reasons.push(`A 2D ${w.play.genre} game is drawn by hand on a canvas.`); return { runtime: "canvas", template: null, systems, gaps, reasons }; }
    reasons.push(ARCADE_GENRES.has(w.play.genre) ? `Promis Arcade plays 2D ${w.play.genre} games.` : "2D worlds go to Promis Arcade by default.");
    return { runtime: "arcade2d", template: "arcade2d", systems, gaps, reasons };
  }
  const kitOnly = sys.filter((s) => KIT_ONLY.has(s));
  if (kitOnly.length) { reasons.push(`It uses ${kitOnly.join(", ")}, which a written kit game combines with its own world, camera and interface.`); return { runtime: "kit3d", template: "free", systems, gaps, reasons }; }
  if (w.play.signature && !/^(none|)$/i.test(w.play.signature)) { reasons.push("It is built around a signature mechanic of its own, which no template plays."); return { runtime: "kit3d", template: "free", systems, gaps, reasons }; }
  const bySystem = sys.map((s) => TEMPLATE_BY_SYSTEM[s]).find(Boolean), byGenre = TEMPLATE_BY_GENRE[w.play.genre];
  const template = bySystem || byGenre;
  if (template) { reasons.push(bySystem ? `The ${sys.find((s) => TEMPLATE_BY_SYSTEM[s])} loop is played by the ${template} template.` : `A ${w.play.genre} world is played by the ${template} template.`); return { runtime: "template3d", template, systems, gaps, reasons }; }
  reasons.push("No template fits exactly, so it is written with the kit."); return { runtime: "kit3d", template: "free", systems, gaps, reasons };
}

/** Every runtime and capability, with its maturity, for the admin and the docs. */
export const registrySummary = () => ({ runtimes: RUNTIMES.map(({ id, name, status, note }) => ({ id, name, status, note })), capabilities: CAPABILITIES.map(({ id, name, kind, status, note }) => ({ id, name, kind, status, note })) });

/** The scale a request aims at, and, when that needs an engine we have not built, the honest plan to get there (never a silent fallback). */
function planFor(w: WorldDNA, r: Route): { target: ProductionLevel; plan: string[] } {
  const target: ProductionLevel = w.rendering.fidelity === "native" || (w.play.online && w.play.players > 8) ? "advanced production" : w.world.scale === "open" ? "expanded production" : w.world.scale === "room" || w.world.scale === "arena" ? "premium vertical slice" : "premium vertical slice";
  const plan: string[] = [];
  if (w.rendering.fidelity === "native") { const want = runtime(w.world.dimension === "2d" ? "godot" : "unreal"); plan.push(`Now: a playable ${r.runtime} build at the highest quality that runtime reaches, so play and systems can be proven first.`); if (want?.adapter) for (const m of want.adapter.missing) plan.push(`${want.name}: ${m}.`); plan.push("Then: the same Project DNA written out for that engine, built on its runners, and played by the robot again."); }
  if (w.play.online && w.play.players > 8) plan.push("Authoritative servers: a room server per world, persistence in the database, and a load test with many players.");
  if (w.world.scale === "open" && !plan.length) plan.push("Open world: start with one region at full quality, measure frame time, then add regions with streaming.");
  return { target, plan };
}

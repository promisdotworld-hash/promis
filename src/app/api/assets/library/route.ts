/**
 * What Promis itself offers every creator, for the Asset HUD: its own models (made for Promis, reused freely), its motion library (laid on
 * every rigged figure) and its sound bank. A project's own assets come from the Asset Registry (/api/creation/[id]).
 */
import { NextResponse } from "next/server";
import { LIBRARY } from "@/lib/visual/blueprint";
import MOTION from "../../../../../scripts/motion-lib-data.mjs";

export const dynamic = "force-static";
const KIND: Record<string, string> = { house: "buildings", shop: "buildings", hall: "buildings", tower: "buildings", shrine: "buildings", gate: "buildings", bridge: "buildings", stall: "buildings", warehouse: "buildings", hero: "characters", character: "characters", creature: "creatures", tree: "nature", rock: "nature", bush: "nature", lantern: "props", vehicle: "vehicles", weapon: "weapons" };
export async function GET() {
  const models = LIBRARY.map((l) => { const name = l.ref.split("/").pop()!.replace(/\.glb$/, "").replace(/[-_]/g, " "); return { id: l.ref, name, kind: l.kind, category: KIND[l.kind] ?? "props", ref: l.ref, height: l.h, looks: l.looks, thumb: `/thumbs/${l.ref.split("/").pop()!.replace(/\.glb$/, "")}.webp` }; });
  const motions = MOTION.clips.map((c) => ({ name: c.name, seconds: +((c.n - 1) / c.fps).toFixed(1), source: (c.source ?? "").startsWith("bought") ? "bought once" : "made from words", category: /attack|lunge|heavy|block|roll|punch|kick|throw|shoot|hurt|death/i.test(c.name) ? "combat" : /cast|channel/i.test(c.name) ? "spells" : /dance|victory|wave|greet|talk/i.test(c.name) ? "emotes" : "moves" }));
  return NextResponse.json({ models, motions, sounds: "/library/sound/bank.json" });
}

/**
 * Provider Registry: every outside service Promis already calls, described once, so the Creation Director can pick one by what a task
 * needs instead of each feature hard-wiring its own. Nothing new is installed here: these are the integrations the code already uses
 * (src/lib/anthropic.ts, src/lib/visual/produce.ts, src/lib/game-models.ts, src/lib/promis3d*.ts). Costs are the ones the code
 * already charges against (PROVIDER_COST in src/lib/visual/blueprint.ts), not new guesses. Keys stay on the server and are only
 * checked for presence.
 */
import { PROVIDER_COST } from "@/lib/visual/blueprint";
import { MOTION_USD } from "./tripo-motion";

export type Capability = "text.plan" | "image.read" | "image.generate" | "image.edit" | "model3d.fromImage" | "model3d.rig" | "model3d.animate" | "world.compose" | "code.generate" | "audio.generate";
export type Env = Record<string, string | undefined>;
export interface ProviderSpec {
  id: string; name: string; capabilities: Capability[]; needs: string[];
  input: string; output: string; usd: number | null; /** what one call costs us, where known */
  retry: { times: number; fallback?: string }; storage: string; usage: string; constraints: string[]; via: string;
}

export const PROVIDERS: ProviderSpec[] = [
  { id: "anthropic", name: "Claude (Anthropic)", capabilities: ["text.plan", "image.read", "code.generate"], needs: ["ANTHROPIC_API_KEY"], input: "text, up to 6 images", output: "structured JSON through a tool call, or files", usd: null, retry: { times: 2 }, storage: "none: answers go into project DNA and versions", usage: "metered per call into usage records (recordUsage)", constraints: ["priced by tokens: the cost is measured after the call"], via: "src/lib/anthropic.ts" },
  { id: "fal-nano-banana", name: "fal nano-banana (draw)", capabilities: ["image.generate"], needs: ["FAL_KEY"], input: "a prompt", output: "one PNG", usd: PROVIDER_COST.picture, retry: { times: 1 }, storage: "asset file doc, served at /api/assets/<project>/<id>", usage: "counted in the job's spent USD", constraints: ["no text in the picture"], via: "src/lib/visual/produce.ts" },
  { id: "fal-nano-banana-edit", name: "fal nano-banana edit (draw in a style)", capabilities: ["image.generate", "image.edit"], needs: ["FAL_KEY"], input: "a prompt and up to 4 reference images", output: "one PNG", usd: PROVIDER_COST.picture, retry: { times: 1 }, storage: "asset file doc", usage: "counted in the job's spent USD", constraints: ["references are sent as data URLs"], via: "src/lib/visual/produce.ts" },
  { id: "fal-trellis", name: "fal TRELLIS", capabilities: ["model3d.fromImage"], needs: ["FAL_KEY"], input: "one picture of one object", output: "GLB, textured", usd: PROVIDER_COST.trellis, retry: { times: 1, fallback: "fal-hunyuan3d" }, storage: "model doc (modelFileKey), served at /api/models/<project>/<id>.glb", usage: "counted in the job's spent USD", constraints: ["props and buildings; sometimes returns no model"], via: "src/lib/visual/produce.ts" },
  { id: "fal-hunyuan3d", name: "fal Hunyuan3D v3", capabilities: ["model3d.fromImage"], needs: ["FAL_KEY"], input: "one picture", output: "GLB, 40k faces asked (120k for a hero)", usd: PROVIDER_COST.hunyuan3d, retry: { times: 1, fallback: "fal-trellis2" }, storage: "model doc", usage: "counted in the job's spent USD", constraints: ["default 500k faces cannot be thinned past its seams, so a face count is always asked"], via: "src/lib/visual/produce.ts" },
  { id: "fal-trellis2", name: "fal TRELLIS-2", capabilities: ["model3d.fromImage"], needs: ["FAL_KEY"], input: "one picture", output: "GLB, 30k faces", usd: PROVIDER_COST.trellis2, retry: { times: 1, fallback: "fal-hunyuan3d" }, storage: "model doc", usage: "counted in the job's spent USD", constraints: [], via: "src/lib/visual/produce.ts" },
  { id: "tripo", name: "Tripo v3.1 / P2", capabilities: ["model3d.fromImage"], needs: ["TRIPO_API_KEY"], input: "one picture", output: "GLB with PBR", usd: PROVIDER_COST.tripoV31, retry: { times: 1, fallback: "fal-hunyuan3d" }, storage: "model doc", usage: "counted in the job's spent USD", constraints: ["kept for heroes and premium: it costs 15 to 55 times TRELLIS"], via: "src/lib/visual/produce.ts, src/lib/game-models.ts" },
  { id: "openai-image", name: "OpenAI image (reference drawing for the 3D engine)", capabilities: ["image.generate"], needs: ["OPENAI_API_KEY"], input: "a prompt", output: "one PNG", usd: null, retry: { times: 1 }, storage: "doc", usage: "team only, 40 an hour", constraints: ["the legacy 3D engine's reference drawer"], via: "src/lib/promis3d-image.ts" },
  { id: "runpod-sf3d", name: "RunPod SF3D / TripoSR (Promis 3D engine)", capabilities: ["model3d.fromImage"], needs: ["RUNPOD_API_KEY", "PROMIS_3D_SF3D_ENDPOINT"], input: "one picture", output: "GLB", usd: null, retry: { times: 1 }, storage: "assets3d docs", usage: "team only, 20 an hour", constraints: ["the legacy game Models step"], via: "src/lib/promis3d.ts, src/lib/game-models.ts" },
  { id: "tripo-motion", name: "Tripo rig and motion (animate_rig v3.0 + animate_retarget)", capabilities: ["model3d.rig", "model3d.animate"], needs: ["TRIPO_API_KEY"], input: "a standing figure GLB", output: "rigged GLB with Tripo's idle, walk, run, jump, slash and fall clips (renamed, grounded, cut)", usd: MOTION_USD, retry: { times: 0, fallback: "rigger" }, storage: "same model doc", usage: "25 credits the rig + 10 a motion, 0.01 USD a credit; PROMIS_TRIPO_MOTION=off turns it off", constraints: ["bipeds only"], via: "src/lib/creation/tripo-motion.ts" },
  { id: "rigger", name: "Promis rigger (in-house fallback)", capabilities: ["model3d.rig"], needs: [], input: "a standing figure GLB", output: "rigged GLB with a biped skeleton and its own hand-made clips", usd: 0, retry: { times: 0 }, storage: "same model doc", usage: "free", constraints: ["bipeds only", "used when Tripo is off or fails"], via: "scripts/rig-figure.mjs" },
  { id: "composer", name: "World Composer (engine)", capabilities: ["world.compose"], needs: [], input: "placements and behaviours", output: "promis-scene.js in the project", usd: 0, retry: { times: 0 }, storage: "project versions", usage: "free", constraints: ["runs in the creator's browser; the server writes the scene file"], via: "engine/src/99998-composer.js, src/lib/creation/scene.ts" },
];

export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id) ?? null;
export const connected = (p: ProviderSpec, env: Env = process.env) => p.needs.every((k) => !!env[k]);
/** The providers that can do a capability right now, cheapest first (unknown cost last). */
export function providersFor(cap: Capability, env: Env = process.env): ProviderSpec[] {
  return PROVIDERS.filter((p) => p.capabilities.includes(cap) && connected(p, env)).sort((a, b) => (a.usd ?? 99) - (b.usd ?? 99));
}
/** The 3D maker for a kind of thing: TRELLIS for props and buildings, Hunyuan for figures, Tripo only for a hero when it is connected. */
export function pick3d(kind: string, hero: boolean, env: Env = process.env): ProviderSpec | null {
  const want = hero && env.TRIPO_API_KEY ? "tripo" : kind === "character" || kind === "creature" ? "fal-hunyuan3d" : "fal-trellis";
  const p = providerById(want); return p && connected(p, env) ? p : providersFor("model3d.fromImage", env)[0] ?? null;
}
/** A public view for the admin and the Lab: what is connected, never the keys. */
export const registryView = (env: Env = process.env) => PROVIDERS.map((p) => ({ id: p.id, name: p.name, capabilities: p.capabilities, connected: connected(p, env), missing: p.needs.filter((k) => !env[k]), usd: p.usd, via: p.via, constraints: p.constraints }));

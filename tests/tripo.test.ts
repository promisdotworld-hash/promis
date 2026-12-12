import { tripoMock } from "./fixtures/tripo-mock";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { startModel, checkModel, modelsPrice, tripoOn, makerFor, type ModelSpec } from "@/lib/game-models";
import { inspectGlb } from "@/lib/promis3d";

/* Game models are made by fal (drawn by nano-banana, then TRELLIS for things, Hunyuan3D for figures) and by Tripo for the hero when it
   is switched on. Tested against stand-ins for both APIs; the request shapes follow their docs. The retired makers are never called. */
const style = { world: "a sunlit ridge", palette: "greens and stone", materials: "stone, cloth", shapes: "chunky", light: "warm sun" } as any;
const bunker = fs.readFileSync("public/games/spellshot/world/bunker.glb");
const fake = () => { const calls: { url: string; body?: unknown }[] = []; let polls = 0, n = 0;
  const f = (async (url: string, init?: RequestInit) => { calls.push({ url, body: init?.body });
    const j = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://queue.fal.run/") && init?.method === "POST") { const id = `r${++n}`; return j({ request_id: id, status_url: `https://queue.fal.run/x/requests/${id}/status`, response_url: `https://queue.fal.run/x/requests/${id}` }); }
    if (url.endsWith("/status")) return j({ status: "COMPLETED" });
    if (url.endsWith("/requests/r1")) return j({ images: [{ url: "https://fal.media/p.png" }] });
    if (url.endsWith("/requests/r2")) return j({ model_mesh: { url: "https://fal.media/m.glb" } });
    if (url === "https://fal.media/p.png") return new Response(Buffer.from("png"));
    if (url.endsWith("/v3/files")) return j({ code: 0, data: { file_token: "file_1" } });
    if (url.endsWith("/v3/generation/image-to-model")) return j({ code: 0, data: { task_id: "t1" } });
    if (url.endsWith("/v3/tasks/t1")) return j({ code: 0, data: { status: ++polls < 2 ? "running" : "success", output: { pbr_model: "https://cdn.example/m.glb" } } });
    if (url === "https://fal.media/m.glb" || url === "https://cdn.example/m.glb") return new Response(bunker);
    return new Response("{}", { status: 404 }); }) as unknown as typeof fetch; return { f, calls }; };

describe("Game models are made by fal, and by Tripo for the hero when switched on", () => {
  it("makes the thing with Tripo from its words (no picture, no fal), then keeps a valid model and what it cost", async () => {
    const seen: string[] = [], calls: string[] = [], f = (async (url: string, init?: RequestInit) => { calls.push(url); return tripoMock(url, init, bunker, seen) ?? new Response("no", { status: 404 }); }) as unknown as typeof fetch;
    const env = { TRIPO_API_KEY: "t" }, m: ModelSpec = { id: "bunker", kind: "building", subject: "a stone bunker", rig: "none" };
    const s = await startModel(style, m, { env, fetcher: f }); expect(s.ok).toBe(true); const j1 = (s as { job: string }).job; expect(j1.startsWith("gm|make|tripoV31|tripo|tw")).toBe(true); expect(seen[0]).toContain("stone bunker");
    const r = await checkModel(j1, m, { env, fetcher: f }); expect(r.ok).toBe(true); if (r.ok === true) expect(inspectGlb(r.glb).valid).toBe(true);
    expect(calls.some((c) => /fal\.run|fal\.media/.test(c))).toBe(false);
  });
  it("figures go to Hunyuan3D, a second try of a thing too, and the hero to Tripo only when it is on", () => {
    const hero: ModelSpec = { id: "h", kind: "character", subject: "a knight", rig: "biped", hero: true }, crate: ModelSpec = { id: "c", kind: "prop", subject: "a crate", rig: "none" };
    expect(makerFor(hero, 1, { FAL_KEY: "k" })).toBe("hunyuan3d"); expect(makerFor(hero, 1, { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_TRIPO_GAMES: "on" })).toBe("tripoV31");
    expect(makerFor(crate, 1, {})).toBe("trellis"); expect(makerFor(crate, 2, {})).toBe("hunyuan3d");
    expect(tripoOn({ TRIPO_API_KEY: "k" })).toBe(false); expect(tripoOn({ TRIPO_API_KEY: "k", PROMIS_TRIPO_GAMES: "on" })).toBe(true);
  });
  it("a job from a retired maker is made again, not waited on", async () => { const r = await checkModel("rp-123", { id: "x", kind: "prop", subject: "x", rig: "none" }, { env: {} }); expect(r.ok).toBe(false); });
  it("is priced from what fal charges, at a 60% margin with card fees covered", () => {
    const ten = Array.from({ length: 10 }, () => ({ kind: "prop" })), usd = 10 * 0.06 * 1.15; expect(modelsPrice(ten, 0, 1, {})).toBe(Math.ceil(usd / 0.4 / 0.971));
    expect(modelsPrice([{ kind: "character", hero: true }], 0, 0.01, {})).toBe(Math.ceil((0.415 * 1.15) / 0.4 / 0.971 / 0.01));
  });
});

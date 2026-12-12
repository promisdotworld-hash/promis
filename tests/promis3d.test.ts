import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-3d-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
import { LICENCES, mayUse, triposrOnRunpod, sf3dOnRunpod, pickProvider, BUDGET, validateImage, jobs3d, inspectGlb, animationReady, type Docs, type GenerateInput } from "@/lib/promis3d";
import { referencePrompt, worldPrompt, STYLES, KINDS } from "@/lib/promis3d-style";
import { drawReference } from "@/lib/promis3d-image";

const input = (o: Partial<GenerateInput["image"]> = {}): GenerateInput => ({ image: { mime: "image/png", bytes: 400_000, base64: "aGVsbG8=", ...o }, mode: "standard", use: "character" });

describe("promis 3d: licences decide what may be used", () => {
  it("every provider carries its licence, a verdict, a reason and where it was read", () => {
    for (const l of LICENCES) { expect(l.why.length).toBeGreaterThan(40); expect(l.evidence.length).toBeGreaterThan(0); expect(l.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
  });
  it("allows only what is licensed for commercial use, and says why not otherwise", () => {
    expect(mayUse("triposr").ok).toBe(true);
    expect(mayUse("trellis2")).toMatchObject({ ok: false }); expect(mayUse("trellis2").reason).toContain("nvdiffrast");
    expect(mayUse("trellis2", { commercial: false }).ok).toBe(true); // evaluation is a different question from selling
    expect(mayUse("sf3d").ok).toBe(false); expect(mayUse("sf3d", { commercial: true, confirmed: ["sf3d"] }).ok).toBe(true); // conditional: needs the operator's recorded confirmation
    expect(mayUse("hunyuan3d2", { commercial: false }).ok).toBe(false); // not licensed in the EU at all
    expect(mayUse("something-new")).toMatchObject({ ok: false }); // no recorded licence, no use
  });
});

describe("promis 3d: a provider says only what is true", () => {
  it("reports missing credentials instead of pretending to generate", async () => {
    const p = triposrOnRunpod({});
    expect(p.configured).toBe(false); expect(p.missing).toEqual(["RUNPOD_API_KEY", "PROMIS_3D_TRIPOSR_ENDPOINT"]);
    const r = await p.submit(input()); expect(r).toMatchObject({ ok: false, retry: false }); if (!r.ok) expect(r.error).toContain("RUNPOD_API_KEY");
    expect(p.capabilities()).toMatchObject({ imageTo3D: true, textTo3D: false, rigging: false }); expect(p.estimateCost(input()).usd).toBeNull(); // no invented prices
  });
  it("speaks the worker's protocol when it is configured", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fake = (async (url: string, init?: RequestInit) => { calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null }); const u = String(url); return new Response(JSON.stringify(u.endsWith("/run") ? { id: "rp-1" } : { status: "COMPLETED", executionTime: 4200, output: { glb_base64: "Z2xi", stats: { device: "cuda" } } }), { status: 200 }); }) as unknown as typeof fetch;
    const p = triposrOnRunpod({ RUNPOD_API_KEY: "k", PROMIS_3D_TRIPOSR_ENDPOINT: "ep1" }, fake);
    expect(await p.submit(input())).toEqual({ ok: true, externalId: "rp-1" });
    expect(calls[0].url).toBe("https://api.runpod.ai/v2/ep1/run"); expect(calls[0].body).toMatchObject({ input: { resolution: 256, image_base64: "aGVsbG8=", triangles: 30000, texture: 1024 } }); // a character's budget
    expect(await p.status("rp-1")).toMatchObject({ state: "done", outputBase64: "Z2xi", seconds: 4.2 });
  });
  it("refuses bad references with a sentence a person can act on", () => {
    expect(validateImage(input())).toBeNull(); expect(validateImage(input({ bytes: 40_000_000 }))).toContain("3 MB"); expect(validateImage(input({ mime: "image/gif" as never }))).toContain("PNG");
  });
});

describe("promis 3d: the life of a job", () => {
  const mem = (): Docs & { m: Map<string, unknown> } => { const m = new Map<string, unknown>(); return { m, get: async <T,>(k: string) => (m.has(k) ? (JSON.parse(JSON.stringify(m.get(k))) as T) : null), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); } }; };
  const make = (J: ReturnType<typeof jobs3d>) => J.create({ id: "j1", ownerId: "u1", projectId: null, provider: "triposr", mode: "standard", use: "character", prompt: "The Wanderer", reference: "ref.png" });
  it("moves forward only along its life cycle, and belongs to its owner", async () => {
    const J = jobs3d(mem()); await make(J);
    expect((await J.advance("j1", "done")).changed).toBe(false); // a queued job cannot be done
    expect((await J.advance("j1", "running", { externalId: "rp-1" })).job).toMatchObject({ state: "running", attempts: 1, externalId: "rp-1" });
    expect((await J.advance("j1", "processing")).changed).toBe(true);
    expect((await J.advance("j1", "done", { assetId: "a1", seconds: 4.2 })).job).toMatchObject({ state: "done", assetId: "a1", seconds: 4.2, costUsd: null });
    expect((await J.advance("j1", "failed", { error: "late" })).changed).toBe(false); // finished is finished
    expect(await J.get("j1", "u1")).not.toBeNull(); expect(await J.get("j1", "someone-else")).toBeNull(); expect(await J.get("nope", "u1")).toBeNull();
  });
  it("a completion that arrives twice creates one asset, not two", async () => {
    const d = mem(), J = jobs3d(d); await make(J); await J.advance("j1", "running"); let assets = 0;
    for (let i = 0; i < 3; i++) { const r = await J.advance("j1", "processing", {}, "webhook-77"); if (r.changed) assets++; }
    expect(assets).toBe(1);
  });
  it("can be canceled before it finishes, and fails cleanly", async () => {
    const J = jobs3d(mem()); await make(J); expect((await J.advance("j1", "canceled")).job?.state).toBe("canceled"); expect((await J.advance("j1", "running")).changed).toBe(false);
  });
});

describe("promis 3d: what a file really contains", () => {
  it("measures real models (Promis's own hero and a world piece)", () => {
    const hero = inspectGlb(fs.readFileSync("public/games/nextlevel/kaito.glb"));
    expect(hero.valid).toBe(true); expect(hero.triangles).toBeGreaterThan(100); expect(hero.vertices).toBeGreaterThan(100); expect(hero.bounds!.size[1]).toBeGreaterThan(0); expect(hero.drawCalls).toBe(hero.primitives);
    const drone = inspectGlb(fs.readFileSync("public/games/spellshot/world/bunker.glb")); expect(drone.valid).toBe(true); expect(drone.triangles).toBeGreaterThan(0);
    expect(animationReady(hero).ready).toBe(hero.skins > 0); expect(animationReady(drone).reason.length).toBeGreaterThan(10);
  });
  it("applies a browser game's budget and says what to do", () => {
    const tight = inspectGlb(fs.readFileSync("public/games/nextlevel/kaito.glb"), { triangles: 10, texture: 8, bytes: 100 });
    expect(tight.problems.join(" ")).toContain("over the budget"); expect(tight.problems.join(" ")).toContain("simplifying");
  });
  it("a model the engine really generated passes its own inspection", () => {
    for (const f of ["robot", "figure"]) { const r = inspectGlb(fs.readFileSync(`public/promis3d/${f}.glb`)); expect(r.problems).toEqual([]); expect(r.triangles).toBeLessThanOrEqual(40_000); expect(r.normals).toBe(true); expect(r.vertexColours).toBe(true); expect(r.bounds!.min[1]).toBeCloseTo(0, 3); expect(animationReady(r).ready).toBe(false); }
  });
  it("rejects what is not a model", () => {
    expect(inspectGlb(new Uint8Array(Buffer.from("not a glb file at all, just text")))).toMatchObject({ valid: false }); expect(inspectGlb(new Uint8Array(4)).problems[0]).toContain("not a GLB");
    const cut = fs.readFileSync("public/games/spellshot/world/bunker.glb").subarray(0, 400); expect(inspectGlb(cut).valid).toBe(false);
  });
});

describe("promis 3d: from request to stored model, against a worker that answers like Runpod", () => {
  it("starts a job, stores the finished model once, and keeps it to its owner", async () => {
    const { vi } = await import("vitest");
    vi.stubEnv("RUNPOD_API_KEY", "k"); vi.stubEnv("PROMIS_3D_TRIPOSR_ENDPOINT", "ep-test"); vi.stubEnv("PROMIS_3D_GPU_USD_PER_S", "0.0002");
    const glb = fs.readFileSync("public/promis3d/robot.glb").toString("base64"); let polls = 0, runs = 0;
    vi.stubGlobal("fetch", async (url: string) => { const u = String(url); if (u.endsWith("/run")) { runs++; return new Response(JSON.stringify({ id: "rp-9", status: "IN_QUEUE" })); } polls++; return new Response(JSON.stringify(polls < 2 ? { status: "IN_PROGRESS" } : { status: "COMPLETED", executionTime: 3100, output: { glb_base64: glb, stats: { device: "cuda" } } })); });
    const S = await import("@/lib/promis3d-server"), owner = `u_test_${Date.now()}`;
    expect(S.engineStatus()).toMatchObject({ connected: true, provider: "triposr", textures: "vertex colours" });
    const png = fs.readFileSync("public/promis3d/robot.png").toString("base64");
    const started = await S.startJob(owner, { mime: "image/png", base64: png, mode: "standard", use: "character", name: "Robot" });
    expect(started.ok).toBe(true); if (!started.ok) return; const id = started.job.id; expect(started.job).toMatchObject({ state: "running", externalId: "rp-9" }); expect(runs).toBe(1);
    expect((await S.readJob(id, owner))!.job.state).toBe("running");
    const done = (await S.readJob(id, owner))!; expect(done.job).toMatchObject({ state: "done", seconds: 3.1, costUsd: 0.00062 }); expect(done.asset!.report.triangles).toBe(40000); expect(done.asset!.providerLicence).toBe("MIT");
    const before = polls; const again = (await S.readJob(id, owner))!; expect(again.job.assetId).toBe(done.job.assetId); expect(polls).toBe(before); // a finished job never asks the worker again
    expect((await S.readFile(id, owner))!.subarray(0, 4).toString()).toBe("glTF"); expect(await S.readFile(id, "someone-else")).toBeNull(); expect(await S.readJob(id, "someone-else")).toBeNull();
    expect((await S.listJobs(owner)).map((j) => j.id)).toEqual([id]);
    expect((await S.startJob(owner, { mime: "image/png", base64: Buffer.alloc(4_000_000).toString("base64"), mode: "draft", use: "game asset", name: "" }))).toMatchObject({ ok: false, status: 400 });
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
  });
  it("a worker that reports an error ends the job with that reason", async () => {
    const { vi } = await import("vitest"); vi.stubEnv("RUNPOD_API_KEY", "k"); vi.stubEnv("PROMIS_3D_TRIPOSR_ENDPOINT", "ep-test");
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(String(url).endsWith("/run") ? { id: "rp-10" } : { status: "COMPLETED", output: { error: "No subject could be found in the reference image." } })));
    const S = await import("@/lib/promis3d-server"), owner = `u_test_${Date.now()}b`, png = fs.readFileSync("public/promis3d/robot.png").toString("base64");
    const st = await S.startJob(owner, { mime: "image/png", base64: png, mode: "draft", use: "game asset", name: "x" }); if (!st.ok) throw new Error("did not start");
    expect((await S.readJob(st.job.id, owner))!.job).toMatchObject({ state: "failed", error: "No subject could be found in the reference image.", assetId: null });
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
  });
});

describe("promis 3d: choosing a model, and what things may weigh", () => {
  const both = { RUNPOD_API_KEY: "k", PROMIS_3D_TRIPOSR_ENDPOINT: "a", PROMIS_3D_SF3D_ENDPOINT: "b" };
  it("uses the textured model only once the operator has confirmed its licence", () => {
    expect(pickProvider(both).provider?.id).toBe("triposr"); // conditional licence, not confirmed
    expect(pickProvider({ ...both, PROMIS_3D_CONFIRMED: "sf3d" }).provider?.id).toBe("sf3d");
    expect(pickProvider({ ...both, PROMIS_3D_CONFIRMED: "sf3d" }, "triposr").provider?.id).toBe("triposr");
    expect(pickProvider(both, "sf3d")).toMatchObject({ provider: null }); expect(pickProvider(both, "sf3d").reason).toContain("1,000,000");
    expect(pickProvider({}).provider).toBeNull(); expect(pickProvider({}).reason).toContain("RUNPOD_API_KEY"); expect(pickProvider(both, "meshy").reason).toContain("no 3D model");
    expect(sf3dOnRunpod(both).capabilities().textures).toBe("pbr");
  });
  it("gives a lantern less than a building, and a draft less texture", async () => {
    expect(BUDGET["game asset"].triangles).toBeLessThan(BUDGET.environment.triangles); const bodies: Record<string, unknown>[] = [];
    const fake = (async (_: string, init?: RequestInit) => { bodies.push(JSON.parse(String(init!.body)).input); return new Response(JSON.stringify({ id: "x" })); }) as unknown as typeof fetch, p = sf3dOnRunpod(both, fake);
    await p.submit({ ...input(), use: "game asset" }); await p.submit({ ...input(), use: "environment", mode: "draft" });
    expect(bodies[0]).toMatchObject({ triangles: 6000, texture: 512 }); expect(bodies[1]).toMatchObject({ triangles: 20000, texture: 512, resolution: 128 });
  });
});

describe("promis 3d: a world's style, and drawing a reference from words", () => {
  it("writes every reference by the same rules, with only the subject from the person", () => {
    const a = referencePrompt("a crooked well.", "prop"), b = referencePrompt("an old  witch", "character");
    for (const p of [a, b]) { expect(p).toContain("deep violet"); expect(p).toContain("No cast shadow"); expect(p).toContain("no mist"); expect(p).not.toContain("\u2014"); }
    expect(a).toContain("A single game asset: a crooked well."); expect(b).toContain("A single game character: an old witch"); expect(b).toContain("whole body"); expect(a).not.toContain("whole body");
    expect(referencePrompt("x".repeat(900), "prop").length).toBeLessThan(1400); expect(Object.keys(KINDS)).toEqual(["building", "nature", "prop", "character", "creature"]);
    expect(worldPrompt()).toContain(STYLES["dark-magic"].palette);
  });
  it("says what is missing instead of drawing, and never invents an image", async () => {
    expect(await drawReference("a well", "prop", { env: {} })).toMatchObject({ ok: false, status: 503 });
    expect(await drawReference("a", "prop", { env: { OPENAI_API_KEY: "k" } })).toMatchObject({ ok: false, status: 400 });
    const down = (async () => new Response(JSON.stringify({ error: { message: "nope" } }), { status: 500 })) as unknown as typeof fetch;
    expect(await drawReference("a well", "prop", { env: { OPENAI_API_KEY: "k" }, fetcher: down })).toMatchObject({ ok: false, status: 502 });
    let sent: Record<string, unknown> = {}, auth = "";
    const up = (async (_: string, init?: RequestInit) => { sent = JSON.parse(String(init!.body)); auth = String((init!.headers as Record<string, string>).authorization); return new Response(JSON.stringify({ data: [{ b64_json: "aW1n" }], usage: { input_tokens: 100, output_tokens: 440 } })); }) as unknown as typeof fetch;
    const r = await drawReference("a well", "prop", { env: { OPENAI_API_KEY: "k" }, fetcher: up });
    expect(r).toMatchObject({ ok: true, base64: "aW1n", usage: { input: 100, output: 440 } }); expect(sent).toMatchObject({ background: "transparent", size: "1024x1024", n: 1 }); expect(String(sent.prompt)).toContain("a well"); expect(auth).toBe("Bearer k");
  });
});

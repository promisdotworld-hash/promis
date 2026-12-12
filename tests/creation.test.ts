import { tripoMock } from "./fixtures/tripo-mock";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import bunkerFix from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { understandByRules, plan, quoteOf, ownModelFor, placeFor, type Intent } from "@/lib/creation/director";
import { readScene, withScene, applySceneOps, cleanItem, SCENE_PATH } from "@/lib/creation/scene";
import { pick3d, providersFor, registryView } from "@/lib/creation/providers";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { worldFiles } from "@/lib/visual/world";
import type { Project } from "@/lib/store";

/* The Creation Director's own logic, without the providers: reading a request, planning it, pricing it, where things go, and the scene file. */
const anime = VisualAnalysis.parse(bunkerFix), lock = lockFrom(anime, { prompt: "x" }), bp = blueprintFrom(anime, lock, { prompt: "x", tier: "standard" });
const proj = (files: Record<string, string>): Project => ({ id: "prj_test01", ownerId: "acc_test1", name: "t", prompt: "t", createdAt: "", updatedAt: "", dna: null, messages: [], versions: [{ n: 1, at: "", summary: "", files, findings: [], mode: "model" }], current: 1, activity: [] });
const world = withScene(worldFiles(bp, "t", lock), { version: 1, items: [] });

describe("Creation Director: understanding and planning", () => {
  it("reads the common asks by plain rules when no model key is set", () => {
    expect(understandByRules("Create a beautiful anime forest with hills, a river and a village", [], null).mode).toBe("world");
    const add = understandByRules("Add a massive dojo beside the river", [], null); expect(add).toMatchObject({ mode: "place", kind: "building", massive: true, where: { kind: "beside", target: "river" } });
    const items = [cleanItem({ id: "dojo", name: "dojo", ref: "https://promis.world/games/kaizen/dojo.glb" })!];
    expect(understandByRules("Make the dojo a combat training area", items, null)).toMatchObject({ mode: "gameplay", target: "dojo", behavior: "training" });
    expect(understandByRules("make the dojo twice as big", items, null)).toMatchObject({ mode: "edit", target: "dojo", edits: { scale: 2 } });
    expect(understandByRules("Draw a picture of a fox shrine", [], null).mode).toBe("image");
    expect(understandByRules("Give the player the ability to fly", items, null).mode).toBe("build");
  });
  it("reuses Promis's own dojo instead of generating one, and prices a free plan at nothing", async () => {
    expect(ownModelFor("massive dojo")?.ref).toContain("/kaizen/dojo.glb");
    const i: Intent = { mode: "place", subject: "massive dojo", kind: "building", size: null, massive: true, where: { kind: "beside", target: "river" }, reason: "" };
    const steps = await plan(i, { project: proj(world) }); expect(steps.map((s) => s.cap)).toEqual(["asset.reuse", "scene.place", "qa.scene"]); expect(quoteOf(steps).credits).toBe(0);
  });
  it("plans picture then 3D for something new, priced at the provider cost with the platform margin", async () => {
    const i: Intent = { mode: "asset", subject: "anime sword with a jade hilt", kind: "weapon", size: null, massive: false, where: { kind: "none" }, reason: "" };
    const steps = await plan(i, { project: proj(world), env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" } }); expect(steps.map((s) => s.cap)).toEqual(["image.generate", "model3d.fromImage"]); expect(steps[1].needs).toEqual(["s1"]);
    const q = quoteOf(steps); expect(q.directUsd).toBeCloseTo(0.3, 3); expect(q.credits).toBe(Math.ceil(0.3 / 0.4 / 0.971)); /* one Tripo model, no picture first */
  });
  it("never sends a figure to the cheap maker and keeps Tripo for heroes", () => {
    expect(pick3d("character", false, { FAL_KEY: "k" })?.id).toBe("fal-hunyuan3d"); expect(pick3d("prop", false, { FAL_KEY: "k" })?.id).toBe("fal-trellis"); expect(pick3d("character", true, { FAL_KEY: "k", TRIPO_API_KEY: "t" })?.id).toBe("tripo");
    expect(providersFor("model3d.fromImage", {})).toEqual([]); expect(registryView({ FAL_KEY: "k" }).find((p) => p.id === "fal-trellis")?.connected).toBe(true);
  });
});

describe("Creation Director: where things go", () => {
  it("puts a building beside water on dry, free ground, facing the water", () => {
    const p = proj(world), at = placeFor(p, { kind: "beside", target: "lake" }, 16, null), W = bp.water!;
    if (W.kind === "lake" || W.kind === "pond") expect(Math.hypot(at.x - W.x, at.z - W.z)).toBeGreaterThan(W.r); for (const s of bp.structures) expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeGreaterThan(4);
  });
  it("puts a thing where the creator pointed", () => { const at = placeFor(proj(world), { kind: "selection" }, 2, { kind: "point", point: [12, 0, -7] }); expect(Math.hypot(at.x - 12, at.z + 7)).toBeLessThan(8); });
});

describe("World Composer scene file", () => {
  it("writes, reads and edits placements, and loads before the game", () => {
    const s = applySceneOps({ version: 1, items: [] }, [{ op: "add", item: cleanItem({ id: "dojo", name: "dojo", ref: "https://promis.world/games/kaizen/dojo.glb", x: 3, z: 4, height: 16 })! }]).scene;
    const files = withScene(world, s); expect(files[SCENE_PATH]).toContain("PROMIS_SCENE"); expect(files["index.html"].indexOf(SCENE_PATH)).toBeLessThan(files["index.html"].indexOf('type="module"'));
    expect(readScene(files).items[0]).toMatchObject({ id: "dojo", x: 3, z: 4, height: 16 });
    const r = applySceneOps(readScene(files), [{ op: "update", id: "dojo", patch: { scale: 2, behaviors: [{ kind: "training", count: 4 }] } }, { op: "remove", id: "nope" }]);
    expect(r.scene.items[0].scale).toBe(2); expect(r.scene.items[0].behaviors[0].kind).toBe("training"); expect(r.errors).toHaveLength(1);
  });
  it("refuses a model from anywhere but the game's own files or Promis's own games", () => {
    expect(cleanItem({ id: "x", ref: "https://evil.example/x.glb" })).toBeNull(); expect(cleanItem({ id: "x", ref: "https://promis.world/library/outfits/Male_Ranger.gltf" })).toBeNull(); expect(cleanItem({ id: "x", ref: "assets/3d/lantern.glb" })?.ref).toBe("assets/3d/lantern.glb");
  });
});

describe("Creation Director: a job end to end with stand-in providers", () => {
  it("draws, makes 3D, places it beside the dojo, and writes each change as a version", async () => {
    const prev = { dir: process.env.CORE_DATA_DIR, blob: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-creation-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    try {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), { listAssets } = await import("@/lib/creation/assets");
      const files = withScene(world, applySceneOps({ version: 1, items: [] }, [{ op: "add", item: cleanItem({ id: "dojo", name: "dojo", ref: "https://promis.world/games/kaizen/dojo.glb", x: 0, z: 0, height: 16 })! }]).scene);
      let project = { ...proj(files) }; await store.saveProject(project);
      const box = fs.readFileSync("public/games/spellshot/world/bunker.glb"); let n = 0;
      const fetcher = (async (url: string | URL, init?: RequestInit) => { const u = String(url), tm = tripoMock(u, init, box); if (tm) return tm; const j = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
        if (u.startsWith("https://queue.fal.run/") && init?.method === "POST") { const id = `r${++n}`; return j({ request_id: id, status_url: `https://queue.fal.run/x/requests/${id}/status`, response_url: `https://queue.fal.run/x/requests/${id}` }); }
        if (u.endsWith("/status")) return j({ status: "COMPLETED" }); if (u.endsWith("/requests/r1")) return j({ images: [{ url: "https://fal.media/p.png" }] }); if (u.endsWith("/requests/r2")) return j({ model_mesh: { url: "https://fal.media/m.glb" } });
        if (u === "https://fal.media/p.png") return new Response(new Uint8Array(Buffer.from("png-bytes"))); if (u === "https://fal.media/m.glb") return new Response(new Uint8Array(box)); return new Response("no", { status: 404 }); }) as typeof fetch;
      const intent: Intent = { mode: "place", subject: "stone guardian statue", kind: "prop", size: 2, massive: false, where: { kind: "beside", target: "dojo" }, reason: "" }, ctx = { project, env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" } };
      const steps = await D.plan(intent, ctx); expect(steps.map((s) => s.cap)).toEqual(["image.generate", "model3d.fromImage", "scene.place", "qa.scene"]);
      let j = await D.newJob("place a stone guardian statue beside the dojo", intent, steps, ctx); j.state = "running";
      for (let k = 0; k < 6 && j.state === "running"; k++) j = await D.advance(j, project, { env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" }, fetcher, budgetMs: 5000 });
      expect(j.state).toBe("waiting-client"); expect(j.steps.map((s) => s.state)).toEqual(["done", "asset-ready", "applied", "client"]); expect(j.spentUsd).toBeCloseTo(0.3, 3);
      project = (await store.getProject(project.id, "acc_test1"))!; expect(project.current).toBe(2); const items = readScene(project.versions.find((v) => v.n === 2)!.files).items; expect(items.map((i) => i.id)).toEqual(["dojo", "stone-guardian-statue"]);
      const lantern = items[1]; expect(lantern.ref).toBe("assets/3d/stone-guardian-statue.glb"); expect(Math.hypot(lantern.x, lantern.z)).toBeGreaterThan(8); expect(Math.hypot(lantern.x, lantern.z)).toBeLessThan(30);
      const assets = await listAssets(project.id); expect(assets.map((a) => [a.type, a.source])).toEqual([["prop", "image-to-3d"]]); /* no picture is drawn any more: Tripo makes it from its words */
      /* the running game reports a failed ground check: it is fixed once and tested again */
      j = await D.recordQa(j, project, "s4", { ok: false, items: [{ id: "stone-guardian-statue", ok: false, checks: [{ name: "grounded", ok: false, detail: "base 3 m above the ground" }] }] });
      expect(j.steps.length).toBe(6); expect(j.steps[4].cap).toBe("scene.edit"); expect(j.steps[5]).toMatchObject({ cap: "qa.scene", state: "queued" }); expect(j.qaBudget).toBe(0);
      /* the same ask again pays for nothing: the picture is found by what was asked */
      const again = await D.plan(intent, { project: (await store.getProject(project.id, "acc_test1"))!, env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" } }); expect(again[0].cap).toBe("asset.reuse");
    } finally { for (const [k, v] of Object.entries({ CORE_DATA_DIR: prev.dir, BLOB_READ_WRITE_TOKEN: prev.blob, DATABASE_URL: prev.db, POSTGRES_URL: prev.pg })) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  });
});

describe("Creation Director: placing beside a thing named by its id", () => {
  it("finds the placed thing by its id as well as its name", () => {
    const s = applySceneOps({ version: 1, items: [] }, [{ op: "add", item: cleanItem({ id: "massive-dojo", name: "massive dojo", ref: "https://promis.world/games/kaizen/dojo.glb", x: 40, z: 40, height: 16 })! }]).scene;
    const at = placeFor(proj(withScene(world, s)), { kind: "beside", target: "massive-dojo" }, 1.4, null); expect(Math.hypot(at.x - 40, at.z - 40)).toBeLessThan(30); expect(at.why).toContain("massive dojo");
  });
});

describe("Creation Director: a world from words, then its own models on a second approval", () => {
  it("plans the world, waits for approval of its models, makes them and lists them for the running world", async () => {
    const prev = { dir: process.env.CORE_DATA_DIR, blob: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-world-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    try {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director");
      let project: Project = { ...proj({}), versions: [], current: 0 }; await store.saveProject(project);
      const box = fs.readFileSync("public/games/spellshot/world/bunker.glb"); let n = 0;
      const fetcher = (async (url: string | URL, init?: RequestInit) => { const u = String(url), tm = tripoMock(u, init, box); if (tm) return tm; const jj = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
        if (u.startsWith("https://queue.fal.run/") && init?.method === "POST") { const id = `${u.includes("nano-banana") ? "p" : "m"}${++n}`; return jj({ request_id: id, status_url: `https://queue.fal.run/x/requests/${id}/status`, response_url: `https://queue.fal.run/x/requests/${id}` }); }
        if (u.endsWith("/status")) return jj({ status: "COMPLETED" }); if (/requests\/p\d+$/.test(u)) return jj({ images: [{ url: "https://fal.media/p.png" }] }); if (/requests\/m\d+$/.test(u)) return jj({ model_mesh: { url: "https://fal.media/m.glb" } });
        if (u === "https://fal.media/m.glb") return new Response(new Uint8Array(box)); return new Response("no", { status: 404 }); }) as typeof fetch;
      const intent: Intent = { mode: "world", subject: "an anime valley with a village", kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx = { project, env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" } };
      let j = await D.newJob("an anime valley", intent, await D.plan(intent, ctx), ctx); j.state = "running";
      j = await D.advance(j, project, { env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" }, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" });
      const wm = j.steps.find((s) => s.cap === "world.models");
      if (!wm) { expect(j.state).toBe("waiting-client"); return; } /* a world that needs no models of its own: nothing to approve */
      expect(j.state).toBe("awaiting-approval"); expect(j.quote.credits).toBeGreaterThan(0); expect(j.steps[0].state).toBe("applied");
      project = (await store.getProject(project.id, "acc_test1"))!; expect(project.current).toBe(1);
      /* with a payer: out of credits, it waits and says so; paid, it makes the models at once with no yes asked */
      j.state = "running"; j = await D.advance(j, project, { env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" }, fetcher, budgetMs: 8000, pay: async () => ({ ok: false }) }); expect(j.state).toBe("awaiting-approval"); expect(j.short).toBe(true); expect(D.jobView(j).short).toBe(true);
      let paid = 0; const pay = async (x: typeof j) => { paid++; x.approved = [...(x.approved ?? []), wm.id]; return { ok: true }; };
      j.state = "running"; for (let k = 0; k < 30 && j.state === "running"; k++) j = await D.advance(j, project, { env: { FAL_KEY: "k", TRIPO_API_KEY: "t", PROMIS_PAINT: "0" }, fetcher, budgetMs: 8000, pay }); expect(paid).toBe(1); expect(j.short).toBe(false);
      const done = j.steps.find((s) => s.cap === "world.models")!; expect(done.state).toBe("asset-ready"); expect((done.output!.refs as string[]).every((r) => /^assets\/3d\/[a-z0-9-]+\.glb$/.test(r))).toBe(true); expect(done.usd).toBeGreaterThan(0);
    } finally { for (const [k, v] of Object.entries({ CORE_DATA_DIR: prev.dir, BLOB_READ_WRITE_TOKEN: prev.blob, DATABASE_URL: prev.db, POSTGRES_URL: prev.pg })) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  }, 60000);
});

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import anime0 from "./fixtures/visual-anime.json";
import { tripoMock } from "./fixtures/tripo-mock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { worldFiles, blueprintOf, generationsOf } from "@/lib/visual/world";
import { produceQuote } from "@/lib/visual/produce";
import { capFor } from "@/lib/visual/budget";
import { FIRST_GEN_USD } from "@/lib/visual/library";
import { withScene } from "@/lib/creation/scene";
import { planChange } from "@/lib/creation/agent-plan";
import { liveOpsOf } from "@/lib/creation/live-translate";
import { applyOps, type Op } from "@/lib/creation/world-agent";
import type { Project } from "@/lib/store";
import type { Intent } from "@/lib/creation/director";

/* AUDIT 4: the product's flows walked end to end through the real functions, with stand-in providers and no model key. */
const anime = VisualAnalysis.parse(anime0);
const KEYS = ["CORE_DATA_DIR", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL", "ANTHROPIC_API_KEY", "PROMIS_ADMIN_EMAILS"] as const;
async function sandbox<T>(fn: () => Promise<T>): Promise<T> {
  const prev = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-audit4-"); for (const k of KEYS.slice(1)) delete process.env[k];
  try { return await fn(); } finally { for (const k of KEYS) { const v = prev[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}
const box = fs.readFileSync("public/games/spellshot/world/bunker.glb");
const fetcher = (async (url: string | URL, init?: RequestInit) => tripoMock(String(url), init, box) ?? new Response("no", { status: 404 })) as typeof fetch;
const ENV = { TRIPO_API_KEY: "t", PROMIS_PAINT: "0", PROMIS_KIT: "library" };
const blank = (id: string, owner = "acc_free1"): Project => ({ id, ownerId: owner, name: "World", prompt: "", createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] });
const worldIntent = (subject: string): Intent => ({ mode: "world", subject, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" });

async function newWorld(words: string, owner = "acc_free1", env: Record<string, string> = ENV) {
  const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director");
  let project = blank(`prj_${Math.random().toString(36).slice(2, 10)}`, owner); await store.saveProject(project);
  const intent = worldIntent(words), ctx = { project, env };
  let j = await D.newJob(words, intent, await D.plan(intent, ctx), ctx); j.state = "running";
  j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" });
  project = (await store.getProject(project.id, owner))!;
  return { j, project, bp: blueprintOf(project.versions.find((v) => v.n === project.current)!.files)!, D, store };
}

describe("flow 1: a new world from words, every format kind", () => {
  const kinds: [string, string][] = [["a green valley with a village by a river", "valley"], ["a sunny coast with a beach and a harbour", "coast"], ["a tropical archipelago of many small islands with palm trees", "archipelago"], ["floating sky islands above the clouds", "sky"], ["a deep red rock canyon", "canyon"], ["climb a tall mountain to a temple at the top", "climb"], ["wide open grass plains", "plains"]];
  it("plans, kits, saves and prices each one, and the free world stays in its budget", async () => {
    await sandbox(async () => {
      for (const [words, kind] of kinds) {
        const { j, bp, project } = await newWorld(words);
        { const sc = (bp.terrain.format as { script?: { name?: string } } | undefined)?.script; /* the land is a world script now: its recipe says what kind of place it is; the old kind only says how water and sky behave */ expect(sc ? ({ floating: "sky", mountain: "climb" } as Record<string, string>)[sc.name ?? ""] ?? sc.name : bp.terrain.format?.kind, words).toBe(kind); }
        expect(j.steps[0].state, words).toBe("applied");
        expect(bp.terrain.format?.kind, words).toBeTruthy();
        expect(bp.play, words).toBeTruthy(); expect(bp.place).toBe(1);
        const gens = generationsOf(bp);
        /* the hero is made for the world, picture first, and is a character */
        const hero = gens.find((g) => g.hero); if (bp.hero.asset.route === "generate") expect(hero?.kind3d, words).toBe("character");
        const wm = j.steps.find((s) => s.cap === "world.models");
        if (gens.length) { expect(wm, words).toBeTruthy(); { const { firstWorldPlan } = await import("@/lib/visual/produce"); const ap = await firstWorldPlan(gens, project.visual!.lock, project.ownerId, ENV); expect(wm!.estUsd).toBeCloseTo(produceQuote(gens, 1, ap).directUsd, 3); const ownUsd = (ap?.lines ?? []).filter((l) => /^w-(hero|play-weapon|kit-race-car|kit-kart-kart)$/.test(l.id)).reduce((t, l) => t + l.usd, 0); expect(wm!.estUsd).toBeLessThanOrEqual(1.2 + ownUsd + 1e-9); /* OWN-FIRST: the hero, the weapon or the player's car are made outside the target */ /* the price shown is the first world's plan, under its target */ } expect(j.state).toBe("awaiting-approval"); expect(j.quote.credits).toBeGreaterThan(0); }
        /* a free first world never asks to spend beyond its cap on what it made new (the hero, weapon, landmark, buildings, palms) */
        { const { firstWorldPlan } = await import("@/lib/visual/produce"); const ap2 = await firstWorldPlan(gens, project.visual!.lock, project.ownerId, ENV); expect(produceQuote(gens, 1, ap2).directUsd, words).toBeLessThanOrEqual(FIRST_GEN_USD + (ap2?.lines ?? []).filter((l) => /^w-(hero|play-weapon|kit-race-car|kit-kart-kart)$/.test(l.id)).reduce((t, l) => t + l.usd, 0) + 1e-9); /* the whole kit stands in the world now, so the price of everything is larger than the first ask: the ask is the plan (one budget), the rest is offered */ }
      }
    });
  }, 170000);
  it("an admin's first world is not capped, a free one is", async () => {
    await sandbox(async () => {
      const { store } = await import("@/lib/store");
      await store.saveAccount({ id: "acc_admin1", email: "boss@promis.test", ledger: [] } as never);
      const env = { ...ENV, PROMIS_ADMIN_EMAILS: "boss@promis.test" };
      expect(capFor({ email: "boss@promis.test" }, env)).toBe(Infinity); expect(capFor(null, env)).toBe(FIRST_GEN_USD);
      expect(capFor({ email: "x@y.z", ledger: [{ type: "purchase", amount: 10 }] }, env)).toBe(Infinity);
      expect(capFor({ email: "x@y.z", ledger: [{ type: "purchase", amount: 10 }, { type: "spend", amount: -10 }] }, env)).toBe(FIRST_GEN_USD);
      const words = "a pirate cove on a tropical island with palm trees and a pirate ship";
      const free = await newWorld(words), admin = await newWorld(words, "acc_admin1", env);
      const fq = produceQuote(generationsOf(free.bp)).directUsd, aq = produceQuote(generationsOf(admin.bp)).directUsd;
      expect(aq).toBeGreaterThanOrEqual(fq);
      /* a tropical world has palms either way, made once and shared */
      expect(free.bp.vegetation.some((v) => v.family === "palms")).toBe(true);
    });
  }, 120000);
});

describe("flow 1b: models step, readiness, make bigger", () => {
  it("makes the world's own models after the yes, then grows the world keeping all it had", async () => {
    await sandbox(async () => {
      let { j, project, D, store } = await newWorld("a green valley with a village by a river");
      const wm = j.steps.find((s) => s.cap === "world.models");
      if (wm) { j.approved = [...(j.approved ?? []), wm.id]; j.state = "running";
        for (let k = 0; k < 25 && j.state === "running"; k++) j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 8000 });
        const done = j.steps.find((s) => s.cap === "world.models")!; expect(["asset-ready", "running"]).toContain(done.state); if (done.state === "asset-ready") expect((done.output!.made as number)).toBeGreaterThan(0); }
      project = (await store.getProject(project.id, project.ownerId))!;
      const before = blueprintOf(project.versions.find((v) => v.n === project.current)!.files)!;
      const steps = [{ id: "s1", cap: "world.fromText" as const, label: "Making the world larger", state: "queued" as const, needs: [], input: { prompt: "make the world bigger" }, usd: 0, estUsd: 0, tries: 0, at: "" }];
      let g = await D.newJob("make the world bigger", worldIntent("make the world bigger"), steps, { project, env: ENV }); g.state = "running";
      g = await D.advance(g, project, { env: ENV, fetcher, budgetMs: 8000, analyze: async () => anime });
      expect(g.steps[0].state).toBe("applied"); expect(g.steps[0].output?.grown).toBe(true);
      project = (await store.getProject(project.id, project.ownerId))!;
      const after = blueprintOf(project.versions.find((v) => v.n === project.current)!.files)!;
      expect(after.size).toBeGreaterThan(before.size); expect(after.hero.asset).toEqual(before.hero.asset);
      for (const s of before.structures) expect(after.structures.some((x) => x.id === s.id)).toBe(true);
      expect(after.terrain.format?.kind).toBe(before.terrain.format?.kind);
    });
  }, 170000);
});

/* flow 2: chat in an engine world. The plan the creator was quoted is applied as it was. */
const BIG: Op[] = [
  { op: "land_add", kind: "island", near: "water" } as Op, { op: "structure_add", kind: "bridge" } as Op,
  { op: "hero_powers", mode: "add", powers: [{ name: "Fireball", kind: "fireball" }, { name: "Frost", kind: "ice" }] } as Op,
  { op: "env_set", time: "night", weather: "rain" } as Op, { op: "npc_add", name: "Old Captain", says: "Welcome aboard" } as Op,
  { op: "foe_add", kind: "melee", count: 3, name: "crab" } as Op, { op: "land_add", kind: "hill", near: "edge" } as Op, { op: "land_add", kind: "lake", near: "edge" } as Op,
];
describe("flow 2: chat in an engine world", () => {
  it("quotes first, applies the stored plan after the yes, and the running world gets live ops for land, bridge, powers and life", async () => {
    await sandbox(async () => {
      const { project, D, store, bp } = await newWorld("a tropical archipelago of many small islands with palm trees");
      const ops = BIG.flatMap((o) => { const q = (applyOps as unknown as { length: number }) && o; return [q]; });
      const pl = planChange(bp, [], ops, null, Infinity); expect(pl.summary.length).toBeGreaterThan(5); expect(pl.summary).not.toMatch(/\u2014/);
      const steps = [{ id: "s1", cap: "world.agent" as const, label: pl.summary, state: "queued" as const, needs: [], input: { message: "add an island with a bridge, give me fire and frost, night rain, a captain and crabs", ops, answer: "Done." }, usd: 0, estUsd: 0.01, tries: 0, at: "" }];
      let j = await D.newJob("chat", { ...worldIntent("chat"), mode: "agent" }, steps, { project, env: ENV });
      expect(j.state).toBe("awaiting-approval"); expect(j.quote.credits).toBeGreaterThan(0);
      /* a job awaiting its yes does nothing */
      j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 3000 }); expect(j.steps[0].state).toBe("queued");
      j.state = "running"; j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 4000 });
      const s1 = j.steps[0]; expect(s1.state).toBe("applied"); expect(s1.usd).toBe(0);
      const live = s1.output!.live as { op: string }[]; expect(Array.isArray(live)).toBe(true);
      const kinds = live.map((o) => o.op); expect(kinds).toContain("land"); expect(kinds.indexOf("land")).toBe(0);
      const fresh = (await store.getProject(project.id, project.ownerId))!, nb = blueprintOf(fresh.versions.find((v) => v.n === fresh.current)!.files)!;
      expect(nb.terrain.edits?.length ?? 0).toBeGreaterThanOrEqual(2); expect(nb.life?.hero?.powers?.length).toBe(2); expect(nb.life?.env?.time ?? nb.life?.env).toBeTruthy();
      expect(j.steps.filter((s) => s.cap === "agent.op").every((s) => s.state === "applied")).toBe(true);
      /* the same land change, read by the live translator, matches what was saved */
      const a = applyOps(bp, [], ops, null), lo = liveOpsOf(a, bp)!; expect(lo.filter((o) => o.op === "land").length).toBe(nb.terrain.edits!.length - (bp.terrain.edits?.length ?? 0));
    });
  }, 120000);
  it("remakes the hero as a new model under a new name, and a cancelled job never runs", async () => {
    await sandbox(async () => {
      const { project, D, bp } = await newWorld("a green valley with a village by a river");
      const pl = planChange(bp, [], [{ op: "remake", target: "hero" } as Op], null, Infinity);
      if (bp.hero.asset.route === "generate") { expect(pl.fresh.some((g) => g.hero && /-v\d+$/.test(g.id))).toBe(true); expect(pl.modelsUsd).toBeGreaterThan(0); }
      const steps = [{ id: "s1", cap: "world.agent" as const, label: "x", state: "queued" as const, needs: [], input: { message: "remake my hero", ops: [{ op: "remake", target: "hero" }], answer: "ok" }, usd: 0, estUsd: 0.01, tries: 0, at: "" }];
      let j = await D.newJob("remake", { ...worldIntent("x"), mode: "agent" }, steps, { project, env: ENV }); j.state = "cancelled";
      j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 2000 }); expect(j.steps[0].state).toBe("queued");
    });
  }, 120000);
  it("a failing model maker never breaks the world: the models step ends quietly, Promis's own stand in, and it never loops", async () => {
    await sandbox(async () => {
      let { j, project, D } = await newWorld("a green valley with a village by a river");
      const wm = j.steps.find((s) => s.cap === "world.models"); if (!wm) return;
      const down = (async () => new Response(JSON.stringify({ code: 2010, message: "insufficient credit" }), { status: 403, headers: { "content-type": "application/json" } })) as typeof fetch;
      j.approved = [wm.id]; j.state = "running";
      for (let k = 0; k < 12 && j.state === "running"; k++) j = await D.advance(j, project, { env: ENV, fetcher: down, budgetMs: 6000 });
      const st = j.steps.find((s) => s.cap === "world.models")!;
      /* the world never breaks for it (Zeo, 11 Dec): the step ends quietly, Promis's own models stand in, and the person is told in plain words,
         never which service or why (no provider name, no account state) */
      expect(["skipped", "running"]).toContain(st.state); if (st.state === "skipped") expect(st.error).toBeFalsy();
      { const t = JSON.stringify(j), m = t.match(/.{0,120}(insufficient credit|code: ?2010|tripo|fal\.ai).{0,120}/i); if (m) console.log("LEAK", m[0]); expect(m ? m[0] : null).toBe(null); }
    });
  }, 170000);
});

describe("flow 3: old worlds", () => {
  it("a world made before formats, life and live ops opens, is chatted to and grows", async () => {
    await sandbox(async () => {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director");
      const lock = lockFrom(anime, { prompt: "old" }), bp = blueprintFrom(anime, lock, { prompt: "old", tier: "standard" }) as ReturnType<typeof blueprintFrom> & { life?: unknown; play?: unknown };
      delete (bp.terrain as { format?: unknown }).format; delete (bp.terrain as { edits?: unknown }).edits; delete bp.life; delete bp.play;
      let project: Project = { ...blank("prj_old001"), visual: { lock } as never, versions: [{ n: 1, at: "", summary: "", files: withScene(worldFiles(bp, "Old", lock), { version: 1, items: [] }), findings: [], mode: "model" }], current: 1 };
      await store.saveProject(project);
      const read = blueprintOf(project.versions[0].files)!; expect(read).toBeTruthy();
      const ops: Op[] = [{ op: "land_add", kind: "island", near: "water" } as Op, { op: "npc_add", name: "Elder" } as Op, { op: "hero_powers", powers: [{ name: "Bolt", kind: "lightning" }] } as Op];
      const a = applyOps(read, [], ops, null); expect(a.bp).toBeTruthy(); liveOpsOf(a, read);
      const steps = [{ id: "s1", cap: "world.agent" as const, label: "x", state: "queued" as const, needs: [], input: { message: "add an island", ops, answer: "ok" }, usd: 0, estUsd: 0, tries: 0, at: "" }];
      let j = await D.newJob("x", { ...worldIntent("x"), mode: "agent" }, steps, { project, env: ENV }); j.state = "running";
      j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 4000 }); expect(j.steps[0].state, j.steps[0].error).toBe("applied");
      project = (await store.getProject(project.id, project.ownerId))!;
      const g0 = [{ id: "s1", cap: "world.fromText" as const, label: "bigger", state: "queued" as const, needs: [], input: { prompt: "bigger" }, usd: 0, estUsd: 0, tries: 0, at: "" }];
      let g = await D.newJob("bigger", worldIntent("bigger"), g0, { project, env: ENV }); g.state = "running";
      g = await D.advance(g, project, { env: ENV, fetcher, budgetMs: 6000, analyze: async () => anime }); expect(g.steps[0].state, g.steps[0].error).toBe("applied");
      /* the next place on a world with no play says so and does not throw */
      const n0 = [{ id: "s1", cap: "world.agent" as const, label: "x", state: "queued" as const, needs: [], input: { message: "next place", ops: [{ op: "next_place" }], answer: "ok" }, usd: 0, estUsd: 0, tries: 0, at: "" }];
      project = (await store.getProject(project.id, project.ownerId))!;
      let n = await D.newJob("next", { ...worldIntent("x"), mode: "agent" }, n0, { project, env: ENV }); n.state = "running";
      n = await D.advance(n, project, { env: ENV, fetcher, budgetMs: 4000 }); expect(n.steps[0].state, n.steps[0].error).toBe("applied");
    });
  }, 170000);
  it("a code game (no blueprint) asked to change gives a clear failure, not a crash", async () => {
    await sandbox(async () => {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director");
      const project: Project = { ...blank("prj_code01"), versions: [{ n: 1, at: "", summary: "", files: { "index.html": "<html></html>", "game.js": "console.log(1)" }, findings: [], mode: "model" }], current: 1 };
      await store.saveProject(project);
      const pa = await D.planAgent("add a castle", { project, env: ENV }, [], ENV); expect(pa.steps[0].cap).toBe("world.agent");
      let j = await D.newJob("x", { ...worldIntent("x"), mode: "agent" }, [{ ...pa.steps[0], estUsd: 0 }], { project, env: ENV }); j.state = "running";
      j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 5000 }); expect(j.state).toBe("failed"); expect(j.steps[0].error).toMatch(/blueprint/);
    });
  }, 60000);
  it("a run whose budget is spent before its first step still takes one step (closer 9: under load the lock and store can eat the budget)", async () => {
    await sandbox(async () => {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director");
      const project: Project = { ...blank("prj_code02"), versions: [{ n: 1, at: "", summary: "", files: { "index.html": "<html></html>", "game.js": "console.log(1)" }, findings: [], mode: "model" }], current: 1 };
      await store.saveProject(project);
      const pa = await D.planAgent("add a castle", { project, env: ENV }, [], ENV);
      let j = await D.newJob("x", { ...worldIntent("x"), mode: "agent" }, [{ ...pa.steps[0], estUsd: 0 }], { project, env: ENV }); j.state = "running";
      j = await D.advance(j, project, { env: ENV, fetcher, budgetMs: 0 }); expect(j.state).toBe("failed"); expect(j.steps[0].error).toMatch(/blueprint/);
    });
  }, 60000);
});

describe("the Lab listens only to the running world", () => {
  it("fromWorld takes a message from the live preview frame and refuses any other window", async () => {
    const { fromWorld } = await import("@/components/lab/live-versions");
    const live = {}, test = {}, stranger = {}, frame = (title: string, w: object) => ({ getAttribute: (k: string) => (k === "title" ? title : null), contentWindow: w });
    const doc = { querySelectorAll: () => [frame("Live preview of v3", live), frame("Play-test", test)] } as unknown as Document;
    expect(fromWorld({ source: live }, doc)).toBe(true);
    expect(fromWorld({ source: test }, doc)).toBe(false); expect(fromWorld({ source: stranger }, doc)).toBe(false); expect(fromWorld({ source: null }, doc)).toBe(false);
  });
  it("every window message listener in the Creator checks where the message came from first", () => {
    const src = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"), handlers = src.match(/\(e: MessageEvent\) => \{[^\n]{0,40}/g) ?? [];
    expect(handlers.length).toBeGreaterThanOrEqual(6); for (const h of handlers) expect(h).toContain("if (!fromWorld(e)) return;");
  });
});

describe("the world assistant's plain rules", () => {
  it("foes that attack the hero are foes, not the hero's attacks", async () => {
    const { opsByRules } = await import("@/lib/creation/world-agent");
    expect(opsByRules("add 5 wolves that attack me").ops).toEqual([expect.objectContaining({ op: "foe_add", name: "Wolves", count: 5 })]);
    expect(opsByRules("add 3 goblins that attack me on the island").ops[0]).toMatchObject({ op: "foe_add", name: "Goblins", count: 3, near: "island" });
    expect(opsByRules("lägg till vargar som attackerar mig").ops[0]).toMatchObject({ op: "foe_add", name: "Vargar" });
    expect(opsByRules("give my hero a fire attack").ops[0]).toMatchObject({ op: "hero_powers" });
    expect(opsByRules("give me spin attack and heavy attack").ops[0]).toMatchObject({ op: "hero_powers" });
  });
  it("open grass land is a plains world", async () => {
    const { formatKindOf } = await import("@/lib/visual/format");
    for (const w of ["wide open grass plains", "a prairie with bison", "the endless steppe", "an african savanna"]) expect(formatKindOf(w, "hills")).toBe("plains");
    expect(formatKindOf("a plain little village in a valley", "hills")).toBe("valley");
  });
});

describe("two tabs and a cancel", () => {
  it("a job being run is not run again by a second tab, and a cancel from another tab stands", async () => {
    await sandbox(async () => {
      const { project, D, store } = await newWorld("a green valley with a village by a river");
      const ops = [{ op: "env_set", time: "night" }];
      const mk = async () => { const steps = [{ id: "s1", cap: "world.agent" as const, label: "x", state: "queued" as const, needs: [], input: { message: "night", ops, answer: "ok" }, usd: 0, estUsd: 0, tries: 0, at: "" }]; const j = await D.newJob("night", { ...worldIntent("x"), mode: "agent" }, steps, { project, env: ENV }); j.state = "running"; return D.saveJob(j); };
      const j = await mk(), v0 = (await store.getProject(project.id, project.ownerId))!.versions.length;
      const [a, b] = await Promise.all([D.advance(structuredClone(j), project, { env: ENV, fetcher, budgetMs: 4000 }), D.advance(structuredClone(j), project, { env: ENV, fetcher, budgetMs: 4000 })]);
      const v1 = (await store.getProject(project.id, project.ownerId))!.versions.length; expect(v1 - v0).toBe(1);
      expect([a.steps[0].state, b.steps[0].state]).toContain("applied");
      /* cancelled while another copy runs on: the stored cancel is what comes back */
      const k = await mk(); const stale = structuredClone(k); k.state = "cancelled"; await D.saveJob(k);
      stale.steps.push({ id: "s9", cap: "qa.scene", label: "x", state: "queued", needs: ["s1"], input: {}, usd: 0, estUsd: 0, tries: 0, at: "" });
      const r = await D.advance(stale, project, { env: ENV, fetcher, budgetMs: 4000 }); const saved = (await D.readJobs(project.id)).find((x) => x.id === k.id)!;
      expect(saved.state).toBe("cancelled"); expect(r.state).toBe("cancelled");
    });
  }, 120000);
});

describe("failure paths", () => {
  it("the model down or rate limited: the assistant changes nothing on a guess (DETEMPLATE) and a person keeps their own lines", async () => {
    const { agentOps } = await import("@/lib/creation/world-agent"), { talk } = await import("@/lib/creation/talk");
    const lock = lockFrom(anime, { prompt: "x" }), bp = blueprintFrom(anime, lock, { prompt: "x", tier: "standard" });
    const down = (async () => { throw Object.assign(new Error("429 rate limited"), { status: 429 }); }) as never;
    const r = await agentOps("make it night with rain", bp, [], null, { sink: [], env: { ANTHROPIC_API_KEY: "k" }, call: down }); expect(r.ops).toEqual([]); expect(r.answer).toMatch(/try again/i);
    const life = applyOps(bp, [], [{ op: "npc_add", name: "Mira", lines: ["Fair winds."] } as Op], null).bp, id = life.life!.npcs![0].id;
    const t = await talk(life, id, "hi", { sink: [], allowed: true, env: { ANTHROPIC_API_KEY: "k" }, call: down }); expect(t).toMatchObject({ fallback: true }); expect(t!.text.length).toBeGreaterThan(0);
  });
  it("Tripo failing on a placed thing fails that step after a retry and skips what needs it, never looping", async () => {
    await sandbox(async () => {
      const { project, D } = await newWorld("a green valley with a village by a river");
      const bad = (async () => new Response("{\"code\":1000,\"message\":\"server error\"}", { status: 500 })) as typeof fetch;
      const intent: Intent = { mode: "place", subject: "a strange glowing obelisk", kind: "prop", size: 3, massive: false, where: { kind: "near-player" }, reason: "" };
      let j = await D.newJob("x", intent, await D.plan(intent, { project, env: ENV }), { project, env: ENV }); j.state = "running";
      for (let k = 0; k < 6 && j.state === "running"; k++) j = await D.advance(j, project, { env: ENV, fetcher: bad, budgetMs: 5000 });
      expect(j.state).toBe("failed"); const m = j.steps.find((s) => s.cap === "model3d.fromImage")!; expect(m.state).toBe("failed"); expect(m.tries).toBe(2);
      expect(j.steps.find((s) => s.cap === "scene.place")!.state).toBe("skipped"); expect(m.error).not.toMatch(/sk-|tsk_/);
    });
  }, 120000);
});

describe("the shared library", () => {
  it("what one pirate world made (its buildings, its palm) the next pirate world takes from the library for nothing", async () => {
    await sandbox(async () => {
      const { store } = await import("@/lib/store"), { readLibrary } = await import("@/lib/visual/produce");
      await store.saveAccount({ id: "acc_admin1", email: "boss@promis.test", ledger: [] } as never);
      const env = { ...ENV, PROMIS_ADMIN_EMAILS: "boss@promis.test", PROMIS_FIRST_WORLD_USD: "off" /* this world is made whole: the first world's target is lifted */ }, words = "a pirate cove on a tropical island with palm trees and a pirate ship";
      let { j, project, D } = await newWorld(words, "acc_admin1", env);
      const wm = j.steps.find((s) => s.cap === "world.models")!; j.approved = [wm.id]; j.state = "running";
      for (let k = 0; k < 25 && j.state === "running"; k++) j = await D.advance(j, project, { env, fetcher, budgetMs: 8000 });
      const lib = await readLibrary(); const tags = lib.flatMap((e) => e.tags);
      expect(tags.some((t) => /^th-pirate-/.test(t))).toBe(true); expect(tags).toContain("palms");
      expect(lib.every((e) => e.shared ? !/^w-hero/.test(e.id) : true)).toBe(true);
      const next = await newWorld(words, "acc_free02");
      const th = next.bp.structures.filter((s) => /^th-pirate-/.test(s.family));
      expect(th.length).toBeGreaterThan(0); for (const s of th) expect(s.asset.route).toBe("library");
      const palms = next.bp.vegetation.filter((v) => v.family === "palms"); expect(palms.length).toBeGreaterThan(0); for (const v of palms) expect(v.model?.route).toBe("library");
    });
  }, 170000);
});

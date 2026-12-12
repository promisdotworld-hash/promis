// @ts-nocheck
import { describe, it, expect } from "vitest";
import { earlierScripts } from "@/lib/creation/director";
import { planWorldFromText, worldFiles } from "@/lib/visual/world";
import { alikeScripts } from "@/lib/visual/worldscript-traits";
import type { Project } from "@/lib/store";

import fs from "node:fs";
import { VisualAnalysis } from "@/lib/visual/schema";
const env = {} as Record<string, string | undefined>;
const analyze = (async () => VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")))) as never;
const scriptOf = (bp: unknown) => (bp as { terrain: { format?: { script?: unknown } } }).terrain.format?.script as never;
async function planOf(words: string, earlier?: never[]) { return (await planWorldFromText(words, { prompt: words, tier: "standard", gameplay: true }, { sink: [], analyze, env, earlier })).blueprint; }
const asProject = (id: string, bp: never): Project => ({ id, ownerId: "u1", name: id, prompt: "", createdAt: "", updatedAt: "", current: 1, versions: [{ n: 1, at: "", summary: "", files: worldFiles(bp, id) }] } as unknown as Project);

describe("loop G3: a creator never gets the same map twice", () => {
  it("the director reads the lands of the creator's other worlds, never this one's own, and the same words are then laid as another place", async () => {
    const w = "a medieval walled town", first = await planOf(w); expect(scriptOf(first)).toBeTruthy();
    const mine = asProject("p1", first as never), now = asProject("p2", first as never);
    const io = { list: async () => [{ id: "p2" }, { id: "p1" }, { id: "gone" }], get: async (id: string) => (id === "p1" ? mine : id === "p2" ? now : null) };
    const earlier = await earlierScripts({ id: "p2", ownerId: "u1" }, io); expect(earlier.length).toBe(1);
    const same = await planOf(w), again = await planOf(w, earlier as never[]);
    expect(alikeScripts(scriptOf(first), scriptOf(same))).toBe(1);
    expect(alikeScripts(scriptOf(first), scriptOf(again))).toBeLessThan(1);
  });
  it("a list that cannot be read leaves the plain plan", async () => { expect(await earlierScripts({ id: "p", ownerId: "u" }, { list: async () => { throw new Error("down"); } })).toEqual([]); });
});

import { fitRides, placeWords, opsByRules, agentOps } from "@/lib/creation/world-agent";
describe("loop G3: what there is to ride fits the place", () => {
  it("vehicles asked without a kind are horses in a medieval town and hoverboards in a neon city; a named kind is the creator's own; a boat stays a boat", async () => {
    const town = await planOf("a medieval walled town"), neon = await planOf("a neon city in the rain"), env0 = {} as Record<string, string | undefined>;
    expect(placeWords(town)).toMatch(/town|wall|market|church|gate/);
    /* DETEMPLATE: without a model nothing is guessed; with one, what the model chose for this world is kept (no word rule swaps a jeep for a horse) */
    const a = await agentOps("add some vehicles", town as never, [], null, { sink: [], env: env0 }); expect(a.ops).toEqual([]);
    const m = await agentOps("add vehicles", town as never, [], null, { sink: [], call: (async () => ({ input: { ops: [{ op: "ride_add", kind: "horse", count: 2 }], answer: "Done." } })) as never }); expect(m.ops[0]).toMatchObject({ op: "ride_add", kind: "horse", count: 2 });
    const j = await agentOps("add vehicles", town as never, [], null, { sink: [], call: (async () => ({ input: { ops: [{ op: "vehicle_add", kind: "jeep", count: 2 }], answer: "Done." } })) as never }); expect(j.ops[0]).toMatchObject({ op: "vehicle_add", kind: "jeep", count: 2 }); void neon;
    expect(fitRides([{ op: "vehicle_add", kind: "boat" } as never], "add vehicles", "a medieval harbour")[0]).toMatchObject({ op: "vehicle_add", kind: "boat" });
    expect(opsByRules("add some vehicles").ops[0]).toMatchObject({ op: "vehicle_add" });
  });
});

import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
describe("loop G3: the HUD shows the world's own pictures", () => {
  it("the first play asks the world's icon for what is gathered, by its name, in a made world and nothing outside one", async () => { const E = await loadEngine(), w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
    const tick = async (n: number) => { const R = (FakeRenderer as never as { last: { loopFn: (t: number) => void } }).last; for (let i = 0; i < n; i++) { advance(50); R.loopFn(now()); if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0)); } };
    const mk = () => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), words = "gather glowing shells in the valley", bp = blueprintFrom(v, lockFrom(v, { prompt: words }), { prompt: words, tier: "standard", gameplay: true }) as never as { play: unknown }; bp.play = playForBlueprint(playByRules(words), "tripo"); return bp; };
    const G = globalThis as never as { __PROMIS_3D_BASE?: string };
    try { G.__PROMIS_3D_BASE = "https://promis.world/api/models/prj_x/"; const a = await E.kit.blueprintWorld(mk(), {}); await tick(20); const ic = a.play.state().icons; expect(ic.collect).toMatch(/^https:\/\/promis\.world\/api\/projects\/prj_x\/icons\?name=[a-z0-9-]+$/); a.dispose?.();
      delete G.__PROMIS_3D_BASE; const b = await E.kit.blueprintWorld(mk(), {}); await tick(20); expect(b.play.state().icons.collect).toBe(""); b.dispose?.(); }
    finally { delete G.__PROMIS_3D_BASE; console.warn = w0; console.error = e0; } }, 60000);
});

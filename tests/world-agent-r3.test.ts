/* The world assistant, round 3: places that hurt or heal, money and shops, things to ride and fly, buildings to walk into, people who really
   talk, the assistant's lines streaming one by one, and a capped account's things standing in instead of vanishing. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { landAt } from "@/lib/visual/format";
import { generationsOf } from "@/lib/visual/world";
import { agentOps, applyOps, opsByRules, AGENT_TOOL } from "@/lib/creation/world-agent";
import { talk, talkContext, allowance, TALK_DAILY_FREE, TALK_BURST } from "@/lib/creation/talk";
import { standInFor } from "@/lib/visual/library";
import type { ModelCall } from "@/lib/anthropic";

const world = (p = "a pirate harbour town on a tropical coast") => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };
const model = (input: unknown) => (async () => ({ input, usage: { inputTokens: 1, outputTokens: 1 } })) as never;
const ask = async (input: unknown, msg = "x") => { const bp = world(), sink: ModelCall[] = []; const r = await agentOps(msg, bp, [], null, { sink, env: { ANTHROPIC_API_KEY: "k" }, call: model(input) }); return { bp, r, a: applyOps(bp, [], r.ops) }; };
const rules = (msg: string) => { const bp = world(), r = opsByRules(msg); return { r, a: applyOps(bp, [], r.ops) }; };

describe("hazards", () => {
  it("the model can make the sea lava: a water hazard that burns, live (no rebuild)", async () => { const { a } = await ask({ answer: "Havet är lava nu.", ops: [{ op: "hazard_add", kind: "lava", water: true, dps: 9 }, { op: "env_set", time: "dusk" }] });
    expect(a.bp.life!.hazards![0]).toMatchObject({ kind: "lava", water: true, dps: 3 }); expect(a.lifeOnly).toBe(true); expect(a.bp.water!.color).toBe(world().water!.color); });
  it("by rules too: 'make the sea lava', a poison swamp, a healing spring", () => { expect(rules("make the sea lava").a.bp.life!.hazards![0]).toMatchObject({ kind: "lava", water: true }); expect(rules("add a poison swamp here").a.bp.life!.hazards![0].kind).toBe("poison");
    const h = rules("add a healing spring in the village").a.bp.life!.hazards![0]; expect(h.kind).toBe("heal"); expect(h.r).toBe(4); });
  it("a lava pool by the player sits at a place with a radius", async () => { const { a } = await ask({ answer: "ok", ops: [{ op: "hazard_add", kind: "lava", near: "player", radius: 999 }] }); const h = a.bp.life!.hazards![0]; expect(h.r).toBe(120); expect(typeof h.x).toBe("number"); });
});
describe("money and shops", () => {
  it("a shop kept by a person (made if missing), items, the coin, and coins to find", async () => { const { a } = await ask({ answer: "ok", ops: [{ op: "shop_add", keeper: "Old Peg", coin: "doubloons", items: [{ name: "Rum", price: 5, gives: "heart" }, { name: "Spyglass", price: 50, gives: "item" }] }] });
    const L = a.bp.life!, shop = L.economy!.shops![0], keeper = L.npcs!.find((n) => n.id === shop.keeper)!; expect(keeper.name).toBe("Old Peg"); expect(keeper.role).toBe("shopkeeper"); expect(shop.items).toHaveLength(2); expect(L.economy!.coin).toBe("doubloons"); expect(L.pickups!.some((p) => p.name === "doubloons")).toBe(true); expect(a.lifeOnly).toBe(true); });
  it("an existing person can keep the shop; by rules a pirate shop takes doubloons", async () => { const { a } = await ask({ answer: "ok", ops: [{ op: "npc_add", name: "Mira", near: "village" }, { op: "shop_add", keeper: "Mira" }] }); expect(a.bp.life!.npcs).toHaveLength(1); expect(a.bp.life!.economy!.shops![0].items.length).toBeGreaterThan(0);
    expect(rules("add a pirate shop where I can buy things with doubloons").a.bp.life!.economy!.coin).toBe("doubloons"); });
});
describe("rides", () => {
  it("I want to fly gives a glider (a dragon when asked) plus glide and double jump", () => { const g = rules("I want to fly").a.bp.life!; expect(g.rides![0].kind).toBe("glider"); expect(g.hero).toMatchObject({ glide: true, doubleJump: true });
    expect(rules("let me ride a dragon").a.bp.life!.rides![0].kind).toBe("dragon"); expect(rules("add a dragon boss on the hill").a.bp.life!.rides ?? []).toHaveLength(0); });
  it("horses and hoverboards; a made ride is made in 3D", async () => { expect(rules("give me a horse").a.bp.life!.rides![0].kind).toBe("horse"); const { a } = await ask({ answer: "ok", ops: [{ op: "ride_add", kind: "plane", make: "a red biplane", near: "player" }] });
    expect(a.bp.life!.rides![0].asset).toMatchObject({ route: "generate" }); expect(generationsOf(a.bp).some((g) => /biplane/.test(g.prompt))).toBe(true); expect(a.lifeOnly).toBe(false); });
});
describe("interiors", () => {
  it("'let me go inside the tavern' opens a building with people inside", () => { const { a } = rules("let me go inside the tavern"); const L = a.bp.life!, inside = L.interiors![0]; expect(inside.kind).toBe("tavern"); expect(a.bp.structures.some((s) => s.id === inside.building)).toBe(true); expect(inside.npcs!.length).toBeGreaterThan(0); expect(L.npcs!.some((n) => n.id === inside.npcs![0])).toBe(true); });
  it("the model names the building and the people", async () => { const bp = world(), b = bp.structures.find((s) => s.kind !== "bridge")!; const { a } = await ask({ answer: "ok", ops: [{ op: "interior_add", target: b.id, kind: "shop", npcs: [{ name: "Tess", role: "tailor", lines: ["New coat?"] }] }] });
    expect(a.bp.life!.interiors![0]).toMatchObject({ building: b.id, kind: "shop" }); expect(a.bp.life!.npcs![0].name).toBe("Tess"); });
  it("the tool offers every new op", () => { const ops = (AGENT_TOOL.input_schema.properties.ops.items.properties.op as { enum: string[] }).enum; for (const o of ["hazard_add", "shop_add", "economy_set", "ride_add", "interior_add"]) expect(ops).toContain(o); });
});
describe("people who really talk", () => {
  const withNpc = () => { const bp = world(); bp.life = { npcs: [{ id: "npc-1", name: "Captain Vela", role: "pirate captain", x: 0, z: 0, lines: ["Find my map.", "The sea remembers."] }], quests: [{ id: "q1", title: "The lost map", giver: "Captain Vela", steps: [{ kind: "collect", target: "map pieces", count: 3 }], reward: "a ship" }], economy: { coin: "doubloons", shops: [{ id: "s1", keeper: "npc-1", items: [{ name: "Rum", price: 5, gives: "heart" }] }] } }; return bp; };
  it("knows who they are, the world, their quest and their shop", () => { const c = talkContext(withNpc(), "npc-1")!; expect(c.system).toMatch(/Captain Vela, pirate captain/); expect(c.system).toMatch(/The lost map/); expect(c.system).toMatch(/Rum for 5 doubloons/); expect(c.system).not.toMatch(/[–—]/); });
  it("answers in character, small model, short, no long dashes", async () => { let seen: { model?: string; maxTokens?: number } = {}; const call = (async (o: { model?: string; maxTokens?: number }) => { seen = o; return { input: { text: "Arr — the map is near the rocks." }, usage: { inputTokens: 1, outputTokens: 1 } }; }) as never;
    const r = await talk(withNpc(), "npc-1", "where is the map?", { sink: [], allowed: true, env: { ANTHROPIC_API_KEY: "k" }, call }); expect(r!.text).toBe("Arr, the map is near the rocks."); expect(r!.fallback).toBe(false); expect(seen.model).toMatch(/haiku/); expect(seen.maxTokens).toBeLessThanOrEqual(220); });
  it("over the cap, without a key or when the model fails: their own line", async () => { const bp = withNpc(); expect((await talk(bp, "npc-1", "hi", { sink: [], allowed: false, turn: 1 }))!).toMatchObject({ text: "The sea remembers.", fallback: true });
    expect((await talk(bp, "npc-1", "hi", { sink: [], allowed: true, env: {} }))!.fallback).toBe(true); expect((await talk(bp, "npc-1", "hi", { sink: [], allowed: true, env: { ANTHROPIC_API_KEY: "k" }, call: (async () => { throw new Error("down"); }) as never }))!.fallback).toBe(true); expect(await talk(bp, "nobody", "hi", { sink: [], allowed: true })).toBeNull(); });
  it("a free world has a daily allowance, everyone a burst limit", () => { let log: number[] = []; const t0 = 1e12; for (let i = 0; i < TALK_DAILY_FREE; i++) { const a = allowance(log, t0 + i * 61000, true); expect(a.ok).toBe(true); log = a.log; } expect(allowance(log, t0 + TALK_DAILY_FREE * 61000, true).ok).toBe(false); expect(allowance(log, t0 + TALK_DAILY_FREE * 61000, false).ok).toBe(true);
    let b: number[] = []; for (let i = 0; i < TALK_BURST; i++) b = allowance(b, t0 + i, false).log; expect(allowance(b, t0 + TALK_BURST, false).ok).toBe(false); });
  it("the Lab relays the sealed frame's talk to the server and back", () => { const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/d\.type !== "promis-talk"/); expect(c).toMatch(/\/talk`/); expect(c).toMatch(/type: "promis-talk-reply"/); expect(fs.existsSync("src/app/api/creation/[id]/talk/route.ts")).toBe(true); });
});
describe("streaming and stand-ins", () => {
  it("each op is a line saved as queued, then ticked over one by one; the Lab reads them while the step runs", () => { const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toMatch(/state: "queued" \}; j\.steps\.push\(st\); return st; \}\); if \(lines\.length\) await saveJob\(j\)/); expect(d).toMatch(/for \(const ln of lines\) \{ ln\.state = "applied"; ln\.output = \{ note: true \}; \} await saveJob\(j\)/);
    expect(fs.readFileSync("src/components/lab/Creator.tsx", "utf8")).toMatch(/const tick = setInterval\(\(\) => void refresh\(\), 1200\)/); });
  it("one op at a time gives the same world as all at once", async () => { const ops = [{ op: "vehicle_add", kind: "car", count: 2, near: "player" }, { op: "env_set", time: "night" }, { op: "shop_add", keeper: "Peg" }] as never[]; const bp = world(), all = applyOps(bp, [], ops); let a = applyOps(bp, [], []); for (const o of ops) a = applyOps(a.bp, [], [o]); expect(JSON.stringify(a.bp.life)).toBe(JSON.stringify(all.bp.life)); });
  it("a thing a capped account cannot make stands in from the library, never vanishes", () => { expect(standInFor("a wooden barrel stack", "prop")).toMatchObject({ route: "library" }); expect((standInFor("a giant golden statue of the captain", "building") as { ref?: string }).ref).toMatch(/kaizen\/house/); expect((standInFor("zzzz qqqq", "prop") as { ref?: string }).ref).toMatch(/crate|barrels/);
    expect(fs.readFileSync("src/lib/creation/agent-plan.ts", "utf8")).toMatch(/p\.asset = standInFor\(p\.note \?\? p\.family/); });
  it("nothing in the new code carries a long dash", () => { for (const f of ["src/lib/creation/world-agent.ts", "src/lib/creation/talk.ts", "src/app/api/creation/[id]/talk/route.ts"]) expect(fs.readFileSync(f, "utf8")).not.toMatch(/[—–]/); });
});

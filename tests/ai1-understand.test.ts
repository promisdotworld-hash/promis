/* Front AI, phase 2: the understand step. The model reads the request (it may search), writes a brief, and the rules only check it.
   Model and search answers are stubbed here; the shapes come from real calls made on 30 Nov 2026 (docs/loop/AI1.md). */
import { describe, it, expect, vi, afterEach } from "vitest";
import { understand, briefByRules, checkBrief, cleanBrief, briefLine, needsLookup, vetoAdds, questionOf, scrubDeep, neverOf, type Brief } from "@/lib/creation/understand";
import { callToolSearch, type ModelCall } from "@/lib/anthropic";
import { callUsd } from "@/lib/usage";
import { worldBrief } from "@/lib/creation/vision";
import { ownWords } from "@/lib/creation/modes";
import { sentenceOf, pickStyle } from "@/lib/visual/style";
import { rulingWords } from "@/lib/visual/worldscript-plan";

type Call = typeof callToolSearch;
const stub = (input: Record<string, unknown>, extra: { searches?: number; sources?: string[] } = {}, seen?: { search?: unknown }[]): Call => (async (opts: { search?: unknown }) => { seen?.push({ search: opts.search }); return { input, usage: { inputTokens: 100, outputTokens: 50 }, searches: extra.searches ?? 0, sources: extra.sources ?? [] }; }) as unknown as Call;
const KEY = { ANTHROPIC_API_KEY: "test" };

describe("front AI: the understand step", () => {
  it("a kart race that feels like Mario Kart: kit kart, driven in a kart, candy look, and the reference's names on the never-list", async () => {
    const seen: { search?: unknown }[] = [];
    const r = await understand("a kart race through a candy kingdom that feels like Mario Kart", { env: KEY, sink: [], call: stub({ intent: "build", kit: "kart", camera: "chase", move: "drive", hero: "vehicle", vehicle: "kart", style: "candy", placeKind: "candy kingdom race circuit", framing: "open", visible: ["gumdrop hills"], goal: "Win the race against rivals at Rainbow Road", confidence: 0.9, references: [{ work: "Mario Kart", feel: ["drift boosts"], never: ["Mario", "Luigi"] }] }, {}, seen) });
    expect(r.brief).toMatchObject({ by: "model", kit: "kart", style: "candy", mode: { move: "drive", hero: "vehicle", vehicle: { kind: "kart" } } });
    const never = neverOf(r.brief); expect(never).toEqual(expect.arrayContaining(["Mario", "Mario Kart", "Rainbow Road", "Bowser"]));
    expect(r.brief.game.goal).not.toMatch(/rainbow road/i);
    expect(briefLine(r.brief)).toMatch(/never use these names: .*Mario/);
    expect(seen[0].search).toMatchObject({ maxUses: 3 }); // "feels like" points at something to look up
  });
  it("a real answer with search came back broken (a nested object as a string, siblings at the top): it is repaired", () => {
    const raw = { intent: "build", kit: "survivors", place: "\n<parameter name=\"kind\">fungus-infested mining planet", framing: "open", era: "far-future", visible: ["giant mushrooms"], game: "\n<parameter name=\"goal\">Clear fungal enemies and escape", stages: ["Drop in"], mode: "\n<parameter name=\"camera\">first", hero: "hands", move: "walk", style: "toon", confidence: 0.85, references: [{ work: "Mycopunk (2025)", feel: ["fast run and gun"], never: ["New Atlas"] }] };
    const b = cleanBrief(raw, "make a game that feels like the indie game Mycopunk from 2025");
    expect(b.place).toMatchObject({ kind: "fungus-infested mining planet", era: "far-future", framing: "open" });
    expect(b.game.goal).toMatch(/clear fungal enemies/i); expect(b.mode).toMatchObject({ camera: "first", hero: "hands" });
    expect(neverOf(b)).toEqual(expect.arrayContaining(["Mycopunk", "New Atlas"]));
  });
  it("the flat tool fields become the brief", () => {
    const b = cleanBrief({ intent: "build", kit: "western", placeKind: "dusty frontier town", framing: "open", goal: "Ride to the ranch", confidence: 0.8, style: "none", questionText: "", camera: "third" }, "a frontier town in the wild west with my horse");
    expect(b).toMatchObject({ kit: "western", style: null, place: { kind: "dusty frontier town" }, game: { goal: "Ride to the ranch" } });
  });
  it("search is offered only when the request points at something to look up", async () => {
    expect(needsLookup("a kart race that feels like Mario Kart")).toBe(true);
    expect(needsLookup("ett animespel inspirerat av Frieren")).toBe(true);
    expect(needsLookup("a cozy game in the style of Witch Hat Atelier")).toBe(true);
    expect(needsLookup("a desert canyon with a river")).toBe(false);
    expect(needsLookup("A village on the back of a giant whale")).toBe(false);
    const seen: { search?: unknown }[] = [];
    await understand("a desert canyon with a river", { env: KEY, sink: [], call: stub({ intent: "build", kit: "open-world", placeKind: "canyon", framing: "open", goal: "", confidence: 0.9 }, {}, seen) });
    expect(seen[0].search).not.toBeNull(); /* LIVE-FIX 12: a first request may hold slang or a style to look up: the model is offered search and decides */
    seen.length = 0; await understand("make the canyon wider", { env: KEY, sink: [], chat: { summary: "a canyon" }, call: stub({ intent: "build", kit: "open-world", placeKind: "canyon", framing: "open", goal: "", confidence: 0.9 }, {}, seen) });
    expect(seen[0].search).toBeNull(); /* a plain change in the chat stays fast */
    seen.length = 0; await understand("a game like Mario Kart", { env: { ...KEY, PROMIS_WEB_SEARCH: "off" }, sink: [], call: stub({ intent: "build", kit: "kart", placeKind: "track", framing: "open", goal: "", confidence: 0.9 }, {}, seen) });
    expect(seen[0].search).toBeNull();
  });
  it("a failed or slow model gives the rules' brief with a note; PROMIS_UNDERSTAND=off never asks the model", async () => {
    const boom = (async () => { throw new Error("provider down"); }) as unknown as Call;
    const a = await understand("a kart race in a candy kingdom", { env: KEY, sink: [], call: boom });
    expect(a.brief.by).toBe("rules"); expect(a.note).toMatch(/provider down/); expect(a.brief.kit).toBe("kart");
    const never = (() => new Promise(() => {})) as unknown as Call, t0 = Date.now();
    const b = await understand("a desert canyon with a river", { env: KEY, sink: [], call: never, timeoutMs: 1000 });
    expect(b.brief.by).toBe("rules"); expect(b.note).toMatch(/no answer in 1 s/); expect(Date.now() - t0).toBeLessThan(3000);
    const spy = vi.fn(); const c = await understand("a game like Zelda", { env: { ...KEY, PROMIS_UNDERSTAND: "off" }, sink: [], call: spy as unknown as Call });
    expect(spy).not.toHaveBeenCalled(); expect(c.brief.by).toBe("rules"); expect(c.brief.kit).toBe("adventure");
  });
});

describe("front AI: the rules check the model's brief", () => {
  const model = (o: Partial<Brief>): Brief => ({ by: "model", language: "en", intent: "build", kit: "open-world", mode: {}, style: null, styleNotes: [], place: { kind: "", framing: "open", visible: [] }, game: { goal: "", stages: [] }, references: [], confidence: 0.8, sources: [], searches: 0, checked: [], ...o });
  it("\"no island\" means open land, and an island nobody asked for is open land", () => {
    const s = "a sci-fi mining colony on a red alien planet: chrome domes, glowing pipes and hover bikes, endless red dunes to the horizon under a pale orange sky, no island";
    expect(checkBrief(model({ place: { kind: "colony", framing: "island", visible: [] } }), s).place.framing).toBe("open");
    expect(checkBrief(model({ place: { kind: "village", framing: "floating", visible: [] } }), "a village by a lake").place.framing).toBe("open");
    expect(checkBrief(model({ place: { kind: "isle", framing: "island", visible: [] } }), "a pirate island").place.framing).toBe("island");
    expect(checkBrief(model({ place: { kind: "ruins", framing: "floating", visible: [] } }), "ett tempel på en flytande ö").place.framing).toBe("floating");
  });
  it("a place noun never moves the hero off foot: a mining colony stays third person", () => {
    const b = checkBrief(model({ mode: { camera: "top", move: "click" } }), "a sci-fi mining colony on a red alien planet");
    expect(b.mode).toEqual({}); expect(b.checked.join(" ")).toMatch(/third person on foot/);
  });
  it("the words win: a named look, an asked way of playing, a kart race", () => {
    expect(checkBrief(model({ style: "realistic" }), "a pixel art dungeon").style).toBe("pixel");
    expect(checkBrief(model({ mode: {} }), "a first-person mystery in a haunted lighthouse").mode.camera).toBe("first");
    const k = checkBrief(model({ kit: "open-world" }), "a kart race through a candy kingdom");
    expect(k.kit).toBe("kart"); expect(k.mode).toMatchObject({ move: "drive", vehicle: { kind: "kart" } });
  });
  it("a subject only when the land is shaped as one; a question only when unsure", () => {
    expect(checkBrief(model({ subject: "candy kingdom kart race" }), "a kart race through a candy kingdom").subject).toBeUndefined();
    expect(checkBrief(model({ subject: "a giant whale" }), "a village on the back of a giant whale").subject).toBe("a giant whale");
    expect(checkBrief(model({ confidence: 0.9, question: { text: "Which?", choices: [] } }), "a castle").question).toBeUndefined();
    expect(checkBrief(model({ confidence: 0.3, question: { text: "Racing or exploring?", choices: ["Racing", "Exploring"] } }), "something with cars").question?.text).toBe("Racing or exploring?");
  });
});

describe("front AI: the owner's live sentences and references (rules fallback, the floor the model must not fall below)", () => {
  const LIVE: [string, Partial<Brief>][] = [
    ["a kart race through a candy kingdom", { kit: "kart", mode: { move: "drive", hero: "vehicle", vehicle: { kind: "kart" } } as Brief["mode"], style: "candy" }],
    ["a desert canyon with a river", { kit: "open-world", mode: {} }],
    ["a village on the back of a giant whale", { kit: "open-world", mode: {} }],
    ["a sci-fi mining colony on a red alien planet: chrome domes, glowing pipes and hover bikes, endless red dunes to the horizon under a pale orange sky, no island", { kit: "open-world", mode: {} }],
    ["a village inside a giant hollow tree", { kit: "open-world", mode: {} }],
  ];
  for (const [s, want] of LIVE) it(`"${s.slice(0, 50)}"`, () => {
    const b = briefByRules(s); expect(b).toMatchObject(want); expect(b.place.framing).not.toBe("island");
  });
  it("the hollow tree is an inside, the colony with \"no island\" is open land", () => {
    expect(briefByRules("a village inside a giant hollow tree").place.framing).toBe("interior");
    expect(briefByRules(LIVE[3][0]).place.framing).toBe("open");
  });
  const REFS: [string, string, RegExp][] = [
    ["a game like Mario Kart in a jungle", "kart", /Mario/], ["an adventure like Zelda where I climb and glide", "adventure", /Hyrule|Zelda/],
    ["an anime fight like Dragon Ball", "anime-arena", /Goku|Dragon Ball/], ["ett ninjaspel som Naruto", "anime-arena", /Naruto/],
    ["a western like Red Dead Redemption 2", "western", /Red Dead|Arthur Morgan/], ["a battle royale like Fortnite on a toy island", "battle-royale", /Fortnite/],
    ["a moba like League of Legends", "moba", /League of Legends/], ["a dungeon raid like World of Warcraft", "dungeon-rpg", /Azeroth|World of Warcraft/],
  ];
  for (const [s, kit, name] of REFS) it(`reference: ${s}`, () => {
    const b = briefByRules(s); expect(b.kit).toBe(kit);
    const nv = neverOf(b); expect(nv.some((n) => name.test(n))).toBe(true);
    expect(JSON.stringify({ g: b.game, p: b.place, f: b.references.flatMap((r) => r.feel) })).not.toMatch(name);
  });
  it("a vision a model wrote from a reference loses the reference's names", () => {
    const v = scrubDeep({ title: "Mario Kart Candy Cup", places: [{ name: "Rainbow Road", what: "a road" }], hero: { name: "Luigi", who: "racer" } }, neverOf(briefByRules("like Mario Kart")));
    expect(JSON.stringify(v)).not.toMatch(/Mario|Rainbow Road|Luigi/);
  });
});

describe("front AI: chat requests", () => {
  const CHAT = ["make it feel more like mario kart", "mer som mario kart", "kan vi få det att kännas som mario cart med bilarna", "like a kart racing game", "more like zelda", "gör det mer som zelda", "less like GTA", "mindre GTA", "inte som gta", "make it feel like a Pixar film", "som en pixar-film", "make it cel-shaded", "gör det i pixelstil", "darker and gothic", "mörkare och gotiskt", "more realistic", "mer realistiskt", "cuter", "gör det gulligare", "make it like Dragon Ball", "som dragon ball", "more like Naruto", "feel more like Red Dead", "mer som red dead", "like Fortnite", "som fortnite", "more like League of Legends", "som league of legends", "like World of Warcraft", "som wow", "faster", "snabbare", "more chaotic", "mer kaotiskt", "like Minecraft", "mer som minecraft", "anime style please", "i animestil", "low poly", "watercolor look"];
  it(`${CHAT.length} feel and style requests: never a thing nobody named, even when a model adds one`, () => {
    expect(CHAT.length).toBeGreaterThanOrEqual(40);
    const bad: string[] = [];
    for (const m of CHAT) {
      const b = briefByRules(m, { chat: true });
      const fake = { ...b, intent: b.intent === "change" ? "feel" as const : b.intent }; // the model reads every one of these as feel or style
      const ops = [{ op: "mode_set" }, { op: "npc_add", name: "Townsfolk" }, { op: "vehicle_add", kind: "truck" }, { op: "foe_add", name: "Bandits" }, { op: "structure_add", kind: "warehouse" }];
      const v = vetoAdds(ops, fake, m); if (v.ops.some((o) => o.op !== "mode_set")) bad.push(`${m}: ${v.ops.map((o) => o.op).join(",")}`);
    }
    expect(bad).toEqual([]);
  });
  it("a thing named in the same message stays", () => {
    const b = { ...briefByRules("make it more like mario kart and add a castle", { chat: true }), intent: "feel" as const };
    expect(vetoAdds([{ op: "structure_add", kind: "castle" }, { op: "npc_add", name: "Townsfolk" }], b, "make it more like mario kart and add a castle").ops.map((o) => o.op)).toEqual(["structure_add"]);
  });
  it("style requests are read as style, with the named look", () => {
    expect(briefByRules("make it cel-shaded", { chat: true })).toMatchObject({ intent: "style" });
    expect(briefByRules("gör det i pixelstil", { chat: true }).style).toBe("pixel");
    expect(briefByRules("more like mario kart", { chat: true }).intent).toBe("feel");
  });
  it("an unsure request gets one question and nothing else", async () => {
    const r = await understand("kan det kännas mer som min dröm", { env: KEY, sink: [], chat: { summary: "a candy kart world" }, call: stub({ intent: "question", kit: "kart", placeKind: "", framing: "open", goal: "", confidence: 0.3, questionText: "What should change: the look, the speed or the game?", questionChoices: ["the look", "the speed", "the game"] }) });
    expect(questionOf(r.brief)).toMatch(/What should change.*the look \/ the speed \/ the game/);
    expect(questionOf({ ...r.brief, confidence: 0.8 })).toBeNull();
  });
});

describe("front AI: the brief reaches the next steps and the rules never read it as the creator's words", () => {
  const line = briefLine(briefByRules("a kart race through a candy kingdom that feels like Mario Kart"));
  it("worldBrief carries a Brief line after the vision; the sentence readers stop before it", () => {
    const v = { title: "Sweet Circuit", logline: "Race.", world: "A candy land.", places: [], hero: { name: "", who: "" }, look: "", first: [] } as never;
    const w = worldBrief("a desert canyon with a river", v, "kit kart; style pixel; framing island; place floating ruins");
    expect(w).toMatch(/\nBrief: kit kart/);
    for (const read of [ownWords(w), sentenceOf(w), rulingWords(w)]) expect(read).not.toMatch(/floating ruins|kit kart/);
    const w2 = worldBrief("a desert canyon with a river", null, "kit kart; framing island");
    expect(ownWords(w2)).toBe("a desert canyon with a river"); expect(sentenceOf(w2)).toBe("a desert canyon with a river");
  });
  it("the look the brief read is used when the sentence names none; a named look wins", () => {
    expect(pickStyle("a quiet village\nVision: A village.\nBrief: kit open-world; style watercolor")).toBe("watercolor");
    expect(pickStyle("a pixel art village\nVision: A village.\nBrief: kit open-world; style watercolor")).toBe("pixel");
    expect(line).toMatch(/kit kart; mode chase drive vehicle kart/);
  });
});

describe("front AI: the call with web search", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("a paused turn is sent back unchanged, searches are counted and metered at $0.01, sources kept, web fetch never offered", async () => {
    const bodies: { tools: { type?: string; name?: string }[]; messages: { role: string; content: unknown }[] }[] = [];
    const replies = [
      { stop_reason: "pause_turn", usage: { input_tokens: 9000, output_tokens: 40, server_tool_use: { web_search_requests: 1 } }, content: [{ type: "server_tool_use", id: "s1", name: "web_search", input: { query: "Mycopunk game" } }, { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://example.com/a", title: "A", encrypted_content: "xyz" }] }] },
      { stop_reason: "tool_use", usage: { input_tokens: 9500, output_tokens: 600 }, content: [{ type: "tool_use", id: "t1", name: "brief", input: { intent: "build", kit: "survivors", placeKind: "fungal planet", framing: "open", goal: "Escape", confidence: 0.8 } }] },
    ];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: { body: string }) => { bodies.push(JSON.parse(init.body)); return new Response(JSON.stringify(replies[bodies.length - 1]), { status: 200 }); }));
    const sink: ModelCall[] = [];
    const r = await callToolSearch<Record<string, unknown>>({ system: "s", user: "u", tool: { name: "brief", description: "d", input_schema: { type: "object", properties: {} } }, search: { maxUses: 3 }, meter: { label: "Understand", sink } });
    expect(r.input).toMatchObject({ kit: "survivors" }); expect(r.searches).toBe(1); expect(r.sources).toEqual(["https://example.com/a"]);
    expect(bodies[0].tools.map((t) => t.type ?? t.name)).toEqual(["brief", "web_search_20250305"]);
    expect(JSON.stringify(bodies)).not.toMatch(/web_fetch/);
    expect(bodies[1].messages[1]).toEqual({ role: "assistant", content: replies[0].content }); // sent back exactly, encrypted part untouched
    expect(sink[0].webSearches).toBe(1);
    const noSearch = callUsd({ ...sink[0], webSearches: 0 }) as number; expect((callUsd(sink[0]) as number) - noSearch).toBeCloseTo(0.01, 6);
  });
  it("a truncated answer is an error, not half a brief", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ stop_reason: "max_tokens", usage: { input_tokens: 10, output_tokens: 3000 }, content: [{ type: "tool_use", id: "t", name: "brief", input: { intent: "build" } }] }), { status: 200 })));
    await expect(callToolSearch({ system: "s", user: "u", tool: { name: "brief", description: "d", input_schema: { type: "object" } } })).rejects.toThrow(/ran out of output tokens/);
  });
});

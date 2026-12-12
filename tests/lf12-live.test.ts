// @ts-nocheck
/* LIVE-FIX 12: live, "a multiplayer cat robbery pvp game in a futuristic city called degen land with massive signs feeling like altered
   carbon the tv series" became a snowy timber village with igloos, boulders on the streets, the anime stand-in and a solo heist. */
import { describe, it, expect } from "vitest";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { futureCity, futureCityBlueprint, heroAnimal, heroFromWords } from "@/lib/visual/future-city";
import { specOf } from "@/lib/stage/spec";
import { understand, checkBrief } from "@/lib/creation/understand";
import { checkPlan, designWorld, applyPlan, designerOn } from "@/lib/creation/designer";
import { coderUser } from "@/lib/creation/coder";
import { PLAY_API, PLAY_REFERENCE } from "@/lib/creation/play-api";

const W = "create a multiplayer cat robbery pvp game in a futuristic city called degen land with massive signs feeling like altered carbon the tv series";
const bpOf = () => ({ seed: 5, size: 400, mode: "outdoor", palette: { ground: "#ffffff", wall: "#aa8866", accent: "#ff00aa" }, terrain: { colors: { low: "#fff", high: "#eee", rock: "#888", path: "#666" }, surface: { ground: "snow" }, format: { script: { settle: [{ kind: "farms", x: 0, z: 0, r: 40 }] } } }, effects: { particles: "snow", grass: true, weather: "snow", clouds: true, wind: 0.3 }, style: { art: "toon" },
  structures: [{ id: "h1", kind: "house", family: "timber house", x: 10, z: 10, size: 8, asset: { route: "generate", prompt: "a timber cottage", provider: "trellis" } }, { id: "i1", kind: "dome", family: "igloo dome", x: -20, z: 5, size: 6, asset: { route: "procedural", builder: "dome" } }, { id: "v1", kind: "vault", family: "bank vault", x: 40, z: -30, size: 12, asset: { route: "generate", prompt: "a bank vault", provider: "trellis" } }],
  props: [{ id: "r1", kind: "rock", family: "boulder", x: 3, z: 3, asset: { route: "procedural", builder: "rock" } }, { id: "l1", kind: "sign", family: "street sign", x: 6, z: 2, asset: { route: "procedural", builder: "sign" } }],
  landmarks: [], vegetation: [{ family: "pine", kind: "pine", leaf: "#2a5", spots: [[1, 1, 1, 0], [50, 50, 1, 0]] }], families: [{ id: "timber house", kind: "house", name: "timber house" }, { id: "bank vault", kind: "vault", name: "bank vault" }, { id: "hero", kind: "character", name: "hero" }],
  hero: { asset: { route: "library", ref: "kaito" }, height: 1.8 }, spawn: { x: 0, z: 0, yaw: 0 }, paths: [], regions: [] });

describe("LIVE-FIX 12: a future city, a cat hero, a heist against other players, a world designed by the AI", () => {
  it("a futuristic city is a grid of blocks, never farms or hamlets", () => {
    expect(futureCity(W)).toBe(true);
    const s = scriptByRules(W, 3);
    expect(s.settle.length).toBeGreaterThan(0);
    expect(s.settle.every((t) => t.kind === "grid")).toBe(true);
    expect(s.look?.plants).toBe("none");
  });
  it("the city blueprint drops timber houses, igloos and boulders, keeps the vault, raises towers and has no snow", () => {
    const out = futureCityBlueprint(bpOf(), W);
    expect(out.structures.map((x) => x.id)).toEqual(["v1"]);
    expect(out.props.map((x) => x.id)).toEqual(["l1"]);
    expect(out.city.future).toBe(true);
    expect(out.city.towers.length).toBeGreaterThanOrEqual(20);
    expect(out.terrain.surface.ground).toBe("pavement");
    expect(out.effects.particles).not.toBe("snow");
    expect(out.effects.grass).toBe(false);
    expect(out.structures[0].asset.prompt).toMatch(/futuristic/);
    expect(futureCityBlueprint(bpOf(), "a cozy medieval village").structures.length).toBe(3);
  });
  it("the player is the cat the words name, never the stand-in", () => {
    expect(heroAnimal(W)).toBe("cat");
    expect(heroAnimal("you play as a sneaky raccoon in a museum")).toBe("raccoon");
    expect(heroAnimal("a knight saves a castle")).toBe(null);
    const out = heroFromWords(bpOf(), W);
    expect(out.hero.asset.route).toBe("generate");
    expect(out.hero.asset.prompt).toMatch(/anthropomorphic cat thief/);
  });
  it("a robbery against other players is a heist pvp, never a fighting arena", () => {
    const s = specOf(W);
    expect(s.players).toBe("pvp");
    expect(s.genre).toBe("heist pvp");
    expect(s.verbs.join(" ")).toMatch(/steal/);
    expect(specOf("a bank heist versus the other crews").stage).not.toBe("arena");
    expect(specOf("a cozy farm").players).toBe("solo");
    const m = specOf(W, { stage: "map", kit: "battle-royale", genre: "heist pvp" });
    expect(m.stage).toBe("open"); expect(m.kit).toBeNull();
    const b = checkBrief({ kit: "battle-royale", checked: [] } as any, W);
    expect(b.kit).toBe("open-world");
    expect(checkBrief({ kit: "battle-royale", checked: [] } as any, "a battle royale heist").kit).toBe("battle-royale");
    const u = coderUser({ words: W, players: "pvp", cast: ["the player: a cat thief"] }, { size: 300, spawn: { x: 0, z: 0 }, places: [], things: [] });
    expect(u).toMatch(/PVP/); expect(u).toMatch(/G\.net/); expect(u).toMatch(/a cat thief/);
    expect(PLAY_API.net).toEqual(["online", "host", "id", "players", "shared", "send", "listen"]);
    expect(PLAY_REFERENCE).toMatch(/G\.net\.players\(\)/);
  });
  it("understanding says why it failed, tries once more, and never retries a credit failure", async () => {
    let n = 0; const flaky = async () => { n++; throw Object.assign(new Error("The model is being updated right now"), { detail: "529 overloaded" }); };
    const r = await understand(W, { sink: [], call: flaky, timeoutMs: 2000, env: { ANTHROPIC_API_KEY: "x" } });
    expect(n).toBe(2); expect(r.error).toMatch(/overloaded/); expect(r.brief.by).toBe("rules");
    let m = 0; const broke = async () => { m++; throw Object.assign(new Error("The model is being updated right now"), { detail: "400 Your credit balance is too low" }); };
    const r2 = await understand(W, { sink: [], call: broke, timeoutMs: 2000, env: { ANTHROPIC_API_KEY: "x" } });
    expect(m).toBe(1); expect(r2.error).toMatch(/credit/);
    const ok = async () => ({ input: { kit: "open-world", stage: "open", genre: "heist pvp", place: { kind: "city", framing: "open", visible: [] }, game: { goal: "steal", stages: [] }, confidence: 0.9 }, sources: [], searches: 1 });
    const r3 = await understand(W, { sink: [], call: ok, timeoutMs: 2000, env: { ANTHROPIC_API_KEY: "x" } });
    expect(r3.error).toBeUndefined(); expect(r3.brief.by).toBe("model");
  });
  it("the designer's plan is checked: inside the land, nothing overlaps, every zone reachable, the start on open ground", () => {
    const raw = { size: 300, time: "night", weather: "rain", light: "neon", ground: "wet pavement", spawn: { x: 0, z: 0 },
      zones: [{ name: "Neon Market", x: 0, z: 0, r: 30, kind: "market", description: "stalls" }, { name: "Vault Row", x: 90, z: 0, r: 25, kind: "bank", description: "vaults" }, { name: "Far Docks", x: -500, z: 80, r: 20, kind: "docks", description: "far" }],
      paths: [{ from: "Neon Market", to: "Vault Row", width: 8 }, { from: "Nowhere", to: "Vault Row", width: 4 }],
      buildings: [{ name: "Tower A", x: 0, z: 0, w: 20, d: 20, h: 80, description: "a tall glass tower with a holographic koi sign wrapping its corner, steel ribs" }, { name: "Tower B", x: 2, z: 1, w: 20, d: 20, h: 60, description: "a stepped concrete arcology with balconies and pink neon strips" }],
      dressing: [{ zone: "Neon Market", items: [{ name: "food stall", description: "a noodle stall with a red awning", count: 40, size: 3 }] }],
      hero: { name: "Mika", description: "a sleek grey cat thief in a dark jacket" }, npcs: [], enemies: [] };
    const { plan, faults } = checkPlan(raw, 300);
    expect(plan.zones.every((z) => Math.abs(z.x) <= 138 && Math.abs(z.z) <= 138)).toBe(true);
    const [a, b] = plan.buildings; expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(22);
    expect(plan.paths.some((p) => p.to === "Far Docks" || p.from === "Far Docks")).toBe(true);
    expect(plan.paths.some((p) => p.from === "Nowhere")).toBe(false);
    expect(plan.dressing[0].items[0].count).toBeLessThanOrEqual(14);
    expect(plan.buildings.some((q) => Math.abs(q.x - plan.spawn.x) < q.w / 2 + 2 && Math.abs(q.z - plan.spawn.z) < q.d / 2 + 2)).toBe(false);
    expect(faults.join(" ")).toMatch(/buildings/);
  });
  it("the designer is repaired once, and its plan replaces the recipe's houses, rocks and settlements", async () => {
    const thin = { size: 300, time: "day", weather: "clear", light: "", ground: "", zones: [{ name: "A", x: 0, z: 0, r: 20, kind: "", description: "" }], paths: [], buildings: [], dressing: [], hero: { name: "", description: "" }, npcs: [], enemies: [], spawn: { x: 0, z: 0 } };
    const good = { size: 300, time: "night", weather: "rain", light: "neon", ground: "wet pavement", spawn: { x: -40, z: 0 },
      zones: ["Neon Market", "Vault Row", "Sky Bridge", "Back Alleys"].map((name, i) => ({ name, x: Math.cos(i * 1.57) * 70, z: Math.sin(i * 1.57) * 70, r: 25, kind: "district", description: name })),
      paths: [{ from: "Neon Market", to: "Vault Row", width: 10 }, { from: "Vault Row", to: "Sky Bridge", width: 6 }, { from: "Sky Bridge", to: "Back Alleys", width: 4 }],
      buildings: Array.from({ length: 7 }, (_, i) => ({ name: `Tower ${i}`, x: -100 + i * 32, z: 40, w: 14, d: 14, h: 60 + i * 10, description: `a slim glass tower number ${i} with a giant holographic sign of a leaping fish, chrome fins and violet light` })),
      dressing: [{ zone: "Neon Market", items: [{ name: "noodle stall", description: "a noodle stall with a glowing red awning", count: 4, size: 3 }] }],
      hero: { name: "Mika", description: "a sleek thief in a dark jacket with a loot bag" }, npcs: [{ name: "guard drone", role: "guard", description: "a hovering drone", count: 3 }], enemies: [] };
    let calls = 0; const write = async () => (++calls === 1 ? thin : good);
    const d = await designWorld({ words: W, size: 300 }, { sink: [], write });
    expect(calls).toBe(2); expect(d.rounds).toBe(2); expect(d.plan.buildings.length).toBe(7);
    const out = applyPlan(futureCityBlueprint(bpOf(), W), d.plan, { words: W, look: "toon, neon" });
    expect(out.structures.length).toBe(7);
    expect(out.structures.every((x) => x.asset.route === "generate" && /holographic/.test(x.asset.prompt))).toBe(true);
    expect(out.props.length).toBe(4); expect(out.props.every((p) => !/boulder|rock/.test(p.family))).toBe(true);
    expect(out.terrain.format.script.settle).toEqual([]);
    expect(out.hero.asset.prompt).toMatch(/anthropomorphic cat/);
    expect(out.named.some((n) => n.name === "Vault Row")).toBe(true);
    expect(out.spawn.x).toBe(-40);
    expect(out.style.time).toBe("day"); /* the plan said night, the words did not */
    expect(designerOn({ env: {}, testTier: true })).toBe(true); expect(designerOn({ env: {}, testTier: false })).toBe(false); expect(designerOn({ env: { PROMIS_DESIGNER: "on" } })).toBe(true);
  });
});

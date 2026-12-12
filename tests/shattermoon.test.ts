import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { ASSETS, assetFile } from "@/games/shattermoon/manifest";
import { REGIONS, ABILITIES } from "@/games/shattermoon/world";
import { inspectGlb, BUDGET } from "@/lib/promis3d";
import { STYLES, referencePrompt } from "@/lib/promis3d-style";
// @ts-expect-error the game's configuration is plain JavaScript, shared with the engine
import game from "../engine/demos/shattermoon.js";
// @ts-expect-error the further worlds of the saga, plain JavaScript too
import ember from "../engine/demos/shattermoon-ember.js";
// @ts-expect-error the further worlds of the saga, plain JavaScript too
import reef from "../engine/demos/shattermoon-reef.js";

describe("shattermoon 64: what exists is said to exist, and nothing more", () => {
  it("every asset has one id, and every generated asset is a real model within its budget", () => {
    expect(new Set(ASSETS.map((a) => a.id)).size).toBe(ASSETS.length);
    const made = ASSETS.filter((a) => a.status === "generated"); expect(made.length).toBeGreaterThanOrEqual(20);
    for (const a of made) { const f = "public" + assetFile(a); expect(fs.existsSync(f), f).toBe(true); const r = inspectGlb(fs.readFileSync(f)); expect(r.valid, a.id).toBe(true); expect(r.triangles, a.id).toBeLessThanOrEqual(Math.max(a.triangles, BUDGET.character.triangles) * 1.3); expect(r.textures, a.id).toBeGreaterThan(0); expect(r.skins, a.id).toBe(/^chars\/|^wanderer$/.test(a.file || "") ? 1 : 0); }
    for (const a of ASSETS.filter((x) => x.status === "planned")) expect(a.file, a.id).toBeFalsy();
    for (const tier of ["first playable", "lunavale", "later regions"]) expect(ASSETS.some((a) => a.tier === tier)).toBe(true);
  });
  it("the game only stands up models that exist, at places that exist", () => {
    const places = new Set(game.world.landmarks.map((l: { id: string }) => l.id));
    for (const s of game.world.scenery) { expect(fs.existsSync("public" + s.model), s.model).toBe(true); if (s.at) expect(places.has(s.at), s.at).toBe(true); }
    expect(game.world.scenery.length).toBeLessThanOrEqual(420);
  });
  it("uses none of the engine's ready-made figures, buildings or plants: every one is the game's own model", () => {
    const own = (m: { url?: string } | undefined, who: string) => { expect(m?.url, who).toMatch(/^\/games\/shattermoon\//); expect(fs.existsSync("public" + m!.url), who).toBe(true); };
    own(game.player.model, "the player"); for (const n of game.npcs) own(n.model, n.name); for (const [id, m] of Object.entries(game.monsters) as [string, { model?: { url: string } }][]) own(m.model, id);
    expect(game.world.dress).toBe(false); for (const l of game.world.landmarks) expect(l.empty, l.id).toBe(true); for (const b of game.world.biomes) { expect(b.trees).toBe("none"); expect(b.rocks).toBe(0); }
    const light = game.world.scenery.filter((s: { model: string }) => /lite|bush|rock|flowers|mushrooms/.test(s.model)); expect(light.length).toBeGreaterThan(100);
    for (const f of new Set(light.map((s: { model: string }) => s.model)) as Set<string>) expect(inspectGlb(fs.readFileSync("public" + f)).triangles, f).toBeLessThanOrEqual(3000); // what is placed a hundred times must be light
  });
  it("is a whole first slice: people with something to say, quests that can be finished, creatures, a boss, a shop", () => {
    const monsters = Object.keys(game.monsters), items = new Set([...Object.keys(game.items), ...Object.keys(game.weapons)]), places = new Set(game.world.landmarks.map((l: { id: string }) => l.id)), quests = Object.entries(game.quests) as [string, { kill?: { monster: string }; collect?: { item: string }; reach?: string; next?: string; reward: { item?: string } }][];
    expect(game.npcs.length).toBeGreaterThanOrEqual(5); expect(quests.length).toBeGreaterThanOrEqual(10); expect(monsters.filter((m) => !game.monsters[m].boss).length).toBeGreaterThanOrEqual(3); expect(monsters.some((m) => game.monsters[m].boss)).toBe(true); expect(game.npcs.some((n: { sells?: unknown[] }) => n.sells?.length)).toBe(true);
    for (const [id, q] of quests) { expect(!!q.kill || !!q.collect || !!q.reach, id).toBe(true); if (q.kill) expect(monsters, id).toContain(q.kill.monster); if (q.collect) { expect(items.has(q.collect.item), id).toBe(true); expect(monsters.some((m) => game.monsters[m].loot?.some((l: { item: string }) => l.item === q.collect!.item)) || [ember, reef].some((w) => Object.values(w.quests as Record<string, { reward: { item?: string } }>).some((x) => x.reward.item === q.collect!.item)), `${id}: something must drop it, here or in another world of the saga`).toBe(true); } if (q.reach) expect(places.has(q.reach), id).toBe(true); if (q.next) expect(game.quests[q.next], id).toBeTruthy(); if (q.reward.item) expect(items.has(q.reward.item), id).toBe(true); }
    const given = new Set(game.npcs.flatMap((n: { quests?: string[] }) => n.quests ?? [])); for (const [id] of quests) expect(given.has(id), `${id} needs someone to give it`).toBe(true);
    for (const n of game.npcs) expect(n.lines.length, n.name).toBeGreaterThan(0);
    for (const s of game.player.skills) expect(game.skills[s], s).toBeTruthy();
  });
  it("describes eight regions and builds three, and does not call a planned ability built", () => {
    expect(REGIONS.length).toBe(8); expect(REGIONS.filter((r) => r.status === "built").map((r) => r.id)).toEqual(["lunavale", "emberroot", "glimmerdeep"]);
    for (const a of ABILITIES.filter((x) => x.status === "built")) expect(game.skills[a.id], a.id).toBeTruthy();
    for (const a of ABILITIES.filter((x) => x.status === "planned")) expect(game.skills[a.id], a.id).toBeFalsy();
  });
  it("draws every new object by the art bible written from the four references", () => {
    const p = referencePrompt("a bakery", "building", STYLES.shattermoon); for (const w of ["wizard hat", "crescent", "cyan", "low-poly"]) expect(p).toContain(w); expect(p).toContain("a bakery");
    for (const f of ["A-moon-wanderer", "B-moon-cottage", "C-floating-island", "D-moonshard-weapon"]) expect(fs.existsSync(`src/games/shattermoon/refs/${f}.png`)).toBe(true);
  });
});

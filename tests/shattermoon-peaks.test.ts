import { describe, expect, it } from "vitest";
import fs from "node:fs";
// @ts-expect-error the worlds of the saga are plain JavaScript
import peaks from "../engine/demos/shattermoon-peaks.js";
// @ts-expect-error the worlds of the saga are plain JavaScript
import base from "../engine/demos/shattermoon.js";

describe("Glassfall Peaks, the fourth world", () => {
  const places = new Set(peaks.world.landmarks.map((l: { id: string }) => l.id));
  it("is reached from the Moon Shrine once the Coral King has fallen, and leads home", () => {
    expect(base.world.portals.some((p: { to: string; need?: string }) => p.to === "shattermoon-peaks.html" && p.need === "king")).toBe(true);
    expect(peaks.world.portals.some((p: { to: string }) => p.to === "shattermoon.html")).toBe(true);
  });
  it("stands up only models that exist, at places that exist", () => {
    for (const s of [...peaks.world.scenery, ...peaks.world.pickups]) { expect(fs.existsSync("public" + s.model), s.model).toBe(true); if (s.at) expect(places.has(s.at), s.at).toBe(true); }
    for (const [id, m] of Object.entries(peaks.monsters) as [string, { model?: { url: string } }][]) expect(fs.existsSync("public" + m.model!.url), id).toBe(true);
  });
  it("has wells under walkable sky islands with Moonglass on top, and a dungeon with its own foes, a puzzle and a boss", () => {
    for (const w of peaks.world.wells) { expect(places.has(w.at)).toBe(true); expect(peaks.world.scenery.some((s: { at?: string; x: number; z: number; lift?: number; solid?: boolean }) => s.at === w.at && s.x === w.x && s.z === w.z && s.lift && s.solid)).toBe(true); }
    expect(peaks.world.pickups.filter((p: { top?: boolean; item: string }) => p.top && p.item === "glass").length).toBe(2);
    const d = peaks.world.dungeons[0]; expect(places.has(d.at)).toBe(true); expect(d.puzzle).toBe("levers");
    for (const m of [...d.monsters, d.boss]) expect(peaks.monsters[m], m).toBeTruthy(); expect(peaks.monsters[d.boss].boss).toBe(true);
    expect(peaks.items[d.reward.item] ?? base.items[d.reward.item]).toBeTruthy();
  });
  it("can be finished: every quest is given by someone and can be done here", () => {
    const given = new Set(peaks.npcs.flatMap((n: { quests?: string[] }) => n.quests ?? []));
    for (const [id, q] of Object.entries(peaks.quests) as [string, { kill?: { monster: string }; collect?: { item: string } }][]) { expect(given.has(id), id).toBe(true); if (q.kill) expect(peaks.monsters[q.kill.monster], id).toBeTruthy(); if (q.collect) expect(peaks.items[q.collect.item], id).toBeTruthy(); }
  });
});

// @ts-expect-error plain JavaScript
import ember from "../engine/demos/shattermoon-ember.js";
// @ts-expect-error plain JavaScript
import reef from "../engine/demos/shattermoon-reef.js";
describe("every Shattermoon world has a dungeon that can be finished", () => {
  for (const [name, w] of [["Lunavale", base], ["Emberroot", ember], ["Glimmerdeep", reef], ["Glassfall", peaks]] as [string, any][]) // eslint-disable-line @typescript-eslint/no-explicit-any
    it(name, () => {
      const places = new Set(w.world.landmarks.map((l: { id: string }) => l.id)), items = { ...base.items, ...(w.items ?? {}) };
      expect(w.world.dungeons?.length, name).toBeGreaterThan(0);
      for (const d of w.world.dungeons) { expect(places.has(d.at), d.at).toBe(true); for (const m of [...d.monsters, d.boss]) expect(w.monsters[m], `${name}: ${m}`).toBeTruthy(); expect(w.monsters[d.boss].boss ?? d.boss === "golem").toBeTruthy(); expect(["plates", "levers"]).toContain(d.puzzle); expect(items[d.reward.item], d.reward.item).toBeTruthy(); }
    });
});

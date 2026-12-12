// @ts-nocheck
/* People of a game are people: they are talked with through the same talk route as the world's own (their written lines are the brief and the
   fallback), a guest can lead a follower, and a foe the rules send somewhere is walked there by the world's horde. */
import { describe, it, expect } from "vitest";
import { validateRules } from "@/lib/creation/rules";
import { composeRules } from "@/lib/creation/rule-parts";
import { gamePeople, hasPeople, talkContext, talk } from "@/lib/creation/talk";
import { E } from "./free-rules-kit";

const W = { spawn: { x: 0, z: 0 }, size: 200 };
const fake = (o = {}) => { const h = { pos: { x: 0, z: 0 }, said: [], chats: [], marches: [], hero: () => h.pos, say: (t, s) => h.said.push(s ? `${s}: ${t}` : t), over: () => {}, ask: () => {}, facing: () => 0, ...o }; return h; };
const core = (script, o) => { const h = fake(o), c = E.pkRulesCore(validateRules(script, W).script, h); c.start(); return { c, h }; };
const bpWith = (script) => ({ spawn: { x: 0, z: 0 }, size: 200, structures: [], props: [], vegetation: [], regions: [{ kind: "village" }], paths: [], terrain: { form: "island" }, style: { art: "storybook", time: "day" }, life: { npcs: [], rules: { script } } });

describe("free conversation with the people of a game", () => {
  const game = composeRules("deliver letters to four people against the clock", W).script;
  it("the talk route knows a game's people by their id: their lines are the brief, the game is named", () => { const bp = bpWith(game), people = gamePeople(bp); expect(people.length).toBe(4); expect(hasPeople(bp)).toBe(true); expect(hasPeople(bpWith({ things: [] }))).toBe(false); const ctx = talkContext(bp, people[0].id); expect(ctx.system).toContain(people[0].name); expect(ctx.system).toContain("I had almost given up on it"); expect(talkContext(bp, "nobody")).toBe(null); });
  it("with a model the person answers in their own voice; without one they say their written line", async () => { const bp = bpWith(game), id = gamePeople(bp)[0].id, calls = []; const r = await talk(bp, id, "what is in the letter?", { sink: [], allowed: true, call: async (q) => { calls.push(q); return { input: { text: "Open it and we shall both know." } }; } }); expect(r).toEqual({ text: "Open it and we shall both know.", fallback: false }); expect(calls[0].system).toMatch(/Stay in character/); const off = await talk(bp, id, "hello", { sink: [], allowed: true, env: {}, turn: 0 }); expect(off.fallback).toBe(true); expect(off.text).toMatch(/given up on it/); });
  it("in the world a person with nothing of the rules to say is handed to the world's conversation; one a rule answers for is not", () => {
    const sc = { zones: [], state: { q: 0 }, things: [{ id: "tam", kind: "person", name: "Old Tam", lines: ["Fine day.", "Rain later."], x: 1, z: 0 }, { id: "inn", kind: "person", name: "Marta", lines: ["..."], x: 30, z: 0 }], rules: [{ on: { t: "talk", tag: "inn" }, do: [{ a: "add", name: "q", v: 1 }] }, { on: { t: "event", name: "end" }, do: [{ a: "win" }] }] };
    const a = core(sc, { chat: (e, lines, name) => { a.h.chats.push([e.id, lines, name]); return true; } }); a.h.pos = { x: 0.5, z: 0 }; expect(a.c.interact()).toBe(true); expect(a.h.chats).toEqual([["tam", ["Fine day.", "Rain later."], "Old Tam"]]); expect(a.h.said.length).toBe(0); a.h.pos = { x: 29.5, z: 0 }; a.c.interact(); expect(a.c.state.q).toBe(1); expect(a.h.chats.length).toBe(1);
    const b = core(sc); b.h.pos = { x: 0.5, z: 0 }; b.c.interact(); expect(b.h.said).toEqual(["Old Tam: Fine day."]); /* no conversation to be had: their own line, as before */ });
});

describe("a guest leads, and the horde walks where it is sent", () => {
  it("a follower a guest asked for goes after that guest, wherever they walk, not after the host", () => { const sc = { zones: [], state: {}, things: [{ id: "ward", kind: "person", name: "Ina", x: 2, z: 0 }], rules: [{ on: { t: "interact", tag: "ward" }, do: [{ a: "follow", tag: "$it", dist: 2, speed: 5 }] }, { on: { t: "event", name: "end" }, do: [{ a: "win" }] }] };
    const guestAt = { x: 2, z: 1 }, { c, h } = core(sc, { peer: (id) => (id === "g1" ? guestAt : null) }); h.pos = { x: -40, z: -40 }; expect(c.asked({ q: "do", a: "follow", ids: ["ward"], to: "hero", x: 2, z: 1 }, "g1")).toBe(true); for (let k = 0; k < 120; k++) { guestAt.x += 0.25; c.update(0.1); } const e = c.entities().find((q) => q.id === "ward"); expect(Math.hypot(e.x - guestAt.x, e.z - guestAt.z)).toBeLessThan(3.5); expect(Math.hypot(e.x - h.pos.x, e.z - h.pos.z)).toBeGreaterThan(40);
    const old = core(sc); old.h.pos = { x: -40, z: -40 }; old.c.asked({ q: "do", a: "follow", ids: ["ward"], to: "hero", x: 2, z: 1 }); for (let k = 0; k < 200; k++) old.c.update(0.1); const e2 = old.c.entities().find((q) => q.id === "ward"); expect(Math.hypot(e2.x - -40, e2.z - -40)).toBeLessThan(4); /* asked by nobody known: the host's own hero leads, as before */ });
  it("a foe of the world that the rules send to a place is handed to the horde with that place", () => { const sc = { zones: [{ id: "keep", x: 30, z: 5, r: 4 }, { id: "breach", x: -30, z: 0, r: 4 }], state: {}, templates: [{ id: "raider", kind: "foe", name: "Raider", hp: 30 }], rules: [{ on: { t: "start" }, do: [{ a: "spawn", template: "raider", at: "breach", n: 2, pattern: "line", tag: "raid" }, { a: "move", tag: "raid", to: "keep", speed: 2.2 }] }, { on: { t: "event", name: "end" }, do: [{ a: "win" }] }] };
    const marches = [], { c } = core(sc, { make: (e) => { if (e.kind === "foe") e.foe = { alive: true, x: e.x, z: e.z }; }, march: (e, x, z, sp) => { marches.push([e.id, x, z, sp]); return true; } }); expect(marches.length).toBe(2); expect(marches[0].slice(1)).toEqual([30, 5, 2.2]); expect(c.entities().filter((e) => e.foe).every((e) => !e.path)).toBe(true); });
});

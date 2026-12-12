import { describe, it, expect } from "vitest";
import { cleanVision, envision } from "@/lib/creation/vision";
import { looksRaw, repairList } from "@/lib/creation/tool-repair";
import { readableVision } from "@/components/lab/Vision";

/* The exact shapes seen live on promis.world (cat bank heist prompt, checkpoint 32): list fields came back as text holding the model's own tool-call wrappers. */
const places = `<parameter name="0">{"name": "Guldkrona Banken","what":"Ett mörkt torn med glödande fönster. Där finns hallen, lasergångarna och valvet med den tunga rundade dörren."}</parameter>\n<parameter name="1">{"name": "Skuggbrunnen", "what": "Ligans gömställe under gatan."}</parameter>`;
const play = `<parameter name="0">"Du startar i Skuggbrunnen med din liga och ser banktornet glöda över taken."</parameter><parameter name="1">"Du smyger in i banken och spräcker valvet."</parameter>`;
const first = `<parameter name="0">"Ett avgränsat stadskvarter som arena, omringat av höga svarta torn."</parameter>`;
const chapters = `<parameter name="0">{"title": "Taklöpet", "ask": "Bygg en flyktväg över taken."}</parameter>`;
const broken = { title: "Nio Kattvalv", logline: "Du är en katttjuv.", world: "En megastad.", places, hero: { name: "Mjau-7", who: "En smal svart katt." }, play, look: "Våt asfalt.", sound: "Regn.", first, chapters };

const shown = (v: ReturnType<typeof cleanVision>) => [v.title, v.logline, v.world, v.look, v.sound, ...v.places.flatMap((p) => [p.name, p.what]), ...v.play, ...v.first, ...v.chapters.flatMap((c) => [c.title, c.ask])];

describe("FIXPLAN: list fields written as text with tool markup", () => {
  it("recovers places, play, first and chapters as real items", () => {
    const v = cleanVision(broken as never, "model");
    expect(v.places.map((p) => p.name)).toEqual(["Guldkrona Banken", "Skuggbrunnen"]);
    expect(v.places[0].what).toMatch(/^Ett mörkt torn/);
    expect(v.play).toEqual(["Du startar i Skuggbrunnen med din liga och ser banktornet glöda över taken.", "Du smyger in i banken och spräcker valvet."]);
    expect(v.first).toEqual(["Ett avgränsat stadskvarter som arena, omringat av höga svarta torn."]);
    expect(v.chapters).toEqual([{ title: "Taklöpet", ask: "Bygg en flyktväg över taken." }]);
  });
  it("never leaves markup or JSON in any shown text", () => {
    const v = cleanVision(broken as never, "model");
    for (const t of shown(v)) { expect(t).not.toMatch(/<parameter|[{}]|"name"|"title"/); }
  });
  it("the cut-off forms seen live are recovered or dropped, never shown", () => {
    const v = cleanVision({ ...broken, places: `<parameter name="0">{"name"`, chapters: `<parameter name="0">{"title"` } as never, "model");
    for (const t of shown(v)) expect(looksRaw(t)).toBe(false);
    expect(v.places).toEqual([]);
  });
  it("JSON arrays in a string and objects separated by commas are read as lists", () => {
    expect(repairList(`[{"name":"A","what":"a"},{"name":"B","what":"b"}]`)).toHaveLength(2);
    expect(repairList(`{"name":"A","what":"a"}, {"name":"B","what":"b"}`)).toHaveLength(2);
  });
  it("the page drops anything raw that still reaches it", () => {
    const v = readableVision({ title: "T", logline: "", world: "", places: [{ name: `<parameter name="0">{"name"`, what: `"Guldkrona Banken","what":"Ett mörkt torn..."}` }], hero: { name: "", who: "" }, play: [`<parameter name="0">"Du startar i Skuggbrunnen..."`], look: "", sound: "", first: [`<parameter name="0">"Ett avgränsat stadskvarter..."`], chapters: [{ title: `<parameter name="0">{"title"`, ask: "x" }], by: "model" });
    expect(v.places).toEqual([]); expect(v.play).toEqual([]); expect(v.first).toEqual([]); expect(v.chapters).toEqual([]);
  });
  it("plain words stay plain words", () => {
    for (const t of ["Du springer till Myntlinjen och myntar ett nytt memecoin.", "Kursväggen: jättelika prisgrafer", "Ett torn (högt) med 3 våningar."]) expect(looksRaw(t)).toBe(false);
  });
  it("retries once with a short note when the lists come back broken", async () => {
    const calls: string[] = [];
    const good = { ...broken, places: [{ name: "Guldkrona Banken", what: "Ett torn." }], play: ["Du smyger in."], first: ["Kvarteret"], chapters: [] };
    const call = (async (o: { user: string }) => { calls.push(o.user); return { input: calls.length === 1 ? { ...broken, places: `<parameter name="0">{"name"`, play: `<parameter name="0">"` } : good }; }) as never;
    const v = await envision("katter som rånar en bank", { sink: [], env: { ANTHROPIC_API_KEY: "x" } as never, call });
    expect(calls).toHaveLength(2); expect(calls[1]).toMatch(/real JSON arrays/);
    expect(v.places[0].name).toBe("Guldkrona Banken");
  });
  it("a good answer is not retried", async () => {
    let n = 0; const call = (async () => { n++; return { input: { ...broken, places: [{ name: "A", what: "a" }], play: ["p"], first: ["f"], chapters: [] } }; }) as never;
    await envision("x", { sink: [], env: { ANTHROPIC_API_KEY: "x" } as never, call }); expect(n).toBe(1);
  });
});

import { repair } from "@/lib/anthropic";
describe("FIXPLAN: every tool answer is repaired the same way", () => {
  it("an array field written with parameter wrappers becomes items", () => {
    const schema = { type: "object", properties: { places: { type: "array", items: { type: "object", properties: { name: { type: "string" } } } }, play: { type: "array", items: { type: "string" } } } };
    const r = repair({ places, play }, schema) as { places: { name: string }[]; play: string[] };
    expect(r.places.map((p) => p.name)).toEqual(["Guldkrona Banken", "Skuggbrunnen"]);
    expect(r.play).toHaveLength(2);
  });
});

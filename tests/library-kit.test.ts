import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { kitFromLibrary, finishFor, pickModel, LIBRARY, recolorFor } from "@/lib/visual/library";
import { buildKit } from "@/lib/visual/kit";

/* Worlds from the library first: every kind of thing found in Promis's own models and recoloured to the world, made new only when missing. */
const plan = (prompt: string, id?: string) => { const a = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(a, { prompt }); if (id) lock.id = id; return { lock, bp: blueprintFrom(a, lock, { prompt, tier: "standard", gameplay: true }) }; };
describe("a world from the library", () => {
  it("has a catalog of Promis's own scenery with its colours read", () => { expect(LIBRARY.length).toBeGreaterThan(120); for (const k of ["tree", "bush", "rock", "cliff", "building"]) expect(LIBRARY.some((m) => m.kind === k)).toBe(true); expect(LIBRARY.every((m) => m.url.startsWith("/") && m.colors.length > 0)).toBe(true); });
  it("fills the plants, buildings and rocks of a world from it, each in its own colours (never recoloured)", () => { const { lock, bp } = plan("a village by a river");
    const r = kitFromLibrary(bp, lock, "a village by a river"); expect(r.used.length).toBeGreaterThan(2);
    const veg = bp.vegetation.filter((v) => v.spots.length).map((v) => (v as { model?: { route: string; ref: string; recolor?: { to: string }[] } }).model); expect(veg.every((m) => m && m.route === "library" && m.ref.startsWith("https://promis.world/"))).toBe(true);
    void lock; expect(veg.every((m) => !m!.recolor || !m!.recolor.length)).toBe(true); expect(bp.structures.every((x) => !(x.asset as { recolor?: unknown[] }).recolor)).toBe(true); });
  it("different worlds pick different models of the same kind", () => { const ids = new Set<string>(); for (const s of ["a", "b", "c", "d", "e", "f", "g", "h"]) { const m = pickModel("plant:round", "anime", s, { lite: true }); if (m) ids.add(m.id); } expect(ids.size).toBeGreaterThan(1); });
  it("reads the finish from the idea", () => { expect(finishFor("a colourful rainbow candy land")).toBe("rainbow"); expect(finishFor("a black gothic castle")).toBe("noir"); expect(finishFor("en guld stad")).toBe("gold"); expect(finishFor("a frozen winter village")).toBe("frost"); expect(finishFor("a quiet forest")).toBe(null); });
  it("puts the finish on the horizon and landmarks, not on plants or houses", () => { const { lock, bp } = plan("a rainbow village"); kitFromLibrary(bp, lock, "a rainbow village");
    const veg = bp.vegetation.filter((v) => v.spots.length).map((v) => (v as { model?: { finish?: string } }).model); expect(veg.every((m) => !m?.finish)).toBe(true); /* plants keep the palette */
    const houses = bp.structures.filter((s) => s.asset.route === "library" && LIBRARY.find((m) => (s.asset as { ref: string }).ref.endsWith(m.url))?.kind === "building"); expect(houses.length).toBeGreaterThan(0); expect(houses.every((s) => !(s.asset as { finish?: string }).finish)).toBe(true); });
  it("lays a tree's leaves on the world's foliage and its bark on the world's wood", () => { const m = LIBRARY.find((x) => x.id === "games/kaizen/tree-round")!, { lock } = plan("x"); const r = recolorFor(m, lock.palette);
    expect(r.some((q) => q.to === lock.palette.foliage)).toBe(true); expect(r.some((q) => q.to === lock.palette.wood)).toBe(true); });
  it("is off unless PROMIS_KIT says library, and then makes two new kinds at most", () => { const a = plan("a village"); const off = buildKit(a.bp, "tripoV31", { lock: a.lock, words: "a village", env: {} }); expect(off.library).toBeUndefined();
    const b = plan("a village"); const on = buildKit(b.bp, "tripoV31", { lock: b.lock, words: "a village", env: { PROMIS_KIT: "library" } }); expect(on.library!.length).toBeGreaterThan(0); expect(on.kinds.length).toBeLessThanOrEqual(2); });
});

/* No painting for a world from the library: its mountains and cliffs are the library's, in its colours, and it still gets its first play. */
import { skylineFor } from "@/lib/visual/library";
describe("a skyline from the library", () => {
  it("is two or three big rock forms in the world's rock and grass", () => { const { lock } = plan("a valley"); const sky = skylineFor(lock, "a valley");
    expect(sky.pieces.length).toBeGreaterThanOrEqual(2); for (const p of sky.pieces) { expect(p.ref).toMatch(/^https:\/\/promis\.world\/.+\.glb$/); expect(p.recolor).toBeUndefined(); expect(p.finish).toBeUndefined(); } /* the mountains keep their own colours */
    expect(sky.pieces.reduce((t, p) => t + p.share, 0)).toBeCloseTo(1, 5); });
  it("never wears a finish, and still differs between worlds", () => { const { lock } = plan("a candy rainbow land"); expect(skylineFor(lock, "a candy rainbow land").pieces.every((p) => !p.finish)).toBe(true);
    const a = new Set<string>(); for (const s of ["w1", "w2", "w3", "w4", "w5", "w6"]) a.add(skylineFor(lock, "x", s).pieces.map((p) => p.ref).join()); expect(a.size).toBeGreaterThan(1); });
  it("every way into a world skips the painting and builds kit, skyline and first play from the library when PROMIS_KIT is library", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"), v = fs.readFileSync("src/app/api/visual/route.ts", "utf8"), n = (fs.readFileSync("src/app/api/creation/[id]/next/route.ts", "utf8") + fs.readFileSync("src/lib/creation/next-place.ts", "utf8")), e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    for (const src of [d, v]) { expect(src).toContain("painted = !lib && paintOn("); expect(src).toContain("skylineFor(plan.dna.lock"); }
    expect(d).toContain('if (!core && plan.blueprint.mode !== "interior") { const tierHero'); expect(d).toContain("if (s.input.noPaint && typeof s.input.next"); expect(v).toContain('if (plan.blueprint.mode !== "interior") { if (painted) plan.blueprint.paint');
    expect(n).toContain("bp?.play && (bp.paint || bp.skyline)"); expect(n).toContain("noPaint: true"); expect(n).toContain("estUsd: lib ? 0 : paintQuote");
    expect(e).toContain("async function bpwSkyline(kit, sky, H, half, seed)"); expect(e).toContain("bpwRecolor(g, p.recolor, p.finish, { band: ring.h * 1.6 })"); });
});

/* Every world moves on its own: its plants in its wind, islands afloat when the idea is strange, its air by its finish; no two alike. */
import { applyMotion } from "@/lib/visual/library";
describe("a world that moves", () => {
  it("sways in the wind, harder in a stormy idea, still in a calm one", () => { const a = plan("a meadow"); const calm = applyMotion(a.bp, a.lock, "a still calm lake"); const b = plan("a meadow"); const storm = applyMotion(b.bp, b.lock, "a windy storm coast");
    expect(calm.sway).toBe(0); expect(storm.sway).toBeGreaterThan(1); });
  it("lets islands float and crystals turn in a magic or rainbow world, and sets its air by its finish", () => { const a = plan("x"); const m = applyMotion(a.bp, a.lock, "a floating rainbow sky kingdom");
    expect(m.islands).toBeGreaterThanOrEqual(0.3); expect(m.bob).toBe(true); expect(a.bp.effects.particles).toBe("sparkles");
    const g = plan("x"); applyMotion(g.bp, g.lock, "a golden city"); expect(g.bp.effects.particles).toBe("motes"); const n = plan("x"); applyMotion(n.bp, n.lock, "a black gothic castle"); expect(n.bp.effects.particles).toBe("wisps"); });
  it("differs from world to world", () => { const set = new Set<string>(); for (const sd of ["a", "b", "c", "d", "e"]) { const p = plan("x"); set.add(JSON.stringify(applyMotion(p.bp, p.lock, "a forest", sd))); } expect(set.size).toBeGreaterThan(1); });
  it("the engine moves it: one clock, plants that sway, islands that breathe, stones that turn, glow that pulses", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    for (const k of ["const BPW_T = { value: 0 };", "function bpwSway(root, amp)", "bpwSway(sc, bp.motion.sway)", "grp.userData.float.push", "BPW_T.value += dt;", "BPW_BOB.push({ m,", "sin(pkT * 2.2)", "sparkles: {", "wisps: {"]) expect(e).toContain(k); });
});

/* The first generation (Promis gives it) is personal and costs us at most 1.5 USD: the hero, its weapon and the place's own landmark made new. */
import { firstGeneration, firstGenUsd, FIRST_GEN_USD } from "@/lib/visual/library";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { generationsOf } from "@/lib/visual/world";
const firstWorld = (words: string) => { const p = plan(words); buildKit(p.bp, "tripoV31", { lock: p.lock, words, env: { PROMIS_KIT: "library" } }); p.bp.play = playForBlueprint(playByRules(words), "tripoV31"); return p; };
describe("the first generation of a world", () => {
  it("a free first world (1.5 USD) makes the hero drawn first with a real face and its weapon with the best maker; the rest the library stands in for", () => { const { bp } = firstWorld("a candy kingdom of rainbow wizards");
    const r = firstGeneration(bp, "tripoV31"); expect(r.usd).toBeLessThanOrEqual(FIRST_GEN_USD); const g = generationsOf(bp), by = (id: string) => g.find((x) => x.id === id);
    expect(by("w-hero")?.provider).toBe("tripoV31"); expect(by("w-play-weapon")?.provider).toBe("tripoV31"); expect(g.some((x) => x.kind3d === "character" && x.id !== "w-hero")).toBe(false); });
  it("with no cap (admin, paying) the landmark is made by the best maker too", () => { const { bp } = firstWorld("a candy kingdom of rainbow wizards"); firstGeneration(bp, "tripoV31", Infinity); expect(generationsOf(bp).find((x) => x.id.startsWith("w-signature"))?.provider).toBe("tripoV31"); });
  it("stands the landmark where the hero first looks", () => { const { bp } = firstWorld("a quiet harbour"); firstGeneration(bp, "tripoV31"); const s = bp.props.find((p) => p.id === "signature")!;
    expect(s).toBeTruthy(); const d = Math.hypot(s.x - bp.spawn.x, s.z - bp.spawn.z); expect(d).toBeGreaterThan(12); expect(d).toBeLessThan(45); });
  it("gives the hero a weapon that fits the idea", () => { expect(playByRules("a wizard tower").weapon.kind).toBe("staff"); expect(playByRules("a viking frost fjord").weapon.kind).toBe("axe"); expect(playByRules("a castle").weapon.kind).toBe("sword"); });
  it("when the budget is tight, the thing to gather and the foe go to the engine before the hero's own things get cheaper", () => { const { bp } = firstWorld("a forest"); firstGeneration(bp, "tripoV31", 1.45); /* 1.2 plus the hero's Tripo rig */
    expect(bp.play!.collect.asset.route).toBe("procedural"); expect(bp.play!.foe.asset.route).toBe("procedural"); expect((bp.play!.weapon!.asset as { provider: string }).provider).toBe("tripoV31"); expect(firstGenUsd(bp)).toBeLessThanOrEqual(1.45); });
  it("the engine puts the weapon in the hero's hand once it is made, and keeps it there when the hero's own body arrives", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(e).toContain("api.hero.setWeapon({ kind: bp.play.weapon.kind, cls: WEAPON_KINDS[bp.play.weapon.kind]"); expect(e).toContain("|| heroSwapped) {"); });
  it("every way into a world runs it in library mode, and a next place keeps the hero's weapon", () => { for (const f of ["src/lib/creation/director.ts", "src/app/api/visual/route.ts"]) expect(fs.readFileSync(f, "utf8")).toContain("if (lib) firstGeneration(plan.blueprint");
    const n = (fs.readFileSync("src/app/api/creation/[id]/next/route.ts", "utf8") + fs.readFileSync("src/lib/creation/next-place.ts", "utf8")); expect(n).toContain("...(was.weapon ? { weapon: was.weapon } : {})"); expect(n).toContain("firstGeneration(next as never, hero, Infinity)"); });
});

describe("a world that lives, drawn by the engine (free per world)", () => {
  it("smoke from chimneys, flags on towers, flickering lanterns, leaping fish and butterflies, in every outdoor world", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    for (const k of ["function bpwLife(o)", "smoke from up to four houses", "a flag on up to four towers", "lanterns: their light flickers", "fish that leap out of the water", "butterflies about the start", "if (!indoor) try { bpwLife({ scene, stage, objects, W, H, P, spawn: bp.spawn, half }); }"]) expect(e).toContain(k); });
});

describe("every world has a sky and grass", () => {
  it("uses the engine's own sky, clouds and grass whatever the world's look, sees as far as Kaizen, and grows grass as Kaizen does", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(e).toContain(': art === "anime" ? "anime" : "cinematic"'); expect(e).toContain('art: bp.render && bp.render.art ? bp.render.art'); /* C4: front S lets a chosen render style pick the art; without one it is still anime or cinematic */ expect(e).toContain("far: Math.max(1400, size * 2.5)"); expect(e).toContain("stage.grass({ heightAt: H, radius: 34, height: 0.72, allow: (x, z, y) => y > wl + 0.6 && !pathAt(x, z)"); });
});

/* A world asked to grow keeps all it has and gains land round it; a hero made with a body, and a weapon that fits its hand. */
import { expandWorld, nextSize } from "@/lib/visual/expand";
import { landAt } from "@/lib/visual/format";
describe("a world made larger, never made again", () => {
  it("keeps every building, plant, the hero, the first play and the look, and adds only what lies beyond the old edge", () => { const a = firstWorld("a candy kingdom"); const old = { ...a.bp, n: 1 } as never as import("@/lib/visual/blueprint").Blueprint;
    const b = plan("a candy kingdom, much larger"); const fresh = blueprintFrom(VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), b.lock, { prompt: "larger", tier: "standard", gameplay: true, sizeM: nextSize(old.size) });
    const { bp, added } = expandWorld(old, fresh); expect(bp.size).toBe(nextSize(old.size)); expect(bp.size).toBeGreaterThan(old.size); expect(bp.terrain.format?.kind).toBe(old.terrain.format?.kind); expect(bp.style).toEqual(old.style); expect(bp.palette).toEqual(old.palette); expect(bp.hero).toEqual(old.hero); expect(bp.play).toEqual(old.play); expect(bp.spawn).toEqual(old.spawn);
    for (const s of old.structures) expect(bp.structures.some((x) => x.id === s.id && x.x === s.x && x.z === s.z)).toBe(true);
    for (const s of bp.structures.slice(old.structures.length)) expect(landAt(old.terrain.format!, old.size / 2, s.x, s.z)).toBe(false); expect(added.structures + added.plants).toBeGreaterThan(0); });
  it("grows in steps up to Kaizen's 900 m, and the Director grows a standing world instead of planning a new one", () => { expect(nextSize(240)).toBe(384); expect(nextSize(384)).toBe(614); expect(nextSize(614)).toBe(900); expect(nextSize(600)).toBe(900); expect(nextSize(900)).toBe(900);
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toContain("const grown = expandWorld(before, plan.blueprint)"); expect(d).toContain("words = `${project.prompt ?? \"\"}. ${ask}`"); });
  it("asks Tripo for a hero with a body and a slender weapon, and holds the weapon as the hand allows", () => { const p = fs.readFileSync("src/lib/visual/produce.ts", "utf8"), e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(p).toContain("the head no bigger than a fifth of the height"); expect(p).toContain("long and slender, shown whole and lying on its side"); expect(e).toContain("if (hy > hh * 0.72) return false;"); });
});

describe("grass that reads the same near and far", () => {
  it("paints the land under the grass in the grass's own two greens and patches", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(e).toContain("if (bp.effects.grass) tmp.copy(Math.sin(x * 0.05 + Math.sin(z * 0.031) * 2) > 0.2 ? gA : gB)"); expect(e).toContain("const g1 = gA, g2 = gB"); });
});

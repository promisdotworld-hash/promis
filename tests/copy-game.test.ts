// @ts-nocheck
/* 12 Dec 2026, the owner: "Build one like this" makes an exact copy of the showcase game, with the creator's own 3D hero. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { copyFiles, copyOf, withCopyHero, isCopyable, copyHasHero, absolutePaths, ownName } from "@/lib/creation/copy-game";
import { WORLDS } from "@/lib/catalog";
const local = (async (u) => { const m = /\/games\/(.+)$/.exec(String(u)); return new Response(fs.readFileSync("public/games/" + m[1], "utf8"), { status: 200 }); });
describe("Build one like this: an exact copy with your own hero", () => {
  it("every showcase world that runs on the engine can be copied, and its card says so", () => {
    for (const id of ["kaizen", "spellshot", "shattermoon", "vesper", "emberwake", "spirebreak"]) { expect(isCopyable(id), id).toBe(true); expect(WORLDS.find((w) => w.id === id)?.like, id).toBe(id); }
  });
  it("Kaizen is copied line for line, its models loaded from promis.world, then played with the project's own hero", async () => {
    const f = await copyFiles("kaizen", "My Kaizen", local), code = f["assets/js/game.js"], src = fs.readFileSync("public/games/kaizen.game.js", "utf8");
    expect(code).toContain(ownName(absolutePaths(src), "kaizen", "My Kaizen", "copy")); expect(code).not.toMatch(/["'`]\.\/(?!promis-game\.js)/); expect(code).toContain('"https://promis.world/games/nextlevel/kaito.glb"');
    expect(copyOf(f)).toMatchObject({ of: "kaizen", kind: "kit" }); expect(copyHasHero("kaizen")).toBe(true);
    const h = withCopyHero(f, "assets/3d/w-character.glb"); expect(h["assets/js/game.js"]).not.toContain("nextlevel/kaito.glb"); expect(h["assets/js/game.js"]).toContain('"assets/3d/w-character.glb"');
    const h2 = withCopyHero(h, "assets/3d/w-character-2.glb"); expect(h2["assets/js/game.js"]).toContain('"assets/3d/w-character-2.glb"'); /* swapped again later */
    expect(withCopyHero(f, "https://evil.example/x.glb")).toBeNull();
  });
  it("a config game is the showcase's own config, its player played by the project's hero", async () => {
    const f = await copyFiles("shattermoon", "Moon", local), code = f["assets/js/game.js"];
    expect(code).toContain("const SHOWCASE = {"); expect(code).toContain("const HERO = null;");
    const h = withCopyHero(f, "assets/3d/w-character.glb"); expect(h["assets/js/game.js"]).toContain('const HERO = "assets/3d/w-character.glb";');
    expect(fs.existsSync("public/games/shattermoon.config.js")).toBe(true);
  });
  it("the director makes the copy in one step and then the hero, never a planned world", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d).toMatch(/if \(like && isCopyable\(like\) && sameText && !copyOf\(cur\)/); expect(d).toContain('case "copy.hero"'); expect(d).toMatch(/"model3d\.fromImage", "Making your own hero in 3D"/);
  });
});
describe("a copy is the creator's own game", () => {
  it("the showcase's name becomes theirs everywhere the player reads it, and its save is its own", async () => {
    const m = await copyFiles("shattermoon", "Prismgate", local, "prj_abc123"), k = await copyFiles("kaizen", "Stormfall", local, "prj_abc123");
    expect(m["assets/js/game.js"].split("\n").slice(1).join("\n")).not.toMatch(/Shattermoon/); expect(m["assets/js/game.js"]).toContain('title: "Prismgate"');
    const kb = k["assets/js/game.js"].split("\n").slice(1).join("\n"); expect(kb).not.toMatch(/Kaizen|KAIZEN/); expect(kb).toContain("STORMFALL"); expect(kb).toContain('"kaizen-stormborn-1-prjabc123"');
    expect(kb).toContain("https://promis.world/games/kaizen/"); /* the paths to its models are untouched */
    const { compiles } = await import("@/lib/creation/code-edit"); expect(compiles(m["assets/js/game.js"])).toBeNull(); expect(compiles(k["assets/js/game.js"])).toBeNull();
  });
});
describe("the showcase's own text is a copy; your own words are your own game in its style", () => {
  it("the director copies only when the text is the showcase's own, and otherwise builds a new game told the style", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d).toMatch(/const sameText = !!idea0 && norm\(asked\) === norm\(idea0\)/);
    expect(d).toMatch(/if \(like && isCopyable\(like\) && sameText && !copyOf\(cur\)/);
    expect(d).toMatch(/as a new game of its own with its own world, story, names and characters/);
    const c = fs.readFileSync("src/components/Composer.tsx", "utf8"); expect(c).toContain("Your own game in the style of");
  });
});

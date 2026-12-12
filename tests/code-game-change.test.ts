// @ts-nocheck
/* 12 Dec 2026, the owner: "den ska ju kunna ändras och utvecklas". A copy of a showcase game and a block world are changed by words:
   exact edits that must match once and still compile, or nothing changes. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { applyEdits, compiles, editGame } from "@/lib/creation/code-edit";
import { copyFiles } from "@/lib/creation/copy-game";
import { blockWorldFiles } from "@/lib/creation/blockworld";
const local = (async (u) => { const m = /\/games\/(.+)$/.exec(String(u)); return new Response(fs.readFileSync("public/games/" + m[1], "utf8"), { status: 200 }); });
describe("changing a code game by words", () => {
  it("edits apply only when each matches once", () => {
    expect(applyEdits("a b c", [{ find: "b", replace: "B" }])).toEqual({ ok: true, code: "a B c" });
    expect(applyEdits("a b b", [{ find: "b", replace: "B" }]).ok).toBe(false); expect(applyEdits("a", [{ find: "z", replace: "y" }]).ok).toBe(false);
  });
  it("the copies and block worlds compile as they are, and a broken change is refused", async () => {
    for (const id of ["kaizen", "shattermoon", "spellshot", "vesper"]) { const f = await copyFiles(id, "T", local); expect(compiles(f["assets/js/game.js"]), id).toBeNull(); }
    expect(compiles(blockWorldFiles("a minecraft game", "C", 3, "r")["assets/js/game.js"])).toBeNull();
    expect(compiles("const a = {;")).not.toBeNull();
  });
  it("a config copy carries its own config, so the model can change it; a good change lands, a bad one leaves the game as it was", async () => {
    const f = await copyFiles("shattermoon", "Moon", local), code = f["assets/js/game.js"]; expect(code).toContain("const SHOWCASE = {"); expect(code).not.toMatch(/["'`]\/games\//);
    const t = code.match(/title: "[^"]+"/)[0];
    const good = await editGame(code, "rename the game to Moonfall", { kind: "config", title: "Moon", sink: [], write: async () => ({ edits: [{ find: t, replace: 'title: "Moonfall"' }], said: "The game is called Moonfall now." }) });
    expect(good.ok).toBe(true); expect(good.code).toContain('title: "Moonfall"');
    const bad = await editGame(code, "break it", { kind: "config", title: "Moon", sink: [], write: async () => ({ edits: [{ find: t, replace: 'title: "X", {' }], said: "x" }) });
    expect(bad.ok).toBe(false);
  });
  it("the director changes a copy or a block world in one step instead of making a new world", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d).toContain("if (!bp && isCodeGame(files)) { await changeCodeGame("); expect(d).toContain("if (isCodeGame(cur) && !blueprintOf(cur)) { await changeCodeGame(");
  });
});

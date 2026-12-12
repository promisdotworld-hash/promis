import { describe, it, expect } from "vitest";
import { withLoaderWait } from "@/lib/loader-wait";
import fs from "node:fs";
describe("game pages stay dark until the loading screen is up", () => {
  it("adds the wait to a game page once, at the top of the head", () => {
    const page = `<!doctype html><html><head><title>Odalys</title></head><body><div id="game"></div><script type="module" src="assets/js/game.js"></script></body></html>`;
    const out = withLoaderWait(page); expect(out.indexOf("pl-wait")).toBeLessThan(out.indexOf("<title>")); expect(withLoaderWait(out)).toBe(out);
  });
  it("leaves pages without a game alone", () => { const p = `<html><head></head><body><h1>About</h1></body></html>`; expect(withLoaderWait(p)).toBe(p); });
  it("the engine lifts the wait when its loading screen is up, and always lets it go", () => {
    const e = fs.readFileSync("engine/src/0-loader.js", "utf8"); expect(e).toMatch(/appendChild\(el\); plUnwait\(\)/);
    expect(fs.readFileSync("engine/src/4-interface.js", "utf8")).toMatch(/if \(!L\) plUnwait\(\)/);
  });
});

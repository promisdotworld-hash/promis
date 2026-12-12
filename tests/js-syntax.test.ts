import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { jsSyntaxError, brokenFile } from "@/lib/edits";

describe("a script cut off or broken is never saved as the game", () => {
  it("accepts whole modules: imports, exports, top-level await, classes", () => {
    expect(jsSyntaxError(`import { kit } from "./promis-game.js";\nimport "./x.js";\nconst a = await kit.model("a.glb");\nexport default class G { m() { return 1; } }\nexport const b = 2;\nexport { a as c };`)).toBeNull();
    if (fs.existsSync("tests/fixtures-pellora.game.js.txt")) expect(jsSyntaxError(fs.readFileSync("tests/fixtures-pellora.game.js.txt", "utf8"))).toBeNull();
  });
  it("catches a file cut off by the token limit and a broken edit", () => {
    expect(jsSyntaxError(`import { kit } from "./promis-game.js";\nfunction spawn(x) {\n  if (x > 2) {\n    kit.burst(`)).toBeTruthy();
    expect(brokenFile("assets/js/game.js", `const a = 1;\nconst a = 2;`)).toBe(true);
    expect(brokenFile("assets/js/game.js", `const a = { b: 1 };\nconsole.log(a.b);`)).toBe(false);
  });
  it("never runs the code it checks", () => { (globalThis as Record<string, unknown>).__ran = false; expect(jsSyntaxError(`globalThis.__ran = true;`)).toBeNull(); expect((globalThis as Record<string, unknown>).__ran).toBe(false); });
});

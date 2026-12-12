import { describe, expect, it } from "vitest";
import { applyEdits, brokenFile, looksLikeEdits, repairFiles } from "../src/lib/edits";

const css = ".eyebrow{color:#595959;margin-bottom:24px}\n.js [data-reveal]{opacity:0}\n.js [data-reveal].is-in{opacity:1}\nbody{margin:0}\n";
const answer = `I traced the cause. The end state needs more weight.

<<<<<<< SEARCH
.js [data-reveal].is-in{opacity:1}
=======
html.js [data-reveal].is-in{opacity:1}
>>>>>>> REPLACE
<<<<<<< SEARCH
.eyebrow{color:#595959;margin-bottom:24px}
=======
.eyebrow{color:#595959;margin-bottom:24px;display:block}
>>>>>>> REPLACE`;

describe("edit blocks", () => {
  it("applies blocks even when the model explains itself first", () => {
    const out = applyEdits(css, answer);
    expect(out).toContain("html.js [data-reveal].is-in{opacity:1}");
    expect(out).toContain("display:block");
    expect(out).toContain("body{margin:0}");
  });
  it("never takes an answer with edit blocks for a whole file", () => {
    expect(looksLikeEdits(answer)).toBe(true);
    expect(brokenFile("assets/css/styles.css", answer)).toBe(true);
    expect(brokenFile("assets/css/styles.css", css)).toBe(false);
    expect(brokenFile("index.html", "<!doctype html><html></html>")).toBe(false);
    expect(brokenFile("index.html", "Here is the page you asked for")).toBe(true);
  });
  it("mends a stylesheet that was saved as edit notes, from the last whole version", () => {
    const { files, fixed } = repairFiles({ "assets/css/styles.css": answer, "index.html": "<html></html>" }, [{ "assets/css/styles.css": answer }, { "assets/css/styles.css": css }]);
    expect(fixed).toEqual(["assets/css/styles.css"]);
    expect(files["assets/css/styles.css"]).toContain("display:block");
    expect(files["assets/css/styles.css"]).not.toContain("SEARCH");
  });
  it("keeps the whole earlier file when the blocks no longer fit", () => {
    const { files } = repairFiles({ "assets/css/styles.css": answer }, [{ "assets/css/styles.css": "body{margin:0}\n" }]);
    expect(files["assets/css/styles.css"]).toBe("body{margin:0}\n");
  });
});

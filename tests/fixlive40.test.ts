/* FIXLIVE40: the live kart test on checkpoint-40. Candy came from our own prompt's example, the race had two HUDs that disagreed,
   the first look was grass, a track theme was read from "Startrakan" and from the English word "is", and the models were made one at a time. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { trackTheme } from "@/lib/stage/track";
import { instantStage } from "@/lib/creation/instant";

/* Theme words that, inside an example in a model-facing prompt, prime every world toward one theme. */
const THEME = /\b(candy|candies|cake|lollipops?|gumdrops?|gingerbread|wizards?|pirates?|castles?|villages?|farms?|dragons?|mushrooms?|unicorns?|marzipan)\b/i;
/* Where a theme word is a rule about that word itself, not an example to copy (checked by hand, FIXLIVE40). */
const ALLOW: RegExp[] = [
  /candy \(only for a world literally made of sweets\)/, /candy only for a world/, /No default village, no farms/, /no default village, no generic fantasy, no wizards, farms/,
  /no island, no village, no open meadow/, /never a jeep by a village it does not have/, /'village', 'water'/, /stands in the village/, /statue.* in the village/,
  /New on the old farm/, /sweet field/, /pirate town|pirate tavern/, /castles, ruins/, /small village I can walk around/, /floating islands under a shattered moon/,
  /\|candy\. A raised walkable form/, /people walking where the world has people/, /biscuit \(baked gingerbread\)/ /* a surface's definition, not an example */,
];
function examples(dir: string): { at: string; text: string }[] {
  const out: { at: string; text: string }[] = [];
  const walk = (d: string) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.ts$/.test(f) && !/\.test\./.test(f)) scan(p); } };
  const scan = (p: string) => {
    const src = ts.createSourceFile(p, fs.readFileSync(p, "utf8"), ts.ScriptTarget.Latest, true);
    const v = (n: ts.Node) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) {
        const t = n.getText();
        /* an example inside a prompt: a long sentence for the model with "e.g.", "such as", "like", a quoted sample or a parenthesised list */
        if (t.length > 70 && /\b(you|never|write|give|each|the)\b/.test(t) && /(e\.g\.|such as|for example|\(\\?"|\("|\(a |\(an |\(the |, like )/.test(t)) {
          const m = THEME.exec(t);
          if (m && !ALLOW.some((a) => a.test(t))) out.push({ at: `${p}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, text: t.slice(Math.max(0, m.index - 60), m.index + 60) });
        }
      }
      ts.forEachChild(n, v);
    };
    v(src);
  };
  walk(dir);
  return out;
}

describe("FIXLIVE40", () => {
  it("no model-facing prompt in the creation path uses a themed example (live: 'Candy Mountain Grand Prix' made every kart world candy)", () => {
    const found = [...examples("src/lib/creation"), ...examples("src/lib/visual"), ...examples("src/lib/review")].filter((f) => !/catalog|seed|bench|engine-registry/.test(f.at));
    expect(found.map((f) => `${f.at}: ${f.text}`)).toEqual([]);
  });

  it("the vision's title instruction carries no themed example", () => {
    const v = fs.readFileSync("src/lib/creation/vision.ts", "utf8");
    const schema = v.slice(v.indexOf("title: {"), v.indexOf("logline:"));
    expect(schema).not.toMatch(/candy|Candy/);
  });

  it("the kart race panel gives way to the game's own HUD, and the code can read and set the laps (one source of truth)", () => {
    const kart = fs.readFileSync("engine/src/99998k-kart.js", "utf8"), api = fs.readFileSync("engine/src/99999k-play-api.js", "utf8"), doc = fs.readFileSync("src/lib/creation/play-api.ts", "utf8");
    expect(kart).toMatch(/codeOwns = !!globalThis\.__pkPlayHud/);
    expect(kart).toMatch(/if \(hud && !codeOwns\) hud\.innerHTML/);
    expect(kart).toMatch(/setLaps\(n\)/);
    expect(api).toMatch(/get race\(\)/);
    expect(doc).toMatch(/G\.race ->/);
  });

  it("track themes are read from whole words: 'Startrakan' is no space track and the English 'is' is no snow", () => {
    expect(trackTheme("Startrakan under en båge, glödande lava")).toBe("lava");
    expect(trackTheme("the track is fast and loud")).toBe("meadow");
    expect(trackTheme("isig bana i vinter")).toBe("snow");
    expect(trackTheme("a race among the stars")).toBe("space");
  });

  it("the first look lays the plan's own stage: a kart plan is a track, not a field", () => {
    expect(instantStage({ prompt: "kart", stage: "track" })).toBe("track");
    expect(instantStage({ prompt: "x", framing: "vertical" })).toBe("tower");
    expect(instantStage({ prompt: "x", framing: "open" })).toBeNull();
  });

  it("the model step starts and polls every thing at once, with the cap reserved for the others started in the same tick", () => {
    const p = fs.readFileSync("src/lib/visual/produce.ts", "utf8");
    expect(p).toMatch(/export const PRODUCE_AT_ONCE = \d/);
    expect(p).toMatch(/await Promise\.all\(Array\.from\(\{ length: Math\.min\(PRODUCE_AT_ONCE/);
    expect(p).toMatch(/committedUsd\(st, gens, env, g\.id\) \+ reserved\(g\.id\)/);
  });
});

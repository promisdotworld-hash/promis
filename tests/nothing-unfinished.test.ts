/* Nothing unfinished is shown in a world: no plain block or hologram for a thing without its model, no egg for a foe, no camera inside a tree
   crown in the creation cameras, the online pill clear of every other control, and the world's own house and tower for an idea with no known theme. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { ownTheme, firstGeneration } from "@/lib/visual/library";

const W = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"), FP = fs.readFileSync("engine/src/99991-first-play.js", "utf8"), BR = fs.readFileSync("engine/src/995-break.js", "utf8"), SE = fs.readFileSync("engine/src/99999f-session.js", "utf8"), CO = fs.readFileSync("engine/src/99998-composer.js", "utf8");
const fn = (src: string, name: string) => { const i = src.indexOf(`function ${name}(`); let d = 0, j = src.indexOf("{", i); for (let k = j; k < src.length; k++) { if (src[k] === "{") d++; else if (src[k] === "}" && --d === 0) return src.slice(i, k + 1); } return ""; };

describe("nothing unfinished is shown", () => {
  it("a thing without its model waits unseen in every world; no hologram is ever put on a stand-in", () => {
    expect(W).toMatch(/if \(!m && \(asset\.route === "generate" \|\| asset\.route === "library"\) && !\[[^\]]*\]\.includes\(kind\)\) \{ if \(typeof bpwCritter === "function" && typeof pkBeastWord === "function" && !BPW_BUILDING\.test\(.*?\) && pkBeastWord\(.*?\)\) \{ m = bpwCritter\(/); expect(W).toMatch(/\} else \{ m = new THREE\.Group\(\); m\.userData\.placeholder = t\.family \|\| kind; m\.userData\.unseen = true; \}/); /* C4: fixer 9 lets an animal not made yet stand in as a small living creature; anything else still waits unseen */ expect(W).not.toMatch(/else if \(!horizonMode\) bpwHolo\(m\)/); expect(W.match(/bpwHolo\(/g)!.length).toBe(1); /* only its own definition is left */
  });
  it("a first play's foes stand in as one of Promis's own creatures, never an egg, until the world's own is made", () => {
    expect(FP).toMatch(/PKFP_STANDIN_FOES = \["https:\/\/promis\.world\/games\/spirebreak\/grimble\.glb"/); expect(FP).toMatch(/api\.swap\(null\)\.then\(\(n\) => \{ if \(!api\.foeMade\) return api\.standIn\(\)/); expect(FP).toMatch(/for \(const f of foes\) if \(f\.shape\) f\.shape\.visible = false/);
    for (const u of ["grimble", "minion-red"]) expect(fs.existsSync(`public/games/spirebreak/${u}.glb`), u).toBe(true);
  });
  it("a creation camera inside a tree crown is set just outside it", () => { const push = new Function("PK_SOFT", `${fn(BR, "pkSoftPush")}; return pkSoftPush;`)([[0, 6, 0, 3, null]]) as (p: { x: number; y: number; z: number }) => boolean;
    const p = { x: 0.5, y: 6.2, z: 0.3 }; expect(push(p)).toBe(true); expect(Math.hypot(p.x, p.y - 6, p.z)).toBeGreaterThan(3.3); const q = { x: 10, y: 6, z: 0 }; expect(push(q)).toBe(false); expect(q.x).toBe(10); expect(CO).toMatch(/pkSoftPush\(c\.position\)/); });
  it("the online pill sits under the goal card on the left, clear of the top row, the top centre, the quests and the ability bar", () => { const top = new Function(`${fn(SE, "pksPillTop")}; return pksPillTop;`)() as (b: number, h: number) => number;
    expect(top(214, 800)).toBe(222); expect(top(0, 800)).toBe(84); expect(top(900, 800)).toBe(650); expect(top(214, 800) + 30).toBeLessThan(800 - 110); /* above the ability bar (bottom 16 px, about 64 px tall) */
    expect(SE).toMatch(/el\.className = "pk-online"; el\.style\.cssText = "position:fixed;left:16px;top:84px/); expect(SE).not.toMatch(/left:50%;top:calc\(env\(safe-area-inset-top,0px\) \+ 14px\)/); });
  it("an idea with no known theme gets its own house and tower from its own words, and a different idea gets different ones", () => {
    const a = ownTheme("A village on the back of a sky-whale: wind-chime towers and barnacle huts"), b = ownTheme("old stone ruins and brass machines"); expect(a.id).not.toBe(b.id); expect(a.kinds.tower).toMatch(/wind-chime tower/); expect(a.kinds.house).toMatch(/barnacle house/); expect(b.kinds.tower).toMatch(/^a tower of this place/);
    expect(typeof firstGeneration).toBe("function"); });
});

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { falQueue } from "@/lib/creation/fal3d";
import { VisualAnalysis } from "@/lib/visual/schema";
import fix from "./fixtures/visual-anime.json";

const bpw = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
describe("a world builds in front of the player, forward only, with one yes", () => {
  it("the real grass comes with the land, then the hero, then the water and the rest around them", () => {
    const at = (re: RegExp) => bpw.search(re);
    expect(at(/stage\.grass\(\{ heightAt: H, radius: 34/)).toBeGreaterThan(at(/B\.event\("APPLY_TERRAIN_MATERIAL"/));
    expect(at(/stage\.grass\(\{ heightAt: H, radius: 34/)).toBeLessThan(at(/const hero = await kit\.character/));
    expect(at(/B\.event\("PLAYER_POSSESSION_READY"/)).toBeLessThan(at(/stage\.water\(m, W\.color/));
    expect(bpw.match(/stage\.grass\(/g)).toHaveLength(1);
  });
  it("a thing still being made is never a plain box and only a hologram is not solid: a Promis model of its kind in anime and toon, a hologram otherwise", () => {
    expect(bpw).toContain('if (!m.userData.holo && (kind !== "lantern" || '); expect(bpw).toContain('phys.add(m); /* a lantern on a post stands in the way like any post'); /* round 8: a stand-in house is solid (the hero never walks into it); only a hologram is not */
    expect(bpw).toMatch(/BPW_KAIZEN\[kind\]/); expect(bpw).not.toMatch(/else if \(!horizonMode\) bpwHolo\(m\)/); /* no hologram is put on a stand-in any more: a Promis model of its kind, the drawn building, or nothing */ expect(bpw).toMatch(/q\.castShadow = !m\.userData\.holo/);
  });
  it("the world's own hero takes over from the stand-in when it is made", () => {
    expect(bpw).toMatch(/ctl\.setCharacter\(h2\)/); expect(bpw).toMatch(/IMPORT_MODEL", "hero"/);
  });
  it("an approval is seen at once, and a world said yes to makes its own models without a second question", () => {
    const creator = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(creator).toMatch(/const approve = async \(j: JobV\) => \{ setBusy\("Starting"\); setErr\(null\); setShown\(null\); setDismissed/);
    const jobs = fs.readFileSync("src/app/api/creation/[id]/jobs/[job]/route.ts", "utf8");
    expect(jobs).toMatch(/advance\(j, got\.project, \{ pay: charge,/); expect(jobs).toMatch(/if \(!\(models && !j\.short\) && \(!b\.success \|\| !b\.data\.approve\)\)/);
    expect(fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8")).toMatch(/advance\(j, project, \{ pay: charge,/);
    expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/\(gate\.cap === "world\.models" \|\| gate\.cap === "world\.paint"\) && o\.pay/);
  });
  it("a world already watched opens built on a reload or back and forward", () => {
    const lab = fs.readFileSync("src/components/lab/Lab.tsx", "utf8"); expect(lab).toMatch(/instant=\{!construct && seenBuilt\}/); expect(lab).toMatch(/seenBuilt = builtSeen >= 0 \|\| \(firstShown\.current > 0 && shownN > firstShown\.current\)/); /* a new version of a world already watched opens built (it was rebuilt from empty on every change) */ expect(fs.readFileSync("src/lib/validate.ts", "utf8")).toMatch(/PROMIS_CONSTRUCT=\$\{o\.instant \? "false" : "true"\}/); expect(lab).toMatch(/localStorage\.setItem\(`promis:built:\$\{id\}`/);
  });
  it("never calls fal: Promis does not use it, so not a cent can go there", async () => { let called = false;
    const f = (async () => { called = true; return new Response("{}"); }) as typeof fetch;
    await expect(falQueue("fal-ai/trellis", {}, { FAL_KEY: "k", PROMIS_FAL: "off" }, f)).rejects.toThrow(/does not use fal/); expect(called).toBe(false);
  });
  it("a style answered in words is read as its summary, not a failed plan", () => {
    const a = VisualAnalysis.safeParse({ ...(fix as object), style: "anime, cel-shaded", lighting: "golden" }); expect(a.success).toBe(true); expect(a.data!.style.summary).toBe("anime, cel-shaded");
  });
  it("a retry that worked does not keep showing its first error", () => {
    expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/if \(s\.error && \["applied", "done", "validated", "asset-ready", "client"\]\.includes\(s\.state\)\) s\.error = undefined/);
  });
});
describe("after the live Tidewatch test", () => {
  it("a long stand-in (a bridge) is fitted by its length, not blown up to its length in height", () => {
    expect(bpw).toMatch(/BPW_TALL = new Set\(\[/); expect(bpw).toMatch(/else if \(!BPW_TALL\.has\(kind\)\) \{ const bb = new THREE\.Box3\(\)\.setFromObject\(s2\)/);
  });
  it("work still running when the page is left carries on after a reload", () => {
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/!resumed\.current\.has\(j\.id\)\) \{ resumed\.current\.add\(j\.id\); void drive\(j\); \}/);
  });
  it("the staging stage has a ground in the look of the world, not a pale void", async () => {
    const { stagingLook, stagingFiles } = await import("@/lib/creation/staging");
    expect(stagingLook("a green valley").ground).toBe("#6f8f58"); expect(Object.values(stagingFiles("a green valley", "V")).join("")).toMatch(/PlaneGeometry\(4000, 4000\)/);
  });
});
describe("after the second live test (models made, but not seen)", () => {
  it("a model is asked for alone: the world's scene is never in it, and Tripo makes it from words", async () => {
    const { wordsPicturePrompt } = await import("@/lib/visual/produce");
    const lock = { engineArt: "anime", rules: ["Style: a fishing town with a red lighthouse on a lagoon.", "Fidelity: stylized.", "Shapes: rounded, soft.", "Palette: sky #9cf.", "Light: golden, soft shadows."], brief: "Style: a fishing town with a red lighthouse" } as never;
    const p = wordsPicturePrompt({ id: "w-hero", prompt: "Mio, a young lighthouse keeper", kind: "hero", kind3d: "character", provider: "tripoV31", height: 1.8, hero: true, uses: [] } as never, lock);
    expect(p).toMatch(/^A single character: Mio/); expect(p).not.toMatch(/fishing town|lighthouse on a lagoon|golden/); expect(p).toMatch(/no scenery/);
    const prod = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(prod).toContain("startModelFromWords(g, tripoPrompt(g, lock), env, f)"); expect(prod).not.toContain("falQueue("); /* Tripo makes it from words: no picture, no cut-out */
  });
  it("a made model replaces its stand-in in the running world (the cache is matched by file, as the game resolved it)", () => {
    expect(bpw).toMatch(/const file = "\/" \+ ref\.split\("\/"\)\.pop\(\); for \(const k of \[\.\.\.MODELS\.keys\(\)\]\) if \(k\.endsWith\(file\)\)/);
    expect(bpw).toMatch(/const tail = "\/" \+ heroGen\.split\("\/"\)\.pop\(\)/);
  });
  it("a Director world never shows the classic 'models are not made yet' card, and its made models are the project's assets", () => {
    expect(fs.readFileSync("src/components/lab/Lab.tsx", "utf8")).toMatch(/asks3d = gameSrc\.includes\("PROMIS_3D"\) && !files\["world\/blueprint\.json"\]/);
    expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/source: "visual-world", references: \[\]/);
  });
});
describe("play as another hero", () => {
  it("changes the hero where the game reads it (the blueprint file and the one inside game.js)", async () => {
    const { withHero, worldFiles, blueprintOf } = await import("@/lib/visual/world");
    const bp = { version: 1, structures: [], props: [], vegetation: [], hero: { asset: { route: "generate", prompt: "x", provider: "tripoV31", status: "planned", ref: "assets/3d/w-hero.glb" }, height: 1.8 } } as never;
    const files = { "world/blueprint.json": JSON.stringify(bp), "assets/js/game.js": `const BLUEPRINT = ${JSON.stringify(bp)};\nkit.go();` };
    const out = withHero(files, "https://promis.world/games/nextlevel/raiko.glb")!;
    expect(JSON.parse(out["world/blueprint.json"]).hero.asset).toEqual({ route: "library", ref: "https://promis.world/games/nextlevel/raiko.glb" });
    expect(blueprintOf({ "assets/js/game.js": out["assets/js/game.js"] })!.hero.asset).toEqual({ route: "library", ref: "https://promis.world/games/nextlevel/raiko.glb" }); expect(out["assets/js/game.js"]).toMatch(/kit\.go\(\);$/);
    expect(withHero({ "index.html": "x" }, "r")).toBeNull(); void worldFiles;
  });
  it("Raiko is one of Promis's own heroes, with a picture, and can be played as from Assets", async () => {
    const { LIBRARY } = await import("@/lib/visual/blueprint"); expect(LIBRARY.some((l) => l.kind === "hero" && l.ref.endsWith("/raiko.glb"))).toBe(true);
    expect(fs.existsSync("public/games/nextlevel/raiko.glb")).toBe(true); expect(fs.existsSync("public/thumbs/raiko.webp")).toBe(true);
    expect(fs.readFileSync("src/components/lab/WorldHud.tsx", "utf8")).toMatch(/m\.kind === "hero" && <button type="button" onClick=\{\(\) => onHero\(m\.ref, m\.name\)\}/);
  });
});
describe("build from a picture on /create", () => {
  it("the composer takes pictures (button, drop, paste), sends them to the Visual Intelligence Engine and opens the built world", () => {
    const c = fs.readFileSync("src/components/Composer.tsx", "utf8");
    expect(c).toMatch(/onDrop=\{\(e\) => \{ if \(!e\.dataTransfer\.files\.length\) return;/); expect(c).toMatch(/onPaste=/); expect(c).toMatch(/fetch\("\/api\/visual"/); expect(c).toMatch(/aria-label="Build from a picture"/);
    expect(c).toMatch(/disabled=\{c\.busy \|\| \(c\.prompt\.trim\(\)\.length < 3 && !c\.images\.length\)\}/);
  });
  it("a world from a picture gets its own models as a Director job the Lab runs at once, paid from the credits", () => {
    const v = fs.readFileSync("src/app/api/visual/route.ts", "utf8"); expect(v).toMatch(/cap: "world\.models"/); expect(v).toMatch(/j\.versionBefore = 0; j\.state = "running"/);
  });
});
describe("players and creators", () => {
  it("a player's loading screen loads a game: no building words (building is the creator's, in the Lab)", () => {
    const l = fs.readFileSync("engine/src/0-loader.js", "utf8"); expect(l).not.toMatch(/Building \$\{name|Laying the rock|Waking the crystal/); expect(l).toMatch(/const STEPS = \["Loading"/);
  });
  it("only the Lab builds in front of you or offers creation cameras; a published game never turns them on by itself", () => {
    const c = fs.readFileSync("engine/src/99998-composer.js", "utf8"); expect(c).toMatch(/if \(!this\.keysOn \|\|/);
    expect(bpw).toMatch(/const live = o\.construct != null \? !!o\.construct : !!globalThis\.PROMIS_CONSTRUCT/);
  });
});
describe("after placing a character live", () => {
  it("placing a thing never reloads the running world into a rebuild: the shown version decides how it opens", () => {
    const lab = fs.readFileSync("src/components/lab/Lab.tsx", "utf8"); expect(lab).toMatch(/const shownN = Number\(baseKey\.current\.split\(":"\)\.pop\(\)\) \|\| 0;/); expect(lab).not.toMatch(/instant[=:] ?\{?!construct && builtSeen >= project\.current/);
  });
  it("Assets shows Promis's whole cast, with pictures, and the world's own models with their drawings", async () => {
    const { LIBRARY } = await import("@/lib/visual/blueprint"); for (const n of ["kaito", "ren", "tide", "vor", "thorn", "raiko"]) { expect(LIBRARY.some((l) => l.kind === "hero" && l.ref.endsWith(`/${n}.glb`))).toBe(true); expect(fs.existsSync(`public/thumbs/${n}.webp`)).toBe(true); }
    expect(fs.readFileSync("src/components/lab/WorldHud.tsx", "utf8")).toMatch(/a\.thumb \? <img src=\{a\.thumb\}/); expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/thumb: it\?\.picture/);
  });
});
describe("a brief written in markdown", () => {
  it("names the world in one clean line, and the game file stays valid code", async () => {
    const { titleOf } = await import("@/lib/title"); const { nameFrom } = await import("@/lib/fallback"); const { worldFiles } = await import("@/lib/visual/world");
    const brief = "# EMERALD ADVENTURE\n## Ultra-Premium Stylized 3D Action Platformer\n### Reference-Locked Game Generation\n\nCreate a complete game.";
    expect(titleOf(brief)).toBe("Emerald Adventure"); expect(nameFrom(brief)).toBe("Emerald Adventure"); expect(nameFrom("Tidewatch: a small anime fishing town")).toBe("Tidewatch");
    const bp = { version: 1, structures: [], props: [], vegetation: [], hero: { asset: { route: "library", ref: "x" }, height: 1.8 } } as never;
    const js = worldFiles(bp, brief, null as never)["assets/js/game.js"]; expect(js.split("\n")[0]).toMatch(/^\/\/ Emerald Adventure: a world built/);
    expect(() => new Function(js.replace(/^import .*$/m, "").replace(/await kit\.blueprintWorld\(BLUEPRINT\);/, ""))).not.toThrow();
  });
});
describe("a world whose name broke its own first line", () => {
  it("is repaired where it is served: one clean comment, the code after it untouched", async () => {
    const { repairWorldHeader } = await import("@/lib/visual/world");
    const broken = "// # EMERALD ADVENTURE\n## Ultra-Premium Stylized 3D Action Plat: a world built by the Promis Visual Intelligence Engine from a reference image.\n// edit it\n/* PROMIS_3D {} */\nimport { kit } from \"./promis-game.js\";\nconst BLUEPRINT = {};\nawait kit.blueprintWorld(BLUEPRINT);\n";
    const fixed = repairWorldHeader(broken); expect(fixed.split("\n")[0]).toBe("// Emerald Adventure: a world built by the Promis Visual Intelligence Engine."); expect(fixed).toContain("/* PROMIS_3D {} */\nimport { kit }");
    const fine = "// Kaizen valley: a world.\n// edit it\nimport { kit } from \"./promis-game.js\";\nconst BLUEPRINT = {};\n"; expect(repairWorldHeader(fine)).toBe(fine);
    expect(fs.readFileSync("src/lib/validate.ts", "utf8")).toMatch(/promis-frame-error/); expect(fs.readFileSync("src/components/lab/Creator.tsx", "utf8")).toMatch(/The world could not start/);
  });
});

describe("a world that runs is not called broken, and Repair never rebuilds it blind", () => {
  it("passing browser complaints are not start errors", () => {
    const v = fs.readFileSync("src/lib/validate.ts", "utf8"); expect(v).toMatch(/PROMIS_BENIGN=\/pointer \?lock/);
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/!started\.current && !\/pointer \?lock/);
  });
  it("Repair writes the world again from its own blueprint", () => {
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/action="Repair it" onAction=\{\(\) => void repair\(\)\}/); expect(c).toMatch(/\/api\/creation\/\$\{projectId\}\/repair/);
    const r = fs.readFileSync("src/app/api/creation/[id]/repair/route.ts", "utf8"); expect(r).toMatch(/worldFiles\(bp, project\.name, project\.visual\?\.lock\)/); expect(r).toMatch(/readScene\(v\.files\)/);
  });
  it("a stand-in hero is offered to explore with until the world's own hero is made", () => {
    const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(e).toMatch(/PLAYER_POSSESSION_READY", "hero", \{ standIn:/);
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/Explore now with a stand-in hero/); expect(c).toMatch(/Your own hero is made and has taken over/);
  });
});

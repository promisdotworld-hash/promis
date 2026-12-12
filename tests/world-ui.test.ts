import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { composePreview } from "@/lib/validate";

const eng = fs.readFileSync("engine/src/99998-composer.js", "utf8"), frame = fs.readFileSync("src/components/lab/WorldFrame.tsx", "utf8"), hud = fs.readFileSync("src/components/lab/WorldHud.tsx", "utf8"), lab = fs.readFileSync("src/components/lab/Lab.tsx", "utf8"), cr = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
describe("the world is the interface", () => {
  it("the Lab opens a Director world full screen, building in view, with a way back to the classic layout", () => {
    expect(lab).toContain('const world = layout === "world" && creating'); expect(lab).toContain("<WorldFrame"); expect(lab).toContain('localStorage.setItem("promis:lab-layout", l)');
    expect(lab).toContain('construct={construct || (world && !!files["world/blueprint.json"] ? 1 : 0)} instant={!construct && seenBuilt}'); expect(lab).toMatch(/promis:built:/); /* a world builds itself in front of the creator, never behind a loading screen */
  });
  it("has exactly the session dock (Promis, World, Assets, Play), measured, and rests it in Play", () => {
    const labels = [...frame.matchAll(/label: "([A-Za-z]+)", icon/g)].map((m) => m[1]); expect(labels).toEqual(["Promis", "World", "Assets", "Play"]);
    expect(frame).toContain('setProperty("--hud-reserve"'); expect(frame).toContain("setRest(true)");
  });
  it("Play waits for the hero: before it is ready it says so and the camera flies free", () => {
    expect(frame).toContain("if (ready.character) { onMode(\"play\"); return; }"); expect(cr).toContain('PLAYER_POSSESSION_READY'); expect(fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8")).toContain('B.event("PLAYER_POSSESSION_READY"');
  });
  it("a spectator camera flies freely: WASD, mouse look, Space up, Shift down, wheel speed", () => {
    expect(eng).toContain('mode === "spectator"'); expect(eng).toContain("requestPointerLock"); expect(eng).toContain('K.has("Space")'); expect(eng).toContain('K.has("ShiftLeft")'); expect(eng).toContain("this.fly.speed = Math.min(240");
  });
  it("nothing built yet: a live staging stage, labelled, never a black screen; a new project starts through the Director", () => {
    expect(lab).toContain("/api/creation/${id}/staging"); expect(lab).toContain("void creator.current.send(project.prompt)"); expect(lab).toContain("if (!project || creating === null) return");
    const st = fs.readFileSync("src/lib/creation/staging.ts", "utf8"); expect(st).toContain('build.event("WORLD_INITIALIZED"'); expect(st).toContain('cam.set("spectator")');
  });
  it("ground, explorer and god cameras glide into each other, and the wheel rises out of the game", () => {
    expect(eng).toContain('mode === "explorer" ? { dist: 16, pitch: 0.42 }'); expect(eng).toContain("this.outAcc > 700"); expect(eng).toContain("V.dist *= Math.exp");
  });
  it("a click in a creation camera selects; what Promis changes is scoped to the selection", () => {
    expect(eng).toContain('type: "promis-selected", selection: hit'); expect(cr).toContain('if (d.type === "promis-selected") setSel(d.selection ?? null)'); expect(cr).toContain("selection: sel");
  });
  it("status comes from real work only, in three parts (making, in the world, what can be done), never one percentage", () => {
    expect(hud).toMatch(/job\.steps\.find|currentStep\(job\)/); /* C31b: LIVE-BUILD reads the step through narrate.ts currentStep(job) */ expect(cr).toContain("DOING[ev.event]"); expect(hud).toContain('["Character", ready.character]'); expect(hud).not.toMatch(/Math\.random|fake/i);
  });
  it("never black while the world loads: a horizon behind it, and a building world's page lets it show through", () => {
    const files = { "index.html": `<!doctype html><html><head></head><body><div id="game"></div><script type="module" src="game.js"></script></body></html>`, "game.js": "" };
    const built = composePreview(files, undefined, "index.html", undefined, { construct: true }), played = composePreview(files);
    expect(built).not.toContain('id="pl-wait"'); expect(built).toMatch(/background:transparent/); expect(played).toContain('id="pl-wait"');
    expect(fs.readFileSync("src/components/lab/WorldFrame.tsx", "utf8")).toMatch(/background: HORIZON/);
    expect(fs.readFileSync("src/components/lab/Lab.tsx", "utf8")).toMatch(/creating === null\) return <main[^>]*HORIZON/);
  });
});

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { rig, rerig, unrig, readGlb, writeGlb, RIG_VERSION } from "../scripts/rig-figure.mjs";
import { mergeMotion, finishMotion, clipNames, tripoMotions, tripoCredits } from "../scripts/tripo-anim.mjs";
import { motionOn, MOTION_USD, bipedFigure, stepMotion , motionMode} from "@/lib/creation/tripo-motion";

const LIBRARY = ["Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sword_Regular_A", "Death01", "OverhandThrow"];
describe("the in-house rigger and Promis's motion library", () => {
  it("a new biped moves by Promis's motion library (bought once and made from words), none from the retired outside library", () => {
    const r = rig(fs.readFileSync("public/promis3d/figure.glb"), "biped");
    for (const n of ["Idle", "Walk", "Run", "Attack", "Jump", "Death", "Hurt", "Cast", "Lunge", "Block", "Roll", "Driving", "Dance", "Cast_Fireball"]) expect(r.info.clips).toContain(n);
    for (const n of LIBRARY) expect(r.info.clips).not.toContain(n);
    expect(r.info.strain!.worst).toBeLessThan(0.08);
    const { json } = readGlb(r.glb) as unknown as { json: { asset: { generator: string } } }; expect(json.asset.generator).toBe(RIG_VERSION);
  });
  it("a figure rigged by an older rigger (with the library's motion) is rigged again once, and a current one is left alone", () => {
    const fresh = rig(fs.readFileSync("public/promis3d/figure.glb"), "biped").glb, { json, bin } = readGlb(fresh);
    (json as { asset: { generator: string } }).asset.generator = "promis rig-figure 5"; const old = writeGlb(json, bin);
    const up = rerig(old)!; expect(up).not.toBeNull(); expect((readGlb(up).json as { asset: { generator: string } }).asset.generator).toBe(RIG_VERSION);
    expect(rerig(up)).toBeNull(); expect(readGlb(unrig(fresh)).json.skins).toBeUndefined();
  });
  it("the library is free per figure: hand-made clips only with opt.handmade", () => {
    const r = rig(fs.readFileSync("public/promis3d/figure.glb"), "biped", { handmade: true }); expect(r.info.clips).toContain("Idle"); expect(r.info.clips).not.toContain("Cast_Fireball");
  });
  it("lays every clip with hips over the feet: the hips stay near their rest height", async () => {
    const { libraryClips } = await import("../scripts/rig-figure.mjs"), lib = libraryClips(); expect(lib.length).toBeGreaterThan(25);
    for (const c of lib) { expect(c.n).toBeGreaterThan(1); expect(Object.keys(c.q).length).toBeGreaterThanOrEqual(15); expect(c.rest.hipH).toBeGreaterThan(0.2); }
  });
  it("the retired outside library's motion files are gone", () => { for (const f of ["scripts/motion.mjs", "scripts/motion-data.mjs", "scripts/make-motion.mjs"]) expect(fs.existsSync(f)).toBe(false); });
});

describe("Tripo's rig and motion", () => {
  const a = fs.readFileSync("tests/fixtures/tripo-motion-a.glb"), b = fs.readFileSync("tests/fixtures/tripo-motion-b.glb");
  it("merges the clips of several retarget files into one, named for the engine", () => {
    const m = mergeMotion(a, [b]); expect(clipNames(m).sort()).toEqual(["Attack", "Death", "Run", "Walk"]);
  });
  it("puts the hips back over the feet, the feet on the ground, and cuts a strike to the strike", () => {
    const rep: { name: string; dur: number; fixed?: number[]; cut?: number[] }[] = [];
    const out = finishMotion(mergeMotion(a, [b]), { report: rep }), run = rep.find((r) => r.name === "Run")!, atk = rep.find((r) => r.name === "Attack")!;
    expect(Math.abs(run.fixed![2])).toBeGreaterThan(1); /* Tripo leaves an in-place run metres off the spot */
    expect(atk.cut).toBeTruthy(); expect(atk.dur).toBeLessThan(1.2);
    const again: typeof rep = []; finishMotion(out, { report: again }); for (const r of again) if (r.fixed) for (const d of r.fixed) expect(Math.abs(d)).toBeLessThan(0.02); /* a second pass has nothing left to fix */
  });
  it("buys seven motions by default, in tasks of five, at the measured price", () => {
    expect(tripoMotions().map((x) => x.length)).toEqual([5, 2]); expect(tripoMotions({ climb: true, shoot: true }).flat()).toContain("preset:climb");
    expect(tripoCredits()).toBe(95); expect(MOTION_USD).toBe(0.25); /* the default: Tripo rigs, the library moves it */
    expect(bipedFigure("character")).toBe(true); expect(bipedFigure("creature", "wing")).toBe(false); expect(bipedFigure("prop")).toBe(false);
    expect(motionOn({ TRIPO_API_KEY: "x" })).toBe(true); expect(motionMode({ TRIPO_API_KEY: "x" })).toBe("rig"); expect(motionMode({ TRIPO_API_KEY: "x", PROMIS_TRIPO_MOTION: "on" })).toBe("full"); expect(motionOn({ TRIPO_API_KEY: "x", PROMIS_TRIPO_MOTION: "off" })).toBe(false); expect(motionOn({})).toBe(false);
  });
  it("steps a job: rig done starts the motions a task at a time, motions done give one finished file; a busy Tripo is a wait", async () => {
    const calls: string[] = []; let busy = true; const f = (async (url: string, init?: { method?: string; body?: string }) => { const u = String(url); calls.push(`${init?.method ?? "GET"} ${u.replace(/^.*\/v3/, "")}`);
      const json = (o: unknown) => new Response(JSON.stringify(o));
      if (u.endsWith("/animations/retarget")) { if (busy) { busy = false; return json({ code: 2000, message: "limit" }); } return json({ code: 0, data: { task_id: JSON.parse(init!.body!).animations.length === 5 ? "ta" : "tb" } }); }
      if (u.endsWith("/tasks/rig1")) return json({ data: { status: "success", output: { model_url: "https://x/rig.glb" } } });
      if (u.endsWith("/tasks/ta")) return json({ data: { status: "success", output: { model_url: "https://x/a.glb" } } });
      if (u.endsWith("/tasks/tb")) return json({ data: { status: "success", output: { model_url: "https://x/b.glb" } } });
      if (u === "https://x/a.glb") return new Response(new Uint8Array(a)); if (u === "https://x/b.glb") return new Response(new Uint8Array(b));
      return new Response("{}", { status: 404 }); }) as unknown as typeof fetch;
    const env = { TRIPO_API_KEY: "k", PROMIS_TRIPO_MOTION: "on" }; let job = "tm:rig:rig1", r; const seen: string[] = [];
    for (let i = 0; i < 6; i++) { r = await stepMotion(job, env, f); if (r.done) break; if (r.job) { job = r.job; seen.push(job); } }
    expect(seen).toEqual(["tm:mo:rig1:", "tm:mo:rig1:ta", "tm:mo:rig1:ta,tb"]); expect(r!.done).toBe(true); if (r!.done) { expect(clipNames(r!.glb)).toContain("Attack"); expect(r!.usd).toBe(0.95); }
    expect(calls.filter((c) => c.startsWith("POST")).length).toBe(3); /* one refused while busy, then the two batches */
  });
});
describe("the default motion: Tripo rigs the figure, the library moves it", () => {
  it("a rig done is the finished figure: the library's clips laid on Tripo's skeleton, feet and all, for the rig's price only", async () => {
    const fs2 = await import("node:fs"), kaito = fs2.readFileSync("public/games/nextlevel/kaito.glb"); const asked: string[] = [];
    const f = (async (url: string) => { const u = String(url); asked.push(u); if (u.endsWith("/tasks/rig9")) return new Response(JSON.stringify({ data: { status: "success", output: { model_url: "https://x/rigged.glb" } } })); if (u === "https://x/rigged.glb") return new Response(new Uint8Array(kaito)); return new Response("{}", { status: 404 }); }) as unknown as typeof fetch;
    const r = await stepMotion("tm:rig:rig9", { TRIPO_API_KEY: "k" }, f); expect(r.done).toBe(true); if (!r.done) return; expect(r.usd).toBe(0.25); expect(asked.some((u) => u.includes("retarget"))).toBe(false);
    const { readGlb } = await import("../scripts/rig-figure.mjs"); const names = ((readGlb(r.glb).json as { animations?: { name: string }[] }).animations ?? []).map((a) => a.name); for (const n of ["Idle", "Walk", "Run", "Jump", "Attack"]) expect(names).toContain(n); });
});

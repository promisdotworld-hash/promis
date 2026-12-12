// @ts-nocheck (the engine harness is plain JavaScript)
/* FIX-COMP: the cloud world that became a candy land, the Lab chat that was a command runner, fal's every refusal read as "no balance",
   and the land that flickered. Mocked models only. */
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { applyStyle } from "@/lib/visual/style";
import { planFor } from "./harness/see-world";
import { checkSpace, designSpace, terrainScript, spaceByGdd } from "@/lib/creation/space";
import { fakeGdd as fakeGdd0 } from "./harness/core-fakes";
import { isQuestion, langOf, ruleAnswer, factsOf, mergeOps, reportOf, answerQuestion } from "@/lib/creation/companion";
import { opsByRules } from "@/lib/creation/world-agent";
import { summaryOf } from "@/lib/creation/agent-plan";
import { falRefusal } from "@/lib/creation/fal3d";

const fakeGdd = (...a: Parameters<typeof fakeGdd0>) => fakeGdd0(...a) as any;
const sky = () => fakeGdd("Puff", "floating", { world: { framing: "floating", spaces: [{ name: "Fluffwick", purpose: "a", look: "b" }, { name: "Kvarnkullen", purpose: "a", look: "rolling marshmallow hills" }, { name: "Regnbågsbron", purpose: "a", look: "b" }, { name: "Stormtoppen", purpose: "a", look: "b" }], layout: "floating islands joined by rainbow bridges", landmarks: [], scale: "", size: 400, time: "sunset", weather: "clear" } });

describe("FIX-COMP 1: the design's world, not a theme's", () => {
  it("a design world keeps its own plants; a style only draws them", () => {
    const bp = planFor("a quiet meadow with a few trees").bp as any; const kinds = (b: any) => (b.vegetation || []).map((v: any) => v.kind).join(",");
    expect(kinds(applyStyle(bp, "candy", "x"))).toMatch(/lolly|gumdrop|cane/); /* the old behaviour, kept for worlds with no design */
    expect(kinds(applyStyle(bp, "candy", "x", { keepPlants: true }))).toBe(kinds(bp));
  });
  it("a floating design with no floating islands is a fault, and after the repair round the design's own islands win", async () => {
    const plateaus = { tools: ["terrain"], relief: 0.3, features: [{ kind: "plateau", x: 0, z: 0, r: 50, h: 30 }, { kind: "plateau", x: -170, z: -70, r: 58, h: 30 }], ground: "grass", plants: "round" };
    expect(checkSpace(plateaus, sky()).faults.join(" ")).toMatch(/floats/);
    const r = await designSpace(sky(), [], { sink: [], write: async () => plateaus });
    expect(r.plan.terrain?.floating).toBe(true); expect(r.plan.terrain?.islands?.length).toBeGreaterThanOrEqual(3); expect(r.faults.join(" ")).not.toMatch(/floats/);
  });
  it("floating islands are joined by bridges and float over nothing", () => {
    const p = spaceByGdd(sky()); const sc = terrainScript(p.terrain!, p.size, 3) as any;
    expect(sc.void).toBe(true); expect(sc.links.length).toBe(sc.masses.length - 1); expect(sc.links.every((l: any) => l.kind === "bridge")).toBe(true);
  });
});

describe("FIX-COMP 2: a companion, not a command runner", () => {
  it("questions are told from requests, in Swedish and English", () => {
    expect(isQuestion("vart är bilarna och mina 3d modeller?")).toBe(true);
    expect(isQuestion("varför ser det ut som godis")).toBe(true);
    expect(isQuestion("where are my cars?")).toBe(true);
    expect(isQuestion("FIXA MINA EGNA MODELS SAMT FIXA MASSA FORDON")).toBe(false);
    expect(isQuestion("kan du lägga till en bil?")).toBe(false);
    expect(isQuestion("add a dragon")).toBe(false);
    expect(langOf("vart är bilarna?")).toBe("sv"); expect(langOf("where are the cars?")).toBe("en");
  });
  it("a question never becomes a model to make (live: the whole question was a paid 3D card)", () => {
    const r = opsByRules("vart är bilarna och mina 3d modeller?");
    expect(r.ops.some((o: any) => o.op === "make")).toBe(false);
    expect(summaryOf(r.ops, [])).not.toMatch(/vart är bilarna/i);
  });
  it("the rules answer from the facts, honestly, in the creator's language", async () => {
    const f = factsOf({ life: { vehicles: [{ kind: "car" }, { kind: "car" }] }, props: [], families: [] } as any, [{ steps: [{ label: "Making the world's 2 own models", state: "failed", error: "none of the models could be made: fal: the account is locked (fal said: x)" }] }]);
    const t = ruleAnswer("vart är bilarna och mina 3d modeller?", f);
    expect(t).toMatch(/2 fordon/); expect(t).toMatch(/3D-modeller/); expect(t).not.toMatch(/fal|locked/i); /* honest that they were not made, never which service or why */ expect(t).not.toMatch(/\u2014/);
    const viaModel = await answerQuestion("vart är bilarna?", f, { sink: [], call: (async () => ({ input: { text: "Bilarna står vid starten \u2014 två stycken." }, usage: {} })) as any });
    expect(viaModel).toBe("Bilarna står vid starten, två stycken.");
  });
  it("lots of the same vehicle is one change with a count, not six steps", () => {
    const six = Array.from({ length: 6 }, () => ({ op: "vehicle_add", kind: "car", count: 1, near: "player" }));
    const m = mergeOps(six); expect(m.length).toBe(1); expect(m[0].count).toBe(6);
    expect(summaryOf(m as any, [])).toBe("6 cars");
  });
  it("after the work it says what it did and what did not work", () => {
    const t = reportOf("fixa fordon", [{ label: "Adding 6 vehicles to drive", state: "done" }, { label: "Making 2 models", state: "failed", error: "fal is busy" }], "done");
    expect(t).toMatch(/^Klart/); expect(t).toMatch(/gick inte/);
    expect(reportOf("x", [], "running")).toBeNull();
  });
});

describe("FIX-COMP 3: fal's refusals said truly", () => {
  it("only an empty balance is called one", () => {
    expect(falRefusal(403, "User is locked. Reason: Exhausted balance.")).toMatch(/no balance left/);
    expect(falRefusal(403, "User is locked")).toMatch(/locked/); expect(falRefusal(403, "User is locked")).not.toMatch(/balance/);
    expect(falRefusal(401, "Invalid key")).toMatch(/key was refused/);
    expect(falRefusal(429, "")).toMatch(/busy/);
    expect(falRefusal(422, [{ msg: "field required" }])).toMatch(/refused the input.*field required/);
  });
});

describe("FIX-COMP 4: the land does not flicker", () => {
  it("land chunks follow the land's material only when the land's own material changes", () => {
    const src = fs.readFileSync("engine/src/9-kit.js", "utf8");
    expect(src).toMatch(/const resync = mesh\.material !== lastMat/);
    expect(src).not.toMatch(/if \(m\.material !== mesh\.material\) m\.material = mesh\.material;/);
  });
});

describe("FIX-COMP 4b: a dressed land chunk keeps its dress in the running engine", () => {
  it("a chunk given its own material is not put back by the land's level of detail", async () => {
    const { loadEngine } = await import("./harness/engine-env.mjs"), { tick } = await import("./harness/torture-walker.mjs");
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(20);
    let grp: any = null; (globalThis as any).PROMIS_SCENE?.scene?.traverse?.((q: any) => { if (q.name === "land-lod") grp = q; });
    if (!grp) { const sc = w?.scene ?? (globalThis as any).pkScene; sc?.traverse?.((q: any) => { if (q.name === "land-lod") grp = q; }); }
    expect(grp, "the land is drawn in chunks").toBeTruthy();
    const THREE = await import("three"), chunk = grp.children[0], dressed = new THREE.MeshStandardMaterial({ color: 0x123456 });
    chunk.material = dressed; await tick(60); /* a second of frames: the level of detail runs every 0.2 s */
    expect(chunk.material).toBe(dressed);
  }, 60000);
});

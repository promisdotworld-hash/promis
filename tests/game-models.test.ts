import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { BUDGETS, MAX_MODELS, makeModel, makeModels, type startModel, type checkModel, markPaid, pending, progress, readManifest, readModelFile, readStatus, specHash } from "@/lib/game-models";
import { upright } from "@/lib/promis3d-upright";
import { inspectGlb } from "@/lib/promis3d";
import { ENGINE_DOCS, ENGINE_RUNTIME } from "@/lib/engine";

const STYLE = '"style":{"world":"a sunny pirate cove of rival crews, bold and funny","palette":"sea blue, sand, red and white","materials":"painted wood, rope, brass","shapes":"chunky low-poly","light":"lanterns glow orange"}';
const game = (models: string) => `/* PROMIS_3D {${STYLE},"models":[${models}]} */\nimport { createGame } from "./promis-game.js";\ncreateGame({ mount: "#game" });`;
const HERO = '{"id":"hero","kind":"character","subject":"a young pirate deckhand in a red bandana and striped shirt"}', SHIP = '{"id":"ship","kind":"vehicle","subject":"a small chunky pirate sloop with one patched sail"}';

describe("a game's own models", () => {
  it("reads the list out of the game's code and trusts none of it", () => {
    const m = readManifest(game(`${HERO},${SHIP},{"id":"Bad Id","kind":"prop","subject":"a barrel of rum"},{"id":"x","kind":"spaceship","subject":"a thing that flies"},{"id":"hero","kind":"prop","subject":"a second thing called hero"},{"id":"crab","kind":"creature","rig":"crawler","subject":"a big red crab with one huge claw"}`))!;
    expect(m.models.map((x) => x.id)).toEqual(["hero", "ship", "crab"]); expect(m.models[0].rig).toBe("biped"); expect(m.models[1].rig).toBe("none"); expect(m.models[2].rig).toBe("crawler"); expect(m.style.world).toContain("pirate");
    expect(readManifest("createGame({})")).toBeNull(); expect(readManifest('/* PROMIS_3D {"style":{"world":"x"},"models":[]} */')).toBeNull(); expect(readManifest("/* PROMIS_3D {not json} */")).toBeNull();
    const many = readManifest(game(Array.from({ length: MAX_MODELS + 10 }, (_, i) => `{"id":"m${i}","kind":"prop","subject":"a wooden crate number ${i}"}`).join(",")))!; expect(many.models.length).toBe(MAX_MODELS);
    for (const k of Object.keys(BUDGETS) as (keyof typeof BUDGETS)[]) expect(BUDGETS[k].triangles).toBeLessThanOrEqual(16000);
  });
  it("makes only what is paid for and missing, picks a job up where it was, keeps what is done, and tries a failure once more", async () => {
    const project = `prj_test_${Date.now().toString(36)}`, man = readManifest(game(`${HERO.replace("red bandana", `red bandana ${project}`)},${SHIP.replace("sloop", `sloop ${project}`)}`))!, glb = fs.readFileSync("public/games/spellshot/world/crate.glb"); let starts: string[] = [], shipTries = 0, checks = 0;
    const start: typeof startModel = async (_s, m) => { starts.push(m.id); return { ok: true, job: "job-" + m.id }; };
    const check: typeof checkModel = async (job, m) => { checks++; if (m.id === "ship" && ++shipTries === 1) return { ok: false, error: "The 3D worker could not make this model." }; return checks < 3 ? { ok: "wait" } : { ok: true, glb, usd: 0.02, triangles: 100, rigged: false }; };
    const fast = { start, check, pause: 5, budgetMs: 4000 };
    expect(pending(man, await readStatus(project)).length).toBe(2); expect((await makeModels(project, man, fast)).models).toEqual({}); expect(starts).toEqual([]); // nothing paid, nothing made
    await markPaid(project, man.models.map((m) => specHash(man.style, m)));
    let st = await makeModels(project, man, { ...fast, budgetMs: 1 }); expect(st.models.hero.state).toBe("building"); expect(st.models.hero.job).toBe("job-hero"); expect(progress(man, st).done).toBe(0); // the call ended with the jobs still at the worker
    starts = []; st = await makeModels(project, man, fast); expect(starts.filter((x) => x === "hero")).toEqual([]); expect(st.models.hero.state).toBe("done"); expect(st.models.ship.state).toBe("done"); expect(starts).toEqual(["ship"]); // hero was picked up, not started over; ship failed once and was tried once more
    expect(progress(man, st)).toMatchObject({ total: 2, done: 2, unpaid: 0 }); expect(st.spentUsd).toBeGreaterThan(0.03);
    expect((await readModelFile(project, "hero.glb"))!.length).toBe(glb.length); expect(await readModelFile(project, "../hero.glb")).toBeNull(); expect(await readModelFile(project, "nope.glb")).toBeNull();
    starts = []; await makeModels(project, man, fast); expect(starts).toEqual([]); // nothing left: nothing is started
    const changed = readManifest(game(`${HERO.replace("red bandana", `green bandana ${project}`)},${SHIP.replace("sloop", `sloop ${project}`)}`))!; expect(pending(changed, st).map((m) => m.id)).toEqual(["hero"]); expect(progress(changed, st).unpaid).toBe(1); // a new description is a new model, and is paid for again
    const p3 = project + "c"; await markPaid(p3, man.models.map((m) => specHash(man.style, m))); starts = []; st = await makeModels(p3, man, fast); // the same descriptions in another project: the kept models come back
    expect(starts).toEqual([]); expect(progress(man, st).done).toBe(2); expect(st.spentUsd).toBe(0); expect((await readModelFile(p3, "hero.glb"))!.length).toBe(glb.length);
    const fresh = readManifest(game(`${HERO.replace("red bandana", `blue bandana ${project}`)},${SHIP.replace("sloop", `brig ${project}`)}`))!;
    const bad: typeof checkModel = async () => ({ ok: false, error: "no" }), p2 = project + "b"; await markPaid(p2, fresh.models.map((m) => specHash(fresh.style, m))); starts = [];
    await makeModels(p2, fresh, { ...fast, check: bad }); st = await makeModels(p2, fresh, { ...fast, check: bad }); expect(starts.sort()).toEqual(["hero", "hero", "ship", "ship"]); expect(progress(fresh, st).failed.length).toBe(2); // two tries each, then it stops spending
    starts = []; await makeModels(p2, fresh, { ...fast, check: bad }); expect(starts).toEqual([]); await makeModels(p2, fresh, { ...fast, check: bad, retry: true }); expect(starts.sort()).toEqual(["hero", "ship"]); // only when the owner asks
  });
  it("stands a leaning model up and leaves a figure alone", () => {
    const bunker = fs.readFileSync("public/games/spellshot/world/bunker.glb"), again = upright(bunker); expect(again.turned).toBe(0); // already stood up by the same rule
    const pip = upright(fs.readFileSync("public/games/spellshot/heroes/pip.glb")); expect(pip.note).toBe("has a skeleton"); expect(inspectGlb(again.glb).valid).toBe(true);
  });
  it("tells the builder how to ask, and the engine knows where a preview keeps the files", () => {
    expect(ENGINE_DOCS).toContain("PROMIS_3D"); expect(ENGINE_DOCS).toContain("assets/3d/"); expect(ENGINE_RUNTIME).toContain("__PROMIS_3D_BASE");
    const sample = /\/\* PROMIS_3D \{[\s\S]*?\} \*\//.exec(ENGINE_DOCS)![0]; expect(readManifest(sample)!.models.map((m) => m.id)).toEqual(["hero", "ship"]); // the example in the instructions is itself valid
  });
  it.skipIf(!process.env.RUN_LIVE_3D)("makes a real model end to end (costs a few cents)", async () => {
    const man = readManifest(game(`${HERO},{"id":"barrel","kind":"prop","subject":"a chunky wooden rum barrel with brass bands"}`))!;
    for (const m of man.models) { const r = await makeModel(man.style, m); expect(r.ok, JSON.stringify(r).slice(0, 200)).toBe(true); if (r.ok) { const rep = inspectGlb(r.glb); expect(rep.valid).toBe(true); expect(rep.skins).toBe(m.kind === "character" ? 1 : 0); fs.writeFileSync(`/tmp/live-${m.id}.glb`, r.glb); console.log("LIVE", m.id, rep.triangles, "triangles", r.glb.length, "bytes", r.usd.toFixed(3), "usd"); } }
  }, 280_000);
  it("marks the hero: the one asked for, or else the character called hero or player, and only one", () => {
    const st = '"style":{"world":"a sunny pirate cove of rival crews","palette":"blue","materials":"wood","shapes":"chunky","light":"lanterns"}';
    const a = readManifest(`/* PROMIS_3D {${st},"models":[{"id":"mate","kind":"character","subject":"a cheerful deckhand","hero":true},{"id":"hero","kind":"character","subject":"a young captain in a navy coat","hero":true}]} */`)!;
    expect(a.models.filter((m) => m.hero).map((m) => m.id)).toEqual(["mate"]);
    const b = readManifest(`/* PROMIS_3D {${st},"models":[{"id":"crab","kind":"creature","subject":"a big red crab with a claw"},{"id":"player","kind":"character","subject":"a young captain in a navy coat"}]} */`)!;
    expect(b.models.find((m) => m.hero)?.id).toBe("player");
    const c = readManifest(`/* PROMIS_3D {${st},"models":[{"id":"crab","kind":"creature","subject":"a big red crab with a claw"}]} */`)!; expect(specHash(c.style, c.models[0])).toBe(specHash(c.style, { ...c.models[0] })); /* a model that is not the hero keeps the hash it always had */
  });
});

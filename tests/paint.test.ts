import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import sharp from "sharp";

describe("a painted world: painted all around, closed into a circle, given its depth", () => {
  it.skip("(fal retired 25 Nov 2026: worlds are not painted) goes concept, panorama, seam, depth, done, keeps each painting with the project and turns the seam to the middle to repaint it", async () => {
    const prev = { dir: process.env.CORE_DATA_DIR, blob: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-paint-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    try {
      const P = await import("@/lib/visual/paint");
      /* a painting whose left half is red and right half blue, and a depth that grows down the rows */
      const W = 840, H = 360, half = Math.floor(W / 2);
      const pic = await sharp({ create: { width: W, height: H, channels: 3, background: "#ff0000" } }).composite([{ input: await sharp({ create: { width: W - half, height: H, channels: 3, background: "#0000ff" } }).png().toBuffer(), left: half, top: 0 }]).png().toBuffer();
      const depth = await sharp(Buffer.from(Array.from({ length: W * H }, (_, i) => Math.floor((Math.floor(i / W) / H) * 255))), { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
      const sent: { app: string; body: Record<string, unknown> }[] = []; let n = 0;
      const fetcher = (async (url: string | URL, init?: RequestInit) => { const u = String(url), jj = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
        if (u.startsWith("https://queue.fal.run/") && init?.method === "POST") { const app = u.slice("https://queue.fal.run/".length), id = `${app.includes("depth") ? "d" : "i"}${++n}`; sent.push({ app, body: JSON.parse(String(init.body)) }); return jj({ request_id: id, status_url: `https://queue.fal.run/x/requests/${id}/status`, response_url: `https://queue.fal.run/x/requests/${id}` }); }
        if (u.endsWith("/status")) return jj({ status: "COMPLETED" }); if (/requests\/d\d+$/.test(u)) return jj({ image: { url: "https://fal.media/d.png" } }); if (/requests\/i\d+$/.test(u)) return jj({ images: [{ url: "https://fal.media/i.png" }] });
        if (u === "https://fal.media/i.png") return new Response(new Uint8Array(pic)); if (u === "https://fal.media/d.png") return new Response(new Uint8Array(depth)); return new Response("no", { status: 404 }); }) as typeof fetch;
      let p = P.newPaint("words", "a frozen fjord with a lighthouse", "Studio painterly, cold blues"); const seen: string[] = [];
      for (let k = 0; k < 30 && p.stage !== "done"; k++) { p = await P.stepPaint(p, "prj_painttest1", { FAL_KEY: "k" }, fetcher); if (seen[seen.length - 1] !== p.stage) seen.push(p.stage); }
      expect(seen).toEqual(["concept", "panorama", "seam", "depth", "done"]);
      expect(sent.map((s) => s.app)).toEqual([P.PAINT_APPS.draw, P.PAINT_APPS.edit, P.PAINT_APPS.edit, P.PAINT_APPS.depth]);
      expect(String(sent[0].body.prompt)).toMatch(/a frozen fjord with a lighthouse/); expect(String(sent[0].body.prompt)).toMatch(/Studio painterly/);
      expect(String(sent[1].body.prompt)).toMatch(/360 degree panorama/); expect(sent[1].body.aspect_ratio).toBe("21:9"); expect(sent[1].body.resolution).toBe("4K");
      /* the seam was sent turned half way round: blue (the painting's right half) now on the left */
      const turned = Buffer.from(String((sent[2].body.image_urls as string[])[0]).split(",")[1], "base64"), px = await sharp(turned).raw().toBuffer({ resolveWithObject: true });
      const at = (x: number) => { const k = (Math.floor(px.info.height / 2) * px.info.width + x) * px.info.channels; return [px.data[k], px.data[k + 1], px.data[k + 2]]; };
      expect(at(5)[2]).toBeGreaterThan(200); expect(at(px.info.width - 5)[0]).toBeGreaterThan(200);
      /* only the band over the join is taken from what came back, then all is turned back again (the painter here hands back the unturned picture, so the band puts blue just right of the join, which turned back is the left edge) */
      const pano = (await P.readPaint("prj_painttest1", "pano.jpg"))!, pp = await sharp(pano.buf).raw().toBuffer({ resolveWithObject: true });
      expect(pp.data[(Math.floor(pp.info.height / 2) * pp.info.width + 40) * 3 + 2]).toBeGreaterThan(200);
      /* and the join itself (the edges, now behind the player) goes over smoothly: the outermost columns are a blend, not a hard line */
      const edge = (x: number) => pp.data[(Math.floor(pp.info.height / 2) * pp.info.width + x) * 3 + 2]; expect(Math.abs(edge(0) - edge(pp.info.width - 1))).toBeLessThan(60); expect(pano.mime).toBe("image/jpeg");
      const d = (await P.readPaint("prj_painttest1", "depth.png"))!; expect((await sharp(d.buf).metadata()).channels).toBe(1);
      expect(await P.readPaint("prj_painttest1", "preview.jpg")).not.toBeNull(); expect(await P.readPaint("prj_painttest1", "../secret.json")).toBeNull();
      expect(p.usd).toBeCloseTo(P.paintQuote("words"), 3);
    } finally { for (const [k, v] of Object.entries({ CORE_DATA_DIR: prev.dir, BLOB_READ_WRITE_TOKEN: prev.blob, DATABASE_URL: prev.db, POSTGRES_URL: prev.pg })) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  }, 30000);
  it("a painted world makes only its people as models, and the engine makes the painting a place", async () => {
    const { generationsOf } = await import("@/lib/visual/world");
    const gen = (prompt: string) => ({ route: "generate", prompt });
    const bp = { structures: [{ asset: gen("a stone house"), family: "f-house", kind: "house", size: 8 }], props: [], vegetation: [], families: [{ id: "f-folk", kind: "character", asset: gen("a fisher"), name: "fisher" }], hero: { asset: gen("a hero"), height: 1.8 } } as never;
    expect(generationsOf(bp).map((g) => g.kind3d).sort()).toEqual(["building", "character", "character"]);
    expect(generationsOf({ ...(bp as object), paint: { pano: "assets/paint/pano.jpg", depth: "assets/paint/depth.png" } } as never).map((g) => g.kind3d)).toEqual(["character", "character"]);
    const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(e).toMatch(/painted = bp\.mode !== "interior" && bp\.paint && !horizonMode \? await pkPaintWorld/); expect(e).toMatch(/const things0? = painted \? \[\] :/); /* closer C2: fixer F4 renamed the list to things0 (the purpose pass filters it into things); a painted world still makes no things */
    expect(fs.readFileSync("engine/src/99990-paint-world.js", "utf8")).toMatch(/async function pkPaintWorld/);
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toMatch(/case "world\.paint"/); expect(d).toMatch(/plan\.blueprint\.paint = \{ pano: "assets\/paint\/pano\.jpg"/);
  });
});

describe("the first play: a new world is a small game from the start", () => {
  it("designs a thing to gather, a foe and the way on, from the world (by the model, or by rules), within bounds and without em dashes", async () => {
    const F = await import("@/lib/creation/firstplay");
    const r = F.playByRules("a pirate cove with gold and ghosts at night"); expect(r.collect.name).toBe("gold coins"); expect(r.foe.name).toBe("wisps"); expect(r.foe.moves).toBe("float"); expect(r.collect.count).toBeGreaterThanOrEqual(6);
    const call = (async () => ({ input: { collect: { name: "relic shards", count: 40, color: "#12ab34", prompt: "a shard — glowing", height: 9 }, foe: { name: "sand crabs", count: 1, color: "red", prompt: "a crab", moves: "scuttle", hp: 9 }, goal: "Find the shards — and beat the crabs", next: { name: "The Salt Caves", ask: "Build the caves under the dunes." } }, usage: {} })) as never;
    const p = await F.designPlay({ brief: "a desert of buried temples" }, { sink: [], env: { ANTHROPIC_API_KEY: "k" }, call });
    expect(p.collect.count).toBe(10); expect(p.collect.height).toBe(1.2); expect(p.foe.count).toBe(2); expect(p.foe.hp).toBe(4); expect(p.foe.color).toBe(F.playByRules("a desert").foe.color); expect(p.foe.moves).toBe("hop");
    expect(JSON.stringify(p)).not.toMatch(/—/); expect(p.next.name).toBe("The Salt Caves");
    const bp = F.playForBlueprint(p, "tripoV31"); expect(bp.collect.asset).toMatchObject({ route: "generate", provider: "tripoV31", prompt: p.collect.prompt });
  });
  it("its thing and foe are made as the world's own models, named by the place so a later place never remakes an earlier one's", async () => {
    const { generationsOf } = await import("@/lib/visual/world"); const F = await import("@/lib/creation/firstplay");
    const play = F.playForBlueprint(F.playByRules("a crystal meadow"), "tripoV31"), base = { structures: [], props: [], vegetation: [], families: [], hero: { asset: { route: "library", ref: "x" }, height: 1.8 }, play };
    expect(generationsOf({ ...base, paint: { pano: "a", depth: "b", place: 1 } } as never).map((g) => g.id).sort()).toEqual(["w-play-collect", "w-play-foe", "w-play-weapon"]);
    expect(generationsOf({ ...base, paint: { pano: "a", depth: "b", place: 2 } } as never).map((g) => g.id).sort()).toEqual(["w-play-collect-p2", "w-play-foe-p2", "w-play-weapon"]); /* the hero keeps its weapon: it is never made again */
    expect(generationsOf({ ...base, place: 2, skyline: { pieces: [] } } as never).map((g) => g.id).sort()).toEqual(["w-play-collect-p2", "w-play-foe-p2", "w-play-weapon"]);
    const P = await import("@/lib/visual/paint"); expect(P.placeOf(1)).toBe(""); expect(P.placeOf(3)).toBe("p3-");
  });
  it("the engine plays it in a painted world, the Lab offers the next place, and a world engine world is never rewritten as code", () => {
    const e = fs.readFileSync("engine/src/99991-first-play.js", "utf8"); expect(e).toMatch(/function pkFirstPlay/); expect(e).toMatch(/promis-play-complete/); expect(e).toMatch(/input\.hit\("Mouse0"\) \|\| input\.hit\("KeyF"\)/);
    const w = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); /* every outdoor world plays, painted or not */ expect(w).toMatch(/const firstPlay = bp\.play && !indoor \? \(step\("the first play"\), pkFirstPlay/); expect(w).toMatch(/buttons: \["Space", "KeyF"\], labels: \["Jump", "Hit"\]/);
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/promis-play-complete/); expect(c).toMatch(/\/api\/creation\/\$\{projectId\}\/next/);
    expect((fs.readFileSync("src/app/api/creation/[id]/next/route.ts", "utf8") + fs.readFileSync("src/lib/creation/next-place.ts", "utf8"))).toMatch(/cap: "world\.paint"/);
    expect(fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8")).toMatch(/intent = \{ \.\.\.intent, mode: "agent"/); /* an engine world is changed by the world assistant, never rewritten as code */
    expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/typeof s\.input\.next === "string"/);
  });
});

describe("a world of its own kit: one look, every part of it a thing Promis can change", () => {
  it("makes each kind of plant, building and rock once, drawn from the world's painting, within a budget; copies share their kind's model", async () => {
    const { kitify, paintMode } = await import("@/lib/visual/kit"); const { generationsOf } = await import("@/lib/visual/world");
    const asset = { route: "procedural", builder: "x" }, bp = { vegetation: [{ family: "trees", kind: "round", spots: [[0, 0, 1, 0], [1, 1, 1, 0]] }, { family: "far trees", kind: "round", spots: [[5, 5, 1, 0]] }, { family: "bushes", kind: "bush", spots: [[2, 2, 1, 0]] }],
      structures: [{ id: "s1", kind: "house", asset }, { id: "s2", kind: "house", asset }, { id: "s3", kind: "hall", asset }, { id: "b1", kind: "bridge", asset }], props: [{ id: "r1", kind: "rocks", asset }, { id: "r2", kind: "rocks", asset }], families: [], hero: { asset: { route: "library", ref: "x" }, height: 1.8 }, paint: { pano: "a", depth: "b", mode: "horizon" } } as never;
    const { kinds } = kitify(bp, "tripoV31"); expect(kinds).toEqual(["plant:round", "plant:bush", "building:house", "building:hall", "prop:rocks"]);
    const b = bp as { vegetation: { model?: unknown }[]; structures: { kind: string; asset: { route: string } }[] }; expect(b.vegetation[0].model).toBe(b.vegetation[1].model); expect(b.structures.find((s) => s.kind === "bridge")!.asset.route).toBe("procedural");
    expect(generationsOf(bp).length).toBe(5); /* a horizon world makes its whole kit, not only its people */
    expect(kitify(JSON.parse(JSON.stringify(bp)), "x", 2).kinds.length).toBeLessThanOrEqual(2);
    for (const v of [undefined, "horizon", "full", "1"]) expect(paintMode({ PROMIS_PAINT: v })).toBe("off"); /* the painting was fal: worlds are never painted */ expect(paintMode({ PROMIS_PAINT: "0" })).toBe("off");
  });
  it("the engine keeps the painting as the horizon, stands in the engine's trees until the kit's are made, and plays round the spawn", () => {
    const w = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(w).toMatch(/horizonMode = bp\.mode !== "interior" && bp\.paint && bp\.paint\.mode === "horizon"/); expect(w).toMatch(/horizonOnly: true/); expect(w).toMatch(/vegWaiting\.push\(v\)/); expect(w).toMatch(/center: painted \? \[0, 0\] : \[bp\.spawn\.x, bp\.spawn\.z\]/);
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toMatch(/buildKit\(plan\.blueprint/); expect(d).toMatch(/produceStep\(project\.id, project\.ownerId, gens, reference, lock/);
    expect(fs.readFileSync("src/components/lab/Creator.tsx", "utf8")).toMatch(/promis-paint-ready/);
  });
});

describe("one universe: places joined by gates, the way back kept, the ground from the painting", () => {
  it("the engine travels between the places of a world, keeps which are finished, and lays the painting's ground on the land", () => {
    const w = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(w).toMatch(/const bpwTravel = \{/); expect(w).toMatch(/window\.name = "promis:"/); expect(w).toMatch(/bp\.places\.find\(\(x\) => x\.n === want\)/); expect(w).toMatch(/forward: nextPlace \?/); expect(w).toMatch(/back: prevPlace \?/);
    expect(w).toMatch(/function bpwPaintGround\(land, hz\)/); expect(w).toMatch(/landRef = land; if \(hzReady\) bpwPaintGround/);
    const f = fs.readFileSync("engine/src/99991-first-play.js", "utf8"); expect(f).toMatch(/if \(o\.forward\) \{ toast\(`On to \$\{o\.forward\.name\}`/); expect(f).toMatch(/if \(o\.done\)/); expect(f).toMatch(/Back to \$\{o\.back\.name\}/);
    expect(fs.readFileSync("engine/src/99990-paint-world.js", "utf8")).toMatch(/groundTile/);
  });
  it("the next place keeps every earlier place whole, and a world of its own kit is laid out anew with the same kit, hero and colours", () => {
    const n = (fs.readFileSync("src/app/api/creation/[id]/next/route.ts", "utf8") + fs.readFileSync("src/lib/creation/next-place.ts", "utf8"));
    expect(n).toMatch(/places = \[\.\.\.\(had \?\? \[\]\), \{ n: bp\.paint\?\.place \?\? bp\.place \?\? 1, name: bp\.name \?\? project\.name, bp: here \}\]/);
    expect(n).toMatch(/planWorldFromText\(brief/); expect(n).toMatch(/hero: bp\.hero, palette: bp\.palette, style: bp\.style/); expect(n).toMatch(/buildKit\(base, hero/);
  });
});

describe("a world of its own kit stays within its budget", () => {
  it("kinds planned before the kit, past the budget, are built by the engine, so a world never asks for twenty models", async () => {
    const { kitify } = await import("@/lib/visual/kit"); const { generationsOf } = await import("@/lib/visual/world");
    const gen = (p: string) => ({ route: "generate", prompt: p, provider: "x", status: "planned" }), proc = { route: "procedural", builder: "x" };
    const bp = { vegetation: [{ family: "trees", kind: "round", spots: [[0, 0, 1, 0]] }, { family: "bushes", kind: "bush", spots: [[1, 1, 1, 0]] }], structures: Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, kind: ["house", "hall", "tower", "shrine", "gate", "stall"][i], asset: proc })),
      props: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, kind: `thing${i}`, family: `f${i}`, asset: gen(`made thing ${i}`) })), families: [], hero: { asset: { route: "library", ref: "x" }, height: 1.8 }, paint: { pano: "a", depth: "b", mode: "horizon" } } as never;
    kitify(bp, "tripoV31"); expect(generationsOf(bp).length).toBeLessThanOrEqual(10);
  });
});

describe("a job that failed can be tried again", () => {
  it("what failed and what waited on it run again, and are paid for again; the Lab offers it", () => {
    const r = fs.readFileSync("src/app/api/creation/[id]/jobs/[job]/route.ts", "utf8"); expect(r).toMatch(/b\.data\.retry && \(?j\.state === "failed"/); /* C30: FIX-COMP widened the condition (a done job with a failed step retries too); the failed-job retry is unchanged */ expect(r).toMatch(/j\.approved = \(j\.approved \?\? \[\]\)\.filter/);
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/JSON\.stringify\(\{ retry: true \}\)/); expect(c).toMatch(/Not everything could be made/);
  });
});

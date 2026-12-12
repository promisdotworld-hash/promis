import { tripoMock } from "./fixtures/tripo-mock";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import sharp from "sharp";
import bunkerFix from "./fixtures/visual-bunker.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom, engineOwn, placeBy, PROVIDER_COST, MARGIN, CARD_FEE } from "@/lib/visual/blueprint";
import { generationsOf } from "@/lib/visual/world";
import { produceQuote, TRIPO_USD , makeUsd} from "@/lib/visual/produce";
import { shrinkTextures } from "../scripts/shrink-textures.mjs";
import { simplify, triangles } from "../scripts/simplify-glb.mjs";
import { writeGlb, readGlb } from "../scripts/rig-figure.mjs";

/* the analysis of a real interior reference: a bunker control hall with server racks, a blast door and a console in the middle */
const bunker = VisualAnalysis.parse(bunkerFix), intent = { prompt: "Build a world like this.", tier: "standard" as const }, bp = blueprintFrom(bunker, lockFrom(bunker, intent), intent);
/* a 1 m box, as a maker would send one */
function box() { const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], f = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
  const pos = Buffer.alloc(96); v.flat().forEach((x, i) => pos.writeFloatLE(x, i * 4)); const idx = Buffer.alloc(72); f.forEach((x, i) => idx.writeUInt16LE(x, i * 2)); const bin = Buffer.concat([pos, idx]);
  return writeGlb({ asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 96 }, { buffer: 0, byteOffset: 96, byteLength: 72 }], accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: "VEC3", min: [0, 0, 0], max: [1, 1, 1] }, { bufferView: 1, componentType: 5123, count: 36, type: "SCALAR" }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }], scene: 0 }, bin); }
const fam = (re: RegExp) => bp.props.filter((p) => re.test(p.family ?? ""));

describe("Interiors from a reference", () => {
  it("reads one big room as a hall deeper than wide, with the pipes, light strips and hazard stripes the picture shows", () => {
    expect(bp.mode).toBe("interior"); const r = bp.interior!.rooms; expect(r).toHaveLength(1); expect(r[0].d).toBeGreaterThan(r[0].w);
    expect(bp.interior!.extras).toEqual({ pipes: true, strips: true, hazard: true });
  });
  it("composes the room as the picture does: console in the middle, door on the back wall, racks in rows on both sides facing in", () => {
    const r = bp.interior!.rooms[0], [con] = fam(/console/), [door] = fam(/door/), racks = fam(/rack/);
    expect(Math.abs(con.x - r.x)).toBeLessThan(1); expect(Math.abs(con.z - r.z)).toBeLessThan(1);
    expect(Math.abs(door.x - r.x)).toBeLessThan(1); expect(door.z).toBeLessThan(r.z - r.d / 2 + 2); expect(door.yaw).toBe(0);
    const left = racks.filter((p) => p.x < r.x), right = racks.filter((p) => p.x > r.x); expect(left.length).toBeGreaterThan(1); expect(left.length).toBe(right.length);
    for (const p of left) { expect(p.x).toBeLessThan(r.x - r.w / 2 + 2); expect(p.yaw).toBeCloseTo(Math.PI / 2, 1); } for (const p of right) expect(p.yaw).toBeCloseTo(-Math.PI / 2, 1);
    for (const p of fam(/ceiling-lamp/)) expect(p.y).toBeGreaterThan(bp.interior!.height - 2);
  });
  it("starts the hero inside the room at the front, facing the back wall, with nothing standing on it", () => {
    const r = bp.interior!.rooms[0]; expect(bp.spawn.z).toBeLessThan(r.z + r.d / 2 - 2); expect(bp.spawn.z).toBeGreaterThan(r.z); expect(bp.spawn.yaw).toBeCloseTo(Math.PI, 2);
    for (const p of bp.props.filter((q) => q.y == null)) expect(Math.hypot(p.x - bp.spawn.x, p.z - bp.spawn.z)).toBeGreaterThan(1.2);
  });
  it("leaves pipes, markings and light strips to the engine and makes each distinct object once", () => {
    expect(engineOwn("cable trays")).toBe("pipes"); expect(engineOwn("hazard floor markings")).toBe("surface"); expect(engineOwn("LED strip lights")).toBe("strips"); expect(engineOwn("server rack")).toBeNull();
    const gens = generationsOf(bp), prompts = new Set(bp.props.filter((p) => p.asset.route === "generate").map((p) => (p.asset as { prompt: string }).prompt));
    expect(gens.filter((g) => !g.hero).length).toBe(prompts.size); /* plus the world's own hero */ expect(gens.find((g) => /rack/.test(g.id))!.uses.length).toBe(fam(/rack/).length);
  });
});

describe("Outdoor placement rules", () => {
  it("puts water things in the water and shore things at its edge", () => {
    let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), water = { kind: "lake" as const, x: 10, z: -5, r: 20, level: 0, color: "#3a8fb7" };
    for (let i = 0; i < 30; i++) { const w = placeBy("water", R, { half: 100, water, vil: null, paths: [], regions: [], landmarks: [] }); if (w) expect(Math.hypot(w[0] - 10, w[1] + 5)).toBeLessThan(20); }
    for (let i = 0; i < 30; i++) { const sh = placeBy("shore", R, { half: 100, water, vil: null, paths: [], regions: [], landmarks: [] }); if (sh) { const d = Math.hypot(sh[0] - 10, sh[1] + 5); expect(d).toBeGreaterThan(16); expect(d).toBeLessThan(30); } }
  });
});

describe("Making models", () => {
  it("prices making models at the platform margin with card fees covered", () => {
    const gens = generationsOf(bp), q = produceQuote(gens, 1), direct = +gens.reduce((t, g) => t + makeUsd(g.kind3d), 0).toFixed(3); /* every model is Tripo; a figure also its picture (drawn first) and, with motion on, its rig */
    expect(q.directUsd).toBeCloseTo(direct, 3); expect(q.priceUsd).toBeCloseTo(direct / (1 - MARGIN) / (1 - CARD_FEE), 2); expect(q.credits).toBe(Math.ceil(q.priceUsd)); expect(produceQuote([], 1).credits).toBe(0);
  });
  it("shrinks a model's pictures to a game size and keeps the file readable", async () => {
    const png = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: "#5070a0" } }).png().toBuffer(), pos = Buffer.alloc(36); [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((v, i) => pos.writeFloatLE(v, i * 4));
    const bin = Buffer.concat([pos, png, Buffer.alloc((4 - (png.length % 4)) % 4)]);
    const json = { asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: png.length }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }], images: [{ bufferView: 1, mimeType: "image/png" }], textures: [{ source: 0 }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }], scene: 0 };
    const out = await shrinkTextures(writeGlb(json, bin), 512), g = readGlb(out) as unknown as { json: { images: { bufferView: number; mimeType: string }[]; bufferViews: { byteOffset: number; byteLength: number }[]; accessors: { bufferView: number }[] }; bin: Buffer }, im = g.json.images[0], v = g.json.bufferViews[im.bufferView], pic = g.bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), meta = await sharp(pic).metadata();
    expect(im.mimeType).toBe("image/jpeg"); expect(meta.width).toBe(512); expect(out.length).toBeLessThan(png.length);
    const p2 = g.json.bufferViews[g.json.accessors[0].bufferView]; expect(g.bin.readFloatLE(p2.byteOffset + 12)).toBe(1);
  });
  it("thins a mesh whose every triangle has its own corners, by joining the corners first", async () => {
    const n = 40, tri: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = [i / n, 0, j / n], b = [(i + 1) / n, 0, j / n], c = [i / n, 0, (j + 1) / n], d = [(i + 1) / n, 0, (j + 1) / n]; tri.push(...a, ...b, ...c, ...b, ...d, ...c); }
    const pos = Buffer.alloc(tri.length * 4); tri.forEach((v, i) => pos.writeFloatLE(v, i * 4)); const idx = Buffer.alloc((tri.length / 3) * 4); for (let i = 0; i < tri.length / 3; i++) idx.writeUInt32LE(i, i * 4);
    const bin = Buffer.concat([pos, idx]), json = { asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }, { buffer: 0, byteOffset: pos.length, byteLength: idx.length }], accessors: [{ bufferView: 0, componentType: 5126, count: tri.length / 3, type: "VEC3", min: [0, 0, 0], max: [1, 0, 1] }, { bufferView: 1, componentType: 5125, count: tri.length / 3, type: "SCALAR" }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }], scene: 0 };
    const src = writeGlb(json, bin), out = await simplify(src, 200); expect(triangles(src)).toBe(2 * n * n); expect(out).not.toBeNull(); expect(triangles(out!)).toBeLessThan(400); expect(out!.length).toBeLessThan(src.length / 4);
  });
});

describe("Producing a world's models", () => {
  it("draws, models, stores and adds to the library each model, with a mocked maker", async () => {
    const prev = { dir: process.env.CORE_DATA_DIR, blob: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-produce-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    try {
      const { step, readLibrary } = await import("@/lib/visual/produce"), glb = box();
      const gens = generationsOf(bp).slice(0, 1), calls: string[] = []; let jobs = 0;
      const fetcher = (async (url: string | URL, init?: RequestInit) => { const u = String(url); calls.push(`${init?.method ?? "GET"} ${u}`); const tm = tripoMock(u, init, glb); if (tm) return tm;
        const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
        if (u.includes("queue.fal.run") && init?.method === "POST") { const id = `r${++jobs}`; return ok({ request_id: id, status_url: `https://queue.fal.run/x/requests/${id}/status`, response_url: `https://queue.fal.run/x/requests/${id}` }); }
        if (u.endsWith("/status")) return ok({ status: "COMPLETED" });
        if (u.endsWith("/requests/r1")) return ok({ images: [{ url: "https://fal.media/p.png" }] });
        if (u.endsWith("/requests/r2")) return ok({ image: { url: "https://fal.media/cut.png" } }); /* the cutout */
        if (u.endsWith("/requests/r3")) return ok({ model_mesh: { url: "https://fal.media/m.glb" } });
        if (u.endsWith("m.glb")) return new Response(new Uint8Array(glb)); return new Response("no", { status: 404 }); }) as typeof fetch;
      let st; for (let k = 0; k < 6; k++) st = await step("prj_t", "acc_1", gens, { mime: "image/png", base64: "AAAA" }, lockFrom(bunker, intent), { env: { FAL_KEY: "test", PROMIS_FAL: "off", TRIPO_API_KEY: "t" }, fetcher, budgetMs: 10000 });
      expect(st!.items[gens[0].id].state).toBe("done"); expect(st!.spentUsd).toBeGreaterThan(0);
      const lib = await readLibrary(); expect(lib.some((e) => e.id === `prj_t:${gens[0].id}` && e.owner === "acc_1" && !e.shared)).toBe(true);
    } finally { for (const [k, v] of Object.entries({ CORE_DATA_DIR: prev.dir, BLOB_READ_WRITE_TOKEN: prev.blob, DATABASE_URL: prev.db, POSTGRES_URL: prev.pg })) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  });
});

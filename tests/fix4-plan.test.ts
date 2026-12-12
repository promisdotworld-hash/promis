/* Fixer F4, the plan and the asset pipeline: what the live canyon showed must not be planned or stored again.
   - a kit thing goes only to the prop it is (the spring gate wore a 30 m rope ladder, a goat a water skin, drying racks a buried boat);
   - every thing has a purpose (purpose.ts): no ladder to nowhere, no square no house faces, no bridge end under the water;
   - a level lot beside water stands above it (the village shelf and the bridge landings lay 4.7 m under the river);
   - a facade and a picture card are refused before they are stored (shapeRefusal), and the review's frames sit behind the game. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { kitMatch } from "@/lib/assets/kit";
import { purposeFaults, withPurpose, landingOf } from "@/lib/visual/purpose";
import { shapeReport, shapeRefusal } from "@/lib/assets/stand";
import { repairScript, evalScript } from "@/lib/visual/worldscript";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import type { Blueprint } from "@/lib/visual/blueprint";

const fx = JSON.parse(readFileSync("tests/fixtures/live-canyon2-world.json", "utf8"));
type K = { id: string; name: string; role: string; prompt: string; kind?: string };
const kitThing = (id: string, name: string): K => ({ id, name, role: "prop", prompt: `a single ${name}` });

/* a glb of one mesh from triangles, as the makers return them */
function glbOf(tris: number[][]): Buffer { const pos = new Float32Array(tris.flat()), n = pos.length / 3, idx = new Uint16Array(Array.from({ length: n }, (_, i) => i)), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); }
  const pb = Buffer.from(pos.buffer), ib = Buffer.from(idx.buffer), ipad = (4 - (ib.length % 4)) % 4, bin = Buffer.concat([pb, ib, Buffer.alloc(ipad)]);
  const json = { asset: { version: "2.0" }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: ib.length }], accessors: [{ bufferView: 0, componentType: 5126, count: n, type: "VEC3", min: mn, max: mx }, { bufferView: 1, componentType: 5123, count: n, type: "SCALAR" }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const c0 = Buffer.alloc(8); c0.writeUInt32LE(js.length, 0); c0.writeUInt32LE(0x4e4f534a, 4); const c1 = Buffer.alloc(8); c1.writeUInt32LE(bin.length, 0); c1.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, c0, js, c1, bin]); }
const quad = (a: number[], b: number[], c: number[], d: number[]) => [[...a, ...b, ...c], [...a, ...c, ...d]].map((t) => t);
const boxTris = (w: number, h: number, d: number) => { const x = w / 2, z = d / 2, P = (i: number, j: number, k: number) => [i ? x : -x, j ? h : 0, k ? z : -z]; return [
  ...quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)), ...quad(P(1, 0, 0), P(0, 0, 0), P(0, 1, 0), P(1, 1, 0)), ...quad(P(1, 0, 1), P(1, 0, 0), P(1, 1, 0), P(1, 1, 1)),
  ...quad(P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0)), ...quad(P(0, 1, 1), P(1, 1, 1), P(1, 1, 0), P(0, 1, 0)), ...quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1))]; };
const cardTris = () => [...quad([-0.6, 0, 0], [0.6, 0, 0], [0.6, 1, 0], [-0.6, 1, 0]), ...quad([0, 0, -0.6], [0, 0, 0.6], [0, 1, 0.6], [0, 1, -0.6])];

describe("a kit thing goes only to the prop it is", () => {
  const pool = [kitThing("rope-ladder", "rope ladder"), kitThing("half-buried-dry-boat", "half-buried dry boat"), kitThing("water-skin", "water skin"), kitThing("clay-lamp", "clay oil lamp"), kitThing("well", "stone well with a bucket")];
  it("the canyon's drying rack, spring gate and goat find no kit thing; a lantern finds the lamp and a well the well", () => {
    expect(kitMatch("drying-rack prop", pool as never)).toBeNull();
    expect(kitMatch("spring-gate landmark", pool as never)).toBeNull();
    expect(kitMatch("goat creature", pool as never)).toBeNull();
    expect(kitMatch("village lantern prop", pool as never)?.id).toBe("clay-lamp");
    expect(kitMatch("village-well prop", pool as never)?.id).toBe("well"); });
});

describe("every thing set down has a purpose", () => {
  const bpOf = (): Blueprint => ({ structures: [], props: fx.props.map((p: Record<string, unknown>) => ({ ...p, family: p.kit ? `kit-${p.kit}` : p.family, provenance: "expansion", asset: { route: "generate", prompt: "" } })), families: [], terrain: { surface: { plazas: [{ x: 48.5, z: 3.3, r: 7 }] } }, water: fx.water } as unknown as Blueprint);
  it("on the live canyon: the 30 m ladder to nowhere, the goat in a water skin and the empty square are faults, and withPurpose takes them away", () => {
    const f = purposeFaults(bpOf(), fx.script), why = f.map((q) => `${q.id}: ${q.why}`).join("\n");
    expect(why).toMatch(/f-spring-gate-1: .*kit prop/); expect(why).toMatch(/f-goat-2: .*kit prop/); expect(why).toMatch(/plaza@48.5,3.3/);
    const bp = withPurpose(bpOf(), fx.script); expect(bp.props.map((p) => p.id)).not.toContain("f-spring-gate-1"); expect(bp.props.map((p) => p.id)).not.toContain("f-goat-2");
    expect((bp.terrain as unknown as { surface: { plazas?: unknown[] } }).surface.plazas).toBeUndefined(); expect(purposeFaults(bp, fx.script).filter((q) => q.kind !== "bridge")).toEqual([]); });
  it("a ladder leads to a landing or is not there; a square houses face keeps its paving and gets the village's well", () => {
    const step = (x: number) => (x < 0 ? 3 : 0); expect(landingOf(step, 1.2, 0, 3.2)).not.toBeNull(); expect(landingOf(() => 0, 5, 5, 3.2)).toBeNull();
    const bp = { structures: [0, 1, 2, 3].map((i) => ({ id: "h" + i, kind: "house", x: Math.cos(i * 1.6) * 14, z: Math.sin(i * 1.6) * 14 })), props: [], families: [{ id: "f-village-well", name: "village well", kind: "prop", size: 2, asset: { route: "generate", prompt: "a stone well" } }], terrain: { surface: { plazas: [{ x: 0, z: 0, r: 8 }] } }, water: null } as unknown as Blueprint;
    const out = withPurpose(bp, null); expect((out.terrain as unknown as { surface: { plazas: unknown[] } }).surface.plazas.length).toBe(1); expect(out.props.find((p) => p.family === "f-village-well")).toMatchObject({ x: 0, z: 0 }); });
  it("the live canyon's bridge ends stand under the river's surface: a fault the plan now never makes", () => {
    const bp = { structures: fx.bridges, props: [], families: [], terrain: { surface: {} }, water: fx.water } as unknown as Blueprint;
    expect(purposeFaults(bp, fx.script).some((q) => q.kind === "bridge" && /under the water/.test(q.why))).toBe(true); });
});

describe("a level lot beside water stands above it", () => {
  it("the canyon by the rules, over several seeds: every flat within reach of the river is a metre over its surface, and every bridge end is dry", () => {
    for (const seed of [104, 7, 31, 2930356025]) { const s = scriptByRules("a desert canyon with a river", seed), w = s.water.find((q) => q.kind === "river"); if (!w || w.level == null) continue; const ev = evalScript(s);
      const segD = (x: number, z: number) => { let b = 1e9; for (let i = 0; i + 1 < w.pts!.length; i++) { const [ax, az] = w.pts![i], [bx, bz] = w.pts![i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return b; };
      for (const o of s.ops as { op: string; x?: number; z?: number; r?: number; h?: number }[]) if (o.op === "flat" && o.h != null && segD(o.x!, o.z!) - (o.r ?? 0) < (w.w ?? 6) * 1.6 + 30) expect(o.h, `seed ${seed}: a lot at ${o.x},${o.z}`).toBeGreaterThanOrEqual(w.level + 0.8);
      for (const l of s.links ?? []) for (const [x, z] of [l.a, l.b]) expect(ev.height(x, z), `seed ${seed}: a bridge end at ${x},${z}`).toBeGreaterThanOrEqual(w.level + 0.5); } });
  it("the live canyon's own script, repaired again, lifts its shelf and landings out of the river", () => {
    const s = repairScript(JSON.parse(JSON.stringify(fx.script))), lv = s.water[0].level!; const flats = (s.ops as { op: string; x?: number; z?: number; h?: number }[]).filter((o) => o.op === "flat" && o.h != null && Math.abs((o.x ?? 0) - 17.3) < 0.1);
    expect(flats.length).toBe(1); expect(flats[0].h!).toBeGreaterThanOrEqual(lv + 0.8); });
});

describe("a facade and a picture card are refused before they are stored", () => {
  it("two crossed pictures are not a plant; a facade is not a house; a box house, a thin gate and a slim tree trunk are what they are", () => {
    const card = shapeReport(glbOf(cardTris()))!; expect(shapeRefusal(card, "nature", "w-kit-date-palm a single date palm")).toMatch(/^refused: a picture card/);
    const facade = shapeReport(glbOf(boxTris(6.4, 10, 1.8)))!; expect(facade.thin).toBeLessThan(0.35); expect(shapeRefusal(facade, "building", "w-kit-role-chapel house a single chapel")).toMatch(/^refused: a building with no depth/);
    expect(shapeRefusal(shapeReport(glbOf(boxTris(6, 6, 5.5))), "building", "w-kit-role-cottage house")).toBeNull();
    expect(shapeRefusal(shapeReport(glbOf(boxTris(6, 5, 0.8))), "building", "the town gate")).toBeNull();
    expect(shapeRefusal(shapeReport(glbOf(boxTris(0.6, 8, 0.6))), "nature", "a palm trunk")).toBeNull(); });
});

describe("the review's frames never show over the game", () => {
  it("they sit behind it, as the play-test frame does", () => {
    const src = readFileSync("src/components/lab/Review.tsx", "utf8"); expect(src).toMatch(/className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"/); });
});

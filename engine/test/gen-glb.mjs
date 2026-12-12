// Builds a small rigged test character with four named clips and saves it as fixtures/hero.glb.
import puppeteer from "puppeteer-core"; import fs from "node:fs"; import http from "node:http"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname), three = path.join(here, "../../node_modules/three");
const html = `<!doctype html><script type="importmap">{"imports":{"three":"/three.module.js","three/addons/":"/jsm/"}}</script><script type="module">
import * as T from "three"; import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
const names = ["hips", "spine", "head", "armR", "handR", "armL", "legL", "legR"], par = [-1, 0, 1, 1, 3, 1, 0, 0], at = [[0, 0.9, 0], [0, 0.25, 0], [0, 0.45, 0], [-0.22, 0.4, 0], [0, -0.5, 0], [0.22, 0.4, 0], [0.1, 0, 0], [-0.1, 0, 0]];
const bones = names.map((n, i) => { const b = new T.Bone(); b.name = n; b.position.fromArray(at[i]); return b; }); par.forEach((p, i) => { if (p >= 0) bones[p].add(bones[i]); }); bones[0].updateMatrixWorld(true);
const parts = [[0, new T.BoxGeometry(0.34, 0.25, 0.22), [0, 0.05, 0]], [1, new T.BoxGeometry(0.4, 0.45, 0.24), [0, 0.2, 0]], [2, new T.SphereGeometry(0.17, 12, 10), [0, 0.15, 0]], [3, new T.BoxGeometry(0.1, 0.5, 0.1), [0, -0.25, 0]], [4, new T.SphereGeometry(0.06, 8, 6), [0, 0, 0]], [5, new T.BoxGeometry(0.1, 0.5, 0.1), [0, -0.25, 0]], [6, new T.BoxGeometry(0.13, 0.85, 0.13), [0, -0.43, 0]], [7, new T.BoxGeometry(0.13, 0.85, 0.13), [0, -0.43, 0]]];
const P = [], N = [], I = [], W = [], X = []; let o = 0;
for (const [b, g0, off] of parts) { const g = g0.toNonIndexed(); g.translate(...off); g.applyMatrix4(bones[b].matrixWorld); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); I.push(b, 0, 0, 0); W.push(1, 0, 0, 0); } }
const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(I, 4)); geo.setAttribute("skinWeight", new T.Float32BufferAttribute(W, 4));
const mesh = new T.SkinnedMesh(geo, new T.MeshStandardMaterial({ color: 0x3d7bd6, roughness: 0.6 })); mesh.name = "Body"; mesh.add(bones[0]); mesh.bind(new T.Skeleton(bones));
const scene = new T.Scene(); scene.add(mesh);
const q = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray(), track = (bone, times, rots) => new T.QuaternionKeyframeTrack(bone + ".quaternion", times, rots.flatMap((r) => q(...r)));
const clips = [new T.AnimationClip("Idle", 2, [track("spine", [0, 1, 2], [[0, 0, 0.04], [0, 0, -0.04], [0, 0, 0.04]])]), new T.AnimationClip("Walk", 1, [track("legL", [0, 0.5, 1], [[0.6, 0, 0], [-0.6, 0, 0], [0.6, 0, 0]]), track("legR", [0, 0.5, 1], [[-0.6, 0, 0], [0.6, 0, 0], [-0.6, 0, 0]])]),
  new T.AnimationClip("Attack", 0.6, [track("armR", [0, 0.2, 0.6], [[0, 0, 0], [-2.4, 0, 0], [0, 0, 0]])]), new T.AnimationClip("Death", 1, [track("hips", [0, 1], [[0, 0, 0], [-1.4, 0, 0]])])];
new GLTFExporter().parse(scene, (buf) => { window.out = Array.from(new Uint8Array(buf)); }, (e) => { window.err = String(e); }, { binary: true, animations: clips });
</script>`;
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.setHeader("content-type", "text/html"); return r.end(html); } const f = u === "/three.module.js" ? path.join(three, "build/three.module.js") : path.join(three, "examples", u.replace(/^\/jsm\//, "jsm/")); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", "text/javascript"); r.end(fs.readFileSync(f)); }).listen(0);
const b = await puppeteer.launch({ executablePath: process.env.PROMIS_CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] }), p = await b.newPage();
await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.out || window.err, { timeout: 30000 });
const r = await p.evaluate(() => ({ out: window.out, err: window.err })); if (r.err) throw new Error(r.err);
fs.writeFileSync(path.join(here, "fixtures/hero.glb"), Buffer.from(r.out)); console.log("hero.glb", r.out.length, "bytes"); await b.close(); srv.close();

"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** A village assembled from generated models. Every object came out of the 3D engine: words to image, image to model. The layout, ground and lights are written here. */
type Put = [model: string, x: number, z: number, height: number, turn: number];
const face = (x: number, z: number, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z); // the turn that points a model's front at a place
const at = (m: string, x: number, z: number, h: number, t = face(x, z)): Put => [m, x, z, h, t];
const ring = (m: string[], n: number, r: number, h: number[], from = 0.3): Put[] => Array.from({ length: n }, (_, i) => { const a = from + (i / n) * Math.PI * 2, rr = r + ((i * 7) % 5) - 2; return at(m[i % m.length], Math.cos(a) * rr, Math.sin(a) * rr, h[i % h.length] * (0.9 + ((i * 3) % 4) * 0.07), a * 3); });
const PLAN: Put[] = [
  at("tavern", -12, -5, 7), at("cottage", 10, -8, 5.4), at("townhouse", 13, 4, 6.8), at("forge", -12, 7, 5.6), at("chapel", 1, -17, 8.5, face(1, -17, 1, 0)), at("tower", -10, -19, 11),
  at("well", 0, 0, 2.5, 0.4), at("wanderer", 1.6, 3.4, 1.75, face(1.6, 3.4, 6, 14)), at("cart", -4.2, 3.2, 1.6, 1.9), at("signpost", 2.5, 9.5, 2.9, 0.3), at("cauldron", 7.2, -4.4, 1.05), at("barrels", -8.6, -1.6, 1.5, 0.9), at("barrels", -9.6, 4.2, 1.3, 2.4),
  at("lantern", 3.6, -3.4, 3.2), at("lantern", -3.8, -3.6, 3.2), at("lantern", 5.4, 5.6, 3.2), at("lantern", -5.6, 6.2, 3.2), at("lantern", 0.6, 14, 3.2),
  at("runestone", -2.6, 11.5, 2.7, 0.2), at("runestone", 3.4, 12.5, 2.4, -0.4), at("crystals", -16, -12, 2.2, 1), at("crystals", 17, -3, 1.6, 2), at("crystals", -6, -22, 1.9, 0.5),
  at("grave", 7.5, -18, 1.35, 0.1), at("grave", 9.6, -19.4, 1.2, -0.2), at("grave", 8.4, -21.5, 1.4, 0.3), at("grave", 11.4, -17.2, 1.25, 0), at("grave", 11.6, -21.4, 1.15, -0.1),
  at("fence", 6, -15.4, 1.25, 0), at("fence", 9, -15.2, 1.25, 0.05), at("fence", 12, -15.4, 1.25, -0.05), at("fence", 13.8, -17.2, 1.25, Math.PI / 2), at("fence", 13.9, -20.2, 1.25, Math.PI / 2),
  at("mushroom", -17, 1, 2.7, 0.6), at("mushroom", -18.6, 2.6, 1.7, 2), at("mushroom", 16, 10, 2.3, 1.2), at("stump", -7, 13, 2.2, 0.7), at("stump", 9, 12.5, 1.8, 2.6), at("stump", 18, -11, 2, 4),
  ...ring(["tree-a", "tree-b"], 11, 25, [7.5, 5.8], 0.15),
];
const GLOW: [x: number, y: number, z: number, strength: number][] = [[3.6, 2.6, -3.4, 30], [-3.8, 2.6, -3.6, 30], [5.4, 2.6, 5.6, 30], [-5.6, 2.6, 6.2, 30], [0.6, 2.6, 14, 26], [7.2, 1.3, -4.4, 22], [9.6, 1.6, -19, 20], [-10, 8, -18, 26]];
const MODELS = [...new Set(PLAN.map((p) => p[0]))];

export default function Village3D() {
  const host = useRef<HTMLDivElement>(null), [state, setState] = useState<"loading" | "ready" | "error">("loading"), [stats, setStats] = useState<{ objects: number; kinds: number; triangles: number } | null>(null);
  useEffect(() => {
    const el = host.current; if (!el) return; let dead = false, raf = 0;
    let renderer: THREE.WebGLRenderer; try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setState("error"); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.5; renderer.outputColorSpace = THREE.SRGBColorSpace; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), night = new THREE.Color(0x171128); scene.background = night; scene.fog = new THREE.FogExp2(night, 0.011);
    const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 220); cam.position.set(17, 9.5, 27);
    const ctl = new OrbitControls(cam, renderer.domElement); ctl.target.set(0, 2.6, -3); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.47; ctl.minDistance = 5; ctl.maxDistance = 55; ctl.autoRotate = true; ctl.autoRotateSpeed = 0.4; ctl.addEventListener("start", () => { ctl.autoRotate = false; });
    scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x3b3148, 5.2)); const moon = new THREE.DirectionalLight(0xe8ebff, 6); moon.position.set(-14, 22, 10); scene.add(moon);
    for (const [x, y, z, s] of GLOW) { const l = new THREE.PointLight(0xb46bff, s * 0.7, 13, 1.8); l.position.set(x, y, z); scene.add(l); }
    const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 72), new THREE.MeshStandardMaterial({ color: 0x110e18, roughness: 1 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const dirt = new THREE.MeshStandardMaterial({ color: 0x1d1826, roughness: 1 }), flat = (g: THREE.BufferGeometry, x: number, z: number, turn = 0) => { const m = new THREE.Mesh(g, dirt); m.rotation.x = -Math.PI / 2; m.rotation.z = turn; m.position.set(x, 0.012, z); scene.add(m); };
    flat(new THREE.CircleGeometry(6.2, 48), 0, 0); flat(new THREE.PlaneGeometry(3.4, 14), 0.8, 12, -0.07); flat(new THREE.PlaneGeometry(3, 12), 0.6, -10.5, 0.04); flat(new THREE.PlaneGeometry(3, 9), -8, -2.6, Math.PI / 2 - 0.3); flat(new THREE.PlaneGeometry(3, 9), 8.4, -3.4, Math.PI / 2 + 0.45);
    const sp = new Float32Array(1200); for (let i = 0; i < 400; i++) { const a = i * 2.399963, r = 90 + (i % 7) * 5, h = 16 + ((i * 37) % 70); sp[i * 3] = Math.cos(a) * r; sp[i * 3 + 1] = h; sp[i * 3 + 2] = Math.sin(a) * r; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfc8ff, size: 0.4, fog: false })));
    const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
    const loader = new GLTFLoader();
    Promise.all(MODELS.map((m) => loader.loadAsync(`/promis3d/world/${m}.glb`).then((g) => [m, g.scene] as const))).then((loaded) => {
      if (dead) return; const lib = new Map(loaded); let tris = 0;
      for (const [m, x, z, height, turn] of PLAN) {
        const o = lib.get(m)!.clone(true), box = new THREE.Box3().setFromObject(o), h = box.max.y - box.min.y || 1; o.scale.setScalar(height / h); o.position.set(x, -box.min.y * (height / h), z); o.rotation.y = turn; scene.add(o);
        o.traverse((c) => { const k = c as THREE.Mesh; if (k.isMesh) { const g = k.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; const mat = k.material as THREE.MeshStandardMaterial; mat.roughness = Math.max(mat.roughness ?? 0.9, 0.85); mat.metalness = 0; } });
      }
      setStats({ objects: PLAN.length, kinds: MODELS.length, triangles: Math.round(tris) }); setState("ready"); renderer.domElement.dataset.ready = "1";
    }).catch(() => !dead && setState("error"));
    let seen = true; const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(el); // nothing is drawn while the scene is scrolled out of view or the tab is hidden
    const tick = () => { raf = requestAnimationFrame(tick); if (!seen || document.hidden) return; ctl.update(); renderer.render(scene, cam); }; tick();
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); ctl.dispose(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] bg-black sm:aspect-[16/9]">
      <div ref={host} className="absolute inset-0 touch-none [&>canvas]:h-full [&>canvas]:w-full" />
      {state !== "ready" && <p className="absolute inset-0 grid place-items-center text-sm text-dim">{state === "loading" ? "Loading the village" : "The village could not be shown."}</p>}
      {stats && <p className="absolute bottom-3 left-3 rounded-full border border-line bg-black/50 px-3 py-1.5 text-[0.6875rem] text-dim" data-village-stats>{stats.objects} objects from {stats.kinds} models · {stats.triangles.toLocaleString("en-US")} triangles · drag to look around</p>}
    </div>
  );
}

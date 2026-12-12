"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { inspectGlb, animationReady, type GlbReport } from "@/lib/promis3d";

/** Shows one GLB file: orbit, zoom, wireframe, and the numbers measured from the file itself. */
export default function Viewer3D({ src, onReport }: { src: string; onReport?: (r: GlbReport) => void }) {
  const host = useRef<HTMLDivElement>(null), api = useRef<{ wire(on: boolean): void; reset(): void; spin(on: boolean): void } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading"), [wire, setWire] = useState(false), [spin, setSpin] = useState(true), [report, setReport] = useState<GlbReport | null>(null);
  useEffect(() => {
    const el = host.current; if (!el) return; let dead = false, raf = 0, turning = true; setState("loading"); setReport(null);
    let renderer: THREE.WebGLRenderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setState("error"); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; el.appendChild(renderer.domElement); renderer.domElement.dataset.viewer = "3d";
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100), pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 2); scene.add(key);
    const ctl = new OrbitControls(cam, renderer.domElement); ctl.enableDamping = true; ctl.addEventListener("start", () => { turning = false; setSpin(false); });
    const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
    let home = () => {}; const mats: THREE.MeshStandardMaterial[] = [];
    fetch(src).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((buf) => {
      if (dead) return; const rep = inspectGlb(new Uint8Array(buf)); setReport(rep); onReport?.(rep); if (!rep.valid) { setState("error"); return; }
      new GLTFLoader().parse(buf, "", (g) => {
        if (dead) return; const box = new THREE.Box3().setFromObject(g.scene), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z) || 1;
        g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) for (const x of Array.isArray(m.material) ? m.material : [m.material]) { const sm = x as THREE.MeshStandardMaterial; sm.roughness = Math.max(sm.roughness ?? 0.7, 0.55); sm.metalness = Math.min(sm.metalness ?? 0, 0.1); mats.push(sm); } });
        const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.position.set(c.x, box.min.y - 0.001, c.z); scene.add(g.scene, floor);
        home = () => { ctl.target.copy(c); cam.position.set(c.x + r * 0.25, c.y + r * 0.3, c.z + r * 2.2); cam.near = r / 100; cam.far = r * 50; cam.updateProjectionMatrix(); ctl.update(); }; home(); setState("ready"); renderer.domElement.dataset.ready = "1";
      }, () => setState("error"));
    }).catch(() => !dead && setState("error"));
    api.current = { wire: (on) => mats.forEach((m) => { m.wireframe = on; }), reset: () => home(), spin: (on) => { turning = on; } };
    const tick = () => { raf = requestAnimationFrame(tick); ctl.autoRotate = turning; ctl.autoRotateSpeed = 1.2; ctl.update(); renderer.render(scene, cam); }; tick();
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); pm.dispose(); renderer.dispose(); renderer.domElement.remove(); api.current = null; };
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = report ? animationReady(report) : null, btn = "rounded-full border border-line px-3 py-1.5 text-[0.6875rem] text-dim hover:text-ink";
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] bg-black/40 lg:aspect-[4/3]">
        <div ref={host} className="absolute inset-0 touch-none [&>canvas]:h-full [&>canvas]:w-full" />
        {state !== "ready" && <p className="absolute inset-0 grid place-items-center text-sm text-dim">{state === "loading" ? "Loading the model" : "This model could not be shown."}</p>}
        <div className="absolute bottom-3 left-3 flex gap-2">
          <button className={btn} aria-pressed={wire} onClick={() => { api.current?.wire(!wire); setWire(!wire); }}>{wire ? "Surface" : "Wireframe"}</button>
          <button className={btn} aria-pressed={spin} onClick={() => { api.current?.spin(!spin); setSpin(!spin); }}>{spin ? "Stop" : "Turn"}</button>
          <button className={btn} onClick={() => api.current?.reset()}>Reset</button>
        </div>
      </div>
      <dl className="grid content-start gap-2 text-sm" data-report>
        {report && ([["Triangles", report.triangles.toLocaleString("en-US")], ["Vertices", report.vertices.toLocaleString("en-US")], ["Draw calls", String(report.drawCalls)], ["Materials", String(report.materials)], ["Textures", report.textures ? `${report.textures} (largest ${report.maxTexture ?? "?"} px)` : "none"], ["Colour", report.vertexColours ? "per vertex" : report.materials ? "material" : "none"], ["File", `${(report.bytes / 1048576).toFixed(2)} MB`], ["Size", report.bounds ? report.bounds.size.map((n) => n.toFixed(2)).join(" × ") : "unknown"], ["Skeleton", ready!.ready ? "yes" : "no"]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-dim">{k}</dt><dd className="font-mono text-[0.75rem]">{v}</dd></div>)}
        {report && <p className="pt-1 text-[0.8125rem] leading-relaxed text-dim">{report.problems.length ? report.problems.join(" ") : "Within the budget for a browser game."} {ready && !ready.ready ? ready.reason : ""}</p>}
      </dl>
    </div>
  );
}

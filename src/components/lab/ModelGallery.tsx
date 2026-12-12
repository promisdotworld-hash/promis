"use client";
/* The game's own 3D models, each one alive: every card turns its model on a lit pedestal, and the chosen one gets the big stage, where it
   can be turned by hand. One shared renderer draws all the small cards (a browser allows only a few 3D views at once), the stage has its
   own. Nothing here is a picture: these are the real files the game loads. */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

type Item = { id: string; kind: string; state: string };
const KIND: Record<string, string> = { character: "Character", creature: "Creature", building: "Building", nature: "Nature", prop: "Prop", vehicle: "Vehicle", weapon: "Weapon" };
const cache = new Map<string, Promise<THREE.Object3D | null>>();
function loadModel(url: string): Promise<THREE.Object3D | null> {
  if (!cache.has(url)) { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); cache.set(url, new Promise((res) => l.load(url, (g) => res(g.scene), undefined, () => res(null)))); }
  return cache.get(url)!.then((o) => (o ? o.clone(true) : null));
}
/** A scene with a pedestal, three lights and the model scaled to stand on it. */
function makeStage(accent: string) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.05, 100); cam.position.set(0, 1.15, 4.2); cam.lookAt(0, 0.8, 0);
  scene.add(new THREE.HemisphereLight(0xdfe4ff, 0x16121f, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(accent), 2.6); rim.position.set(-3, 2.5, -3); scene.add(rim);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.08, 64), new THREE.MeshStandardMaterial({ color: 0x111018, roughness: 0.35, metalness: 0.6 })); disc.position.y = -0.04; scene.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent) })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.005; scene.add(ring);
  const holder = new THREE.Group(); scene.add(holder);
  return { scene, cam, holder, ring };
}
function fit(o: THREE.Object3D) {
  const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const k = 1.65 / Math.max(s.y, s.x * 0.9, s.z * 0.9, 1e-3); o.scale.multiplyScalar(k); o.position.set(-c.x * k, -b.min.y * k, -c.z * k);
}

/* ---- the shared renderer for the cards ---- */
type Card = { el: HTMLCanvasElement; stage: ReturnType<typeof makeStage>; spin: number; fast: boolean; seen: boolean };
const cards = new Set<Card>(); let shared: THREE.WebGLRenderer | null = null, raf = 0, last = 0;
const SIZE = 320;
function loop(t: number) {
  raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
  if (!shared) { shared = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); shared.setPixelRatio(1); shared.setSize(SIZE, SIZE, false); shared.outputColorSpace = THREE.SRGBColorSpace; shared.toneMapping = THREE.ACESFilmicToneMapping; }
  for (const c of cards) { if (!c.seen) continue; c.spin += dt * (c.fast ? 1.6 : 0.45); c.stage.holder.rotation.y = c.spin; c.stage.holder.position.y = Math.sin(t / 900 + c.spin) * 0.03;
    shared.render(c.stage.scene, c.stage.cam); const g = c.el.getContext("2d"); if (g) { g.clearRect(0, 0, SIZE, SIZE); g.drawImage(shared.domElement, 0, 0); } }
}
function addCard(c: Card) { cards.add(c); if (!raf) raf = requestAnimationFrame(loop); }
function dropCard(c: Card) { cards.delete(c); if (!cards.size && raf) { cancelAnimationFrame(raf); raf = 0; } }

function ModelCard({ url, item, accent, active, onPick }: { url: string; item: Item; accent: string; active: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), [ok, setOk] = useState<boolean | null>(null), card = useRef<Card | null>(null);
  useEffect(() => { if (item.state !== "done" || !ref.current) return; let on = true; const c: Card = { el: ref.current, stage: makeStage(accent), spin: Math.random() * 6, fast: false, seen: false }; card.current = c;
    const io = new IntersectionObserver(([e]) => { c.seen = e.isIntersecting; }, { rootMargin: "120px" }); io.observe(ref.current);
    loadModel(url).then((o) => { if (!on) return; if (!o) { setOk(false); return; } fit(o); c.stage.holder.add(o); setOk(true); addCard(c); });
    return () => { on = false; io.disconnect(); dropCard(c); }; }, [url, item.state, accent]);
  const busy = item.state === "building" || item.state === "waiting", bad = item.state === "failed" || ok === false;
  return (
    <button type="button" onClick={onPick} onMouseEnter={() => card.current && (card.current.fast = true)} onMouseLeave={() => card.current && (card.current.fast = false)}
      className="group relative overflow-hidden rounded-md border text-left transition-transform duration-300 hover:-translate-y-0.5" style={{ borderColor: active ? accent : "var(--line)", background: "radial-gradient(120% 90% at 50% 20%, #1b1726 0%, #0a090e 70%)" }}>
      <div className="relative aspect-square">
        <canvas ref={ref} width={SIZE} height={SIZE} className="absolute inset-0 h-full w-full" style={{ opacity: ok ? 1 : 0, transition: "opacity .6s" }} />
        {(busy || (ok === null && !bad)) && <div className="absolute inset-0 grid place-items-center"><div className="h-14 w-14 animate-spin rounded-full border border-t-transparent" style={{ borderColor: `${accent}66`, borderTopColor: "transparent" }} /><span className="absolute bottom-3 text-[0.6875rem] text-faint">{busy ? "Being made" : "Loading"}</span></div>}
        {bad && <div className="absolute inset-0 grid place-items-center text-[0.6875rem] text-faint">Could not be made</div>}
      </div>
      <div className="flex items-center justify-between gap-2 border-t px-3 py-2" style={{ borderColor: "var(--line)" }}>
        <span className="truncate font-mono text-xs text-silver">{item.id.replace(/-/g, " ")}</span>
        <span className="shrink-0 text-[0.6875rem]" style={{ color: accent }}>{KIND[item.kind] ?? item.kind}</span>
      </div>
    </button>
  );
}

/** The big stage: the chosen model, turned by hand or turning slowly by itself. */
function Stage({ url, item, accent }: { url: string; item: Item; accent: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = host.current; if (!el) return; let on = true, yaw = 0.6, vel = 0, drag = false, lx = 0, id = 0, t0 = performance.now();
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; el.appendChild(r.domElement); r.domElement.style.cssText = "width:100%;height:100%;display:block;cursor:grab;touch-action:none";
    const st = makeStage(accent); st.cam.position.set(0, 1.25, 3.9); st.cam.lookAt(0, 0.82, 0);
    const size = () => { const w = el.clientWidth, h = el.clientHeight; r.setSize(w, h, false); st.cam.aspect = w / Math.max(1, h); st.cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
    const down = (e: PointerEvent) => { drag = true; lx = e.clientX; r.domElement.setPointerCapture(e.pointerId); r.domElement.style.cursor = "grabbing"; };
    const move = (e: PointerEvent) => { if (!drag) return; vel = (e.clientX - lx) * 0.01; yaw += vel; lx = e.clientX; };
    const up = () => { drag = false; r.domElement.style.cursor = "grab"; };
    r.domElement.addEventListener("pointerdown", down); r.domElement.addEventListener("pointermove", move); r.domElement.addEventListener("pointerup", up); r.domElement.addEventListener("pointercancel", up);
    loadModel(url).then((o) => { if (on && o) { fit(o); st.holder.add(o); } });
    const tick = (t: number) => { id = requestAnimationFrame(tick); if (!drag) { vel *= 0.94; yaw += vel + 0.004; } st.holder.rotation.y = yaw; st.holder.position.y = Math.sin(t / 1100) * 0.04; (st.ring.material as THREE.MeshBasicMaterial).opacity = 1; st.ring.scale.setScalar(1 + Math.sin((t - t0) / 700) * 0.015); r.render(st.scene, st.cam); };
    id = requestAnimationFrame(tick);
    return () => { on = false; cancelAnimationFrame(id); ro.disconnect(); r.dispose(); r.domElement.remove(); };
  }, [url, accent]);
  return (
    <div className="relative overflow-hidden rounded-md border" style={{ borderColor: "var(--line)", background: `radial-gradient(90% 80% at 50% 25%, ${accent}22 0%, #121019 45%, #07070a 100%)` }}>
      <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px)", backgroundSize: "36px 36px", maskImage: "radial-gradient(ellipse at 50% 70%,#000 0,transparent 70%)", WebkitMaskImage: "radial-gradient(ellipse at 50% 70%,#000 0,transparent 70%)" }} />
      <div ref={host} className="relative h-[46vh] min-h-[300px] w-full" />
      <div className="pointer-events-none absolute left-5 top-5"><div className="text-[0.6875rem]" style={{ color: accent }}>{KIND[item.kind] ?? item.kind}</div><div className="mt-1 text-2xl font-medium capitalize text-ink">{item.id.replace(/-/g, " ")}</div></div>
      <div className="pointer-events-none absolute bottom-4 right-5 text-[0.6875rem] text-faint">Drag to turn</div>
    </div>
  );
}

export function ModelGallery({ projectId, accent = "#b9a3ff" }: { projectId: string; accent?: string }) {
  const [list, setList] = useState<Item[] | null>(null), [pick, setPick] = useState<string | null>(null);
  useEffect(() => { let on = true; const get = () => fetch(`/api/projects/${projectId}/models`, { cache: "no-store" }).then((r) => r.json()).then((j: { models?: Item[] }) => { if (on) setList(j.models ?? []); }).catch(() => { if (on) setList([]); }); void get(); const t = setInterval(get, 8000); return () => { on = false; clearInterval(t); }; }, [projectId]);
  if (!list || !list.length) return null;
  const url = (id: string) => `/api/models/${projectId}/${id}.glb`, done = list.filter((m) => m.state === "done"), cur = list.find((m) => m.id === pick && m.state === "done") ?? done[0];
  return (
    <section>
      <div className="flex items-baseline justify-between"><div className="label label-ink">3D world · {list.length} models</div><div className="text-[0.6875rem] text-faint">{done.length} of {list.length} made</div></div>
      {cur && <div className="mt-4"><Stage key={cur.id} url={url(cur.id)} item={cur} accent={accent} /></div>}
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {list.map((m) => <ModelCard key={m.id} url={url(m.id)} item={m} accent={accent} active={cur?.id === m.id} onPick={() => m.state === "done" && setPick(m.id)} />)}
      </div>
    </section>
  );
}

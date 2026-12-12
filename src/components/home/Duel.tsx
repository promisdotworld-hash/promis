"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * The hero's duel. Two characters generated with Promis face each other across the headline and fight: they wind up, throw, block, leap and get knocked back: fire
 * from the left, ice from the right. The spells fly behind the words, and the letters they pass light up in their colour, so the
 * page itself seems to be standing in the middle of the fight.
 *
 * Everything is real time: the figures are rigged models playing their own clips, the spells are particles. It runs only while the
 * hero is on screen and the tab is visible, stands still for reduced motion, and tells its parent if WebGL is not there.
 */
type Side = { name: string; files: string[]; hue: THREE.Color; core: THREE.Color; spark: "fire" | "ice"; dir: 1 | -1 };
const SIDES: [Side, Side] = [
  { name: "ember", files: ["/games/duel/ember.glb", "/games/spirebreak/kael.glb"], hue: new THREE.Color("#ff6a1f"), core: new THREE.Color("#ffe2a8"), spark: "fire", dir: 1 },
  { name: "rime", files: ["/games/duel/rime.glb", "/games/spirebreak/frostine.glb"], hue: new THREE.Color("#4fc3ff"), core: new THREE.Color("#eaf9ff"), spark: "ice", dir: -1 },
];
// Every figure Promis rigs carries the same clip library, so the fight is cut from real clips. The first name found is used.
const CLIP = { ready: ["Sword_Idle", "Spell_Simple_Idle_Loop", "Idle_Loop"], enter: ["Spell_Simple_Enter"], shoot: ["Spell_Simple_Shoot", "Punch_Cross", "OverhandThrow"], hit: ["Hit_Chest", "Hit_Head"], jump: ["NinjaJump_Idle_Loop", "Jump_Loop"], block: ["Sword_Block"] } as const;
type Act = keyof typeof CLIP;
const ONCE: Act[] = ["enter", "shoot", "hit", "block"];

interface Fighter { side: Side; root: THREE.Group; mixer: THREE.AnimationMixer; acts: Partial<Record<Act, THREE.AnimationAction>>; now: Act; hand: THREE.Object3D | null; light: THREE.PointLight; orb: THREE.Sprite; home: THREE.Vector3; off: THREE.Vector3; sway: number; busy: number; height: number; lean: number; leanT: number; jump: number; charge: { t: number; dur: number; big: boolean } | null }
interface Bolt { from: Fighter; to: Fighter; a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; t: number; dur: number; end: "hit" | "block" | "dodge" | "clash"; big: boolean; glow: THREE.Sprite; light: THREE.PointLight; done: boolean }
interface Fx { s: THREE.Sprite; t: number; dur: number; from: number; to: number }

function glowTexture(ring = false): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (ring) { r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.62, "rgba(255,255,255,0)"); r.addColorStop(0.8, "rgba(255,255,255,0.95)"); r.addColorStop(0.9, "rgba(255,255,255,0.25)"); r.addColorStop(1, "rgba(255,255,255,0)"); }
  else { r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.18, "rgba(255,255,255,0.85)"); r.addColorStop(0.45, "rgba(255,255,255,0.22)"); r.addColorStop(1, "rgba(255,255,255,0)"); }
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A pool of additive points: sparks, embers, frost. Dead particles are simply black, which adds nothing. */
class Sparks {
  n: number; pos: Float32Array; col: Float32Array; vel: Float32Array; life: Float32Array; max: Float32Array; base: Float32Array; grav: Float32Array; head = 0; points: THREE.Points;
  constructor(n: number, map: THREE.Texture, size: number) {
    this.n = n; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.base = new Float32Array(n * 3); this.grav = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size, map, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true })); this.points.frustumCulled = false;
  }
  emit(p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, life: number, grav: number) {
    const i = this.head; this.head = (i + 1) % this.n; this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3); this.base.set([c.r, c.g, c.b], i * 3); this.life[i] = life; this.max[i] = life; this.grav[i] = grav;
  }
  step(dt: number) {
    for (let i = 0; i < this.n; i++) {
      const k = i * 3; if (this.life[i] <= 0) { if (this.col[k] || this.col[k + 1] || this.col[k + 2]) this.col[k] = this.col[k + 1] = this.col[k + 2] = 0; continue; }
      this.life[i] -= dt; this.vel[k + 1] += this.grav[i] * dt; this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      const f = Math.max(0, this.life[i] / this.max[i]), a = f * f; this.col[k] = this.base[k] * a; this.col[k + 1] = this.base[k + 1] * a; this.col[k + 2] = this.base[k + 2] * a;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
  }
}

export default function Duel({ lit, className = "", onFail }: { /** elements whose text lights up as a spell passes behind them; the first is the headline */ lit?: React.RefObject<HTMLElement | null>[]; className?: string; onFail?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" }); } catch { onFail?.(); return; }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(1.75, devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;opacity:0;transition:opacity 1400ms cubic-bezier(0.22,1,0.36,1)"; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60); cam.position.set(0, 0, 12);
    scene.add(new THREE.HemisphereLight(0xf2f5fb, 0x23252c, 1.5)); const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(0, 3, 7); scene.add(key);
    const tex = glowTexture(), ringTex = glowTexture(true), sparks = new Sparks(1400, tex, 0.15), mist = new Sparks(320, tex, 0.55); scene.add(sparks.points, mist.points);
    const fighters: Fighter[] = [], bolts: Bolt[] = [], fx: Fx[] = [], queue: { at: number; fn: () => void }[] = [];
    let disposed = false, W = 1, H = 1, viewW = 1, viewH = 1, scale = 1, narrow = false, clock = 0, shake = 0; const flash = { x: -999, y: -999, a: 0, c: new THREE.Color() };
    const later = (d: number, fn: () => void) => queue.push({ at: clock + d, fn });
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);

    const layout = () => {
      W = el.clientWidth || 1; H = el.clientHeight || 1; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
      viewH = 2 * cam.position.z * Math.tan((cam.fov * Math.PI) / 360); viewW = viewH * cam.aspect; narrow = W < 900;
      // On a wide screen the two stand beside the words. On a phone there is no beside, so they stand on the headline, smaller.
      scale = Math.min(viewH * 0.38, viewW * 0.18); let x = Math.min(viewW * 0.38, viewW / 2 - scale * 0.55), y = -viewH * 0.25;
      const h1 = lit?.[0]?.current;
      if (narrow && h1) { const top = h1.getBoundingClientRect().top - el.getBoundingClientRect().top, px = viewH / H, room = Math.max(60, top - 74); scale = Math.min(viewH * 0.2, room * px); y = viewH / 2 - (top - 6) * px; x = Math.min(viewW * 0.3, viewW / 2 - scale * 0.45); }
      fighters.forEach((f) => { f.home.set(-f.side.dir * x, y, 0); });
    };
    /** where the headline is, in the scene: the spells are thrown through this point */
    const headline = (out: THREE.Vector3) => { const h1 = lit?.[0]?.current; if (!h1 || narrow) return out.set(0, fighters[0] ? fighters[0].home.y + scale * 0.75 : 0, -0.6); const r = h1.getBoundingClientRect(), o = el.getBoundingClientRect(); return out.set(((r.left + r.width / 2 - o.left) / W - 0.5) * viewW, (0.5 - (r.top + r.height / 2 - o.top) / H) * viewH, -0.6); };

    const play = (f: Fighter, a: Act, fade = 0.15) => { const next = f.acts[a]; if (!next || (f.now === a && !ONCE.includes(a))) return; const prev = f.acts[f.now]; next.reset().setEffectiveWeight(1).fadeIn(fade).play(); if (prev && prev !== next) prev.fadeOut(fade); f.now = a; };
    const rest = (f: Fighter, a: Act, after: number) => later(after, () => { if (f.now === a) play(f, "ready", 0.22); });
    const chest = (f: Fighter, out = new THREE.Vector3()) => out.copy(f.root.position).add(new THREE.Vector3(0, scale * 0.5, 0));
    const handOf = (f: Fighter, out = new THREE.Vector3()) => (f.hand ? f.hand.getWorldPosition(out) : chest(f, out).add(new THREE.Vector3(f.side.dir * scale * 0.3, 0, 0)));
    const pop = (at: THREE.Vector3, c: THREE.Color, to: number, dur = 0.45, ring = true) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ring ? ringTex : tex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.position.copy(at); s.scale.setScalar(0.01); scene.add(s); fx.push({ s, t: 0, dur, from: ring ? to * 0.15 : to * 0.6, to }); };
    const spray = (at: THREE.Vector3, s: Side, n: number, power: number, away = 0) => { for (let i = 0; i < n; i++) { const v = new THREE.Vector3(Math.random() - 0.5 + away, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar(scale * power * rnd(0.3, 1)); sparks.emit(at, v, i % 3 ? s.hue : s.core, rnd(0.35, 0.95), s.spark === "fire" ? 2.2 : -5); } };
    const light = (at: THREE.Vector3, c: THREE.Color, a = 1) => { p2.copy(at).project(cam); flash.x = (p2.x * 0.5 + 0.5) * W; flash.y = (-p2.y * 0.5 + 0.5) * H; flash.a = a; flash.c.copy(c); };
    const p2 = new THREE.Vector3();

    const launch = (f: Fighter, to: Fighter, big: boolean, meet?: THREE.Vector3) => {
      const a = handOf(f), s = f.side; let end: Bolt["end"] = "clash", b = meet?.clone() ?? new THREE.Vector3(), dur = 0.5;
      if (!meet) {
        const r = Math.random(); end = r < 0.4 ? "hit" : r < 0.72 || !to.acts.block ? "dodge" : "block"; dur = rnd(0.5, 0.68);
        if (end === "dodge") { b.set(to.home.x * 1.9, to.home.y + scale * 0.3, 0); later(dur * 0.55 - 0.2, () => { to.busy = 0.85; to.jump = 0.001; play(to, "jump", 0.08); later(0.6, () => play(to, "ready", 0.16)); }); }
        else if (end === "block") { chest(to, b).x += to.side.dir * scale * 0.3; later(Math.max(0, dur - 0.24), () => { to.busy = 0.7; to.leanT = 0.1; play(to, "block", 0.07); }); }
        else chest(to, b);
      }
      // Most spells are thrown in a curve that carries them behind the headline; the rest go flat and low, behind the prompt.
      const c = a.clone().lerp(b, 0.5); if (meet) c.y += scale * 0.12; else if (!narrow && Math.random() < 0.6) { c.y = 2 * headline(p2).y - 0.5 * (a.y + b.y); dur += 0.22; } else c.y += scale * rnd(-0.05, 0.3); c.z = -0.6;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: s.core, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), lamp = new THREE.PointLight(s.hue, big ? 34 : 20, scale * 6, 2); scene.add(glow, lamp);
      bolts.push({ from: f, to, a, b, c, t: 0, dur, end, big, glow, light: lamp, done: false });
      pop(a, s.hue, scale * (big ? 2.4 : 1.3), 0.4); pop(a, s.core, scale * (big ? 1.5 : 0.8), 0.22, false); spray(a, s, big ? 40 : 18, big ? 3.4 : 2.2, s.dir * 0.8); shake = Math.max(shake, big ? 0.5 : 0.16);
    };
    /** wind up, then throw. Returns false if the fighter is still in the middle of something. */
    const cast = (f: Fighter, to: Fighter, big = false, meet?: THREE.Vector3) => {
      if (f.busy > 0 || !f.acts.shoot) return false; const wind = big ? 1.0 : 0.4; f.busy = wind + 0.5; f.charge = { t: 0, dur: wind, big }; f.leanT = -0.14; play(f, "enter", 0.1);
      later(wind - 0.1, () => play(f, "shoot", 0.06));
      later(wind, () => { f.charge = null; f.leanT = 0.24; f.off.x += f.side.dir * scale * 0.16; launch(f, to, big, meet); later(0.26, () => { f.leanT = 0; }); rest(f, "shoot", 0.5); });
      return true;
    };
    const land = (b: Bolt, at: THREE.Vector3) => {
      const s = b.from.side, to = b.to;
      if (b.end === "dodge") return;
      if (b.end === "clash") { // the two spells meet behind the headline
        const other = bolts.find((o) => o !== b && o.end === "clash" && !o.done); if (other) { other.done = true; scene.remove(other.glow, other.light); (other.glow.material as THREE.Material).dispose(); }
        for (const f of fighters) { spray(at, f.side, 90, 6.5); pop(at, f.side.hue, scale * (f.side.dir > 0 ? 5.2 : 3.6), 0.7); f.busy = 0.9; f.off.x -= f.side.dir * scale * 0.5; f.leanT = -0.32; play(f, "hit", 0.06); later(0.3, () => { f.leanT = 0; }); rest(f, "hit", 0.6); f.light.intensity = 34; }
        pop(at, new THREE.Color(0xffffff), scale * 3.2, 0.3, false); for (let i = 0; i < 10; i++) mist.emit(at, new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 0.8), 0).multiplyScalar(scale), (i % 2 ? SIDES[0] : SIDES[1]).hue.clone().multiplyScalar(0.4), 1.1, 0.3);
        shake = 1; light(at, new THREE.Color(0xffffff), 1.6); return;
      }
      if (b.end === "block") { spray(at, s, 30, 3.4, -s.dir * 0.9); pop(at, to.side.core, scale * 1.5, 0.35); pop(at, s.hue, scale * 0.9, 0.2, false); to.off.x -= to.side.dir * scale * 0.14; shake = Math.max(shake, 0.22); later(0.2, () => { to.leanT = 0; }); rest(to, "block", 0.42); return; }
      spray(at, s, 54, 4.2); pop(at, s.hue, scale * 2.2, 0.5); pop(at, s.core, scale * 1.4, 0.24, false); for (let i = 0; i < 6; i++) mist.emit(at, new THREE.Vector3(rnd(-0.5, 0.5) * scale, rnd(0, 0.7) * scale, 0), s.hue.clone().multiplyScalar(0.35), 0.9, 0.4);
      to.busy = 0.6; to.off.x -= to.side.dir * scale * 0.36; to.leanT = -0.3; play(to, "hit", 0.05); later(0.24, () => { to.leanT = 0; }); rest(to, "hit", 0.5); to.light.intensity = 30; to.light.color.copy(s.hue); later(0.4, () => to.light.color.copy(to.side.hue)); shake = Math.max(shake, 0.4);
    };

    const loader = new GLTFLoader();
    const load = (side: Side, i = 0): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> => new Promise((res, rej) => loader.load(side.files[i], (g) => res(g), undefined, () => (i + 1 < side.files.length ? load(side, i + 1).then(res, rej) : rej(new Error("no model")))));
    Promise.all(SIDES.map((s) => load(s))).then((models) => {
      if (disposed) return;
      models.forEach((g, i) => {
        const side = SIDES[i], root = new THREE.Group(), body = g.scene; root.add(body); const skins: THREE.SkinnedMesh[] = [];
        body.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.frustumCulled = false; if (m.isSkinnedMesh) skins.push(m); } });
        const bounds = new THREE.Box3().setFromObject(body), height = Math.max(0.2, bounds.max.y - bounds.min.y); body.position.y = -bounds.min.y;
        // An ink line around the figure, the way a drawn character has one: the same skinned mesh again, pushed out along its normals and seen from inside.
        for (const m of skins) { const ink = new THREE.MeshBasicMaterial({ color: 0x06070a, side: THREE.BackSide }); ink.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${(height * 0.0075).toFixed(5)};`); }; const o = new THREE.SkinnedMesh(m.geometry, ink); o.bind(m.skeleton, m.bindMatrix); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); o.frustumCulled = false; m.parent?.add(o); }
        body.rotation.y = side.dir * (Math.PI / 2 - 0.5); // facing the other one, opened a little toward us
        const mixer = new THREE.AnimationMixer(body), acts: Fighter["acts"] = {};
        (Object.keys(CLIP) as Act[]).forEach((k) => { const clip = CLIP[k].map((n) => g.animations.find((c) => c.name === n)).find(Boolean); if (clip) { const a = mixer.clipAction(clip); if (ONCE.includes(k)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } acts[k] = a; } });
        let hand: THREE.Object3D | null = null; body.traverse((o) => { if (!hand && /^hand_r$|RightHand$|hand\.R$/i.test(o.name)) hand = o; });
        const lamp = new THREE.PointLight(side.hue, 14, 14, 2); lamp.position.set(-side.dir * 0.5 * height, 0.8 * height, -0.7 * height); root.add(lamp); // from behind: a rim of its own colour
        const pool = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: side.hue, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 })); pool.scale.set(height * 2.2, height * 0.42, 1); pool.position.y = 0.02 * height; root.add(pool);
        const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: side.hue, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); scene.add(orb);
        const f: Fighter = { side, root, mixer, acts, now: "ready", hand, light: lamp, orb, home: new THREE.Vector3(), off: new THREE.Vector3(-side.dir * 3, 0, 0), sway: Math.random() * 6, busy: 0.6 + i * 0.3, height, lean: 0, leanT: 0, jump: 0, charge: null };
        acts.ready?.play(); mixer.update(Math.random() * 2); scene.add(root); fighters.push(f);
      });
      layout(); renderer.domElement.style.opacity = "1";
    }).catch(() => onFail?.());

    const ro = new ResizeObserver(layout); ro.observe(el); layout();
    let shown = true, raf = 0, last = performance.now(), turn = 0, wait = 1.5, rounds = 0, lastPaint = 1; const io = new IntersectionObserver(([e]) => { shown = e.isIntersecting; wake(); }); io.observe(el);
    const tmp = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
    const paint = (x: number, y: number, c: THREE.Color | null, a: number) => { if (a <= 0 && lastPaint <= 0) return; lastPaint = a; for (const r of lit ?? []) { const t = r.current; if (!t) continue; const b = t.getBoundingClientRect(), o = el.getBoundingClientRect(); t.style.setProperty("--fx", `${(o.left + x - b.left).toFixed(0)}px`); t.style.setProperty("--fy", `${(o.top + y - b.top).toFixed(0)}px`); t.style.setProperty("--fa", Math.min(1, a).toFixed(3)); if (c) t.style.setProperty("--fc", `${Math.round(c.r * 255)} ${Math.round(c.g * 255)} ${Math.round(c.b * 255)}`); } };
    const tick = (now: number) => {
      raf = 0; if (!shown || document.hidden || disposed) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt; const time = clock;
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= clock) { const [job] = queue.splice(i, 1); job.fn(); }
      if (fighters.length === 2) {
        for (const f of fighters) {
          const s = f.side, unit = scale / f.height; f.mixer.update(dt); f.busy = Math.max(0, f.busy - dt); f.light.intensity += (14 - f.light.intensity) * Math.min(1, dt * 5);
          // Weight: a spring back to its mark after every lunge and knock, a lean into each throw, a breath, a shift of the feet.
          f.off.multiplyScalar(Math.exp(-dt * 3.4)); f.lean += (f.leanT - f.lean) * Math.min(1, dt * 12); let up = 0; if (f.jump > 0) { f.jump += dt / 0.62; up = Math.sin(Math.PI * Math.min(1, f.jump)) * scale * 0.62; if (f.jump >= 1) f.jump = 0; }
          const sx = Math.sin(time * 0.7 + f.sway) * scale * 0.07 + Math.sin(time * 1.9 + f.sway * 2) * scale * 0.02;
          f.root.position.set(f.home.x + sx * s.dir + f.off.x, f.home.y + up, f.off.z); f.root.rotation.z = -s.dir * f.lean; const breath = 1 + Math.sin(time * 2.6 + f.sway) * 0.012; f.root.scale.set(unit, unit * breath, unit);
          handOf(f, p); const ch = f.charge; let orb = scale * (0.2 + Math.sin(time * 9 + f.sway) * 0.03);
          if (ch) { ch.t += dt; const k = Math.min(1, ch.t / ch.dur); orb = scale * (0.25 + k * (ch.big ? 1.1 : 0.55)) * (1 + Math.sin(time * 46) * 0.08); f.light.intensity = 14 + k * 22;
            for (let i = 0; i < (ch.big ? 5 : 3); i++) { q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(scale * rnd(0.5, ch.big ? 1.3 : 0.8)); tmp.copy(p).add(q); sparks.emit(tmp, q.multiplyScalar(-3.4), i % 2 ? s.hue : s.core, 0.28, 0); } }
          f.orb.position.copy(p); f.orb.scale.setScalar(orb);
          // an aura that never stops: embers climb off the one, frost falls off the other
          if (Math.random() < dt * 14) { tmp.copy(f.root.position).add(q.set(rnd(-0.28, 0.28) * scale, rnd(0, 0.9) * scale, rnd(-0.2, 0.2))); sparks.emit(tmp, q.set(rnd(-0.1, 0.1), s.spark === "fire" ? rnd(0.5, 1.2) : rnd(-0.5, -0.1), 0).multiplyScalar(scale), s.hue, rnd(0.6, 1.2), s.spark === "fire" ? 0.6 : -0.4); }
          if (Math.random() < dt * 7) sparks.emit(p, q.set(rnd(-0.3, 0.3), (s.spark === "fire" ? 1 : -0.6) * rnd(0.4, 1.2), rnd(-0.2, 0.2)).multiplyScalar(scale * 0.5), s.core, 0.6, s.spark === "fire" ? 0.8 : -1.5);
        }
        if (!still) { wait -= dt; if (wait <= 0) { const f = fighters[turn % 2], to = fighters[(turn + 1) % 2];
          if (rounds >= 4 && fighters.every((x) => x.busy <= 0)) { headline(tmp); const meet = tmp.clone(); cast(f, to, true, meet); cast(to, f, true, meet); rounds = 0; wait = 2.9; }
          else if (cast(f, to)) { turn++; rounds++; wait = rnd(0.95, 1.6); if (Math.random() < 0.3) wait = 0.5; } else wait = 0.15; } }
      }
      let lead: Bolt | null = null;
      for (const b of bolts) {
        if (b.done) continue; b.t += dt / b.dur; const t = Math.min(1, b.t), u = 1 - t, s = b.from.side, size = scale * (b.big ? 1.25 : 0.7);
        p.set(u * u * b.a.x + 2 * u * t * b.c.x + t * t * b.b.x, u * u * b.a.y + 2 * u * t * b.c.y + t * t * b.b.y, u * u * b.a.z + 2 * u * t * b.c.z + t * t * b.b.z);
        q.copy(p).sub(b.glow.position); b.glow.position.copy(p); b.light.position.copy(p).setZ(p.z + 0.8); b.glow.scale.setScalar(size * (1 + Math.sin(time * 40) * 0.12));
        for (let i = 0; i < (b.big ? 12 : 8); i++) { tmp.copy(p).addScaledVector(q, -Math.random()); sparks.emit(tmp, new THREE.Vector3(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.4, 0.4)).multiplyScalar(scale * (b.big ? 0.8 : 0.45)), i % 2 ? s.hue : s.core, rnd(0.3, 0.8), s.spark === "fire" ? 1.6 : -2.4); }
        if (Math.random() < 0.5) mist.emit(p, q.set(-s.dir * scale * 0.3, 0, 0), s.hue.clone().multiplyScalar(0.24), 0.7, s.spark === "fire" ? 0.5 : -0.3);
        if (!lead) lead = b;
        if (b.t >= 1) { b.done = true; land(b, p.clone()); scene.remove(b.glow, b.light); (b.glow.material as THREE.Material).dispose(); }
      }
      for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].done) bolts.splice(i, 1);
      for (let i = fx.length - 1; i >= 0; i--) { const e = fx[i]; e.t += dt / e.dur; const k = Math.min(1, e.t), o = 1 - (1 - k) * (1 - k); e.s.scale.setScalar(e.from + (e.to - e.from) * o); (e.s.material as THREE.SpriteMaterial).opacity = (1 - k) * (1 - k); if (k >= 1) { scene.remove(e.s); (e.s.material as THREE.Material).dispose(); fx.splice(i, 1); } }
      flash.a *= Math.exp(-dt * 3.2);
      if (lead && flash.a < 0.5) { tmp.copy(lead.glow.position).project(cam); paint((tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * H, lead.from.side.hue, 0.25 + 0.75 * Math.sin(Math.min(1, lead.t) * Math.PI)); } else if (flash.a > 0.02) paint(flash.x, flash.y, flash.c, flash.a); else paint(-999, -999, null, 0);
      shake *= Math.exp(-dt * 7); cam.position.x = (Math.random() - 0.5) * shake * scale * 0.09; cam.position.y = (Math.random() - 0.5) * shake * scale * 0.09;
      sparks.step(dt); mist.step(dt); renderer.render(scene, cam); raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && shown && !document.hidden && !disposed) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    document.addEventListener("visibilitychange", wake); wake();
    return () => {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", wake); lastPaint = 1; paint(-999, -999, null, 0);
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []; mats.forEach((x) => { (x as THREE.MeshStandardMaterial).map?.dispose?.(); x.dispose?.(); }); });
      tex.dispose(); ringTex.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className={className} aria-hidden="true" />;
}

"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { boot } from "@/lib/boot";

/**
 * The Promis entity: one particle body that re-forms between four geometries.
 * Its state is always set by the application (typing, submit, pipeline phases). `pulse` should change on real progress events.
 */
export type EntityState = "dormant" | "listening" | "understanding" | "planning" | "creating" | "reviewing" | "completed" | "error";

// shape: 0 ribbon knot, 1 dense knot, 2 strata (stacked plan), 3 gyroscope (resolved)
const STATES: Record<EntityState, { shape: number; energy: number; flow: number; tight: number; scan: number; gap: number; rot: number }> = {
  dormant: { shape: 0, energy: 0.25, flow: 0.004, tight: 1, scan: 0, gap: 0, rot: 0.05 },
  listening: { shape: 0, energy: 0.5, flow: 0.014, tight: 0.62, scan: 0, gap: 0, rot: 0.1 },
  understanding: { shape: 1, energy: 0.8, flow: 0.02, tight: 1, scan: 0, gap: 0, rot: 0.16 },
  planning: { shape: 2, energy: 0.12, flow: 0.006, tight: 1, scan: 0, gap: 0, rot: 0.1 },
  creating: { shape: 1, energy: 0.9, flow: 0.034, tight: 1.25, scan: 0, gap: 0, rot: 0.2 },
  reviewing: { shape: 2, energy: 0.08, flow: 0.002, tight: 1, scan: 1, gap: 0, rot: 0.06 },
  completed: { shape: 3, energy: 0.04, flow: 0.012, tight: 1, scan: 0, gap: 0, rot: 0.08 },
  error: { shape: 0, energy: 0.1, flow: 0, tight: 0.9, scan: 0, gap: 1, rot: 0.015 },
};

const VERT = /* glsl */ `
attribute vec2 aUv; attribute float aRand;
uniform float uTime,uMix,uEnergy,uFlow,uTight,uScan,uGap,uPx,uSize,uA,uB,uBurst;
varying float vAlpha;
const float TAU=6.28318530718;
vec3 curve(float t,float p,float q){ float r=2.0+cos(q*t); return vec3(r*cos(p*t), r*sin(p*t), -sin(q*t))*0.36; }
vec3 ribbon(float u,float v,float p,float q,float w,float tw){
  float t=u*TAU; vec3 c=curve(t,p,q); vec3 T=normalize(curve(t+0.01,p,q)-c);
  vec3 B=normalize(cross(T,vec3(0.0,0.0,1.0))+vec3(1e-4)); vec3 N=cross(T,B);
  float a=t*tw+uTime*0.15; return c+(cos(a)*N+sin(a)*B)*((v-0.5)*w);
}
vec3 strata(float u,float v,float r){
  float levels=11.0; float y=(floor(v*levels)+0.5)/levels*2.0-1.0;
  float rad=((1.0-abs(y))*1.05+0.04)*(floor(r*3.0)+1.0)/3.0;
  float th=u*TAU; vec2 d=vec2(cos(th),sin(th)); d/=mix(1.0,max(abs(d.x),abs(d.y)),0.86);
  return vec3(d.x*rad,y*0.95,d.y*rad);
}
vec3 gyro(float u,float v,float r){
  float k=floor(v*3.0); float rad=1.08-k*0.21; float th=u*TAU;
  vec3 p=vec3(cos(th)*rad,(r-0.5)*0.014,sin(th)*rad);
  float a=k*1.0472+0.35; p=vec3(p.x,p.y*cos(a)-p.z*sin(a),p.y*sin(a)+p.z*cos(a));
  float b=k*0.7; return vec3(p.x*cos(b)-p.y*sin(b),p.x*sin(b)+p.y*cos(b),p.z);
}
vec3 shape(float id,float u,float v,float r){
  if(id<0.5) return ribbon(u,v,2.0,3.0,0.66*uTight,1.5);
  if(id<1.5) return ribbon(u,v,3.0,4.0,0.30*uTight,2.5)*0.95;
  if(id<2.5) return strata(u,v,r);
  return gyro(u,v,r);
}
void main(){
  float u=fract(aUv.x+uTime*uFlow);
  vec3 a=shape(uA,u,aUv.y,aRand), b=shape(uB,u,aUv.y,aRand);
  float m=smoothstep(0.0,1.0,clamp(uMix*1.45-aRand*0.45,0.0,1.0));
  vec3 pos=mix(a,b,m);
  pos+=vec3(sin(uTime*1.7+aRand*40.0),cos(uTime*1.3+aRand*71.0),sin(uTime*2.1+aRand*13.0))*0.014*uEnergy;
  float g=smoothstep(0.13,0.0,abs(aUv.x-0.5))*uGap; pos*=1.0+g*0.4*(0.4+aRand);
  pos+=normalize(pos+vec3(1e-3))*uBurst*(0.25+aRand*aRand*3.6);
  vec4 mv=modelViewMatrix*vec4(pos,1.0); gl_Position=projectionMatrix*mv;
  float scan=smoothstep(0.07,0.0,abs(pos.y-sin(uTime*0.8)*0.95))*uScan;
  float depth=smoothstep(-5.6,-2.6,mv.z);
  // one key light from upper left: gives the body a lit side and a shadow side
  vec3 n=normalize(mat3(modelViewMatrix)*normalize(pos+vec3(1e-3)));
  float lit=0.36+0.64*smoothstep(-0.45,0.9,dot(n,normalize(vec3(-0.55,0.62,0.56))));
  float spark=step(0.996,aRand);
  vAlpha=((0.3+0.9*depth)*(0.5+0.6*aRand)*lit+spark*0.4*lit)*(1.0-g*0.75)*(1.0-uBurst*0.25)+scan*0.9;
  gl_PointSize=uSize*uPx*(0.55+aRand*0.85+scan+spark*1.5+uBurst*aRand*1.2)/-mv.z;
}`;
const FRAG = /* glsl */ `
precision mediump float; varying float vAlpha;
void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.08,d)*vAlpha; if(a<0.01) discard; gl_FragColor=vec4(vec3(0.93,0.94,0.95),a); }`;

export default function Entity({ state = "dormant", pulse = 0, lite = false, className = "", onFail, form, shift = [0, 0], zoom = 1, burst = false }: {
  state?: EntityState; pulse?: number; lite?: boolean; className?: string; onFail?: () => void;
  /** Presentation override of the geometry (0..3) for scroll scenes. Dynamics stay those of `state`. */
  form?: number; shift?: [number, number]; zoom?: number; burst?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ state, pulse, boost: 0, form, shift, zoom, burst });
  if (live.current.pulse !== pulse) { live.current.pulse = pulse; live.current.boost = 1; }
  live.current.state = state; live.current.form = form; live.current.shift = shift; live.current.zoom = zoom; live.current.burst = burst;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" }); }
    catch { onFail?.(); boot.mark("renderer", "unavailable"); boot.mark("entity", "static fallback"); return; }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = Math.min(innerWidth, innerHeight) < 700;
    // adaptive quality: point budget follows device class
    const COUNT = lite ? 9000 : small && matchMedia("(pointer: coarse)").matches ? 30000 : small || (navigator.hardwareConcurrency ?? 8) <= 4 ? 48000 : 90000; // a phone gets a lighter figure so it keeps its frame rate
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.5); // soft glowing points need no more: a Retina screen at 2x paid four times the pixels for the same look
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    const dbg = renderer.getContext().getExtension("WEBGL_debug_renderer_info");
    const gpu = dbg ? String(renderer.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "WebGL";
    boot.mark("renderer", gpu.replace(/^ANGLE \(|\)$/g, "").split(",").slice(0, 2).join(",").slice(0, 44));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    camera.position.z = 4.2;
    const body = new THREE.Group(), rig = new THREE.Group();
    rig.add(body); scene.add(rig);

    const uv = new Float32Array(COUNT * 2), rand = new Float32Array(COUNT), pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      // ordered along u with a rule of 61 rows across v: reads as a woven surface, not noise
      uv[i * 2] = (i / COUNT + Math.random() * 0.0015) % 1;
      uv[i * 2 + 1] = ((i % 61) + Math.random() * 0.35) / 61;
      rand[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aUv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rand, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    const s0 = { ...STATES[live.current.state], shape: live.current.form ?? STATES[live.current.state].shape };
    const U = { uTime: { value: 0 }, uMix: { value: 1 }, uEnergy: { value: s0.energy }, uFlow: { value: s0.flow }, uTight: { value: s0.tight }, uScan: { value: 0 }, uGap: { value: 0 }, uPx: { value: dpr }, uSize: { value: lite ? 4.6 : small ? 6.6 : 7.2 }, uBurst: { value: 0 }, uA: { value: s0.shape }, uB: { value: s0.shape } };
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    body.add(new THREE.Points(geo, mat));
    body.rotation.set(0.5, 0, 0.18);

    // deep field: sparse dust far around the body, gives the space scale
    const DUST = lite ? 0 : small ? 500 : 1400;
    const dpos = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) { const r = 2.2 + Math.random() * 5, a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1); dpos.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b) * 0.7, r * Math.sin(b) * Math.sin(a) - 1.5], i * 3); }
    const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
    const dmat = new THREE.PointsMaterial({ color: 0xc9ccd0, size: 0.011, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true });
    const dust = new THREE.Points(dgeo, dmat); scene.add(dust);

    // instrument lines: two orbits with satellites, one axis. Quiet, precise.
    const lineMat = new THREE.LineBasicMaterial({ color: 0xc9ccd0, transparent: true, opacity: 0.13 });
    const sats: { m: THREE.Mesh; rx: number; ry: number; sp: number; ph: number; g: THREE.Group }[] = [];
    if (!lite) {
      for (const [rx, ry, tilt, sp] of [[1.9, 0.62, -0.22, 0.11], [1.45, 1.45, 1.2, -0.07]] as const) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 160; i++) { const t = (i / 160) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * rx, Math.sin(t) * ry, 0)); }
        const g = new THREE.Group(); g.rotation.set(tilt === 1.2 ? 1.25 : 0, 0, tilt === 1.2 ? 0 : tilt);
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 12), new THREE.MeshBasicMaterial({ color: 0xdfe1e3 }));
        g.add(m); rig.add(g); sats.push({ m, rx, ry, sp, ph: Math.random() * 6, g });
      }
    }

    const resize = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.z = w / h < 0.8 ? 5.6 : 4.2; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" });

    const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => { ptr.tx = (e.clientX / innerWidth - 0.5) * 2; ptr.ty = (e.clientY / innerHeight - 0.5) * 2; };
    if (!lite && !reduce) addEventListener("pointermove", onMove, { passive: true });

    let visible = true, raf = 0, last = performance.now(), first = true, shapeTarget = s0.shape;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } });
    io.observe(el);
    const onVis = () => { if (!document.hidden && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    document.addEventListener("visibilitychange", onVis);

    function frame(now: number) {
      raf = 0;
      if (!visible || document.hidden) return;
      const real = Math.min((now - last) / 1000, 0.25), dt = Math.min(real, 0.05) * (reduce ? 0.12 : 1); last = now; // real: wall clock time, so a change of form or place finishes on time even at a low frame rate
      const S0 = STATES[live.current.state];
      const S = live.current.form == null ? S0 : { ...S0, shape: live.current.form };
      if (S.shape !== shapeTarget) { // re-form: whatever is visible becomes the origin
        if (U.uMix.value > 0.5) U.uA.value = U.uB.value;
        U.uB.value = S.shape; U.uMix.value = 0; shapeTarget = S.shape;
      }
      U.uMix.value = Math.min(1, U.uMix.value + real / (reduce ? 0.9 : 1.7));
      const k = 1 - Math.exp(-dt * 2.6); // critically damped approach, no overshoot
      live.current.boost *= Math.exp(-dt * 2.2);
      U.uEnergy.value += (S.energy + live.current.boost * 0.9 - U.uEnergy.value) * k;
      U.uFlow.value += (S.flow - U.uFlow.value) * k;
      U.uTight.value += (S.tight - U.uTight.value) * k;
      U.uScan.value += (S.scan - U.uScan.value) * k;
      U.uGap.value += (S.gap - U.uGap.value) * k;
      U.uTime.value += dt;
      body.rotation.y += dt * (S.rot + live.current.boost * 0.25);
      ptr.x += (ptr.tx - ptr.x) * k * 0.6; ptr.y += (ptr.ty - ptr.y) * k * 0.6;
      rig.rotation.y = ptr.x * 0.16; rig.rotation.x = ptr.y * 0.1;
      const ks = 1 - Math.exp(-real * 1.9); // scene moves are slower than state changes: a camera move, not a twitch
      rig.position.x += (live.current.shift[0] - rig.position.x) * ks; rig.position.y += (live.current.shift[1] - rig.position.y) * ks;
      const z = rig.scale.x + (live.current.zoom - rig.scale.x) * ks; rig.scale.setScalar(z);
      U.uBurst.value += ((live.current.burst ? 1 : 0) - U.uBurst.value) * (1 - Math.exp(-dt * (live.current.burst ? 0.85 : 4)));
      dust.rotation.y += dt * 0.012; dust.position.x = -ptr.x * 0.12; dust.position.y = ptr.y * 0.08;
      for (const s of sats) { const t = U.uTime.value * s.sp * 6 + s.ph; s.m.position.set(Math.cos(t) * s.rx, Math.sin(t) * s.ry, 0); }
      renderer.render(scene, camera);
      if (first) { first = false; boot.mark("entity", `${COUNT.toLocaleString("en-US").replace(/,/g, " ")} points`); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      removeEventListener("pointermove", onMove); document.removeEventListener("visibilitychange", onVis);
      geo.dispose(); mat.dispose(); dgeo.dispose(); dmat.dispose(); lineMat.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lite]);

  return <div ref={host} className={className} role="img" aria-label={`Promis entity, ${state}`} />;
}

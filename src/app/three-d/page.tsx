"use client";
import { useState } from "react";
import Viewer3D from "@/components/Viewer3D";
import Generate3D from "@/components/Generate3D";
import { LICENCES, mayUse } from "@/lib/promis3d";

// Real results: each was generated from the image beside it by TripoSR, then simplified and inspected. The Wanderer is Promis's own benchmark character; the other two reference images are the model's published examples.
const BENCH = [
  { id: "wanderer", name: "The Wanderer", note: "Generated on a CPU in 78 seconds (no GPU) at the highest setting. 177,718 triangles from the model, simplified to 40,000." },
  { id: "robot", name: "Robot", note: "Generated on a CPU in 50 seconds (no GPU). 107,164 triangles from the model, simplified to 40,000." },
  { id: "figure", name: "Figure", note: "Generated on a CPU in 51 seconds (no GPU). 143,982 triangles from the model, simplified to 40,000." },
];
export default function ThreeD() {
  const [pick, setPick] = useState(0), b = BENCH[pick];
  return (
    <main className="pane-in mx-auto min-h-screen max-w-6xl px-5 pb-bar pt-[calc(var(--top)+var(--sat)+1.25rem)] lg:px-8">
      <p><span className="chip">Promis 3D Engine, foundation</span></p>
      <h1 className="h-page mt-4">From one image to a model you can turn.</h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-dim">This page shows what the engine really produces today. The models below are real results from the open model the engine is built on first, measured from their files. Generation runs on a GPU worker and is open to the Promis team only, until the cost of a model has been measured.</p>
      <div className="mt-8 flex gap-2">{BENCH.map((x, i) => <button key={x.id} onClick={() => setPick(i)} aria-pressed={i === pick} className={`rounded-full border px-4 py-2 text-sm ${i === pick ? "border-ink text-ink" : "border-line text-dim"}`}>{x.name}</button>)}</div>
      <div className="mt-5 grid gap-4 lg:grid-cols-[14rem_1fr]">
        <figure className="self-start overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] bg-black/40">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/promis3d/${b.id}.png`} alt={`Reference image: ${b.name}`} className="aspect-square w-full object-contain" /><figcaption className="border-t border-line px-3 py-2 text-[0.6875rem] text-dim">Reference image</figcaption></figure>
        <Viewer3D key={b.id} src={`/promis3d/${b.id}.glb`} />
      </div>
      <p className="mt-4 max-w-2xl text-[0.8125rem] leading-relaxed text-dim">{b.note} Colour is stored per vertex: there are no textures yet. It has no skeleton, so it cannot be animated yet.</p>
      <Generate3D />
      <h2 className="mt-14 text-xl font-light tracking-tight">Which models may be used</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">{LICENCES.map((l) => { const ok = mayUse(l.provider).ok; return (
        <div key={l.provider} className="rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] p-5"><div className="flex items-center justify-between gap-3"><span className="text-lg font-light">{l.name}</span><span className={`rounded-full border px-2.5 py-0.5 text-[0.6875rem] ${ok ? "border-ink text-ink" : "border-line text-dim"}`}>{l.commercial}</span></div><p className="mt-1 font-mono text-[0.6875rem] text-dim">{l.weights}</p><p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">{l.why}</p></div>); })}</div>
    </main>
  );
}

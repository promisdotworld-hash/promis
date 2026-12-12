"use client";
import Link from "next/link";
import { useState } from "react";
import Village3D from "@/components/Village3D";
import { worldPrompt } from "@/lib/promis3d-style";

export default function Village() {
  const [copied, setCopied] = useState(false), prompt = worldPrompt();
  return (
    <main className="pane-in mx-auto min-h-screen max-w-6xl px-5 pb-bar pt-[calc(var(--top)+var(--sat)+1.25rem)] lg:px-8">
      <p><span className="chip">Promis 3D Engine, test scene</span></p>
      <h1 className="h-page mt-4">A dark magic village, generated.</h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-dim">Twenty objects were written as a few words each, drawn by an image model in one shared style, and turned into textured 3D by the engine. The wanderer by the well came from a drawing. Nothing here was modelled by hand. The placement, ground and lights are written in code, and nothing moves yet: this is a scene to look at, not a game.</p>
      <div className="mt-8"><Village3D /></div>
      <h2 className="mt-12 text-xl font-light tracking-tight">Start a world in this style</h2>
      <p className="mt-3 max-w-2xl rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] p-5 text-sm leading-relaxed text-dim">{prompt}</p>
      <div className="mt-3 flex flex-wrap items-center gap-4"><button onClick={() => navigator.clipboard?.writeText(prompt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })} className="rounded-full border border-ink px-4 py-2 text-sm text-ink">{copied ? "Copied" : "Copy the prompt"}</button><Link className="text-[0.8125rem] text-ink underline" href="/three-d">See single models and their numbers</Link></div>
    </main>
  );
}

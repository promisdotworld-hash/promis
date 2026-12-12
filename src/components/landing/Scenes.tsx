"use client";
import { useState } from "react";
import { Mark } from "../Mark";
import { CAPABILITIES } from "@/lib/capabilities";

const Head = ({ n, name, children }: { n: string; name: string; children: React.ReactNode }) => (
  <div data-reveal className="grid gap-6 md:grid-cols-12">
    <div className="label md:col-span-3"><span className="text-faint">{n} /</span> <span className="label-ink">{name}</span></div>
    <h2 className="display text-[clamp(2.25rem,5.2vw,4.75rem)] md:col-span-9">{children}</h2>
  </div>
);
const Tag = ({ s }: { s: string }) => (
  <span className="label rounded-full border border-line px-2 py-0.5" style={{ color: s === "Implemented" ? "var(--ink)" : s === "Experimental" ? "var(--silver)" : "var(--faint)" }}>{s}</span>
);

/* ---------- 03 The Intelligence ---------- */
const DISCIPLINES = [
  { k: "Creative direction", d: "Reads the character of your idea and commits to one art direction: palette, typefaces, layout rules, and what is forbidden.", s: "Implemented" },
  { k: "Identity", d: "Draws a mark for the project and keeps every later decision consistent with it.", s: "Experimental" },
  { k: "Architecture", d: "Turns the request into Project DNA: structure, sections, scope, and an honest list of what is out of scope.", s: "Implemented" },
  { k: "Engineering", d: "Writes the real files, one at a time, each aware of the others. You watch them arrive.", s: "Implemented" },
  { k: "Testing", d: "Checks structure, responsiveness, accessibility and contrast, then fixes what failed. Once, not forever.", s: "Implemented" },
  { k: "Deployment", d: "Export the code today. One step publishing comes later.", s: "Roadmap" },
];
export function Intelligence() {
  const [i, setI] = useState(0);
  return (
    <section id="intelligence" className="px-[var(--pad)] py-[clamp(6rem,14vw,12rem)]">
      <Head n="03" name="The Intelligence">One request.<br /><em>Six disciplines,</em> one voice.</Head>
      <div className="mt-16 grid items-center gap-10 md:grid-cols-12">
        <div data-reveal className="relative mx-auto aspect-square w-full max-w-[30rem] md:col-span-6 md:col-start-1">
          <svg viewBox="-200 -200 400 400" className="h-full w-full" role="img" aria-label={`Diagram: ${DISCIPLINES[i].k} connected to CORE`}>
            <circle r="150" fill="none" stroke="var(--line)" />
            <circle r="92" fill="none" stroke="var(--line-soft)" strokeDasharray="1 7" />
            {DISCIPLINES.map((d, n) => {
              const a = (n / 6) * Math.PI * 2 - Math.PI / 2, x = Math.cos(a) * 150, y = Math.sin(a) * 150, on = n === i;
              return (
                <g key={d.k} onMouseEnter={() => setI(n)} style={{ cursor: "pointer" }}>
                  <line x1={Math.cos(a) * 26} y1={Math.sin(a) * 26} x2={x} y2={y} stroke="var(--ink)" strokeWidth={1} style={{ opacity: on ? 0.9 : 0, transition: "opacity 420ms var(--ease)" }} />
                  <circle cx={x} cy={y} r={18} fill="transparent" />
                  <rect x={x - 5} y={y - 5} width={10} height={10} transform={`rotate(45 ${x} ${y})`} fill={on ? "var(--ink)" : "var(--void)"} stroke={on ? "var(--ink)" : "var(--dim)"} style={{ transition: "fill 300ms var(--ease)" }} />
                  <text x={Math.cos(a) * 178} y={Math.sin(a) * 178 + 3} textAnchor="middle" fill={on ? "var(--ink)" : "var(--faint)"} style={{ font: "9px var(--font-mono)", letterSpacing: "0.18em", transition: "fill 300ms" }}>0{n + 1}</text>
                </g>
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-items-center"><Mark size={44} /></div>
        </div>
        <div data-reveal className="md:col-span-5 md:col-start-8" style={{ ["--d" as string]: "120ms" }}>
          <div role="tablist" aria-label="Disciplines" className="border-t border-line">
            {DISCIPLINES.map((d, n) => (
              <button key={d.k} role="tab" aria-selected={n === i} onClick={() => setI(n)} onMouseEnter={() => setI(n)} onFocus={() => setI(n)}
                className="group flex w-full items-baseline gap-5 border-b border-line py-4 text-left">
                <span className="label w-6 text-faint">0{n + 1}</span>
                <span className={`flex-1 text-xl font-light tracking-tight transition-colors duration-300 ${n === i ? "text-ink" : "text-faint group-hover:text-dim"}`}>{d.k}</span>
                <Tag s={d.s} />
              </button>
            ))}
          </div>
          <p key={i} className="rise mt-6 min-h-[4.5rem] max-w-md text-[0.9375rem] leading-relaxed text-dim" style={{ animationDuration: "500ms" }}>{DISCIPLINES[i].d}</p>
        </div>
      </div>
    </section>
  );
}

/* ---------- 04 Infinite Creation: each vignette uses a different visual language on purpose ---------- */
const V = {
  editorial: <div className="flex h-full flex-col justify-between bg-[#EFEDE6] p-5 text-[#141412]"><span className="font-serif text-xs italic">No. 12</span><span className="font-serif text-5xl italic leading-[0.85]">Maison<br />Okuda</span><span className="h-px w-full bg-[#141412]" /></div>,
  terminal: <div className="h-full bg-[#0C0F0A] p-5 font-mono text-[0.625rem] leading-5 text-[#C8F25A]"><div>POOL  wETH/USDx</div><div className="text-[#8A9A7B]">depth ████████░░ 81%</div><div className="text-[#8A9A7B]">fee   0.05%</div><div className="mt-3 inline-block border border-[#C8F25A] px-2">QUOTE PREVIEW</div></div>,
  poster: <div className="relative h-full overflow-hidden bg-[#F6D94B] p-5"><div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-[#1E7A46]" /><span className="absolute bottom-3 left-4 text-6xl font-black uppercase leading-[0.8] tracking-tighter text-[#141412]">Rib<br />bit</span></div>,
  pixel: <div className="grid h-full place-items-center bg-[#1B1B3A]"><svg viewBox="0 0 16 12" className="w-3/4" shapeRendering="crispEdges" aria-hidden="true"><rect width="16" height="12" fill="#1B1B3A" /><rect y="9" width="16" height="3" fill="#3E8E5A" /><rect x="3" y="6" width="2" height="3" fill="#E8C170" /><rect x="3" y="5" width="2" height="1" fill="#C0392B" /><rect x="10" y="4" width="3" height="5" fill="#6B4F3A" /><rect x="9" y="2" width="5" height="3" fill="#2E6B45" /><rect x="13" y="1" width="1" height="1" fill="#fff" /><rect x="6" y="2" width="1" height="1" fill="#fff" /></svg></div>,
  system: <div className="grid h-full grid-cols-3 grid-rows-2 gap-2 bg-[#F4F4F2] p-4"><div className="col-span-2 rounded-lg bg-white p-2 shadow-sm"><div className="h-1.5 w-1/2 rounded bg-[#141412]" /><svg viewBox="0 0 60 20" className="mt-2 w-full" aria-hidden="true"><path d="M0 16 12 12 24 14 36 6 48 8 60 2" fill="none" stroke="#2F5DFF" strokeWidth="1.5" /></svg></div><div className="rounded-lg bg-[#2F5DFF]" /><div className="rounded-lg bg-white shadow-sm" /><div className="col-span-2 rounded-lg bg-white shadow-sm" /></div>,
  identity: <div className="grid h-full grid-cols-2 bg-[#12100E]"><div className="grid place-items-center border-r border-[#2a2622]"><svg viewBox="0 0 40 40" className="w-14" aria-hidden="true"><path d="M8 32V8l12 14L32 8v24" fill="none" stroke="#E7B87A" strokeWidth="3" /></svg></div><div className="grid grid-rows-4">{["#E7B87A", "#B5523B", "#3D3A36", "#EDE6DA"].map((c) => <div key={c} style={{ background: c }} />)}</div></div>,
};
const CREATIONS = [
  { t: "Interactive websites", s: "Implemented", v: V.editorial, span: "md:col-span-5" },
  { t: "Trading interfaces", s: "Roadmap", v: V.terminal, span: "md:col-span-3" },
  { t: "Brand identities", s: "Experimental", v: V.identity, span: "md:col-span-4" },
  { t: "Memecoin universes", s: "Implemented", v: V.poster, span: "md:col-span-4" },
  { t: "AI and web applications", s: "Roadmap", v: V.system, span: "md:col-span-5" },
  { t: "Browser games", s: "Roadmap", v: V.pixel, span: "md:col-span-3" },
];
export function Creations() {
  return (
    <section id="creations" className="border-t border-line-soft px-[var(--pad)] py-[clamp(6rem,14vw,12rem)]" style={{ borderColor: "var(--line-soft)" }}>
      <Head n="04" name="Infinite Creation">No two projects<br />share <em>a face.</em></Head>
      <p data-reveal className="mt-6 max-w-md text-[0.9375rem] leading-relaxed text-dim md:ml-[25%]">Every project gets its own art direction before a single line is written. The frames below are concept vignettes, not recorded output.</p>
      <div className="mt-14 grid gap-3 md:grid-cols-12">
        {CREATIONS.map((c, n) => (
          <figure key={c.t} data-reveal className={`group ${c.span}`} style={{ ["--d" as string]: `${(n % 3) * 90}ms` }}>
            <div className="h-56 overflow-hidden rounded-sm border border-line-soft transition-transform duration-700 ease-core group-hover:-translate-y-1" style={{ borderColor: "var(--line-soft)" }}>{c.v}</div>
            <figcaption className="mt-3 flex items-center justify-between"><span className="text-sm text-ink">{c.t}</span><Tag s={c.s} /></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/* ---------- 05 Live Creation ---------- */
const STREAM = [
  ["Product Architect", "Define Project DNA", "done"], ["Creative Director", "Draw the identity mark (logo.svg)", "done"],
  ["Engineering", "Write structure and content (index.html)", "done"], ["Engineering", "Build the design system (styles.css)", "active"],
  ["Engineering", "Add interaction and motion (script.js)", "queued"], ["Quality", "Run static checks", "queued"],
];
export function LiveCreation() {
  return (
    <section id="live" className="border-t px-[var(--pad)] py-[clamp(6rem,14vw,12rem)]" style={{ borderColor: "var(--line-soft)" }}>
      <Head n="05" name="Live Creation">Watch it <em>become</em> real.</Head>
      <div className="mt-16 grid gap-10 md:grid-cols-12">
        <div data-reveal className="space-y-8 md:col-span-4">
          {[["Real files", "The preview is your actual HTML, CSS and JavaScript running in a sandboxed frame. It updates while the files are still being written."],
            ["Real events", "Every row in the activity panel is emitted by work that is happening. If nothing is running, nothing moves."],
            ["Real cost", "Token usage is metered per build. Credits reserve, settle at actual usage, and refund on failure."]].map(([t, d]) => (
            <div key={t}><h3 className="text-lg font-light tracking-tight">{t}</h3><p className="mt-2 text-sm leading-relaxed text-dim">{d}</p></div>
          ))}
        </div>
        <figure data-reveal className="md:col-span-7 md:col-start-6" style={{ ["--d" as string]: "120ms" }}>
          <div className="panel rounded-md p-5">
            <div className="flex items-center justify-between border-b border-line pb-3"><span className="label label-ink">Intelligence activity</span><span className="label">Illustration</span></div>
            <ul>
              {STREAM.map(([a, t, s]) => (
                <li key={t} className="flex items-center gap-4 border-b py-3 last:border-0" style={{ borderColor: "var(--line-soft)" }}>
                  <span className={`h-1.5 w-1.5 shrink-0 rotate-45 ${s === "done" ? "bg-ink" : s === "active" ? "live-dot !rounded-none" : "border border-faint"}`} />
                  <span className="label w-36 shrink-0">{a}</span>
                  <span className={`flex-1 truncate text-sm ${s === "queued" ? "text-faint" : "text-ink"}`}>{t}</span>
                  <span className="label">{s}</span>
                </li>
              ))}
            </ul>
          </div>
          <figcaption className="label mt-3">Layout illustration of the Lab activity panel. Open the Lab to see live events.</figcaption>
        </figure>
      </div>
    </section>
  );
}

/* ---------- 06 Enter the Lab ---------- */
export function EnterLab({ onStart }: { onStart: () => void }) {
  return (
    <section id="enter" className="border-t px-[var(--pad)] pb-10 pt-[clamp(6rem,14vw,12rem)]" style={{ borderColor: "var(--line-soft)" }}>
      <div data-reveal className="flex flex-col items-center text-center">
        <Mark size={40} />
        <h2 className="display mt-10 text-[clamp(3rem,10vw,9rem)]">Start <em>creating.</em></h2>
        <button onClick={onStart} className="btn btn-solid mt-10 h-12 px-7 text-sm">Describe your idea
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M8 13.5v-11M3.5 7 8 2.5 12.5 7" /></svg>
        </button>
      </div>
      <div data-reveal className="mx-auto mt-28 max-w-5xl">
        <div className="flex items-baseline justify-between border-b border-line pb-3"><h3 className="label label-ink">What is real today</h3><span className="label">Phase one</span></div>
        <ul>
          {CAPABILITIES.map((c) => (
            <li key={c.item} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 border-b py-3 md:grid-cols-[5rem_15rem_1fr_auto]" style={{ borderColor: "var(--line-soft)" }}>
              <span className="label hidden md:block">{c.area}</span>
              <span className="text-sm text-ink">{c.item}</span>
              <span className="col-span-2 row-start-2 text-sm text-dim md:col-span-1 md:row-start-auto">{c.note}</span>
              <Tag s={c.status} />
            </li>
          ))}
        </ul>
      </div>
      <footer className="mt-24 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        <span className="label">Core. One intelligence. Infinite possibilities.</span>
        <span className="label">Phase one build</span>
      </footer>
    </section>
  );
}

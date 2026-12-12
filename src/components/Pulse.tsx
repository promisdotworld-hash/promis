"use client";
import { useEffect, useState } from "react";

interface Data { snapshot: { at: string; windowHours: number; launches: number; perHour: number; graduated: number; pairs: { symbol: string; count: number }[] }; insight: { headline: string; themes: { label: string; evidence: string }[]; ideas: { title: string; kind: string; pitch: string; prompt: string }[] } | null }

/** Live launch activity on Robinhood Chain, read from the Pons factory. Ideas are the model's interpretation and say so. */
export function Pulse({ onBuild }: { onBuild: (prompt: string) => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { fetch("/api/market").then(async (r) => { if (!r.ok) throw new Error(); setD(await r.json()); }).catch(() => setFailed(true)); }, []);
  const s = d?.snapshot, max = Math.max(1, ...(s?.pairs.map((p) => p.count) ?? [1]));
  return (
    <div className="w-full max-w-6xl">
      <div className="label flex items-center gap-2.5">{s && <span className="live-dot" />}Robinhood Chain · {s ? `last ${s.windowHours} hours` : failed ? "unreachable" : "reading chain"}</div>
      <h2 className="display mt-6 text-[clamp(2.6rem,6.4vw,6rem)]">What is <em>moving.</em></h2>
      {failed && <p className="mt-6 text-sm text-dim">The chain could not be read right now. Nothing is shown rather than something stale.</p>}
      {s && (
        <div className="mt-12 grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <dl className="grid grid-cols-3 gap-6 border-t border-line pt-5">
              {[[s.launches, "tokens launched"], [s.perHour, "per hour"], [s.graduated, "graduated"]].map(([v, k]) => (
                <div key={k as string}><dt className="display text-[clamp(1.9rem,3.4vw,3rem)] tabular-nums">{v}</dt><dd className="label mt-2">{k}</dd></div>
              ))}
            </dl>
            <div className="mt-9 space-y-2.5">
              <div className="label">Paired against</div>
              {s.pairs.map((p) => (
                <div key={p.symbol} className="grid grid-cols-[4rem_1fr_2.5rem] items-center gap-3 font-mono text-xs">
                  <span className="text-silver">{p.symbol}</span>
                  <span className="h-px bg-line"><span className="block h-px origin-left bg-ink" style={{ transform: `scaleX(${p.count / max})` }} /></span>
                  <span className="text-right text-dim">{p.count}</span>
                </div>
              ))}
            </div>
            <p className="label mt-7 text-faint">Read directly from the Pons launchpad factory. Activity, not advice.</p>
          </div>
          <div className="md:col-span-6 md:col-start-7">
            {d?.insight ? (<>
              <p className="text-xl font-light leading-snug tracking-tight">{d.insight.headline}</p>
              <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2">{d.insight.themes.map((t) => <li key={t.label} title={t.evidence} className="text-sm text-silver"><span className="mr-2 inline-block h-1.5 w-1.5 rotate-45 bg-ink align-middle" />{t.label}</li>)}</ul>
              <div className="label mt-9">Worth building now</div>
              <ul className="mt-3 border-t border-line">
                {d.insight.ideas.map((i) => (
                  <li key={i.title}><button onClick={() => onBuild(i.prompt)} className="group flex w-full items-baseline gap-5 border-b py-4 text-left" style={{ borderColor: "var(--line-soft)" }}>
                    <span className="label w-20 shrink-0">{i.kind}</span>
                    <span className="min-w-0 flex-1"><span className="block text-lg font-light tracking-tight transition-colors duration-300 group-hover:text-ink">{i.title}</span><span className="mt-1 block text-sm leading-relaxed text-dim">{i.pitch}</span></span>
                    <span className="label opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">Build</span>
                  </button></li>
                ))}
              </ul>
              <p className="label mt-4 text-faint">Themes and ideas are Promis's interpretation of the launch data, refreshed every 30 minutes.</p>
            </>) : <p className="text-sm leading-relaxed text-dim">Connect a model provider and Promis reads these launches for patterns and proposes what to build.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

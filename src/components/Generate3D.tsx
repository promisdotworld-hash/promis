"use client";
import { useEffect, useRef, useState } from "react";
import Viewer3D from "@/components/Viewer3D";
import type { Job3D } from "@/lib/promis3d";
import { KINDS, type Kind } from "@/lib/promis3d-style";

type Info = { connected: boolean; model: string | null; textures: string | null; describe: boolean; allowed: boolean; reason: string | null; jobs: Job3D[] };
type Ref = { dataUrl: string; mime: string; name: string };
const MAX = 3 * 1024 * 1024, KIND_NAMES: Record<Kind, string> = { prop: "Prop", building: "Building", nature: "Nature", character: "Character", creature: "Creature" };
const read = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(f); });

/** From words or an image to a model: describe an object (or bring a picture), see the reference, start the GPU job, turn the result. */
export default function Generate3D() {
  const [info, setInfo] = useState<Info | null>(null), [ref, setRef] = useState<Ref | null>(null), [subject, setSubject] = useState(""), [kind, setKind] = useState<Kind>("prop"), [mode, setMode] = useState<"draft" | "standard" | "high">("standard");
  const [job, setJob] = useState<Job3D | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState<"" | "drawing" | "making">(""), [since, setSince] = useState(0), [now, setNow] = useState(0), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = () => fetch("/api/three-d").then((r) => r.json()).then(setInfo).catch(() => setInfo({ connected: false, model: null, textures: null, describe: false, allowed: false, reason: "The 3D engine could not be reached.", jobs: [] }));
  useEffect(() => { load(); return () => { if (timer.current) clearTimeout(timer.current); }; }, []);
  useEffect(() => { if (!busy) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [busy]);
  const begin = (what: "drawing" | "making") => { setBusy(what); setError(""); setSince(Date.now()); setNow(Date.now()); };
  const pick = async (f: File | null) => { setError(""); if (!f) return; if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setError("Use a PNG, JPEG or WebP image."); if (f.size > MAX) return setError("The image must be under 3 MB."); setRef({ dataUrl: await read(f), mime: f.type, name: f.name.replace(/\.[a-z]+$/i, "") }); };
  const draw = async () => {
    if (busy || subject.trim().length < 3) return; begin("drawing");
    const r = await fetch("/api/three-d/image", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subject, kind }) }).then(async (x) => ({ ok: x.ok, body: await x.json() })).catch(() => null);
    setBusy(""); if (!r?.ok) return setError(r?.body?.error || "The request could not be sent.");
    setRef({ dataUrl: r.body.image, mime: r.body.mime, name: subject.trim().slice(0, 60) }); setJob(null);
  };
  const poll = (id: string) => { timer.current = setTimeout(async () => {
    const r = await fetch(`/api/three-d/${id}`).then((x) => x.json()).catch(() => null);
    if (r?.job) { setJob(r.job); if (["done", "failed", "canceled"].includes(r.job.state)) { setBusy(""); if (r.job.state === "failed") setError(r.job.error || "The model could not be made."); load(); return; } }
    poll(id);
  }, 2500); };
  const make = async () => {
    if (!ref || busy) return; begin("making"); setJob(null);
    const r = await fetch("/api/three-d", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: ref.dataUrl, mime: ref.mime, mode, use: KINDS[kind], name: ref.name }) }).then(async (x) => ({ ok: x.ok, body: await x.json() })).catch(() => null);
    if (!r?.ok) { setBusy(""); setError(r?.body?.error || "The request could not be sent."); return; }
    setJob(r.body.job); poll(r.body.job.id);
  };
  const btn = "rounded-full border px-4 py-2 text-sm", pill = (on: boolean) => `${btn} flex-1 px-2 ${on ? "border-ink text-ink" : "border-line text-dim"}`, secs = busy ? Math.max(0, Math.round((now - since) / 1000)) : 0;
  if (!info) return null;
  return (
    <section className="mt-14" data-generate>
      <h2 className="text-xl font-light tracking-tight">Generate</h2>
      {!info.allowed ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-dim">{info.reason}</p> : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[16rem_1fr]">
          <div>
            {info.describe && <>
              <label className="block text-[0.8125rem] text-dim" htmlFor="g3d-subject">Describe one object</label>
              <textarea id="g3d-subject" value={subject} onChange={(e) => setSubject(e.target.value)} rows={3} maxLength={300} placeholder="a crooked witch cottage with a glowing window" className="mt-1 w-full resize-none rounded-xl border border-line bg-black/40 p-3 text-base text-ink placeholder:text-dim focus:border-ink focus:outline-none" />
            </>}
            <div className="mt-2 flex gap-1.5">{(Object.keys(KINDS) as Kind[]).map((k) => <button key={k} onClick={() => setKind(k)} aria-pressed={k === kind} className={`${pill(k === kind)} text-[0.8125rem]`}>{KIND_NAMES[k]}</button>)}</div>
            {info.describe && <button onClick={draw} disabled={!!busy || subject.trim().length < 3} className={`${btn} mt-2 w-full border-line text-ink disabled:opacity-40`}>{busy === "drawing" ? `Drawing, ${secs} s` : ref ? "Draw it again" : "Draw the reference"}</button>}
            <label className="mt-3 grid aspect-square w-full cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-[#3a3842] text-center text-sm text-dim">{/* eslint-disable-next-line @next/next/no-img-element */}{ref ? <img src={ref.dataUrl} alt="The reference image" className="h-full w-full object-contain" /> : <span className="px-4">{info.describe ? "The reference appears here. Or choose an image of your own, under 3 MB." : "Choose one image of one object, under 3 MB"}</span>}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
            <div className="mt-3 flex gap-1.5">{(["draft", "standard", "high"] as const).map((m) => <button key={m} onClick={() => setMode(m)} aria-pressed={m === mode} className={`${pill(m === mode)} capitalize`}>{m}</button>)}</div>
            <button onClick={make} disabled={!ref || !!busy} className={`${btn} mt-3 w-full border-ink text-ink disabled:opacity-40`}>{busy === "making" ? `Working, ${secs} s` : "Make the model"}</button>
            {busy === "making" && <p className="mt-2 text-[0.8125rem] leading-relaxed text-dim">{job?.state === "running" || !job ? "The GPU worker has the job. The first one after a pause can take a few minutes, because the worker has to start." : "Checking and storing the model."}</p>}
            {error && <p role="alert" className="mt-2 text-[0.8125rem] leading-relaxed text-ink">{error}</p>}
          </div>
          <div>{job?.state === "done" ? <><Viewer3D key={job.id} src={`/api/three-d/${job.id}/file`} /><p className="mt-3 text-[0.8125rem] text-dim">{"Made by Promis. "}{job.seconds != null ? `GPU time ${job.seconds.toFixed(1)} s. ` : ""}{job.costUsd != null ? `About ${job.costUsd.toFixed(4)} USD of GPU time, not counting worker start. ` : ""}<a className="text-ink underline" href={`/api/three-d/${job.id}/file`}>Download GLB</a></p></> : <div className="grid aspect-square w-full place-items-center rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] bg-black/40 text-sm text-dim lg:aspect-[4/3]">{busy === "making" ? "Your model appears here when it is done" : "Nothing generated yet"}</div>}</div>
        </div>)}
      {info.allowed && info.jobs.length > 0 && <div className="mt-6 flex flex-wrap gap-2">{info.jobs.map((j) => <button key={j.id} onClick={() => { setJob(j); setError(""); }} className={`${btn} border-line text-dim`}>{j.prompt || "Model"}</button>)}</div>}
    </section>
  );
}

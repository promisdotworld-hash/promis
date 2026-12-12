"use client";
/* Upload your vision: one or more reference images and a sentence become a playable world. The page shows what Promis read (style, palette,
   materials, what is only inferred), the Style Lock, the asset plan with its cost, and the world itself, which can be compared with the
   reference and refined in place. Everything shown is the real state returned by the server; nothing here is simulated. */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Creator, type CreatorHandle } from "@/components/lab/Creator";
import { SCENE_PATH } from "@/lib/creation/scene";
import { composePreview } from "@/lib/validate";

type Role = "world" | "character" | "architecture" | "lighting" | "palette" | "object" | "brand" | "ui";
interface Ref { name: string; mime: "image/jpeg" | "image/png" | "image/webp"; base64: string; url: string; role: Role }
interface Plan { id: string; name: string; style: { summary: string; fidelity: string; attributes: Record<string, number> }; lock: { palette: Record<string, string>; rules: string[]; forbidden: string[] }; conflicts: string[]; manifest: { family: string; count: number; route: string; provider: string | null; costUsd: number; note: string }[]; estimate: { directUsd: number; priceUsd: number; credits: number; lines: { what: string; usd: number }[] }; uncertain: string[] }
interface Refine { score: number; pass: boolean; scores: Record<string, number>; mismatches: { aspect: string; severity: string; what: string }[]; changed: string[]; kept: boolean; current: number }
const TIERS = [["budget", "Budget", "Engine-built and reused assets, one refinement pass."], ["standard", "Standard", "Distinct buildings made fast, two passes."], ["premium", "Premium", "Detailed buildings and an own rigged hero, three passes."], ["ultra", "Ultra", "Cleanest hero, more unique assets, four passes."]] as const;

/** Reads a picked file, scaled to at most 1600 px (JPEG), so uploads stay small; a PNG with transparency keeps PNG. */
interface ModelItem { id: string; kind: string; uses: number; state: "planned" | "drawing" | "modelling" | "animating" | "done" | "failed"; error: string | null }
interface Models { open: boolean; total: number; done: number; failed: number; unpaid: number; price: number; items: ModelItem[] }
async function readImage(f: File): Promise<Omit<Ref, "role">> {
  const url = URL.createObjectURL(f), img = new Image(); img.src = url; await img.decode(); const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const png = f.type === "image/png" && f.size < 2_500_000, data = c.toDataURL(png ? "image/png" : "image/jpeg", 0.9); return { name: f.name, mime: png ? "image/png" : "image/jpeg", base64: data.split(",")[1], url };
}

export default function Vision() {
  const [refs, setRefs] = useState<Ref[]>([]), [prompt, setPrompt] = useState("Build a world like this."), [tier, setTier] = useState("standard"), [size, setSize] = useState("medium"), [gameplay, setGameplay] = useState(false);
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [plan, setPlan] = useState<Plan | null>(null), [files, setFiles] = useState<Record<string, string> | null>(null), [refines, setRefines] = useState<Refine[]>([]);
  const frame = useRef<HTMLIFrameElement>(null), [ready, setReady] = useState(false), [models, setModels] = useState<Models | null>(null), [share, setShare] = useState(false);
  const loadModels = async (id: string) => { const r = await fetch(`/api/visual/${id}/produce`); if (r.ok) setModels(await r.json()); };
  /* one approval pays for every model; then the page keeps asking the server to carry on until each model is made or has failed twice */
  const make = async () => { if (!plan || !models) return; if (models.unpaid > 0 && !confirm(`Make ${models.unpaid} model${models.unpaid === 1 ? "" : "s"} in your reference's style for ${models.price} credit${models.price === 1 ? "" : "s"}?`)) return; setErr(null); setBusy("Making the models");
    try { let first = true; for (let k = 0; k < 40; k++) { const r = await fetch(`/api/visual/${plan.id}/produce`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approve: first, share }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Something went wrong."); first = false; setModels(j); setBusy(`Making the models: ${j.done} of ${j.total} done`); if (j.done + j.items.filter((i: ModelItem) => i.state === "failed").length >= j.total) break; await new Promise((res) => setTimeout(res, 4000)); }
      await load(plan.id); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const add = async (list: FileList | null) => { if (!list) return; setErr(null); const next: Ref[] = []; for (const f of Array.from(list).slice(0, 6 - refs.length)) { if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { setErr("PNG, JPEG or WebP only. Video, GIF and 3D files are not supported yet."); continue; } next.push({ ...(await readImage(f)), role: refs.length + next.length === 0 ? "world" : "architecture" }); } setRefs((r) => [...r, ...next]); };
  const [construct, setConstruct] = useState(0), [studio, setStudio] = useState(false);
  /* a new version that only moved or added placed things was applied live by the creator panel: the running world is not reloaded */
  const load = async (id: string, keepScene = false) => { const j = await (await fetch(`/api/projects/${id}`)).json(); const p = j.project, v = p.versions.find((x: { n: number }) => x.n === p.current), next = (v?.files ?? null) as Record<string, string> | null;
    setFiles((cur) => { if (keepScene && cur && next) { const k = new Set([...Object.keys(cur), ...Object.keys(next)]); k.delete(SCENE_PATH); if ([...k].every((x) => cur[x] === next[x])) return cur; } return next; }); if (!keepScene) setReady(false); };
  const studioRef = useRef<CreatorHandle>(null), [ask, setAsk] = useState("");
  useEffect(() => { if (!plan) return; fetch(`/api/creation/${plan.id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => setStudio(!!j?.open)).catch(() => {}); }, [plan]);
  const build = async () => { setBusy("Reading your references and planning the world"); setErr(null); setPlan(null); setRefines([]);
    try { const r = await fetch("/api/visual", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images: refs.map(({ mime, base64, role, name }) => ({ mime, base64, role, name })), prompt, tier, size, gameplay }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Something went wrong."); setPlan(j); setBusy("Building the world"); await load(j.id); await loadModels(j.id); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  useEffect(() => { const on = (e: MessageEvent) => { if (e.data?.type === "promis-world-ready") setReady(true); }; addEventListener("message", on); return () => removeEventListener("message", on); }, []);
  const doc = useMemo(() => (files ? composePreview(files, undefined, "index.html", undefined, { construct: construct > 0 }) : ""), [files, construct]);
  const refine = async () => { if (!plan || !frame.current) return; setBusy("Photographing the world from four angles"); setErr(null);
    try { const shots = await new Promise<{ name: string; data: string }[]>((res, rej) => { const id = Math.random().toString(36).slice(2), t = setTimeout(() => rej(new Error("The world did not answer.")), 30000), on = (e: MessageEvent) => { if (e.data?.type !== "promis-captures" || e.data.id !== id) return; clearTimeout(t); removeEventListener("message", on); e.data.error ? rej(new Error(e.data.error)) : res(e.data.shots); }; addEventListener("message", on); frame.current!.contentWindow!.postMessage({ type: "promis-capture", id, width: 768 }, "*"); });
      setBusy("Comparing with your reference"); const r = await fetch(`/api/visual/${plan.id}/refine`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ captures: shots.map((s) => ({ view: s.name, data: s.data })) }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "Something went wrong."); setRefines((x) => [...x, j]); if (j.changed?.length) await load(plan.id); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };

  return (
    <main className="mx-auto max-w-6xl px-[var(--pad)] pb-bar pt-[calc(var(--top)+2rem)]">
      <h1 className="display text-[clamp(2rem,4.6vw,3.6rem)]">Upload your <em>vision</em></h1>
      <p className="mt-3 max-w-2xl text-dim">Show Promis what you want. It reads the style, colours, light and places in your image and builds a playable world in that language.</p>
      <section className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-6 text-center text-dim hover:border-white/40" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => add(e.target.files)} />
            <span className="text-ink">Drop images here, or choose files</span><span className="mt-1 text-xs">PNG, JPEG or WebP, up to 6. Concept art, screenshots, moodboards, brand images.</span>
          </label>
          {refs.length > 0 && <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{refs.map((r, i) => (
            <li key={i} className="overflow-hidden rounded-xl bg-white/[0.04]"><img src={r.url} alt={r.name} className="aspect-video w-full object-cover" />
              <div className="flex items-center gap-2 p-2 text-xs"><select value={r.role} onChange={(e) => setRefs((x) => x.map((q, k) => (k === i ? { ...q, role: e.target.value as Role } : q)))} className="min-w-0 flex-1 rounded bg-white/10 px-1.5 py-1">{["world", "character", "architecture", "lighting", "palette", "object", "brand"].map((o) => <option key={o} value={o}>{o === "world" ? "World style" : o}</option>)}</select>
                <button className="text-dim hover:text-ink" onClick={() => setRefs((x) => x.filter((_, k) => k !== i))}>Remove</button></div></li>))}</ul>}
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} className="mt-4 w-full rounded-xl bg-white/[0.05] p-3 text-ink outline-none" />
          <details className="mt-3 text-sm text-dim"><summary className="cursor-pointer">Options</summary>
            <div className="mt-3 grid gap-2">{TIERS.map(([id, label, note]) => <label key={id} className="flex items-start gap-2"><input type="radio" name="tier" checked={tier === id} onChange={() => setTier(id)} className="mt-1" /><span><span className="text-ink">{label}</span>: {note}</span></label>)}
              <label className="flex items-center gap-2">World size <select value={size} onChange={(e) => setSize(e.target.value)} className="rounded bg-white/10 px-1.5 py-1"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={gameplay} onChange={(e) => setGameplay(e.target.checked)} />Add objectives (otherwise a world to explore)</label>
              <p className="text-xs">Output: a 3D browser world. 2D and native engine exports are not available yet.</p></div></details>
          <button disabled={!refs.length || !!busy} onClick={build} className="mt-4 rounded-full bg-ink px-5 py-2.5 font-medium text-black disabled:opacity-40">Build the world</button>
          {busy && <p className="mt-3 text-sm text-dim" aria-live="polite">{busy}…</p>}{err && <p className="mt-3 text-sm text-red-400">{err}</p>}
        </div>
        {plan && <aside className="rounded-2xl bg-white/[0.04] p-5 text-sm">
          <h2 className="text-lg text-ink">What Promis read</h2><p className="mt-1 text-dim">{plan.style.summary}</p>
          <p className="mt-2 text-xs text-dim">{Object.entries(plan.style.attributes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(" · ")} · {plan.style.fidelity}</p>
          <h3 className="mt-4 text-ink">Style Lock</h3><div className="mt-2 flex flex-wrap gap-1.5">{Object.entries(plan.lock.palette).map(([k, v]) => <span key={k} title={`${k} ${v}`} className="h-6 w-6 rounded" style={{ background: v }} />)}</div>
          <p className="mt-2 text-xs text-dim">Never: {plan.lock.forbidden.join(", ") || "nothing outside this style"}</p>
          {plan.conflicts.length > 0 && <p className="mt-2 text-xs text-amber-300">{plan.conflicts.join(" ")}</p>}
          <h3 className="mt-4 text-ink">Assets</h3><ul className="mt-1 space-y-1 text-xs text-dim">{plan.manifest.map((m) => <li key={m.family + m.route}>{m.count} × {m.family}: {m.note}{m.costUsd ? ` ($${m.costUsd})` : ""}</li>)}</ul>
          <h3 className="mt-4 text-ink">Cost</h3><p className="text-xs text-dim">Estimated production cost ${plan.estimate.directUsd}; at our margin that is ${plan.estimate.priceUsd} ({plan.estimate.credits} credit{plan.estimate.credits === 1 ? "" : "s"}). New models are made and priced in the Models step, before anything is spent.</p>
          {plan.uncertain.length > 0 && <><h3 className="mt-4 text-ink">What one image cannot tell</h3><ul className="mt-1 list-disc pl-4 text-xs text-dim">{plan.uncertain.map((u) => <li key={u}>{u}</li>)}</ul></>}
        </aside>}
      </section>
      {files && plan && <section className="mt-8">
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-black"><iframe key={construct} ref={frame} title="Your world" sandbox="allow-scripts allow-pointer-lock" srcDoc={doc} className="h-full w-full border-0" />{studio && <Creator ref={studioRef} projectId={plan.id} compact onChanged={() => load(plan.id, true)} onConstruct={() => { setConstruct(Date.now()); void load(plan.id); }} onBuild={() => setErr("That change needs the Lab: open the world in the Lab and ask there.")} onRestore={async (n) => { await fetch(`/api/projects/${plan.id}/restore`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: n }) }); await load(plan.id); }} />}</div>
        {studio && <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = ask.trim(); if (t) { void studioRef.current?.send(t); setAsk(""); } }}><input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Vision Studio: draw a picture, make it 3D, add it beside the river, make it bigger..." className="min-w-0 flex-1 rounded-full bg-white/[0.06] px-4 py-2 text-sm outline-none" /><button className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-black">Create</button></form>}
        <div className="mt-3 flex flex-wrap items-center gap-3"><button disabled={!ready || !!busy} onClick={refine} className="rounded-full bg-white/10 px-4 py-2 text-sm disabled:opacity-40">Compare with my reference and refine</button><Link href={`/lab/${plan.id}`} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-black">Open in the Lab</Link><span className="text-xs text-dim">Click the world to play: WASD, Space to jump, walk into walls to climb.</span></div>
        {models && models.total > 0 && <div className="mt-4 rounded-xl bg-white/[0.04] p-4 text-sm">
          <p className="text-ink">Models from your reference: {models.done} of {models.total} made</p>
          <p className="mt-1 text-xs text-dim">Until a model is made the world shows a stand-in shape. Each one is drawn in your reference&apos;s style and turned into 3D, then reused for every copy in the world.</p>
          <ul className="mt-2 grid gap-1 text-xs text-dim sm:grid-cols-2">{models.items.map((m) => <li key={m.id}><span className="text-ink">{m.kind}</span> ×{m.uses}: {m.state === "done" ? "made" : m.state === "failed" ? `failed${m.error ? ` (${m.error})` : ""}` : m.state === "planned" ? "waiting" : m.state}</li>)}</ul>
          {models.open ? <div className="mt-3 flex flex-wrap items-center gap-3"><button disabled={!!busy || models.done >= models.total} onClick={make} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-black disabled:opacity-40">{models.unpaid > 0 ? `Make the models (${models.price} credit${models.price === 1 ? "" : "s"})` : "Carry on making the models"}</button>
            <label className="flex items-center gap-2 text-xs text-dim"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Let other creators reuse these models</label></div> : <p className="mt-2 text-xs text-dim">Making a world&apos;s own models is not open yet.</p>}
        </div>}
        {refines.map((r, i) => <div key={i} className="mt-4 rounded-xl bg-white/[0.04] p-4 text-sm"><p className="text-ink">Pass {i + 1}: {Math.round(r.score * 100)} / 100 {r.pass ? "(matches the reference)" : r.kept ? "" : "(worse than before: the best version is kept)"}</p>
          <p className="mt-1 text-xs text-dim">{Object.entries(r.scores).map(([k, v]) => `${k} ${Math.round(v * 100)}`).join(" · ")}</p>
          <ul className="mt-2 list-disc pl-4 text-xs text-dim">{r.mismatches.map((m, k) => <li key={k}><span className="text-ink">{m.aspect}</span> ({m.severity}): {m.what}</li>)}</ul>
          {r.changed.length > 0 && <p className="mt-2 text-xs">Changed: {r.changed.join(", ")}. Now version {r.current}.</p>}</div>)}
      </section>}
    </main>
  );
}

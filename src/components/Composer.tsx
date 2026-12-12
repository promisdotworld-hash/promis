"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icons";
import { BlockWipe } from "./BlockWipe";
import { openAuth, useAccount } from "@/lib/account";
import { IDEAS, WORLDS } from "@/lib/catalog";
import { isCopyable } from "@/lib/creation/copyable";
import { isReference, referenceTitle } from "@/lib/references";
import { sfx } from "@/lib/sfx";

const DRAFT = "promis:draft";
/**
 * Starting a world, shared by every prompt box: creates the project, asks a visitor to sign up first (and then carries on with the
 * same words), and plays the block transition into the Lab. The words are kept for the tab, so a sign in that leaves the page and
 * comes back (Google, Discord) finds them still there.
 */
type Pic = { mime: "image/jpeg" | "image/png"; base64: string; url: string; name: string };
/** A picture made small enough to send (longest side 1600 px, JPEG), with a preview. */
async function shrink(f: File): Promise<Pic | null> {
  try { const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d"); if (!g) return null; g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); const url = c.toDataURL("image/jpeg", 0.88);
    return { mime: "image/jpeg", base64: url.slice(url.indexOf(",") + 1), url, name: f.name.slice(0, 120) }; } catch { return null; }
}
export function useCreate() {
  const router = useRouter();
  const [prompt, setPromptRaw] = useState(""); const [like, setLike] = useState<{ id: string; title: string; idea?: string } | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [wipe, setWipe] = useState<{ x: number; y: number } | null>(null);
  /* pictures to build from (a reference, concept art, a screenshot): shrunk in the browser, read by the Visual Intelligence Engine */
  const [images, setImages] = useState<Pic[]>([]);
  const addImages = useCallback(async (files: File[]) => { setError(null); const ok = files.filter((f) => /^image\/(png|jpe?g|webp)$/.test(f.type)).slice(0, 3); if (!ok.length) { if (files.length) setError("Use a PNG, JPG or WebP picture."); return; } const got = await Promise.all(ok.map(shrink)); setImages((x) => [...x, ...got.filter((g): g is Pic => !!g)].slice(0, 3)); }, []);
  const setPrompt = useCallback((v: string) => { setPromptRaw(v); setError(null); try { if (v) sessionStorage.setItem(DRAFT, v); else sessionStorage.removeItem(DRAFT); } catch {} }, []);
  useEffect(() => { try { const u = new URLSearchParams(location.search), q = u.get("idea"), l = u.get("like"); if (q) setPromptRaw(q.slice(0, 600)); else { const d = sessionStorage.getItem(DRAFT); if (d) setPromptRaw(d); } if (l && isCopyable(l)) setLike({ id: l, title: WORLDS.find((w) => w.id === l)?.name ?? l, idea: WORLDS.find((w) => w.id === l)?.idea ?? "" }); else if (l && isReference(l)) setLike({ id: l, title: referenceTitle(l) }); } catch {} }, []);
  const submit = useCallback(async (text?: string, origin?: { x: number; y: number }) => {
    const p = (text ?? prompt).trim(); if ((p.length < 3 && !images.length) || busy) return;
    setBusy(true); setError(null);
    try {
      /* with a picture: the world is planned from it (and the words, if any) and the project opens with it built */
      if (images.length) { const res = await fetch("/api/visual", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images: images.map(({ mime, base64, name }) => ({ mime, base64, name, rights: "own" })), prompt: p.slice(0, 2000) || "Build a world like this." }) }); const j = await res.json();
        if (res.status === 401 && j.code === "auth") { setBusy(false); openAuth(() => submit(p, origin)); return; } if (!res.ok) throw new Error(j.error || "Could not read the picture");
        try { sessionStorage.removeItem(DRAFT); } catch {} sfx.start(); setWipe(origin ?? { x: innerWidth / 2, y: innerHeight / 2 }); router.prefetch(`/lab/${j.id}`); setTimeout(() => router.push(`/lab/${j.id}`), 1150); return; }
      const res = await fetch("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(like ? { prompt: p, like: like.id } : { prompt: p }) });
      const j = await res.json();
      if (res.status === 401 && j.code === "auth") { setBusy(false); openAuth(() => submit(p, origin)); return; }
      if (!res.ok) throw new Error(j.error || "Could not create the project");
      try { sessionStorage.removeItem(DRAFT); } catch {}
      sfx.start(); setWipe(origin ?? { x: innerWidth / 2, y: innerHeight / 2 }); router.prefetch(`/lab/${j.id}`);
      setTimeout(() => router.push(`/lab/${j.id}?start=1`), 1150);
    } catch (e) { setBusy(false); setError((e as Error).message); }
  }, [prompt, busy, like, router, images]);
  return { prompt, setPrompt, like, setLike, busy, error, submit, wipe, images, setImages, addImages };
}

/** The placeholder types itself: one idea after another, written out and taken back. Stops while there is real text. */
function useTyped(lines: string[], on: boolean) {
  const [text, setText] = useState(lines[0] ?? "");
  useEffect(() => {
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0, c = lines[0]?.length ?? 0, phase: "hold" | "del" | "type" = "hold", t: ReturnType<typeof setTimeout>;
    const step = () => { let wait = 30;
      if (phase === "hold") { phase = "del"; wait = 2400; }
      else if (phase === "del") { c = Math.max(0, c - 3); wait = 16; if (c === 0) { phase = "type"; n = (n + 1) % lines.length; wait = 260; } }
      else { c++; if (c >= lines[n].length) phase = "hold"; }
      setText(lines[n].slice(0, c)); t = setTimeout(step, wait); };
    t = setTimeout(step, 60); return () => clearTimeout(t);
  }, [on, lines]);
  return text;
}

const LINES = IDEAS.map((i) => i.prompt);
/** The prompt box: a few lines to write in, the price of a build said plainly, a dice for the undecided, and ideas to start from. */
export function Composer({ c, ideas = 6, autoFocus, id = "prompt", center }: { c: ReturnType<typeof useCreate>; ideas?: number; autoFocus?: boolean; id?: string; center?: boolean }) {
  const { me } = useAccount();
  const ta = useRef<HTMLTextAreaElement>(null), box = useRef<HTMLFormElement>(null), file = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  const [page, setPage] = useState(0);
  const ghost = useTyped(LINES, !c.prompt);
  const grow = () => { const el = ta.current; if (el) { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 220) + "px"; } };
  useEffect(grow, [c.prompt]);
  const origin = () => { const r = box.current?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined; };
  const go = () => c.submit(undefined, origin());
  const pick = (p: string) => { c.setPrompt(p); requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(p.length, p.length); }); };
  const shown = Array.from({ length: Math.min(ideas, IDEAS.length) }, (_, k) => IDEAS[(page * ideas + k) % IDEAS.length]);
  const price = me?.prices?.build;
  return (
    <div className="w-full">
      <form ref={box} onSubmit={(e) => { e.preventDefault(); go(); }} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); void c.addImages(Array.from(e.dataTransfer.files)); }} onPaste={(e) => { const fs = Array.from(e.clipboardData.files); if (fs.length) { e.preventDefault(); void c.addImages(fs); } }} className={`composer ${over ? "ring-2 ring-white/40" : ""}`}>
        <label htmlFor={id} className="sr-only">Describe the game you want to make</label>
        {!c.prompt && <span aria-hidden className="composer-ghost">{ghost}</span>}
        <textarea id={id} ref={ta} rows={2} value={c.prompt} autoFocus={autoFocus} disabled={c.busy} maxLength={8000} placeholder="Describe the game you want to make" onChange={(e) => c.setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }} />
        {c.images.length > 0 && <div className="flex flex-wrap gap-2 px-3 pt-1">{c.images.map((im, k) => <span key={k} className="relative"><img src={im.url} alt={`Picture ${k + 1}`} className="h-16 w-16 rounded-xl object-cover ring-1 ring-white/15" /><button type="button" onClick={() => c.setImages((x) => x.filter((_, j) => j !== k))} aria-label="Remove this picture" className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/80 text-white ring-1 ring-white/20"><Icon name="close" size={10} /></button></span>)}<span className="self-center text-xs text-faint">Promis builds the world from {c.images.length > 1 ? "these pictures" : "this picture"}{c.prompt.trim() ? " and your words" : ""}.</span></div>}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void c.addImages(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        <div className="flex items-center justify-between gap-3 px-3 pb-3 pt-1">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={() => file.current?.click()} aria-label="Build from a picture" title="Build from a picture (or drop or paste one here)" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim transition-[color,background,transform] duration-300 hover:bg-white/10 hover:text-ink active:scale-90"><Icon name="assets" size={19} /></button>
            <button type="button" onClick={() => pick(IDEAS[Math.floor(Math.random() * IDEAS.length)].prompt)} aria-label="Give me an idea" title="Give me an idea" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim transition-[color,background,transform] duration-300 hover:rotate-[20deg] hover:bg-white/10 hover:text-ink active:scale-90"><Icon name="dice" size={19} /></button>
            {c.like ? <span className="chip min-w-0 !h-7"><span className="truncate">{c.prompt.trim() && c.prompt.trim() !== c.like.idea ? `Your own game in the style of ${c.like.title}` : `A copy of ${c.like.title}, with your own hero`}</span><button type="button" onClick={() => c.setLike(null)} aria-label="Start from scratch instead" className="text-dim hover:text-ink"><Icon name="close" size={12} /></button></span>
              : price != null && price > 0 && <span className="truncate text-xs text-faint">A new world uses {price} credit{price === 1 ? "" : "s"}{me?.account ? "" : `. You get ${me?.signupCredits ?? 0} free.`}</span>}
          </div>
          <button type="submit" disabled={c.busy || (c.prompt.trim().length < 3 && !c.images.length)} className="btn btn-solid shrink-0 disabled:opacity-35">{c.busy ? <><span className="blocks"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>{c.images.length ? "Reading the picture" : "Starting"}</> : <>Build it<Icon name="arrow" size={15} /></>}</button>
        </div>
      </form>
      {c.error && <p role="alert" className={`mt-2 text-xs text-[var(--bad)] ${center ? "text-center" : ""}`}>{c.error}</p>}
      {ideas > 0 && (
        <div className={`mt-5 flex flex-wrap items-center gap-2 ${center ? "justify-center" : ""}`}>
          {shown.map((i) => <button key={i.label} type="button" onClick={() => pick(i.prompt)} className="idea">{i.face ? <img src={i.face} alt="" loading="lazy" /> : <span className="dot"><Icon name="wand" size={15} /></span>}{i.label}</button>)}
          <button type="button" onClick={() => setPage((p) => p + 1)} aria-label="More ideas" title="More ideas" className="grid h-[2.125rem] w-[2.125rem] place-items-center rounded-full text-dim transition-[color,transform] duration-500 hover:rotate-180 hover:text-ink"><Icon name="refresh" size={16} /></button>
        </div>
      )}
      {c.wipe && <BlockWipe from={c.wipe} />}
    </div>
  );
}

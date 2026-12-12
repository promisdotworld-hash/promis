"use client";
import { useState } from "react";

/** FREE MODE: the model writes a whole game from words, with no engine and no kits. Admins only while it is an experiment. */
export default function FreePage() {
  const [prompt, setPrompt] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const go = async () => {
    setBusy(true); setError("");
    try { const r = await fetch("/api/free", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt }) }); const j = await r.json().catch(() => ({})); if (!r.ok || !j.play) throw new Error(j.error || "Could not start."); window.location.href = j.play; }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col justify-center gap-4 px-5 py-16">
      <h1 className="text-3xl font-semibold">Free mode</h1>
      <p className="opacity-70">No engine, no kits: the model writes the whole game itself from your words. It takes a few minutes. Admins only.</p>
      <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} placeholder="A futuristic street racing game through a sky city at sunset, with drift boosts and rivals" className="w-full rounded-xl border border-white/10 bg-white/5 p-4 outline-none focus:border-white/30" />
      <button onClick={go} disabled={busy || prompt.trim().length < 4} className="btn btn-solid self-start disabled:opacity-50">{busy ? "Starting..." : "Make it"}</button>
      {error && <p className="text-red-400">{error}</p>}
    </main>
  );
}

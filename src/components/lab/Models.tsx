"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { openAuth, openBuy } from "@/lib/account";
import type { ProjectDNA } from "@/lib/dna";
import { Forge, forgeProgress, type ForgeStep } from "./Forge";

interface Status { total: number; done: number; unpaid: number; price: number; open: boolean; failed: { id: string; error: string }[]; models?: { id: string; kind: string; state: string }[]; error?: string; code?: string }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A game's own 3D models. A game is not shown until its world is made: while they are made the forge stands in for the game
 * (it starts by itself, the price is part of building a game), and onOpen is called when they are in place, or when the game
 * is to open without them. Which models are being made is not shown: the creator sees the world when it is whole.
 * The work is done in short steps, each asking the server to move every model one step on, so a dropped connection loses nothing.
 * It shows nothing for a project that asks for none, or while making models is not open to this account.
 */
export function Models({ id, source, busy, dna, title, steps, onOpen }: { id: string; source: string; busy: boolean; dna?: ProjectDNA | null; title?: string | null; steps?: ForgeStep[]; onOpen: () => void }) {
  const asks = source.includes("PROMIS_3D"), [st, setSt] = useState<Status | null>(null), [working, setWorking] = useState(false), [note, setNote] = useState(""), [skip, setSkip] = useState(false), [whole, setWhole] = useState(false), stop = useRef(false), began = useRef(""), told = useRef("");
  const run = useCallback(async (retry = false) => {
    setWorking(true); setNote(""); let made = 0, ok = true, misses = 0;
    for (let round = 0; round < 90 && !stop.current; round++) {
      let j: Status | null = null, status = 0;
      try { const r = await fetch(`/api/projects/${id}/models${retry && round === 0 ? "?retry=1" : ""}`, { method: "POST" }); status = r.status; j = await r.json(); } catch { j = null; }
      if (!j || (status >= 500 && !j.error)) { if (++misses >= 4) { setNote("The server did not answer. What is made so far is kept."); ok = false; break; } await wait(3000); continue; } // a dropped answer is not a failure: ask again
      misses = 0;
      if (status >= 400) { if (j.code === "auth") openAuth(() => location.reload()); else if (j.code === "credits") openBuy(); setNote(j.error ?? "The models could not be made."); ok = false; break; }
      setSt(j); made = j.done; if (j.done + j.failed.length >= j.total) break;
    }
    setWorking(false); if (ok && !stop.current) { if (made > 0) setWhole(true); else setSkip(true); } // the game is mounted fresh after this, so it loads its new models from the start; a model that could not be made is skipped and its stand-in plays
  }, [id]);
  useEffect(() => { stop.current = false; if (!asks || busy) { setSt(null); return; } let on = true;
    fetch(`/api/projects/${id}/models`).then((r) => r.json()).then((j: Status) => { if (!on) return; setSt(j); const key = `${id}:${j.total}`; if (j.open && j.total > j.done && j.done + j.failed.length < j.total && began.current !== key) { began.current = key; void run(); } }).catch(() => { if (on) setSkip(true); }); // no answer: the game opens with its stand-ins rather than staying sealed
    return () => { on = false; stop.current = true; }; }, [id, asks, busy, source, run]);
  const left = st && st.total && st.open ? st.total - st.done - st.failed.length : 0, stuck = !working && !!note;
  // Open the game when there is nothing to wait for: no models asked, none to make, all made (after the island is finished), or skipped.
  const free = asks && !busy && (skip || (st && (!st.total || !st.open || (left <= 0 && !note))));
  useEffect(() => { if (!free || told.current === source) return; if (whole || (st && st.total && st.done >= st.total)) { const t = setTimeout(() => { told.current = source; onOpen(); }, whole ? 1500 : 0); return () => clearTimeout(t); } told.current = source; onOpen(); }, [free, whole, st, source, onOpen]);
  useEffect(() => { if (whole) return; if (st && st.total && left <= 0 && st.done > 0 && working) setWhole(true); }, [st, left, working, whole]);
  if (!asks || busy || told.current === source) return null; // opened: the game is showing
  if (!st && !skip && forgeProgress(id) === 0) return <div className="pointer-events-auto absolute inset-0 z-20 bg-void" aria-hidden />; // a project opened fresh: nothing flashes up while its state is read
  const pct = st && st.total ? (whole ? 1 : st.done / st.total) : 0;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20">
      <Forge id={id} progress={whole || free ? 1 : 0.55 + 0.45 * pct} title={title} dna={dna} caption={whole || free ? "Opening your world" : stuck ? "The characters are not finished" : "Sculpting the characters"} steps={whole || free ? steps?.map((s) => ({ ...s, state: "done" as const })) : steps} sealedNote={stuck ? note : undefined}>
        {stuck && st && <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-solid h-10 px-5" onClick={() => run(true)}>{st.unpaid ? `Make them now · ${st.price} credit${st.price === 1 ? "" : "s"}` : "Try again"}</button>
          <button type="button" className="btn h-10 px-5" onClick={() => setSkip(true)}>Play without them</button>
        </div>}
      </Forge>
    </div>
  );
}

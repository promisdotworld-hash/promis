"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { burst } from "@/lib/fx";
import { sfx } from "@/lib/sfx";
import { useProgress } from "@/lib/useProgress";

/**
 * Notices when the creator has earned something since this browser last looked: experience shows as a small toast, a new level
 * takes the screen for a moment. The first time an account is seen here nothing fires, so signing in on a new device is quiet.
 */
export function Celebrate() {
  const { account } = useAccount(); const { progress } = useProgress();
  const [gain, setGain] = useState<number | null>(null); const [level, setLevel] = useState<{ level: number; title: string } | null>(null);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!account || !progress) return; const key = `promis:xp:${account.id}`;
    try {
      const raw = localStorage.getItem(key), was = raw ? (JSON.parse(raw) as { xp: number; level: number }) : null;
      const sig = `${account.id}:${progress.xp}`; if (seen.current === sig) return; seen.current = sig;
      localStorage.setItem(key, JSON.stringify({ xp: progress.xp, level: progress.level }));
      if (!was || progress.xp <= was.xp) return;
      setGain(progress.xp - was.xp);
      if (progress.level > was.level) { setLevel({ level: progress.level, title: progress.title }); sfx.level(); burst(innerWidth / 2, innerHeight * 0.4, 110); } else sfx.gain();
    } catch {}
  }, [account, progress]);
  useEffect(() => { if (gain == null) return; const t = setTimeout(() => setGain(null), 3600); return () => clearTimeout(t); }, [gain]);
  useEffect(() => { if (!level) return; const t = setTimeout(() => setLevel(null), 5200); return () => clearTimeout(t); }, [level]);
  return (
    <>
      {gain != null && !level && <div className="toast !right-auto left-1/2 !top-auto bottom-[calc(var(--bar)+1.5rem)] -translate-x-1/2" role="status" style={{ animationName: "xp-pop" }}><span className="font-mono" style={{ color: "var(--live)" }}>+{gain} XP</span><span className="text-dim">Creator progress</span></div>}
      {level && (
        <div className="fixed inset-0 z-[110] grid place-items-center bg-black/70 backdrop-blur-sm" role="status" aria-live="polite" onClick={() => setLevel(null)} style={{ animation: "fade 300ms var(--ease) both" }}>
          <div className="grid place-items-center text-center">
            <span className="levelup-num font-mono text-[clamp(6rem,22vw,13rem)] leading-none text-ink">{level.level}</span>
            <span className="rise mt-2 text-sm text-dim" style={{ ["--d" as string]: "250ms" }}>Level up{gain != null ? `, +${gain} XP` : ""}</span>
            <span className="display rise mt-3 text-[clamp(2rem,6vw,4rem)]" style={{ ["--d" as string]: "380ms" }}><em>{level.title}</em></span>
            <button type="button" className="btn btn-solid rise mt-8" style={{ ["--d" as string]: "600ms" }} onClick={() => setLevel(null)}>Keep building</button>
          </div>
        </div>
      )}
    </>
  );
}

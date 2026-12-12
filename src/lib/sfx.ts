"use client";
/**
 * The interface's sounds: a handful of short tones made in the browser, no files. They play only as the answer to something the
 * person did (a press, opening a world, starting a build) or earned (experience, a level). Quiet by design, and one switch turns
 * them all off for good.
 */
let ctx: AudioContext | null = null;
const KEY = "promis:sound";
/** off when switched off here, or when the world's Mute is on (one mute means silence everywhere) */
export const soundOn = () => { try { if (localStorage.getItem(KEY) === "off") return false; const w = JSON.parse(localStorage.getItem("promis-sound") || "null"); return !(w && (w.mute === true || (typeof w.vol === "number" && w.vol <= 0.005))); } catch { return true; } };
export function setSound(on: boolean) { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {} dispatchEvent(new Event("promis:sound")); if (on) sfx.tap(); }

function tone(freq: number, at: number, len: number, o: { type?: OscillatorType; gain?: number; to?: number } = {}) {
  if (!ctx) return; const t = ctx.currentTime + at, osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type ?? "sine"; osc.frequency.setValueAtTime(freq, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain ?? 0.05, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(g).connect(ctx.destination); osc.start(t); osc.stop(t + len + 0.02);
}
function play(fn: () => void) {
  if (typeof window === "undefined" || !soundOn()) return;
  try { ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (ctx.state === "suspended") void ctx.resume(); fn(); } catch {}
}
export const sfx = {
  /** a press */ tap: () => play(() => tone(520, 0, 0.07, { type: "triangle", gain: 0.035, to: 380 })),
  /** something opens */ open: () => play(() => { tone(300, 0, 0.16, { gain: 0.04, to: 620 }); tone(900, 0.05, 0.12, { gain: 0.015 }); }),
  /** a build starts */ start: () => play(() => { [196, 294, 392, 587].forEach((f, i) => tone(f, i * 0.07, 0.22, { type: "triangle", gain: 0.04 })); }),
  /** experience earned */ gain: () => play(() => { tone(660, 0, 0.1, { type: "triangle", gain: 0.045 }); tone(990, 0.08, 0.18, { type: "triangle", gain: 0.045 }); }),
  /** a new level */ level: () => play(() => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.34, { type: "triangle", gain: 0.05 })); tone(262, 0, 0.7, { gain: 0.03 }); }),
};

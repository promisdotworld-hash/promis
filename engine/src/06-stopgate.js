/* ---------- one gate for every hit-stop (12 Dec 2026, the owner: "varför freezar allting") ----------
   A blow may hold the world still for a moment, but the melee, the fighter and the anime layer each held it on their own, on every hit
   of a combo, so a fight stuttered all the time. Now one gate decides for all of them: a hold is at most 55 ms, and after one the next
   comes no sooner than 240 ms later (a slow motion asked for on purpose, 0.3 s or longer, always passes). */
const PK_STOP = { last: -1e9, max: 0.055, gap: 240 };
function pkStopGate(sec) {
  if (!(sec > 0)) return 0; if (sec >= 0.3) return sec; /* a slow motion or a cinematic hold is meant */
  const t = (typeof performance !== "undefined" ? performance.now() : Date.now()); if (t - PK_STOP.last < PK_STOP.gap) return 0;
  PK_STOP.last = t; return Math.min(PK_STOP.max, sec);
}
try { (globalThis.__pkTest ||= {}).stopGate = { gate: pkStopGate, state: PK_STOP }; } catch (e) {}

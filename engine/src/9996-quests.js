/* ---------- quests ----------
   questLine runs a story told as a list of quests, one after another: who gives each one, what they say before and after, the goals
   (counted things: [key, text, how many]), where to go, the foes that wait there (a wave, tagged with the quest so only they count), and
   what it gives (the game's own onComplete). The game counts things with count("key") or set("key", value), and killed(foe) counts
   "kill" for a foe of this quest and the foe's kind (so a goal can be ["captain", "Defeat the captain", 1]). marker() says where the
   quest marker goes, log() fills the menu's quest tab, progress() the HUD. The index of the next quest is kept in the game's save. */
function questLine(o = {}) { const L = o.list || [], S = o.state || { index: 0 };
  const Q = { list: L, cur: null, have: {}, active: false,
    /** The index of the next quest to give (or the one running). */ get index() { return S.index || 0; }, set index(v) { S.index = v; },
    /** All quests done. */ get finished() { return (S.index || 0) >= L.length; },
    /** Who gives the next quest, when none is running. */ giver() { return !Q.active && !Q.finished ? L[S.index || 0].giver : null; },
    /** Begin a quest (the next one by default): its wave is placed around at(), its own onStart runs. */
    start(i = S.index || 0) { const q = L[i]; if (!q) return; S.index = i; Q.cur = q; Q.have = {}; Q.active = true; if (q.wave && o.spawn) { const at = q.at ? q.at() : { x: 0, z: 0 }, r = q.spread || 16; for (const [k, n] of q.wave) for (let j = 0; j < n; j++) o.spawn(k, at.x + (Math.random() - 0.5) * r, at.z + (Math.random() - 0.5) * r, q.id); } if (q.onStart) q.onStart(q, Q); if (o.onStart) o.onStart(q, Q); },
    /** Count one (or n) of something toward the goals. */ count(key, n = 1) { if (!Q.active) return; Q.have[key] = (Q.have[key] || 0) + n; Q.check(); },
    /** Set a count to at least v (things the world already holds: posts already broken, shards already found). */ set(key, v) { if (!Q.active) return; Q.have[key] = Math.max(Q.have[key] || 0, v); Q.check(); },
    /** A foe fell: counts "kill" when it belongs to this quest, and its kind either way. */ killed(f) { if (!Q.active || !f) return; if (f.kind && Q.cur.goals.some((g) => g[0] === f.kind)) Q.count(f.kind); else if (f.tag === Q.cur.id) Q.count("kill"); },
    check() { const q = Q.cur; if (!q || !Q.active || !q.goals.every(([k, , n]) => (Q.have[k] || 0) >= n)) return; Q.active = false; S.index = L.indexOf(q) + 1; if (o.onComplete) o.onComplete(q, Q); if (o.say && q.outro) setTimeout(() => o.say(q.giver.name, q.outro, q.after || null), o.outroDelay ?? 1400); },
    /** Talk to the giver: the intro, then the quest begins. */ offer() { const g = Q.giver(); if (!g) return false; const q = L[S.index || 0]; if (o.say) o.say(g.name, q.intro || [], () => Q.start()); else Q.start(); return true; },
    /** [text, have, need, done] for each goal of the running quest. */ progress() { const q = Q.cur; return q && Q.active ? q.goals.map(([k, t, n]) => [t, Math.min(n, Q.have[k] || 0), n, (Q.have[k] || 0) >= n]) : []; },
    /** Where the quest marker belongs: the running quest's place, or the next giver. */ marker() { if (Q.active && Q.cur.where) { const w = Q.cur.where(); return { x: w.x, z: w.z, label: "Objective" }; } const g = Q.giver(); return g ? { x: g.x, z: g.z, label: g.name } : null; },
    /** The quest log for kit.menu({ quests: () => quests.log() }). */ log() { const i0 = S.index || 0; return L.map((q, i) => ({ title: q.title, text: i === i0 && !Q.active ? "Talk to " + q.giver.name + " to begin." : (q.intro || [""])[0], now: i === i0, done: i < i0, locked: i > i0, goals: q.goals.map(([k, t, n]) => [t + (n > 1 ? ` (${i === i0 && Q.active ? Math.min(n, Q.have[k] || 0) : i < i0 ? n : 0} / ${n})` : ""), i < i0 || (i === i0 && Q.active && (Q.have[k] || 0) >= n)]) })); } };
  return Q; }

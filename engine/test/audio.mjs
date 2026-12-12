// The sound library loads, sounds play, the music follows the moment.
export default async ({ p, sleep }) => { await sleep(Number(process.env.W || 22000));
  const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); for (let i = 0; i < 20; i++) { await sleep(2000); if (await p.evaluate(() => game.audio.loaded >= 41)) break; }
  const out = await p.evaluate(async () => { const g = game, P = g.player, a = g.audio, run = (n) => { for (let i = 0; i < n; i++) g.step(1 / 30); }; P.invuln = 1e9; run(30);
    const r = { on: a.on, loaded: a.loaded, music: a.music, ambience: a.ambience, plays: {} };
    for (const n of ["step_soft", "swing_blade", "hit", "explode", "zap", "coin", "door", "beast", "gun_light", "nope"]) r.plays[n] = a.play(n);
    const m = g.monsters.find((q) => q.alive && !q.def.boss); if (m) { g.teleport(m.x + 3, m.z); m.def.aggro = 20; run(60); r.fightMusic = a.music; }
    return r; });
  console.log("AUDIO " + JSON.stringify(out) + " ERR " + JSON.stringify(errs)); };

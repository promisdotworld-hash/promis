// Fortune Falls: the tables work (bet, play, coins move), the hero's money moves fire, and the world loads without errors.
export default async ({ p, sleep, shot }) => { await sleep(Number(process.env.W || 24000)); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.evaluate(() => { localStorage.clear(); document.querySelector(".pg-over button")?.click(); }); await sleep(500);
  const r = await p.evaluate(async () => { const g = game, P = g.player, step = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); }; step(20); P.invuln = 1e9;
    const out = { gold0: P.gold, tables: (g.config.world.tables || []).length, monsters: g.monsters.length, skills: Object.keys(g.config.skills) };
    const t = document.querySelector(".pg-panel"); const panelOpen = () => !t.hidden;
    // walk up to the first slot machine and press E
    const T = g.config.world.tables[0], L = g.world.landmarks.find((q) => q.id === T.at); g.teleport(L.x + 0.5 + T.x + 1.6, L.z + 0.5 + T.z); step(10);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" })); window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" })); step(2); out.opened = panelOpen() && /Slots|Sevens|Bells/.test(t.textContent);
    const plays = []; for (let i = 0; i < 6; i++) { const before = P.gold; t.querySelector("[data-ch-go]")?.click(); for (let w = 0; w < 40 && /…/.test(t.querySelector(".pg-ch-msg")?.textContent || ""); w++) await new Promise((res) => setTimeout(res, 500)); plays.push(P.gold - before); }
    out.plays = plays; out.gold1 = P.gold; out.msg = t.querySelector(".pg-ch-msg")?.textContent;
    t.querySelector('[data-x="close"]')?.click(); step(2);
    for (const id of Object.keys(g.config.skills)) { P.mp = 999; P.level = 50; for (const k of Object.keys(P.cd || {})) P.cd[k] = 0; try { g.useSkill(id); } catch (e) { out.skillErr = String(e); } step(30); }
    return out; });
  console.log("CASINO " + JSON.stringify(r) + " ERR " + JSON.stringify(errs)); await sleep(500); await shot("casino-play");
};

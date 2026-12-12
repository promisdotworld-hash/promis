
/* ----- a kit game's own models arrive before the game starts -----
   A game written with the kit names its own 3D models in its PROMIS_3D comment. They are fetched here, before the game's script runs
   (the game imports this file, so it waits for it), with a short loading card over the page. The world is then built from its real
   models from the first frame: no plain boxes standing in that are swapped for the models a moment later. Anything that has not
   arrived after 25 seconds is left to load as before, so a slow or missing model never holds the game back. */
await (async () => {
  try {
    if (typeof document === "undefined" || globalThis.__PROMIS_NO_PRELOAD) return;
    const grab = async () => { for (const s of document.querySelectorAll('script[type="module"]')) { const t = s.textContent || ""; if (/PROMIS_3D/.test(t)) return t; }
      for (const s of document.querySelectorAll('script[type="module"][src]')) { try { const u = new URL(s.getAttribute("src"), location.href); if (u.origin !== location.origin) continue; const t = await (await fetch(u)).text(); if (/PROMIS_3D/.test(t)) return t; } catch (e) {} } return ""; };
    const code = await grab(); if (!code || !/import\s*\{[^}]*\bkit\b[^}]*\}\s*from/.test(code)) return; /* only kit games: the template engine already waits for its models */
    /* a kit game that names no models of its own here (it loads them as it builds) still opens behind the loading screen: the count follows
       its models arriving, and the screen lifts once nothing has been loading for a good moment, so nobody watches the world fall into place */
    const plain = () => { const L0 = promisLoader({ name: (document.title || "").slice(0, 40) }); if (L0) L0.whenLoaded(45, 1800); };
    const m = /PROMIS_3D\s*(\{[\s\S]*?\})\s*\*\//.exec(code); if (!m) return plain(); let man; try { man = JSON.parse(m[1]); } catch (e) { return plain(); }
    const ids = (Array.isArray(man.models) ? man.models : []).map((x) => x && x.id).filter((id) => typeof id === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(id)).filter((id) => new RegExp(`assets/3d/${id}\\.glb`).test(code));
    if (!ids.length) return plain();
    const L = promisLoader(); let done = 0;
    const one = (id) => { const u = kit.ref ? kit.ref(`assets/3d/${id}.glb`) : `assets/3d/${id}.glb`; return Promise.resolve(loadModel(u)).catch(() => null).then(() => { done++; if (L) L.set(0.1 + 0.8 * (done / ids.length)); }); };
    await Promise.race([Promise.all(ids.map(one)), new Promise((r) => setTimeout(r, 25000))]);
    if (L) L.whenLoaded(); /* the game builds its world from these models next; the screen lifts once it has drawn */
  } catch (e) { /* a preload that fails changes nothing: the game loads its models as it always did */ }
  finally { /* a game with no loading screen of its own (a kit game without models) shows its page once it has drawn: a template game
     puts its loading screen up before then, which lifts the dark page itself */
    try { if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => { if (!globalThis.__promisLoader) plUnwait(); })); } catch (e) {} }
})();

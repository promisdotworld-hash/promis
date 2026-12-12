
  /* ----- onchain -----
     What the player's wallet holds changes what they get in the game: the project's token, its NFT collection, or tokens staked.
     Everything is read from the chain through the Promis kit on the page. Without the kit or without a connected wallet nothing here is active.
     The game itself never sends a transaction. A score is posted only when the player asks, signed with their wallet. */
  const chain = { title: "", busy: false,
    need: (p) => (p.hold === "nft" ? `Hold ${p.min > 1 ? p.min + " " : "an "}NFT of the collection` : p.hold === "staked" ? `Stake ${p.min} tokens` : `Hold ${p.min} tokens`),
    gives: (p) => [p.hp ? `+${p.hp} health` : "", p.mp ? `+${p.mp} mana` : "", p.damage ? `+${p.damage} attack` : "", p.defense ? `+${p.defense} defense` : "", p.item ? (c.items[p.item] || c.weapons[p.item]).name : "", p.title ? `title "${p.title}"` : ""].filter(Boolean).join(", "),
    html() { if (!c.onchain || !c.onchain.perks.length) return ""; const K = window.Promis; return `<h3>Onchain perks</h3>${!K ? "<p>Wallet features work on the published site.</p>" : !K.account ? "<p>Connect a wallet to check what you hold.</p>" : ""}${c.onchain.perks.map((p) => `<div class="pg-row"><div><b>${esc(chain.need(p))}</b><br><small>${esc(chain.gives(p))}</small></div><small>${p.on ? "Active" : "Not active"}</small></div>`).join("")}`; },
    async check() {
      const K = window.Promis, cfg = window.PROMIS || {}; if (!K || chain.busy) return; chain.busy = true;
      const n = (v) => parseFloat(String(v == null ? 0 : v).replace(/,/g, "")) || 0, acct = K.account || null;
      try {
        for (let i = 0; i < c.onchain.perks.length; i++) { const p = c.onchain.perks[i]; let have = 0;
          if (acct) { try { if (p.hold === "token" && cfg.token && cfg.token.address) have = n(await K.tokenBalance(cfg.token.address, acct)); else if (p.hold === "nft" && cfg.nft) have = n((await K.nft()).owned); else if (p.hold === "staked" && cfg.staking) have = n((await K.staking()).stakedText); } catch (e) { have = 0; } }
          const on = !!acct && have >= p.min && have > 0; if (on && !p.on) { say(`Onchain perk active: ${chain.gives(p)}`, true); if (p.item && !P.granted[acct + ":" + i]) { P.granted[acct + ":" + i] = 1; give(p.item, 1); } } else if (!on && p.on) say("An onchain perk is no longer active."); p.on = on; }
        for (const k of Object.keys(bonus)) bonus[k] = c.onchain.perks.reduce((a, p) => a + (p.on ? p[k] : 0), 0);
        chain.title = (c.onchain.perks.filter((p) => p.on && p.title).pop() || { title: "" }).title; P.hp = Math.min(P.hp, maxHp()); dirty = true; emit("perks", c.onchain.perks.filter((p) => p.on));
      } finally { chain.busy = false; }
    },
    async post() { const K = window.Promis, name = c.onchain && c.onchain.leaderboard; if (!name) return; if (!K || !K.submit) return say("Scores can be posted on the published site."); const score = c.onchain.score === "kills" ? P.kills : c.onchain.score === "gold" ? P.gold : P.level;
      try { await K.submit(name, { score }); if (K.refreshLists) K.refreshLists(); say(`Score posted: ${score}`, true); emit("score", score); } catch (e) { say(e && e.message ? String(e.message).slice(0, 120) : "The score could not be posted."); } },
    start() { const K = window.Promis; if (!K) return; chain.check(); if (K.on) K.on(() => chain.check()); setInterval(() => { if (started && !paused) chain.check(); }, 90000); },
  };

  /* Replaces the onchain module (engine/disabled/66-chain.js) now that Promis is a Web2 game platform. */
  /* ----- leaderboard -----
     A game can post the player's score to a ranked collection of its own backend (Promis Cloud, on the published game's address).
     Every player has an anonymous session there, so nothing is asked of them but a name. In the Lab preview there is no backend:
     the button says so instead. Scores come from the player's browser, so a board is for fun, never for prizes. */
  const chain = { title: "",
    html() { return ""; },
    async post() {
      const name = c.leaderboard && c.leaderboard.collection; if (!name) return;
      const score = c.leaderboard.score === "kills" ? P.kills : c.leaderboard.score === "gold" ? P.gold : c.leaderboard.score === "score" ? (P.score || 0) : P.level;
      let who = ""; try { who = localStorage.getItem("promis:name") || ""; } catch (e) {}
      if (!who) { who = (prompt("Your name on the leaderboard", "") || "").trim().slice(0, 24); if (!who) return; try { localStorage.setItem("promis:name", who); } catch (e) {} }
      try {
        const r = await fetch(`/api/data/${encodeURIComponent(name)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: who, score }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The leaderboard is not available here.");
        say(`Score posted: ${score}`, true); emit("score", score);
      } catch (e) { say(e && e.message ? String(e.message).slice(0, 120) : "The score could not be posted."); }
    },
    start() {},
    check() {},
  };

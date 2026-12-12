// Onchain perks with a stand in for the Promis kit: what the wallet holds must change the player, and only then.
export default async ({ p, sleep }) => {
  const r = await p.evaluate(async () => {
    game.dispose(); try { localStorage.clear(); } catch (e) {}
    let acct = null; const subs = [], posted = [];
    window.PROMIS = { token: { address: "0x00000000000000000000000000000000000000aa" }, nft: { address: "0x00000000000000000000000000000000000000bb" }, staking: null };
    window.Promis = { get account() { return acct; }, short: (a) => a.slice(0, 6), on: (f) => subs.push(f), tokenBalance: async () => "1,500.5", nft: async () => ({ owned: 0 }), staking: async () => { throw new Error("not live"); }, submit: async (name, row) => { posted.push([name, row]); } };
    const { createGame } = await import("/promis-game.js"), cfg = (await import("/demos/classic.js")).default;
    const g = (window.game = createGame({ ...cfg, mount: "#game", autostart: true, quality: "low", onchain: { leaderboard: "scores", score: "kills", perks: [{ hold: "token", min: 1000, title: "Holder", hp: 40, damage: 3 }, { hold: "token", min: 5000, hp: 500 }, { hold: "nft", min: 1, item: "amulet" }, { hold: "staked", min: 10, defense: 9 }, { hold: "banana", min: 1 }] } }));
    await new Promise((res) => setTimeout(res, 300)); const out = {}, P = g.player, hpMax = () => +document.querySelector(".pg-hp span").textContent.split("/")[1];
    for (let i = 0; i < 5; i++) g.step(0.05); await g.checkChain(); for (let i = 0; i < 5; i++) g.step(0.05); out.noWallet = g.perks.map((x) => x.on); out.hp0 = hpMax();
    acct = "0xabc0000000000000000000000000000000000001"; subs.forEach((f) => f()); await new Promise((res) => setTimeout(res, 2500));
    out.withWallet = g.perks.map((x) => x.on); out.hp1 = hpMax(); out.title = document.querySelector(".pg-bars b span").textContent; out.amulet = P.inv.amulet || 0;
    window.Promis.nft = async () => ({ owned: 2 }); await g.checkChain(); await g.checkChain(); out.afterNft = [g.perks[2].on, P.inv.amulet || 0];
    P.kills = 7; await g.postScore(); out.posted = posted; out.warn = g.warnings;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyI" })); out.bag = document.querySelector(".pg-panel").textContent.includes("Onchain perks");
    return out; });
  console.log("CHAIN " + JSON.stringify(r));
};

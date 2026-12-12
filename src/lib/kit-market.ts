/**
 * The part of the onchain kit for live market prices (tokenized stocks and ETFs, cbBTC, PONS, ETH), a wallet's portfolio and the trading league.
 * It is spliced into the kit's runtime (kit.ts) and uses its helpers. Prices and league accounts come from the published site's backend.
 */
export const KIT_MARKET_RUNTIME = `
  // ---- Market: live prices of the verified tokens on Robinhood Chain ----
  var marketCache = null, marketAt = 0;
  function usdT(n) { return n == null ? "–" : n >= 1000 ? "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : n >= 1 ? "$" + n.toFixed(2) : "$" + Number(n.toPrecision(4)); }
  function pctT(c) { return c == null ? "–" : (c > 0 ? "+" : "") + c.toFixed(2) + "%"; }
  function dirOf(c) { return c == null || c === 0 ? "flat" : c > 0 ? "up" : "down"; }
  function qtyT(n) { return n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : n >= 1 ? String(Number(n.toFixed(4))) : String(Number(n.toPrecision(4))); }
  function fillRows(list, items, each2) {
    var t = list.querySelector("template"); if (!t) return;
    Array.prototype.slice.call(list.children).forEach(function (c) { if (c.tagName !== "TEMPLATE") list.removeChild(c); });
    items.forEach(function (row) {
      var n = t.content.firstElementChild.cloneNode(true);
      n.querySelectorAll("[data-promis-field]").forEach(function (el) { var v = row[el.getAttribute("data-promis-field")]; el.textContent = v == null ? "" : String(v); });
      if (row.dir) n.setAttribute("data-dir", row.dir); if (row.kind) n.setAttribute("data-kind", row.kind); if (row.symbol) n.setAttribute("data-symbol", row.symbol);
      if (each2) each2(n, row);
      list.appendChild(n);
    });
    if (items.length) list.removeAttribute("data-empty"); else list.setAttribute("data-empty", "");
  }
  P.market = function () {
    if (marketCache && Date.now() - marketAt < 15000) return Promise.resolve(marketCache);
    return api("GET", "market").then(function (j) {
      marketCache = (j.tokens || []).map(function (t) { t.priceText = usdT(t.price); t.changeText = pctT(t.change); t.dir = dirOf(t.change); return t; }); marketAt = Date.now();
      return marketCache;
    });
  };
  /** What a wallet holds of the verified tokens, valued at the live prices. */
  P.portfolio = function (address) {
    var who = address || P.account; if (!who) return Promise.reject(new Error("Connect a wallet first"));
    return P.market().then(function (tokens) {
      var held = tokens.filter(function (t) { return t.symbol !== "ETH"; }), eth = tokens.filter(function (t) { return t.symbol === "ETH"; })[0];
      return Promise.all([rpc("eth_getBalance", [who, "latest"]), rpcBatch(held.map(function (t) { return { to: t.address, data: "0x70a08231" + pad(who) }; }))]).then(function (r) {
        var items = [];
        if (eth) items.push({ t: eth, amount: Number(BigInt(r[0])) / 1e18 });
        held.forEach(function (t, i) { items.push({ t: t, amount: r[1][i] ? Number(word(r[1][i], 0)) / Math.pow(10, t.decimals) : 0 }); });
        var total = 0;
        var out = items.map(function (x) { var value = x.amount * x.t.price; total += value; return { symbol: x.t.symbol, name: x.t.name, kind: x.t.kind, amount: qtyT(x.amount), value: value, valueText: usdT(value), price: x.t.priceText, change: x.t.changeText, dir: x.t.dir }; })
          .filter(function (x) { return x.value >= 0.01; }).sort(function (a, b) { return b.value - a.value; });
        out.forEach(function (x) { x.share = total > 0 ? Math.round((x.value / total) * 1000) / 10 + "%" : "0%"; });
        return { address: who, total: total, totalText: usdT(total), holdings: out };
      });
    });
  };
  function loadStocks() {
    var has = function (n) { return document.querySelectorAll('[data-promis="' + n + '"]').length > 0; };
    var wantList = has("stock-list") || has("stock-price") || has("stock-change"), wantFolio = has("portfolio") || has("portfolio-list") || has("portfolio-total");
    each("stock-chart", function (c) {
      var sym = c.getAttribute("data-symbol"); if (!sym) return;
      if (!LIVE) { c.setAttribute("data-empty", ""); return; }
      api("GET", "market/chart?symbol=" + encodeURIComponent(sym)).then(function (j) { var pts = j.points || []; drawChart(c, pts.length >= 6 ? pts : []); }) // a line through a couple of samples would show a trend that is not there.catch(function () { c.setAttribute("data-empty", ""); });
    });
    if (!wantList && !wantFolio) return;
    if (!LIVE) { each("stock-list", function (l) { l.setAttribute("data-empty", ""); }); each("portfolio", function (el) { el.setAttribute("data-state", "preview"); }); return; }
    P.market().then(function (tokens) {
      each("stock-list", function (list) {
        var kind = list.getAttribute("data-kind") || "all", sort = list.getAttribute("data-sort") || "liquidity", limit = Number(list.getAttribute("data-limit")) || 50;
        var items = tokens.filter(function (t) { return t.kind !== "stable" && (kind === "all" || kind.split(" ").indexOf(t.kind) >= 0); }).slice();
        items.sort(function (a, b) { return sort === "change" ? (b.change == null ? -1e9 : b.change) - (a.change == null ? -1e9 : a.change) : sort === "symbol" ? a.symbol.localeCompare(b.symbol) : b.liquidityUsd - a.liquidityUsd; });
        fillRows(list, items.slice(0, limit).map(function (t) { return { symbol: t.symbol, name: t.name, kind: t.kind, price: t.priceText, change: t.changeText, dir: t.dir }; }));
      });
      var find = function (el) { var s = String(el.getAttribute("data-symbol") || "").toLowerCase(); return tokens.filter(function (t) { return t.symbol.toLowerCase() === s; })[0]; };
      each("stock-price", function (el) { var t = find(el); el.textContent = t ? t.priceText : "–"; });
      each("stock-change", function (el) { var t = find(el); el.textContent = t ? t.changeText : "–"; el.setAttribute("data-dir", t ? t.dir : "flat"); });
      if (!wantFolio) return;
      if (!P.account) { each("portfolio", function (el) { el.setAttribute("data-state", "disconnected"); }); each("portfolio-total", function (el) { el.textContent = "–"; }); each("portfolio-list", function (l) { fillRows(l, []); }); return; }
      return P.portfolio().then(function (f) {
        each("portfolio", function (el) { el.setAttribute("data-state", f.holdings.length ? "ready" : "empty"); });
        each("portfolio-total", function (el) { el.textContent = f.totalText; });
        each("portfolio-list", function (l) { fillRows(l, f.holdings.map(function (h) { return { symbol: h.symbol, name: h.name, kind: h.kind, amount: h.amount, value: h.valueText, share: h.share, price: h.price, change: h.change, dir: h.dir }; })); });
      });
    }).catch(function () { each("stock-list", function (l) { l.setAttribute("data-empty", ""); }); });
  }

  // ---- Trading league: pretend dollars, real prices, kept on the site's backend ----
  var signedIn = function () { return P.user ? Promise.resolve(P.user) : P.signIn(); };
  P.league = function () { return api("GET", "league"); };
  P.leagueJoin = function () { return signedIn().then(function () { return api("POST", "league/join", {}); }); };
  P.leagueTrade = function (symbol, side, usd) { return signedIn().then(function () { return api("POST", "league/trade", { symbol: symbol, side: side === "sell" ? "sell" : "buy", usd: Number(usd) }); }); };
  function renderLeague(j) {
    var text = function (name, t) { each(name, function (el) { el.textContent = t; }); };
    var state = !j.live ? "not-live" : j.ended ? "ended" : j.me ? "playing" : P.user ? "signed-in" : "signed-out";
    each("league-box", function (el) { el.setAttribute("data-state", state); });
    text("league-players", j.live ? Number(j.players).toLocaleString() : "–");
    var me = j.me;
    text("league-cash", me ? usdT(me.cash) : "–"); text("league-equity", me ? usdT(me.equity) : "–"); text("league-rank", me && me.rank ? "#" + me.rank : "–");
    each("league-pnl", function (el) { el.textContent = me ? pctT(me.pnl) : "–"; el.setAttribute("data-dir", me ? dirOf(me.pnl) : "flat"); });
    each("league-positions", function (l) { fillRows(l, (me ? me.positions : []).map(function (p) { return { symbol: p.symbol, name: p.name, quantity: qtyT(p.quantity), price: usdT(p.price), value: usdT(p.value), pnl: pctT(p.pnl), dir: dirOf(p.pnl) }; })); });
    each("league-board", function (l) { var limit = Number(l.getAttribute("data-limit")) || 20; fillRows(l, (j.board || []).slice(0, limit).map(function (r) { return { rank: r.rank, wallet: P.short(r.wallet), equity: usdT(r.equity), pnl: pctT(r.pnl), trades: r.trades, dir: dirOf(r.pnl) }; }), function (n, row) { if (me && me.rank === row.rank) n.setAttribute("data-me", ""); }); });
    each("league-market", function (l) { fillRows(l, (j.market || []).map(function (t) { return { symbol: t.symbol, name: t.name, kind: t.kind, price: usdT(t.price), change: pctT(t.change), dir: dirOf(t.change) }; })); });
    each("league-trade", function (f) {
      var sel = f.querySelector('select[name="symbol"]');
      if (sel && !sel.options.length) (j.market || []).forEach(function (t) { var o = document.createElement("option"); o.value = t.symbol; o.textContent = t.symbol + "  " + t.name; sel.appendChild(o); });
    });
  }
  var leagueTimer = null;
  function bindLeague() {
    var lg = cloud && cloud.league, text = function (name, t) { each(name, function (el) { el.textContent = t; }); };
    var say = function (t) { text("league-status", t); };
    var oops = function (e) { say(e && e.code === 4001 ? "Cancelled in wallet" : (e && e.message) || "Failed"); };
    each("league-live", function (el) { el.hidden = !lg; }); each("league-not-live", function (el) { el.hidden = !!lg; });
    text("league-name", lg ? lg.name : ""); text("league-start", lg ? usdT(lg.startCash) : "–"); text("league-ends", lg ? (lg.endsAt ? new Date(lg.endsAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "No end date") : "–");
    var any = ["league-box", "league-board", "league-join", "league-trade", "league-market", "league-positions", "league-players"].some(function (n) { return document.querySelectorAll('[data-promis="' + n + '"]').length > 0; });
    if (!lg || !any) return;
    if (!LIVE) { each("league-box", function (el) { el.setAttribute("data-state", "preview"); }); say("The league runs on the published site"); return; }
    var refresh = function () { return P.league().then(renderLeague).catch(function () {}); };
    refresh();
    if (!leagueTimer) leagueTimer = setInterval(refresh, 30000);
    each("league-join", function (b) {
      if (b.__promis) return; b.__promis = 1;
      b.addEventListener("click", function (ev) { ev.preventDefault(); say("Sign in with your wallet to join. It is a free signature."); P.leagueJoin().then(function (j) { say("You are in. Good luck."); renderLeague(j); }).catch(oops); });
    });
    each("league-trade", function (f) {
      if (f.__promis) return; f.__promis = 1;
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var get = function (n) { var el = f.querySelector('[name="' + n + '"]:checked') || f.querySelector('[name="' + n + '"]'); return el ? el.value : ""; };
        var side = (ev.submitter && ev.submitter.value === "sell") || get("side") === "sell" ? "sell" : "buy", symbol = get("symbol"), amount = Number(get("amount"));
        if (!symbol) return say("Choose what to trade"); if (!(amount > 0)) return say("Enter an amount in dollars");
        say("Placing the trade");
        P.leagueTrade(symbol, side, amount).then(function (j) { var x = j.filled; say((x.side === "buy" ? "Bought " : "Sold ") + qtyT(x.quantity) + " " + x.symbol + " at " + usdT(x.price)); renderLeague(j); var a = f.querySelector('[name="amount"]'); if (a) a.value = ""; }).catch(oops);
      });
    });
  }
`;

export const KIT_MARKET_DOCS = `Tokenized stocks and live prices (real, on the published site): the verified tokens on Robinhood Chain are tokenized stocks (AAPL, AMD, AMZN, COIN, GME, GOOGL, META, MSFT, MSTR, NVDA, PLTR, TSLA), ETFs (GLD, QQQ, SPY) and crypto (ETH, cbBTC, PONS). Their prices are read from onchain Uniswap pools by the site's backend. They are onchain prices: say "onchain price" in the copy, never "stock price" or "real time quote", and never promise that a token tracks its stock.
- A live table: <tbody data-promis="stock-list" data-kind="stock" data-sort="liquidity" data-limit="12"><template><tr><td data-promis-field="symbol"></td><td data-promis-field="name"></td><td data-promis-field="price"></td><td data-promis-field="change"></td></tr></template></tbody>. data-kind is "stock", "etf", "crypto", several separated by spaces, or "all". data-sort is "liquidity", "change" or "symbol". Each row gets data-dir="up", "down" or "flat" (style them), data-kind and data-symbol. The list has data-empty until prices arrive and in the Lab preview: design that state.
- One token anywhere in the page: <span data-promis="stock-price" data-symbol="NVDA"></span> and <span data-promis="stock-change" data-symbol="NVDA"></span> (gets data-dir).
- A price chart of one token: <div data-promis="stock-chart" data-symbol="NVDA"></div> with a fixed height from CSS, drawn like the token chart. The history is what the platform has recorded, so a chart can be short, and it stays empty (data-empty) until about an hour and a half of samples exist: design that state.
- The change is against 24 hours ago, or shows a dash while less than an hour of history exists. Never write a percentage yourself.
- The connected wallet's portfolio: wrap it in data-promis="portfolio" (data-state="disconnected", "empty", "ready" or "preview"), with data-promis="portfolio-total" and <ul data-promis="portfolio-list"><template><li><span data-promis-field="symbol"></span> <span data-promis-field="amount"></span> <span data-promis-field="value"></span> <span data-promis-field="share"></span></li></template></ul>. Fields: symbol, name, amount, value, share, price, change.
- Buying a token for real uses the swap-form from "Real swapping". To let a row start a trade, put a button in the row that sets the swap form's token select from the row's data-symbol in script.js.
- API: Promis.market() resolves the tokens ({ symbol, name, kind, price, priceText, change, changeText, dir }), Promis.portfolio(optionalAddress).
- Never hard code a price, a change, a ticker tape with numbers or a chart shape. These bindings are the only source.

Trading league (only when PROMIS.cloud.league exists; a game where visitors trade the tokens above with pretend dollars at real onchain prices, and the standings are kept by the backend). Wrappers: data-promis="league-live" and "league-not-live".
- About the league: league-name, league-start (starting balance), league-ends, league-players.
- The player: wrap the play area in data-promis="league-box" (data-state="signed-out", "signed-in", "playing", "ended" or "preview": style each). <button data-promis="league-join">Join</button> signs the wallet in (a free signature) and opens an account. Then: league-cash, league-equity, league-pnl (gets data-dir), league-rank, and one data-promis="league-status" line.
- Holdings: <ul data-promis="league-positions"><template><li><span data-promis-field="symbol"></span> <span data-promis-field="quantity"></span> <span data-promis-field="value"></span> <span data-promis-field="pnl"></span></li></template></ul>. Fields: symbol, name, quantity, price, value, pnl. Rows get data-dir.
- Trading: <form data-promis="league-trade"><select name="symbol"></select><input name="amount" inputmode="decimal" placeholder="Amount in dollars"><button name="side" value="buy">Buy</button><button name="side" value="sell">Sell</button></form>. The kit fills the select. Amounts are pretend dollars; selling for more than a holding is worth sells all of it. Every trade pays a 0.3% fee.
- What can be traded: <tbody data-promis="league-market"><template><tr><td data-promis-field="symbol"></td><td data-promis-field="price"></td><td data-promis-field="change"></td></tr></template></tbody>.
- Standings: <ol data-promis="league-board" data-limit="20"><template><li><span data-promis-field="rank"></span> <span data-promis-field="wallet"></span> <span data-promis-field="equity"></span> <span data-promis-field="pnl"></span></li></template></ol>. Fields: rank, wallet, equity, pnl, trades. The player's own row gets data-me.
- Say clearly in the copy that it is a game with pretend money: no funds move, nothing is bought. Never show example players, balances or trades.
- API: Promis.league(), Promis.leagueJoin(), Promis.leagueTrade(symbol, "buy" or "sell", dollars).`;

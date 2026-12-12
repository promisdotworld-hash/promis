import { toFunctionSelector } from "viem";

/**
 * The part of the onchain kit that talks to the NFT, airdrop and vesting templates. It is spliced into the kit's runtime
 * (kit.ts) and uses its helpers. Selectors are computed from the function signatures, never typed by hand.
 */
const sel = (signature: string) => toFunctionSelector(signature);
export const SELECTORS = {
  totalSupply: sel("totalSupply()"), price: sel("price()"), saleOpen: sel("saleOpen()"), publicRemaining: sel("publicRemaining()"), mintedBy: sel("mintedBy(address)"), balanceOf: sel("balanceOf(address)"), mint: sel("mint(uint256)"),
  claimed: sel("claimed(address)"), totalClaimed: sel("totalClaimed()"), claimCount: sel("claimCount()"), claim: sel("claim(address,uint256,bytes32[])"),
  locked: sel("locked()"), released: sel("released()"), releasable: sel("releasable()"),
} as const;
const S = SELECTORS;

export const KIT_CONTRACTS_RUNTIME = `
  // ---- NFT collection (PromisNFT) ----
  function day(ts) { return new Date(ts * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); }
  function ethText(wei) { return wei === 0n ? "Free" : small(Number(wei) / 1e18) + " ETH"; }
  P.nft = function () {
    var n = cfg.nft; if (!n) return Promise.reject(new Error("The collection is not live yet"));
    var who = P.account || ZERO;
    return Promise.all([call(n.address, "${S.totalSupply}"), call(n.address, "${S.price}"), call(n.address, "${S.saleOpen}"), call(n.address, "${S.publicRemaining}"), call(n.address, "${S.mintedBy}" + pad(who)), call(n.address, "${S.balanceOf}" + pad(P.account || n.address))]).then(function (r) {
      var price = word(r[1], 0), left = Number(word(r[3], 0)), minted = Number(word(r[0], 0)), mine = Number(word(r[4], 0)), open = word(r[2], 0) === 1n;
      return { name: n.name, symbol: n.symbol, minted: minted, maxSupply: n.maxSupply, remaining: left, price: price, priceText: ethText(price), open: open, soldOut: left === 0,
        mintedByMe: P.account ? mine : 0, owned: P.account ? Number(word(r[5], 0)) : 0, canMint: Math.max(0, Math.min(left, n.maxPerWallet - (P.account ? mine : 0), 20)), state: left === 0 ? "Sold out" : open ? "Minting now" : "Not open yet" };
    });
  };
  P.mint = function (quantity) {
    var n = cfg.nft; if (!n) return Promise.reject(new Error("The collection is not live yet"));
    var q = Math.floor(Number(quantity == null || quantity === "" ? 1 : quantity)); if (!(q >= 1)) return Promise.reject(new Error("Enter how many to mint"));
    return P.nft().then(function (i) {
      if (i.soldOut) throw new Error("Sold out"); if (!i.open) throw new Error("The sale is not open yet");
      if (q > i.canMint) throw new Error(i.canMint > 0 ? "You can mint " + i.canMint + " more" : i.remaining === 0 ? "Sold out" : "This wallet has reached its limit");
      return tx(n.address, "${S.mint}" + enc(q), i.price * BigInt(q));
    });
  };

  // ---- Airdrop (PromisAirdrop): the list and the proofs come from the site's backend, the claim goes to the contract ----
  P.airdrop = function (address) {
    var a = cfg.airdrop; if (!a) return Promise.reject(new Error("The airdrop is not live yet"));
    var who = address || P.account, now = Math.floor(Date.now() / 1000);
    var base = Promise.all([call(a.address, "${S.totalClaimed}"), call(a.address, "${S.claimCount}")]).then(function (r) {
      return { token: a.token.symbol, deadline: a.deadline, deadlineText: day(a.deadline), ended: now > a.deadline, total: BigInt(a.total), totalText: format(a.total, a.token.decimals, 2), recipients: a.recipients, claimedTotal: word(r[0], 0), claimedTotalText: format(word(r[0], 0), a.token.decimals, 2), claims: Number(word(r[1], 0)) };
    });
    if (!who) return base.then(function (i) { i.state = "disconnected"; return i; });
    return Promise.all([base, api("GET", "airdrop?address=" + who), call(a.address, "${S.claimed}" + pad(who))]).then(function (r) {
      var i = r[0], e = r[1];
      i.address = who; i.eligible = !!e.eligible; i.amount = e.eligible ? BigInt(e.amount) : 0n; i.amountText = e.eligible ? format(e.amount, a.token.decimals, 4) : "0"; i.proof = e.proof || [];
      i.claimed = word(r[2], 0) === 1n; i.state = !i.eligible ? "not-listed" : i.claimed ? "claimed" : i.ended ? "ended" : "eligible";
      return i;
    });
  };
  P.claimAirdrop = function () {
    var a = cfg.airdrop; if (!a) return Promise.reject(new Error("The airdrop is not live yet"));
    if (!P.account) return Promise.reject(new Error("Connect a wallet first"));
    return P.airdrop().then(function (i) {
      if (!i.eligible) throw new Error("This wallet is not on the list"); if (i.claimed) throw new Error("Already claimed"); if (i.ended) throw new Error("The airdrop has ended");
      var data = "${S.claim}" + pad(P.account) + enc(i.amount) + enc(96) + enc(i.proof.length);
      i.proof.forEach(function (p) { data += String(p).slice(2); });
      return tx(a.address, data);
    });
  };

  // ---- Token locks (PromisVesting) ----
  P.vesting = function () {
    var list = cfg.vesting || [], now = Math.floor(Date.now() / 1000);
    return Promise.all(list.map(function (v) {
      return Promise.all([call(v.address, "${S.locked}"), call(v.address, "${S.released}"), call(v.address, "${S.releasable}")]).then(function (r) {
        var locked = word(r[0], 0), released = word(r[1], 0), total = locked + released, end = v.start + (v.duration || v.cliff), d = v.token.decimals;
        var pct = now >= end ? 100 : now < v.start + v.cliff ? 0 : Math.floor(((now - v.start) / v.duration) * 100);
        return { label: v.label, address: v.address, token: v.token.symbol, beneficiary: v.beneficiary, locked: format(locked, d, 2), released: format(released, d, 2), total: format(total, d, 2), claimable: format(word(r[2], 0), d, 2),
          starts: day(v.start), cliff: v.cliff ? day(v.start + v.cliff) : "None", unlocks: day(end), percent: pct + "%", kind: v.duration ? "Vesting" : "Lock", done: now >= end };
      });
    }));
  };

  // ---- Contracts written in the Studio: a small generic reader and caller, driven by what the config lists ----
  function customOf(name) { var l = cfg.custom || []; for (var i = 0; i < l.length; i++) if (l[i].name === name) return l[i]; return null; }
  function fnDef(c, name) { for (var i = 0; i < c.fns.length; i++) if (c.fns[i].name === name) return c.fns[i]; return null; }
  function hexOnly(v, len) { var h = String(v).toLowerCase(); if (h.slice(0, 2) === "0x") h = h.slice(2); if (h.length !== len) return null; for (var i = 0; i < h.length; i++) if ("0123456789abcdef".indexOf(h[i]) < 0) return null; return h; }
  function strHex(s) { var b = new TextEncoder().encode(String(s)), h = ""; for (var i = 0; i < b.length; i++) h += b[i].toString(16).padStart(2, "0"); return enc(b.length) + h.padEnd(Math.ceil(h.length / 64) * 64, "0"); }
  function encOne(type, v) {
    if (type === "address") { var a = hexOnly(v, 40); if (!a) throw new Error("Enter a wallet address"); return a.padStart(64, "0"); }
    if (type === "bool") return enc(v === true || v === "true" || v === "on" || v === "1" ? 1 : 0);
    if (type === "bytes32") { var b = hexOnly(v, 64); if (!b) throw new Error("Enter a 32 byte value"); return b; }
    var n; try { n = BigInt(v); } catch (_) { throw new Error("Enter a whole number"); }
    if (type.indexOf("uint") === 0) { if (n < 0n) throw new Error("Enter a positive number"); return enc(n); }
    return (n < 0n ? (1n << 256n) + n : n).toString(16).padStart(64, "0");
  }
  function encCall(f, values) {
    if (values.length !== f.inputs.length) throw new Error(f.name + " takes " + f.inputs.length + " value(s)");
    var head = "", tail = "", base = 32 * f.inputs.length;
    f.inputs.forEach(function (inp, i) { if (inp.type === "string") { head += enc(base + tail.length / 2); tail += strHex(values[i]); } else head += encOne(inp.type, values[i]); });
    return f.sel + head + tail;
  }
  function decOut(f, hex) {
    var h = String(hex || "0x"); if (h.slice(0, 2) === "0x") h = h.slice(2);
    var out = f.outputs.map(function (t, i) {
      var w = h.substr(i * 64, 64) || "0";
      if (t === "string") { var off = parseInt(w, 16) * 2, len = parseInt(h.substr(off, 64), 16) || 0, s = ""; for (var k = 0; k < len; k++) s += "%" + h.substr(off + 64 + k * 2, 2); try { return decodeURIComponent(s); } catch (_) { return ""; } }
      if (t === "address") return "0x" + w.slice(24);
      if (t === "bool") return BigInt("0x" + w) === 1n;
      if (t === "bytes32") return "0x" + w;
      var n = BigInt("0x" + w); if (t.indexOf("int") === 0 && n >= (1n << 255n)) n -= (1n << 256n); return n;
    });
    return out.length === 1 ? out[0] : out;
  }
  function span(sec) { var s = Number(sec); return s >= 172800 ? Math.round(s / 86400) + " days" : s >= 7200 ? Math.round(s / 3600) + " hours" : s >= 120 ? Math.round(s / 60) + " minutes" : s + " seconds"; }
  function fmtVal(v, how) {
    var f = String(how || "number");
    if (v == null) return "–";
    if (Array.isArray(v)) return v.map(function (x) { return fmtVal(x, "number"); }).join(", ");
    if (f.indexOf("units:") === 0) return format(v, Number(f.slice(6)) || 0, 4);
    if (f === "eth") return format(v, 18, 5) + " ETH";
    if (f === "date") return Number(v) > 0 ? day(Number(v)) : "–";
    if (f === "duration") return span(v);
    if (f === "address") return P.short(String(v));
    if (f === "bool") return v === true || v === 1n ? "Yes" : "No";
    return typeof v === "bigint" ? v.toLocaleString("en-US") : String(v);
  }
  /** One Studio contract: read any listed view function, send any listed action. */
  P.contract = function (name) {
    var c = customOf(name);
    if (!c) return { live: false, address: null, read: function () { return Promise.reject(new Error("This contract is not live yet")); }, write: function () { return Promise.reject(new Error("This contract is not live yet")); } };
    var fill = function (list) { return (list || []).map(function (a) { if (a === "$account") { if (!P.account) throw new Error("Connect a wallet first"); return P.account; } return a; }); };
    var read = function (fn, list) { var f = fnDef(c, fn); if (!f) return Promise.reject(new Error("Unknown function " + fn)); try { return call(c.address, encCall(f, fill(list))).then(function (r) { return decOut(f, r); }); } catch (e) { return Promise.reject(e); } };
    var write = function (fn, list, valueEth, onStep) {
      var f = fnDef(c, fn); if (!f || f.mutability === "view" || f.mutability === "pure") return Promise.reject(new Error("Unknown action " + fn));
      if (!P.account) return Promise.reject(new Error("Connect a wallet first"));
      var data, value = 0n; try { data = encCall(f, fill(list)); if (valueEth != null && valueEth !== "") value = toWei(valueEth); } catch (e) { return Promise.reject(e); }
      if (value > 0n && f.mutability !== "payable") return Promise.reject(new Error("This action does not take ETH"));
      var act = (c.actions || []).filter(function (x) { return x.fn === fn; })[0], ap = act && act.approve, idx = ap ? f.inputs.map(function (i) { return i.name; }).indexOf(ap.amountArg) : -1;
      if (!ap || idx < 0) return tx(c.address, data, value);
      var amount = BigInt(list[idx]);
      return read(ap.tokenFn, []).then(function (token) {
        return call(token, "0xdd62ed3e" + pad(P.account) + pad(c.address)).then(function (al) {
          if (word(al, 0) >= amount) return;
          if (onStep) onStep("Step 1 of 2: approve the token in your wallet");
          return tx(token, "0x095ea7b3" + pad(c.address) + enc(amount)).then(P.waitFor); // exact amount, never unlimited
        });
      }).then(function () { if (onStep) onStep("Confirm in your wallet"); return tx(c.address, data, value); });
    };
    return { live: true, address: c.address, read: read, write: write };
  };
  function bindCustom() {
    var named = function (el) { return el.getAttribute("data-contract") || ""; };
    each("contract-live", function (el) { el.hidden = !customOf(named(el)); }); each("contract-not-live", function (el) { el.hidden = !!customOf(named(el)); });
    each("contract-address", function (el) { var c = customOf(named(el)); el.textContent = c ? c.address : "Not deployed yet"; });
    each("contract-link", function (el) { var c = customOf(named(el)); if (c) { el.href = P.explorer(c.address); el.removeAttribute("aria-disabled"); } else el.setAttribute("aria-disabled", "true"); });
    each("contract-read", function (el) {
      var c = customOf(named(el)), fn = el.getAttribute("data-fn") || "";
      if (!c) { el.textContent = "–"; return; }
      var list = []; try { list = JSON.parse(el.getAttribute("data-args") || "[]"); } catch (_) {}
      var spec = (c.reads || []).filter(function (r) { return r.fn === fn; })[0], how = el.getAttribute("data-format") || (spec && spec.format) || "number";
      if (!el.hasAttribute("data-args") && spec && spec.args) list = spec.args;
      if (list.indexOf("$account") >= 0 && !P.account) { el.textContent = "–"; return; }
      P.contract(c.name).read(fn, list).then(function (v) { el.textContent = fmtVal(v, how); }).catch(function () { el.textContent = "–"; });
    });
    each("contract-call", function (f) {
      if (f.__promis) return; f.__promis = 1;
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var name = named(f), fn = f.getAttribute("data-fn") || "", c = customOf(name);
        var say = function (t) { var inside = f.querySelector('[data-promis="contract-status"]'); if (inside) inside.textContent = t; else each("contract-status", function (el) { if (named(el) === name) el.textContent = t; }); };
        var oops = function (e) { say(e && e.code === 4001 ? "Cancelled in wallet" : (e && e.message) || "Failed"); };
        if (!c) return say("This contract is not live yet");
        var def = fnDef(c, fn); if (!def) return say("Unknown action");
        if (!P.account) return P.connect().then(function () { say("Wallet connected. Press again."); }).catch(oops);
        var list;
        try {
          list = def.inputs.map(function (inp) {
            var el = f.querySelector('[name="' + inp.name + '"]'); if (!el) throw new Error("Missing field " + inp.name);
            if (inp.type === "bool") return el.type === "checkbox" ? el.checked : el.value;
            if (inp.type === "address" && el.value === "$account") return P.account;
            var u = el.getAttribute("data-units");
            return u != null && inp.type.indexOf("int") >= 0 ? units(el.value, Number(u)).toString() : String(el.value).trim();
          });
        } catch (e) { return oops(e); }
        var pay = f.querySelector('[name="value"]');
        say("Confirm in your wallet");
        P.contract(name).write(fn, list, pay ? pay.value : null, say).then(function (hash) { say("Sent " + P.short(hash) + ". Waiting for confirmation"); return P.waitFor(hash).then(function () { say(f.getAttribute("data-done") || "Done"); f.reset(); emit(); }); }).catch(oops);
      });
    });
  }

  function bindContracts() {
    var text = function (name, t) { each(name, function (el) { el.textContent = t; }); };
    var fail = function (say) { return function (e) { say(e && e.code === 4001 ? "Cancelled in wallet" : (e && e.message) || "Failed"); }; };
    var sent = function (say, label) { return function (hash) { say("Sent " + P.short(hash) + ". Waiting for confirmation"); return P.waitFor(hash).then(function () { say(label); emit(); }); }; };

    var n = cfg.nft;
    each("nft-live", function (el) { el.hidden = !n; }); each("nft-not-live", function (el) { el.hidden = !!n; });
    text("nft-name", n ? n.name : ""); text("nft-supply", n ? Number(n.maxSupply).toLocaleString() : "–"); text("nft-address", n ? n.address : "Not deployed yet");
    each("nft-link", function (el) { if (n) { el.href = P.explorer(n.address); el.removeAttribute("aria-disabled"); } else el.setAttribute("aria-disabled", "true"); });
    var sayMint = function (t) { text("mint-status", t); };
    if (!n) ["nft-minted", "nft-remaining", "nft-price", "nft-state", "nft-owned"].forEach(function (k) { text(k, "–"); });
    else P.nft().then(function (i) {
      text("nft-minted", i.minted.toLocaleString()); text("nft-remaining", i.remaining.toLocaleString()); text("nft-price", i.priceText); text("nft-state", i.state); text("nft-owned", P.account ? String(i.owned) : "–");
      each("nft-progress", function (el) { var p = n.maxSupply ? Math.round((i.minted / n.maxSupply) * 1000) / 10 : 0; el.style.setProperty("--progress", p + "%"); el.setAttribute("role", "progressbar"); el.setAttribute("aria-valuenow", String(p)); el.setAttribute("aria-valuemin", "0"); el.setAttribute("aria-valuemax", "100"); });
      each("mint-form", function (f) {
        f.setAttribute("data-state", i.soldOut ? "sold-out" : i.open ? "open" : "closed");
        var input = f.querySelector('[name="quantity"]');
        var cost = function () { var q = Math.max(1, Math.floor(Number(input ? input.value : 1) || 1)); text("nft-total", ethText(i.price * BigInt(q))); };
        if (input) { input.setAttribute("min", "1"); input.setAttribute("max", String(Math.max(1, i.canMint))); if (!input.value) input.value = "1"; if (!input.__promisCost) { input.__promisCost = 1; input.addEventListener("input", function () { bindContracts(); }); } }
        cost();
      });
      each("nft-gallery", function (box) {
        var t = box.querySelector("template"); if (!t || box.getAttribute("data-count") === String(i.minted)) return;
        Array.prototype.slice.call(box.children).forEach(function (c) { if (c.tagName !== "TEMPLATE") box.removeChild(c); });
        var limit = Number(box.getAttribute("data-limit")) || 12;
        for (var id = i.minted; id >= 1 && id > i.minted - limit; id--) {
          var node = t.content.firstElementChild.cloneNode(true);
          node.querySelectorAll("[data-promis-field]").forEach(function (el) { var k = el.getAttribute("data-promis-field"); if (k === "image") { el.setAttribute("src", "/api/nft/" + id + "/image"); el.setAttribute("alt", n.name + " #" + id); el.setAttribute("loading", "lazy"); } else if (k === "id") el.textContent = "#" + id; else if (k === "name") el.textContent = n.name + " #" + id; });
          box.appendChild(node);
        }
        box.setAttribute("data-count", String(i.minted));
      });
    }).catch(function () { ["nft-minted", "nft-remaining", "nft-price", "nft-state"].forEach(function (k) { text(k, "–"); }); });
    each("mint-form", function (f) {
      if (f.__promis) return; f.__promis = 1;
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); var input = f.querySelector('[name="quantity"]');
        if (!n) return sayMint("The collection is not live yet");
        if (!P.account) return P.connect().then(function () { sayMint("Wallet connected. Press again."); }).catch(fail(sayMint));
        sayMint("Confirm in your wallet");
        P.mint(input ? input.value : 1).then(sent(sayMint, "Minted")).catch(fail(sayMint));
      });
    });

    var a = cfg.airdrop, sayDrop = function (t) { text("airdrop-status", t); };
    each("airdrop-live", function (el) { el.hidden = !a; }); each("airdrop-not-live", function (el) { el.hidden = !!a; });
    text("airdrop-token", a ? a.token.symbol : ""); text("airdrop-deadline", a ? day(a.deadline) : "–"); text("airdrop-recipients", a ? Number(a.recipients).toLocaleString() : "–"); text("airdrop-total", a ? format(a.total, a.token.decimals, 2) : "–");
    var WORDS = { disconnected: "Connect your wallet to check", "not-listed": "This wallet is not on the list", claimed: "Already claimed", ended: "The airdrop has ended", eligible: "You can claim" };
    var show = function (state, amount) { each("airdrop-box", function (el) { el.setAttribute("data-state", state); }); text("airdrop-state", WORDS[state] || state); text("airdrop-amount", amount == null ? "–" : amount); each("claim-airdrop", function (b) { b.disabled = state !== "eligible" && state !== "disconnected"; }); };
    if (!a) { show("not-live", null); text("airdrop-claimed", "–"); text("airdrop-claims", "–"); }
    else P.airdrop().then(function (i) { text("airdrop-claimed", i.claimedTotalText); text("airdrop-claims", i.claims.toLocaleString()); show(i.state, i.state === "disconnected" || !i.eligible ? null : i.amountText + " " + i.token); })
      .catch(function (e) { show(P.account ? "unavailable" : "disconnected", null); if (P.account) text("airdrop-state", (e && e.message) || "Not available right now"); });
    each("claim-airdrop", function (b) {
      if (b.__promis) return; b.__promis = 1;
      b.addEventListener("click", function (ev) {
        ev.preventDefault();
        if (!a) return sayDrop("The airdrop is not live yet");
        if (!P.account) return P.connect().then(function () { sayDrop("Wallet connected."); }).catch(fail(sayDrop));
        sayDrop("Confirm in your wallet"); P.claimAirdrop().then(sent(sayDrop, "Claimed")).catch(fail(sayDrop));
      });
    });
    each("airdrop-check", function (f) {
      if (f.__promis) return; f.__promis = 1;
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); var input = f.querySelector('[name="address"]'), v = String(input ? input.value : "").trim();
        var out = function (t) { text("airdrop-check-result", t); };
        if (!a) return out("The airdrop is not live yet");
        if (v.length !== 42 || v.slice(0, 2) !== "0x") return out("Enter a wallet address");
        out("Checking"); P.airdrop(v).then(function (i) { out(!i.eligible ? "Not on the list" : i.claimed ? i.amountText + " " + i.token + ", already claimed" : i.amountText + " " + i.token + (i.ended ? ", but the airdrop has ended" : " to claim")); }).catch(function (e) { out((e && e.message) || "Not available right now"); });
      });
    });

    bindCustom();
    var locks = cfg.vesting || [];
    each("vesting-live", function (el) { el.hidden = !locks.length; }); each("vesting-not-live", function (el) { el.hidden = !!locks.length; });
    if (locks.length && document.querySelectorAll('[data-promis="vesting-list"]').length) P.vesting().then(function (rows) {
      each("vesting-list", function (box) {
        var t = box.querySelector("template"); if (!t) return;
        Array.prototype.slice.call(box.children).forEach(function (c) { if (c.tagName !== "TEMPLATE") box.removeChild(c); });
        rows.forEach(function (row) {
          var node = t.content.firstElementChild.cloneNode(true);
          node.querySelectorAll("[data-promis-field]").forEach(function (el) { var k = el.getAttribute("data-promis-field"), v = row[k]; if (k === "link") { el.setAttribute("href", P.explorer(row.address)); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); } else if (k === "bar") el.style.setProperty("--progress", row.percent); else el.textContent = v == null ? "" : k === "beneficiary" || k === "address" ? P.short(String(v)) : String(v); });
          box.appendChild(node);
        });
      });
    }).catch(function () {});
  }
`;

export const KIT_CONTRACTS_DOCS = `NFT collection (a tested PromisNFT contract the creator deploys from the Contracts tab in Promis; it does not exist until then, so wrap the live interface in data-promis="nft-live" and a designed "minting soon" state in data-promis="nft-not-live"; the kit toggles them):
- Text bindings: nft-name, nft-minted, nft-supply, nft-remaining, nft-price (for example "0.01 ETH" or "Free"), nft-state ("Not open yet", "Minting now" or "Sold out"), nft-owned (how many the connected wallet holds), nft-address, <a data-promis="nft-link"> (explorer).
- Progress: an element with data-promis="nft-progress" gets the CSS variable --progress (for example 42.5%) and progressbar ARIA. Style its fill with width: var(--progress).
- Mint: <form data-promis="mint-form"><input name="quantity" type="number" value="1"><button>Mint</button></form> with data-promis="nft-total" (cost of the typed quantity) and one data-promis="mint-status" line. The form gets data-state="open", "closed" or "sold-out": style all three. The kit connects the wallet, checks the limit per wallet, and sends the real mint transaction.
- Gallery of the latest mints: <div data-promis="nft-gallery" data-limit="8"><template><figure><img data-promis-field="image"><figcaption data-promis-field="name"></figcaption></figure></template></div>. Fields: image (an img), name, id. Never draw fake NFTs or placeholder art in the page: the gallery fills itself from real mints and is empty before the first one, so design the empty state.
- API: Promis.nft() resolves { minted, maxSupply, remaining, priceText, open, soldOut, owned, canMint, state }, Promis.mint(quantity).

Airdrop (a tested PromisAirdrop contract with a fixed list of wallets; it does not exist until the creator deploys it, so use data-promis="airdrop-live" and "airdrop-not-live" wrappers):
- Text bindings: airdrop-token, airdrop-total, airdrop-recipients, airdrop-claimed (tokens claimed so far), airdrop-claims (wallets that claimed), airdrop-deadline.
- The connected wallet: wrap the claim area in data-promis="airdrop-box"; it gets data-state="disconnected", "eligible", "claimed", "not-listed", "ended" or "unavailable" (style each). data-promis="airdrop-state" is the sentence for that state, data-promis="airdrop-amount" the wallet's amount, <button data-promis="claim-airdrop">Claim</button> sends the real claim, data-promis="airdrop-status" shows progress.
- Check any wallet without connecting: <form data-promis="airdrop-check"><input name="address" placeholder="0x..."><button>Check</button></form> and data-promis="airdrop-check-result".
- Eligibility comes from the published site's backend, so in the Lab preview it reads "This works on the published site". Never list example wallets or amounts.
- API: Promis.airdrop(optionalAddress), Promis.claimAirdrop().

Token locks and vesting (tested PromisVesting contracts: tokens locked for a wallet and released on a schedule nobody can cancel; a strong trust signal for team or treasury tokens). Wrappers: data-promis="vesting-live" and "vesting-not-live".
- <ul data-promis="vesting-list"><template><li><span data-promis-field="label"></span> <span data-promis-field="locked"></span> <span data-promis-field="token"></span> until <span data-promis-field="unlocks"></span> <a data-promis-field="link">Contract</a></li></template></ul>. Fields: label, kind ("Lock" or "Vesting"), token, locked, released, total, claimable, starts, cliff, unlocks, percent (share of time passed), beneficiary, address, link (an a element), bar (an element that gets --progress). Never hard code lock amounts or dates: they are read from chain.
- API: Promis.vesting() resolves the rows.`;

/** What the page writer is told about this project's Studio contracts. Built per project: the functions differ every time. */
export function customDocs(list: { name: string; summary: string; ai?: boolean; address?: string | null; fns: { name: string; inputs: { name: string; type: string }[]; outputs: string[]; mutability: string }[]; reads: { fn: string; label: string; format: string; args?: string[] }[]; actions: { fn: string; label: string; help: string; approve?: { tokenFn: string; amountArg: string } }[] }[]): string {
  if (!list.length) return "";
  const sig = (c: (typeof list)[number], fn: string) => { const f = c.fns.find((x) => x.name === fn); return f ? `${fn}(${f.inputs.map((i) => `${i.name}: ${i.type}`).join(", ")})${f.mutability === "payable" ? " payable" : ""}` : fn; };
  return `Custom contracts of this project (from the Promis Contract Studio; NOT audited, and the page must say so in plain words next to every action that moves funds, adding "written by AI" where marked):
${list.map((c) => `Contract "${c.name}" (${c.ai === false ? "a Promis blueprint, tested, not audited" : "written by AI, not audited"}; ${c.address ? `live at ${c.address}` : "not deployed yet: design the not live state"}). ${c.summary}
  Values to show: ${c.reads.map((r) => `${sig(c, r.fn)} is "${r.label}", format ${r.format}${r.args?.length ? `, args ${JSON.stringify(r.args)}` : ""}`).join("; ") || "none"}.
  Actions for visitors: ${c.actions.map((a) => `${sig(c, a.fn)} is "${a.label}": ${a.help}${a.approve ? " (the kit asks for the token approval by itself)" : ""}`).join("; ") || "none"}.`).join("\n")}
How to use them (the only way: never write your own contract calls, never invent a function or a value):
- Wrap the live interface in <div data-promis="contract-live" data-contract="NAME"> and a designed "not live yet" state in <div data-promis="contract-not-live" data-contract="NAME">. data-promis="contract-address" and <a data-promis="contract-link"> take the same data-contract.
- A value: <span data-promis="contract-read" data-contract="NAME" data-fn="FUNCTION"></span>. It uses the format and args listed above; "$account" in args means the connected wallet, and the value shows a dash until a wallet is connected. Override with data-args='["$account"]' or data-format="units:18" only when needed.
- An action: <form data-promis="contract-call" data-contract="NAME" data-fn="FUNCTION" data-done="Done"> with one input per argument, named exactly like the argument, a submit button and <p data-promis="contract-status"></p> inside the form. For a token amount typed by a person put data-units="18" (the token's decimals) on that input so the kit converts it. For a payable action add <input name="value"> for the ETH amount. A bool is a checkbox. The kit connects the wallet, does a dry run first, and sends the real transaction.
- API for script.js: Promis.contract("NAME").read("FUNCTION", [args]) and .write("FUNCTION", [args], optionalEth).`;
}

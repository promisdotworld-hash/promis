import { EXPLORER, PONS } from "./chain";
import type { ProjectToken } from "./chain";
import type { ProjectStaking, ProjectContracts } from "./contracts";
import { cloudActive, publicCloud, type CloudConfig } from "./cloud-public";
import { KIT_CONTRACTS_RUNTIME, KIT_CONTRACTS_DOCS } from "./kit-contracts";
import { KIT_MARKET_RUNTIME, KIT_MARKET_DOCS } from "./kit-market";

/**
 * Onchain kit. Two fixed, tested files that Promis adds to every onchain project so generated sites get real
 * wallet connection and real chain reads without the model writing any web3 plumbing.
 * No dependencies, no build step. The model only uses the documented surface (KIT_DOCS).
 */
export const KIT_CONFIG = "assets/js/promis.config.js", KIT_CHAIN = "assets/js/promis-chain.js";
export const KIT_FILES = [KIT_CONFIG, KIT_CHAIN] as const;

/** Uniswap v3 on Robinhood Chain. Router and factory read from chain; token symbols and decimals verified onchain. */
export const UNISWAP = { factory: "0x1f7d7550B1b028f7571E69A784071F0205FD2EfA", router: "0xcaf681a66d020601342297493863e78c959e5cb2", weth: "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73" };
export const MARKET_TOKENS = [
  ["USDG", "0x5fc5360d0400a0fd4f2af552add042d716f1d168", 6], ["cbBTC", "0xcec185eb182c47d1ba1efc84e6959e18cd620be4", 8], ["PONS", "0x39dBED3a2bd333467115dE45665cC57F813C4571", 18],
  ["AAPL", "0xaf3d76f1834a1d425780943c99ea8a608f8a93f9", 18], ["AMD", "0x86923f96303d656e4aa86d9d42d1e57ad2023fdc", 18], ["AMZN", "0x12f190a9f9d7d37a250758b26824b97ce941bf54", 18],
  ["COIN", "0x6330d8c3178a418788df01a47479c0ce7ccf450b", 18], ["GLD", "0xc9a981fee1f9dec688bb123ccdecc63d0debfc4e", 18], ["GME", "0x1b0e319c6a659f002271b69db8a7df2f911c153e", 18],
  ["GOOGL", "0x2e0847e8910a9732eb3fb1bb4b70a580adad4fe3", 18], ["META", "0xc0d6457c16cc70d6790dd43521c899c87ce02f35", 18], ["MSFT", "0xe93237c50d904957cf27e7b1133b510c669c2e74", 18],
  ["MSTR", "0xec262a75e413fafd0df80480274532c79d42da09", 18], ["NVDA", "0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec", 18], ["PLTR", "0x894e1ec2d74ffe5aef8dc8a9e84686accb964f2a", 18],
  ["QQQ", "0xd5f3879160bc7c32ebb4dc785f8a4f505888de68", 18], ["SPY", "0x117cc2133c37b721f49de2a7a74833232b3b4c0c", 18], ["TSLA", "0x322f0929c4625ed5bad873c95208d54e1c003b2d", 18],
].map(([symbol, address, decimals]) => ({ symbol: symbol as string, address: address as string, decimals: decimals as number }));

export function kitConfig(token: ProjectToken | null, linked?: ProjectContracts | ProjectStaking | null, cloud?: CloudConfig | null): string {
  const c: ProjectContracts = linked ? ("address" in linked ? { staking: linked } : linked) : {};
  const staking = c.staking ?? null;
  return `// Written by Promis. Updated automatically when the project's token launches.
window.PROMIS = ${JSON.stringify({
    chainId: 4663, chainName: "Robinhood Chain", rpc: "https://rpc.mainnet.chain.robinhood.com", explorer: EXPLORER, launchpad: PONS.site,
    token: token ? { address: token.address, curve: token.curve, name: token.name, symbol: token.symbol } : null,
    staking: staking ? { address: staking.address, stakingToken: staking.stakingToken, rewardsToken: staking.rewardsToken } : null,
    nft: c.nft ? { address: c.nft.address, name: c.nft.name, symbol: c.nft.symbol, maxSupply: c.nft.maxSupply, maxPerWallet: c.nft.maxPerWallet } : null,
    airdrop: c.airdrop ? { address: c.airdrop.address, root: c.airdrop.root, token: c.airdrop.token, deadline: c.airdrop.deadline, total: c.airdrop.total, recipients: c.airdrop.recipients } : null,
    vesting: (c.vesting ?? []).map((v) => ({ address: v.address, label: v.label, token: v.token, beneficiary: v.beneficiary, start: v.start, cliff: v.cliff, duration: v.duration })),
    custom: (c.custom ?? []).map((x) => ({ name: x.name, address: x.address, fns: x.fns, reads: x.reads, actions: x.actions })),
    cloud: cloud && cloudActive(cloud) ? publicCloud(cloud) : null,
    uniswap: UNISWAP, tokens: MARKET_TOKENS,
  }, null, 2)};
`;
}

export const KIT_RUNTIME = `/* Promis onchain kit. Wallet connection and chain reads for Robinhood Chain (4663). */
(function () {
  var cfg = window.PROMIS || {};
  var HEX_CHAIN = "0x" + Number(cfg.chainId || 4663).toString(16);
  var listeners = [], providers = [], provider = null;
  var P = { account: null, config: cfg, token: cfg.token || null };

  window.addEventListener("eip6963:announceProvider", function (e) { if (e.detail && e.detail.provider) providers.push(e.detail.provider); });
  try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch (_) {}
  function getProvider() { return provider || providers[0] || window.ethereum || null; }
  function emit() { listeners.forEach(function (f) { try { f(P); } catch (_) {} }); bind(); }

  function rpc(method, params) {
    return fetch(cfg.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params || [] }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (j.error) throw new Error(j.error.message); return j.result; });
  }
  function pad(addr) { return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0"); }
  function call(to, data) { return rpc("eth_call", [{ to: to, data: data }, "latest"]); }
  function toStr(hex) { // ABI encoded string
    var h = hex.replace(/^0x/, ""); if (h.length < 128) return "";
    var len = parseInt(h.slice(64, 128), 16), out = "";
    for (var i = 0; i < len; i++) out += "%" + h.substr(128 + i * 2, 2);
    try { return decodeURIComponent(out); } catch (_) { return ""; }
  }
  function format(wei, decimals, digits) {
    var s = BigInt(wei).toString().padStart(decimals + 1, "0");
    var whole = s.slice(0, s.length - decimals), frac = s.slice(s.length - decimals).slice(0, digits == null ? 4 : digits).replace(/0+$/, "");
    return whole.replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",") + (frac ? "." + frac : "");
  }

  P.format = format;
  P.short = function (a) { return a ? a.slice(0, 6) + "…" + a.slice(-4) : ""; };
  P.explorer = function (a) { return cfg.explorer + "/address/" + a; };
  P.on = function (f) { listeners.push(f); };
  P.hasWallet = function () { return !!getProvider(); };
  P.ethBalance = function (addr) { return rpc("eth_getBalance", [addr, "latest"]).then(function (v) { return format(v, 18); }); };
  P.tokenInfo = function (token) {
    return Promise.all([call(token, "0x06fdde03"), call(token, "0x95d89b41"), call(token, "0x313ce567"), call(token, "0x18160ddd")]).then(function (r) {
      var decimals = parseInt(r[2], 16);
      return { name: toStr(r[0]), symbol: toStr(r[1]), decimals: decimals, totalSupply: format(r[3], decimals, 0) };
    });
  };
  P.tokenBalance = function (token, addr) {
    return Promise.all([call(token, "0x70a08231" + pad(addr)), call(token, "0x313ce567")]).then(function (r) { return format(r[0], parseInt(r[1], 16)); });
  };
  P.connect = function () {
    var p = getProvider();
    if (!p) return Promise.reject(new Error("No wallet found. Open this site in a browser with a wallet extension."));
    provider = p;
    return p.request({ method: "eth_requestAccounts" }).then(function (accts) {
      P.account = accts[0] || null;
      return p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEX_CHAIN }] }).catch(function (e) {
        if (e && e.code === 4902) return p.request({ method: "wallet_addEthereumChain", params: [{ chainId: HEX_CHAIN, chainName: cfg.chainName, rpcUrls: [cfg.rpc], blockExplorerUrls: [cfg.explorer], nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 } }] });
        throw e;
      });
    }).then(function () {
      if (p.on) p.on("accountsChanged", function (a) { P.account = a[0] || null; emit(); });
      emit(); return P.account;
    });
  };
  P.disconnect = function () { P.account = null; emit(); };

  // ---- The project's own token on its Pons bonding curve (until graduation) ----
  function word(hex, i) { return BigInt("0x" + (hex.replace(/^0x/, "").substr(i * 64, 64) || "0")); }
  function enc(n) { return BigInt(n).toString(16).padStart(64, "0"); }
  function toWei(eth) { var p = String(eth).trim().split("."); if (!/^\\d*$/.test(p[0]) || !/^\\d*$/.test(p[1] || "")) throw new Error("Enter a number"); return BigInt(p[0] || "0") * 1000000000000000000n + BigInt(((p[1] || "").slice(0, 18)).padEnd(18, "0")); }
  function small(n) { return n >= 1 ? n.toFixed(4) : n.toFixed(14).replace(/0+$/, "").replace(/\\.$/, ""); }
  P.toWei = toWei;
  P.curve = function () {
    if (!P.token) return Promise.reject(new Error("The token is not launched yet"));
    var c = P.token.curve, who = pad(P.account || "0x0000000000000000000000000000000000000000");
    return Promise.all([call(c, "0x0902f1ac"), call(c, "0x4f1f58fd"), call(c, "0x8b0bc501"), call(c, "0xe7c2b772"), call(c, "0xc68360a5"), call(c, "0x24a9d853"), call(c, "0xc1bb8901"), call(c, "0x808bcddc"), call(c, "0xdc08e094"), call(c, "0xd7e1ef39" + who)]).then(function (r) {
      var q = word(r[0], 0), t = word(r[0], 1), real = word(r[1], 0), thr = word(r[2], 0);
      return { quoteReserve: q, tokenReserve: t, sellable: word(r[7], 0), graduated: word(r[3], 0) === 1n || word(r[4], 0) === 1n, native: word(r[8], 0) === 1n,
        feeBps: Number(word(r[5], 0)), taxBps: Number(word(r[6], 0)), snipeBps: Number(word(r[9], 0)),
        progress: thr > 0n ? Math.min(100, Number(real * 10000n / thr) / 100) : 0,
        price: t > 0n ? Number(q * 1000000000000000000n / t) / 1e18 : 0 };
    });
  };
  // Estimate only: fees, creator tax and any opening snipe tax come off the input, then constant product pricing.
  P.quoteBuy = function (eth) {
    var inWei = toWei(eth);
    return P.curve().then(function (s) {
      var cut = BigInt(Math.min(10000, s.feeBps + s.taxBps + s.snipeBps)), net = inWei * (10000n - cut) / 10000n;
      var out = s.quoteReserve + net > 0n ? s.tokenReserve * net / (s.quoteReserve + net) : 0n;
      if (out > s.sellable) out = s.sellable;
      return { inWei: inWei, tokensOut: out, formatted: format(out, 18, 0), state: s };
    });
  };
  // Sends a real transaction from the visitor's wallet to the curve. Nothing is sent without the wallet's own confirmation.
  P.buy = function (eth, slippagePercent) {
    var p = getProvider();
    if (!p || !P.account) return Promise.reject(new Error("Connect a wallet first"));
    var slip = BigInt(Math.round(Math.min(50, Math.max(0.1, slippagePercent == null ? 3 : slippagePercent)) * 100));
    return p.request({ method: "eth_chainId" }).then(function (id) {
      if (String(id).toLowerCase() !== HEX_CHAIN) return p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEX_CHAIN }] });
    }).then(function () { return P.quoteBuy(eth); }).then(function (q) {
      if (q.state.graduated) throw new Error("This token has graduated. Trade it on the launchpad.");
      if (!q.state.native) throw new Error("This token is not paired with ETH. Buy it on the launchpad.");
      if (q.inWei <= 0n || q.tokensOut <= 0n) throw new Error("Amount is too small");
      var min = q.tokensOut * (10000n - slip) / 10000n;
      return p.request({ method: "eth_sendTransaction", params: [{ from: P.account, to: P.token.curve, value: "0x" + q.inWei.toString(16), data: "0x59a87bc1" + enc(q.inWei) + enc(min) + pad(P.account) }] });
    });
  };
  P.waitFor = function (hash) {
    return new Promise(function (resolve, reject) {
      var tries = 0;
      (function poll() { rpc("eth_getTransactionReceipt", [hash]).then(function (r) { if (r) return r.status === "0x1" ? resolve(r) : reject(new Error("The transaction reverted")); if (++tries > 90) return reject(new Error("Still pending. Check the explorer.")); setTimeout(poll, 2000); }).catch(reject); })();
    });
  };

  // ---- Real markets: Uniswap v3 pools on Robinhood Chain, read live. No indexer, so no volume and no APR. ----
  var U = cfg.uniswap || null, TOKENS = cfg.tokens || [], poolCache = null, poolAt = 0;
  // Many reads in one request through Multicall3 (deployed on Robinhood Chain at the canonical address).
  var MULTICALL = "0xcA11bde05977b3631167028862bE2a173976CA11";
  function rpcBatch(calls) {
    var out = new Array(calls.length), jobs = [];
    for (var i = 0; i < calls.length; i += 80) (function (start) {
      var chunk = calls.slice(start, start + 80), heads = "", tails = "", offset = chunk.length * 32;
      chunk.forEach(function (c) {
        var data = c.data.replace(/^0x/, ""), len = data.length / 2, padded = data.padEnd(Math.ceil(len / 32) * 64, "0");
        var tuple = pad(c.to) + enc(1) + enc(96) + enc(len) + padded;
        heads += enc(offset); tails += tuple; offset += tuple.length / 2;
      });
      jobs.push(call(MULTICALL, "0x82ad56cb" + enc(32) + enc(chunk.length) + heads + tails).then(function (res) {
        var h = res.replace(/^0x/, ""), base = 64, n = parseInt(h.substr(base, 64), 16), body = base + 64;
        for (var k = 0; k < n; k++) {
          var at = body + parseInt(h.substr(body + k * 64, 64), 16) * 2;
          var ok = parseInt(h.substr(at, 64), 16) === 1, dOff = at + parseInt(h.substr(at + 64, 64), 16) * 2, dLen = parseInt(h.substr(dOff, 64), 16);
          out[start + k] = ok && dLen ? "0x" + h.substr(dOff + 64, dLen * 2) : null;
        }
      }));
    })(i);
    return Promise.all(jobs).then(function () { return out; });
  }
  function usd(n) { return n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? "$" + (n / 1e3).toFixed(1) + "K" : "$" + n.toFixed(0); }
  function num(n) { return n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : n >= 1 ? n.toFixed(4) : small(n); }
  P.usd = usd;
  P.pools = function () {
    if (!U) return Promise.reject(new Error("Markets are not configured for this project"));
    if (poolCache && Date.now() - poolAt < 30000) return Promise.resolve(poolCache);
    var usdg = TOKENS.filter(function (t) { return t.symbol === "USDG"; })[0];
    var bases = [{ symbol: "ETH", address: U.weth, decimals: 18 }].concat(usdg ? [usdg] : []), combos = [];
    bases.forEach(function (b) { TOKENS.forEach(function (t) { if (t.address.toLowerCase() === b.address.toLowerCase()) return; [100, 500, 3000, 10000].forEach(function (f) { combos.push({ base: b, token: t, fee: f }); }); }); });
    return rpcBatch(combos.map(function (c) { return { to: U.factory, data: "0x1698ee82" + pad(c.base.address) + pad(c.token.address) + enc(c.fee) }; })).then(function (res) {
      var live = [];
      combos.forEach(function (c, i) { var a = res[i] ? "0x" + res[i].slice(-40) : null; if (a && !/^0x0+$/.test(a)) { c.address = a; live.push(c); } });
      var calls = [];
      live.forEach(function (c) { calls.push({ to: c.address, data: "0x3850c7bd" }, { to: c.address, data: "0x0dfe1681" }, { to: c.base.address, data: "0x70a08231" + pad(c.address) }, { to: c.token.address, data: "0x70a08231" + pad(c.address) }); });
      return rpcBatch(calls).then(function (r) {
        var rows = [];
        live.forEach(function (c, i) {
          var s0 = r[i * 4], t0 = r[i * 4 + 1], bb = r[i * 4 + 2], tb = r[i * 4 + 3];
          if (!s0 || !t0 || !bb || !tb) return;
          var sq = Number(word(s0, 0)) / 79228162514264337593543950336, raw = sq * sq; if (!(raw > 0)) return;
          var baseIs0 = ("0x" + t0.slice(-40)).toLowerCase() === c.base.address.toLowerCase();
          var perBase = (baseIs0 ? raw : 1 / raw) * Math.pow(10, c.base.decimals - c.token.decimals); // token units per one base unit
          rows.push({ base: c.base, token: c.token, fee: c.fee, address: c.address, price: perBase, baseAmount: Number(word(bb, 0)) / Math.pow(10, c.base.decimals), tokenAmount: Number(word(tb, 0)) / Math.pow(10, c.token.decimals) });
        });
        var ref = rows.filter(function (x) { return x.base.symbol === "ETH" && x.token.symbol === "USDG"; }).sort(function (a, b) { return b.baseAmount - a.baseAmount; })[0];
        var ethUsd = ref ? ref.price : 0;
        rows.forEach(function (x) {
          var baseUsd = x.base.symbol === "ETH" ? ethUsd : 1, baseValue = x.baseAmount * baseUsd, tokenValue = x.tokenAmount / x.price * baseUsd;
          // A pool with almost nothing on the base side has no meaningful price: leave it out instead of reporting a fantasy TVL.
          x.tvlUsd = baseValue >= 500 && isFinite(tokenValue) ? baseValue + Math.min(tokenValue, baseValue * 25) : 0;
          x.pair = x.base.symbol + " / " + x.token.symbol; x.feeText = (x.fee / 10000) + "%"; x.tvlText = usd(x.tvlUsd);
          x.priceText = x.base.symbol === "ETH" ? "1 ETH = " + num(x.price) + " " + x.token.symbol : "1 " + x.token.symbol + " = $" + num(1 / x.price);
        });
        poolCache = { ethUsd: ethUsd, pools: rows.filter(function (x) { return x.tvlUsd >= 1000; }).sort(function (a, b) { return b.tvlUsd - a.tvlUsd; }) };
        poolCache.tvlUsd = poolCache.pools.reduce(function (s, x) { return s + x.tvlUsd; }, 0); poolAt = Date.now();
        return poolCache;
      });
    });
  };
  function swapData(token, fee, recipient, inWei, min) { return "0x04e45aaf" + pad(U.weth) + pad(token) + enc(fee) + pad(recipient) + enc(inWei) + enc(min) + enc(0); }
  function bestPool(tokenAddress) {
    return P.pools().then(function (m) {
      var p = m.pools.filter(function (x) { return x.base.symbol === "ETH" && x.token.address.toLowerCase() === String(tokenAddress).toLowerCase(); })[0];
      if (!p) throw new Error("No ETH pool for this token"); return p;
    });
  }
  // The quote is the router's own answer: the exact swap is simulated against current chain state.
  P.quoteSwap = function (tokenAddress, eth) {
    var inWei = toWei(eth);
    return bestPool(tokenAddress).then(function (p) {
      if (inWei <= 0n) throw new Error("Enter an amount");
      return rpc("eth_call", [{ from: U.weth, to: U.router, value: "0x" + inWei.toString(16), data: swapData(p.token.address, p.fee, U.weth, inWei, 0) }, "latest"]).then(function (r) {
        var out = word(r, 0); return { inWei: inWei, amountOut: out, formatted: format(out, p.token.decimals, p.token.decimals > 8 ? 6 : 4), pool: p };
      });
    });
  };
  // Swap ETH for a token through Uniswap v3. A real transaction from the visitor's wallet, sent only after the wallet confirms.
  P.swap = function (tokenAddress, eth, slippagePercent) {
    var p = getProvider();
    if (!p || !P.account) return Promise.reject(new Error("Connect a wallet first"));
    var slip = BigInt(Math.round(Math.min(50, Math.max(0.05, slippagePercent == null ? 1 : slippagePercent)) * 100));
    return p.request({ method: "eth_chainId" }).then(function (id) {
      if (String(id).toLowerCase() !== HEX_CHAIN) return p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEX_CHAIN }] });
    }).then(function () { return P.quoteSwap(tokenAddress, eth); }).then(function (q) {
      if (q.amountOut <= 0n) throw new Error("Amount is too small");
      var min = q.amountOut * (10000n - slip) / 10000n;
      return p.request({ method: "eth_sendTransaction", params: [{ from: P.account, to: U.router, value: "0x" + q.inWei.toString(16), data: swapData(q.pool.token.address, q.pool.fee, P.account, q.inWei, min) }] });
    });
  };
  function renderPools() {
    var hosts = document.querySelectorAll('[data-promis="pools"]'); if (!hosts.length && !document.querySelector('[data-promis="pools-tvl"],[data-promis="pools-count"],[data-promis="eth-price"],[data-promis="swap-form"]')) return;
    hosts.forEach(function (h) { if (!h.getAttribute("data-state")) h.setAttribute("data-state", "loading"); });
    P.pools().then(function (m) {
      hosts.forEach(function (h) {
        var tpl = h.querySelector("template"); if (!tpl) return;
        [].slice.call(h.querySelectorAll("[data-promis-row]")).forEach(function (n) { n.remove(); });
        var limit = parseInt(h.getAttribute("data-limit") || "12", 10), box = document.createElement(h.tagName === "TBODY" || h.tagName === "TABLE" ? "tbody" : "div");
        box.innerHTML = m.pools.slice(0, limit).map(function (x) {
          return tpl.innerHTML.replace(/\\{(\\w+)\\}/g, function (all, k) { return ({ pair: x.pair, base: x.base.symbol, token: x.token.symbol, fee: x.feeText, tvl: x.tvlText, price: x.priceText, address: x.address, link: P.explorer(x.address) })[k] || ""; });
        }).join("");
        [].slice.call(box.children).forEach(function (n) {
          // Rows arrive after the page's own scroll reveal has run, so they must never wait for it.
          n.removeAttribute("data-reveal"); [].slice.call(n.querySelectorAll("[data-reveal]")).forEach(function (c) { c.removeAttribute("data-reveal"); });
          n.setAttribute("data-promis-row", ""); h.appendChild(n);
        });
        h.setAttribute("data-state", m.pools.length ? "ready" : "empty");
      });
      each("pools-tvl", function (el) { el.textContent = usd(m.tvlUsd); });
      each("pools-count", function (el) { el.textContent = String(m.pools.length); });
      each("eth-price", function (el) { el.textContent = m.ethUsd ? "$" + num(m.ethUsd) : "–"; });
      each("swap-form", function (form) {
        var sel = form.querySelector('[name="token"]');
        if (sel && !sel.options.length) { var seenT = {}; m.pools.forEach(function (x) { if (x.base.symbol !== "ETH" || seenT[x.token.symbol]) return; seenT[x.token.symbol] = 1; var o = document.createElement("option"); o.value = x.token.address; o.textContent = x.token.symbol; sel.appendChild(o); }); }
      });
    }).catch(function () { hosts.forEach(function (h) { h.setAttribute("data-state", "error"); }); each("pools-tvl", function (el) { el.textContent = "–"; }); });
  }

  // ---- Staking: the PromisStaking contract the creator deployed (address verified by Promis before it reaches this config) ----
  var ZERO = "0x0000000000000000000000000000000000000000";
  function units(v, d) { var p = String(v).trim().split("."); if (!p[0] && !p[1]) throw new Error("Enter an amount"); if (!/^\\d*$/.test(p[0]) || !/^\\d*$/.test(p[1] || "")) throw new Error("Enter a number"); return BigInt(p[0] || "0") * 10n ** BigInt(d) + BigInt(((p[1] || "").slice(0, d)).padEnd(d, "0") || "0"); }
  function tx(to, data, value) {
    var val = value && BigInt(value) > 0n ? "0x" + BigInt(value).toString(16) : null;
    var p = getProvider();
    if (!p || !P.account) return Promise.reject(new Error("Connect a wallet first"));
    return p.request({ method: "eth_chainId" }).then(function (id) {
      if (String(id).toLowerCase() !== HEX_CHAIN) return p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEX_CHAIN }] });
    }).then(function () { return rpc("eth_call", [val ? { from: P.account, to: to, data: data, value: val } : { from: P.account, to: to, data: data }, "latest"]); }) // dry run first: a call that would revert never reaches the wallet
      .then(function () { return p.request({ method: "eth_sendTransaction", params: [val ? { from: P.account, to: to, data: data, value: val } : { from: P.account, to: to, data: data }] }); });
  }
  P.staking = function () {
    var s = cfg.staking; if (!s) return Promise.reject(new Error("Staking is not live yet"));
    var who = P.account || ZERO, st = s.stakingToken, rw = s.rewardsToken;
    return Promise.all([call(s.address, "0x817b1cd2"), call(s.address, "0x7b0a47ee"), call(s.address, "0xebe2b12b"), call(s.address, "0x70a08231" + pad(who)), call(s.address, "0x008cc262" + pad(who)), call(st.address, "0x70a08231" + pad(who)), call(st.address, "0xdd62ed3e" + pad(who) + pad(s.address))]).then(function (r) {
      var total = word(r[0], 0), rate = word(r[1], 0), finish = Number(word(r[2], 0)), active = finish * 1000 > Date.now();
      var same = st.address.toLowerCase() === rw.address.toLowerCase();
      return { totalStaked: total, rewardRate: rate, periodFinish: finish, active: active, staked: word(r[3], 0), earned: word(r[4], 0), wallet: word(r[5], 0), allowance: word(r[6], 0),
        totalText: format(total, st.decimals, 2) + " " + st.symbol, stakedText: format(word(r[3], 0), st.decimals, 4) + " " + st.symbol, earnedText: format(word(r[4], 0), rw.decimals, 6) + " " + rw.symbol,
        perDayText: active ? format(rate * 86400n, rw.decimals, 2) + " " + rw.symbol : "0 " + rw.symbol,
        // A yearly rate is only a fact when both sides are the same token. Otherwise it would need a price, so it is not shown.
        apr: same && active && total > 0n ? Number(rate * 31536000n * 10000n / total) / 100 : null };
    });
  };
  P.stake = function (amount, onStep) {
    var s = cfg.staking; if (!s) return Promise.reject(new Error("Staking is not live yet"));
    var wei = units(amount, s.stakingToken.decimals); if (wei <= 0n) return Promise.reject(new Error("Enter an amount"));
    return P.staking().then(function (i) {
      if (wei > i.wallet) throw new Error("Not enough " + s.stakingToken.symbol + " in this wallet");
      if (i.allowance >= wei) return;
      if (onStep) onStep("Step 1 of 2: approve " + s.stakingToken.symbol + " in your wallet");
      return tx(s.stakingToken.address, "0x095ea7b3" + pad(s.address) + enc(wei)).then(P.waitFor); // exact amount, never unlimited
    }).then(function () { if (onStep) onStep("Confirm the stake in your wallet"); return tx(s.address, "0xa694fc3a" + enc(wei)); });
  };
  P.unstake = function (amount) { var s = cfg.staking; if (!s) return Promise.reject(new Error("Staking is not live yet")); var wei = units(amount, s.stakingToken.decimals); if (wei <= 0n) return Promise.reject(new Error("Enter an amount")); return tx(s.address, "0x2e1a7d4d" + enc(wei)); };
  P.claim = function () { return cfg.staking ? tx(cfg.staking.address, "0x4e71d92d") : Promise.reject(new Error("Staking is not live yet")); };
  P.exitStaking = function () { return cfg.staking ? tx(cfg.staking.address, "0xe9fad8ee") : Promise.reject(new Error("Staking is not live yet")); };

  function bindStaking() {
    var s = cfg.staking;
    each("staking-live", function (el) { el.hidden = !s; }); each("staking-not-live", function (el) { el.hidden = !!s; });
    each("staking-address", function (el) { el.textContent = s ? s.address : "Not deployed yet"; });
    each("staking-link", function (el) { if (s) { el.href = P.explorer(s.address); el.removeAttribute("aria-disabled"); } else el.setAttribute("aria-disabled", "true"); });
    var names = ["total-staked", "reward-rate", "staking-ends", "staking-apr", "staked-balance", "earned"];
    var dash = function () { names.forEach(function (n) { each(n, function (el) { el.textContent = "–"; }); }); };
    var say = function (t) { each("stake-status", function (el) { el.textContent = t; }); };
    var fail = function (e) { say(e && e.code === 4001 ? "Cancelled in wallet" : (e && e.message) || "Failed"); };
    var done = function (label) { return function (hash) { say("Sent " + P.short(hash) + ". Waiting for confirmation"); return P.waitFor(hash).then(function () { say(label); emit(); }); }; };
    if (!s) dash(); else P.staking().then(function (i) {
      each("total-staked", function (el) { el.textContent = i.totalText; });
      each("reward-rate", function (el) { el.textContent = i.perDayText + " per day"; });
      each("staking-ends", function (el) { el.textContent = i.active ? new Date(i.periodFinish * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "No rewards running"; });
      each("staking-apr", function (el) { el.textContent = i.apr == null ? "–" : i.apr.toFixed(i.apr < 100 ? 1 : 0) + "%"; });
      each("staked-balance", function (el) { el.textContent = P.account ? i.stakedText : "–"; });
      each("earned", function (el) { el.textContent = P.account ? i.earnedText : "–"; });
    }).catch(dash);
    var form = function (name, run, label) {
      each(name, function (f) {
        if (f.__promis) return; f.__promis = 1;
        var input = f.querySelector('[name="amount"]');
        f.addEventListener("submit", function (ev) {
          ev.preventDefault();
          if (!s) return say("Staking is not live yet");
          if (!P.account) return P.connect().then(function () { say("Wallet connected. Press again."); }).catch(fail);
          say("Confirm in your wallet");
          try { run(input ? input.value : "0", say).then(done(label)).catch(fail); } catch (e) { fail(e); }
        });
      });
    };
    form("stake-form", P.stake, "Staked"); form("unstake-form", P.unstake, "Unstaked");
    var button = function (name, run, label) {
      each(name, function (b) {
        if (b.__promis) return; b.__promis = 1;
        b.addEventListener("click", function (ev) {
          ev.preventDefault();
          if (!s) return say("Staking is not live yet");
          if (!P.account) return P.connect().then(function () { say("Wallet connected. Press again."); }).catch(fail);
          say("Confirm in your wallet"); run().then(done(label)).catch(fail);
        });
      });
    };
    button("claim", P.claim, "Rewards claimed"); button("unstake-all", P.exitStaking, "Unstaked and claimed");
  }

${KIT_CONTRACTS_RUNTIME}
  // ---- Promis Cloud: the site's own backend, at /api/ on the published address ----
  var cloud = cfg.cloud || null;
  var loc = window.location || {};
  var LIVE = /^https?:$/.test(loc.protocol || "") && loc.origin !== "null"; // the Lab preview has no address, so it has no backend
  function api(method, path, body) {
    if (!LIVE) return Promise.reject(new Error("This works on the published site"));
    return fetch("/api/" + path, { method: method, credentials: "same-origin", headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "Request failed"); e.code = j.code; throw e; } return j; }); });
  }
  function toHex(str) { var b = new TextEncoder().encode(str), h = "0x"; for (var i = 0; i < b.length; i++) h += b[i].toString(16).padStart(2, "0"); return h; }
  P.cloud = cloud; P.user = null;
  /** Prove wallet ownership to the site with a free signature. */
  P.signIn = function () {
    return (P.account ? Promise.resolve(P.account) : P.connect()).then(function (addr) {
      return api("GET", "auth/nonce?address=" + addr).then(function (n) {
        return getProvider().request({ method: "personal_sign", params: [toHex(n.message), addr] });
      }).then(function (sig) { return api("POST", "auth/verify", { address: addr, signature: sig }); });
    }).then(function (j) { P.user = j.wallet; emit(); return j.wallet; });
  };
  P.signOut = function () { return api("POST", "auth/logout").then(function () { P.user = null; emit(); }); };
  P.ask = function (messages) { return api("POST", "ai", { messages: messages }).then(function (j) { return j.text; }); };
  P.data = {
    list: function (name, limit) { return api("GET", "data/" + name + (limit ? "?limit=" + limit : "")).then(function (j) { return j.rows; }); },
    add: function (name, row) { return api("POST", "data/" + name, row).then(function (j) { return j.row; }); }
  };
  if (cloud && LIVE) api("GET", "auth/me").then(function (j) { if (j.wallet) { P.user = j.wallet; emit(); } }).catch(function () {});

  var chat = [];
  function fill(node, row) { node.querySelectorAll("[data-promis-field]").forEach(function (el) { var k = el.getAttribute("data-promis-field"), v = row[k]; el.textContent = v == null ? "" : k === "wallet" ? P.short(String(v)) : k === "at" ? new Date(v).toLocaleDateString() : typeof v === "number" ? v.toLocaleString() : String(v); }); }
  function renderChat() {
    each("ai-messages", function (box) {
      var tu = box.querySelector('template[data-from="user"]'), ta = box.querySelector('template[data-from="assistant"]');
      Array.prototype.slice.call(box.children).forEach(function (c) { if (c.tagName !== "TEMPLATE") box.removeChild(c); });
      chat.forEach(function (m) { var t = m.role === "user" ? tu : ta; if (!t) return; var n = t.content.firstElementChild.cloneNode(true); fill(n, { text: m.content }); if (m.pending) n.setAttribute("data-pending", ""); box.appendChild(n); });
      box.scrollTop = box.scrollHeight;
    });
  }
  function loadLists() {
    each("data-list", function (list) {
      var name = list.getAttribute("data-collection"), t = list.querySelector("template");
      if (!name || !t || !LIVE) return;
      P.data.list(name, Number(list.getAttribute("data-limit")) || 20).then(function (rows) {
        Array.prototype.slice.call(list.children).forEach(function (c) { if (c.tagName !== "TEMPLATE") list.removeChild(c); });
        rows.forEach(function (row, i) { var n = t.content.firstElementChild.cloneNode(true); row.rank = i + 1; fill(n, row); list.appendChild(n); });
        list.setAttribute("data-count", rows.length);
      }).catch(function () {});
    });
  }
  /** The project's Telegram bot, when the owner has connected one: links marked telegram-link point at it and appear. */
  function loadTelegram() {
    if (!LIVE || !document.querySelectorAll('[data-promis="telegram-link"]').length) return;
    api("GET", "cloud").then(function (j) {
      if (!j.telegram) return;
      each("telegram-link", function (el) { el.setAttribute("href", j.telegram); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); el.hidden = false; });
    }).catch(function () {});
  }
  function bindCloud() {
    var ai = cloud && cloud.ai;
    each("ai-live", function (el) { el.hidden = !ai; }); each("ai-not-live", function (el) { el.hidden = !!ai; });
    each("ai-name", function (el) { el.textContent = ai ? ai.name : ""; });
    each("signed-in", function (el) { el.hidden = !P.user; }); each("signed-out", function (el) { el.hidden = !!P.user; });
    each("user", function (el) { el.textContent = P.user ? P.short(P.user) : ""; });
    each("sign-in", function (b) { if (b.__promis) return; b.__promis = 1; b.addEventListener("click", function (ev) { ev.preventDefault(); P.signIn().catch(function (e) { each("cloud-status", function (el) { el.textContent = e.code === 4001 ? "Cancelled in wallet" : e.message; }); }); }); });
    each("sign-out", function (b) { if (b.__promis) return; b.__promis = 1; b.addEventListener("click", function (ev) { ev.preventDefault(); P.signOut().catch(function () {}); }); });
    each("ai-form", function (f) {
      if (f.__promis) return; f.__promis = 1;
      var input = f.querySelector('[name="message"]'), say = function (t) { each("ai-status", function (el) { el.textContent = t; }); };
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var text = input ? input.value.trim() : "";
        if (!text || f.__busy) return;
        if (!ai) return say("The assistant is not switched on yet");
        f.__busy = 1; input.value = ""; say("");
        chat.push({ role: "user", content: text }); chat.push({ role: "assistant", content: "…", pending: true }); renderChat();
        P.ask(chat.filter(function (m) { return !m.pending; }).slice(-12).map(function (m) { return { role: m.role, content: m.content }; })).then(function (answer) {
          chat[chat.length - 1] = { role: "assistant", content: answer }; renderChat();
        }).catch(function (e) {
          chat.pop(); renderChat();
          if (e.code === "signin") { say("Sign in with your wallet to chat"); return; }
          say(e.message);
        }).then(function () { f.__busy = 0; });
      });
    });
    each("data-form", function (f) {
      if (f.__promis) return; f.__promis = 1;
      var name = f.getAttribute("data-collection"), say = function (t) { var s = f.querySelector('[data-promis="data-status"]'); if (s) s.textContent = t; else each("data-status", function (el) { el.textContent = t; }); };
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var row = {}; Array.prototype.forEach.call(f.elements, function (el) { if (!el.name) return; row[el.name] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value; });
        say("Sending");
        var send = function () { return P.data.add(name, row); };
        send().catch(function (e) { if (e.code !== "signin") throw e; say("Sign in with your wallet to continue"); return P.signIn().then(send); })
          .then(function () { say(f.getAttribute("data-done") || "Saved"); f.reset(); loadLists(); })
          .catch(function (e) { say(e.code === 4001 ? "Cancelled in wallet" : e.message); });
      });
    });
    if (!bindCloud.__lists) { bindCloud.__lists = 1; loadLists(); loadMarket(); loadTelegram(); setInterval(loadStocks, 30000); }
    loadStocks(); bindLeague();
  }
  /** For games and custom code: Promis.submit("scores", { score: 120 }) then Promis.refreshLists(). */
  P.submit = function (name, row) { return P.data.add(name, row).catch(function (e) { if (e.code !== "signin") throw e; return P.signIn().then(function () { return P.data.add(name, row); }); }); };
  P.refreshLists = loadLists;

  // ---- live token data from the site's backend: recent trades, holders and a price chart, all read from chain ----
  var ago = function (t) { var s = Math.max(0, Math.floor(Date.now() / 1000) - t); return s < 60 ? s + "s ago" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago"; };
  var num = function (n, d) { return n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d }); };
  var small = function (n) { if (!n) return "0"; if (n >= 0.001) return n.toFixed(6).replace(/0+$/, "").replace(/\\.$/, ""); var e = Math.floor(Math.log10(n)); return (n / Math.pow(10, e)).toFixed(2) + "e" + e; };
  function rows(list, items, map) {
    var t = list.querySelector("template"); if (!t) return;
    Array.prototype.slice.call(list.children).forEach(function (c) { if (c.tagName !== "TEMPLATE") list.removeChild(c); });
    items.forEach(function (it) { var n = t.content.firstElementChild.cloneNode(true), row = map(it); n.querySelectorAll("[data-promis-field]").forEach(function (el) { var v = row[el.getAttribute("data-promis-field")]; el.textContent = v == null ? "" : String(v); }); if (it.kind) n.setAttribute("data-kind", it.kind); if (it.tx) n.querySelectorAll("a[data-promis-link]").forEach(function (a) { a.href = cfg.explorer + "/tx/" + it.tx; a.target = "_blank"; a.rel = "noopener"; }); list.appendChild(n); });
    if (items.length) list.removeAttribute("data-empty"); else list.setAttribute("data-empty", "");
  }
  /** Draws the price series as an SVG that takes its colour from CSS (currentColor) and its size from its container. */
  function drawChart(el, pts) {
    if (pts.length < 2) { el.setAttribute("data-empty", ""); el.innerHTML = ""; return; }
    el.removeAttribute("data-empty");
    var W = 600, H = 200, min = Infinity, max = -Infinity, t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    pts.forEach(function (p) { if (p.p < min) min = p.p; if (p.p > max) max = p.p; });
    var span = max - min || max || 1, pad = 6;
    var xy = pts.map(function (p) { return [(t1 === t0 ? 0 : (p.t - t0) / (t1 - t0)) * W, pad + (1 - (p.p - min) / span) * (H - 2 * pad)]; });
    var line = xy.map(function (q, i) { return (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join(" ");
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" width="100%" height="100%" role="img" aria-label="Price since ' + new Date(t0 * 1000).toLocaleDateString() + '"><path class="promis-chart-area" d="' + line + " L" + W + " " + H + " L0 " + H + ' Z" fill="currentColor" fill-opacity="0.12" stroke="none"/><path class="promis-chart-line" d="' + line + '" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>';
  }
${KIT_MARKET_RUNTIME}
  var marketTimer = null;
  function loadMarket() {
    var has = function (n) { return document.querySelectorAll('[data-promis="' + n + '"]')[0] || null; };
    var wantT = has("trades"), wantH = has("holders") || has("holder-count"), wantC = has("chart") || has("price-change") || has("volume-24h") || has("trades-24h") || has("last-price");
    if (!wantT && !wantH && !wantC) return;
    var dash = function (names) { names.forEach(function (n) { each(n, function (el) { el.textContent = "–"; }); }); };
    if (!LIVE || !cfg.token) { each("trades", function (l) { l.setAttribute("data-empty", ""); }); each("holders", function (l) { l.setAttribute("data-empty", ""); }); each("chart", function (c) { c.setAttribute("data-empty", ""); }); dash(["holder-count", "price-change", "volume-24h", "trades-24h", "last-price"]); return; }
    if (wantT) api("GET", "token/trades?limit=" + (Number(wantT.getAttribute("data-limit")) || 12)).then(function (j) { each("trades", function (l) { rows(l, j.trades || [], function (t) { return { kind: t.kind === "buy" ? "Buy" : "Sell", wallet: P.short(t.wallet), eth: small(t.eth) + " ETH", tokens: num(t.tokens, 0) + " " + cfg.token.symbol, price: small(t.price) + " ETH", ago: ago(t.at) }; }); }); }).catch(function () {});
    if (wantH) api("GET", "token/holders?limit=" + ((has("holders") && Number(has("holders").getAttribute("data-limit"))) || 10)).then(function (j) { each("holder-count", function (el) { el.textContent = j.count == null ? "–" : j.count.toLocaleString() + (j.capped ? "+" : ""); }); each("holders", function (l) { rows(l, j.top || [], function (h) { return { rank: h.rank, wallet: h.label || P.short(h.wallet), balance: num(h.balance, 0), share: h.share.toFixed(2) + "%" }; }); }); }).catch(function () {});
    if (wantC) api("GET", "token/chart").then(function (j) {
      each("chart", function (c) { drawChart(c, j.points || []); });
      each("last-price", function (el) { el.textContent = j.price == null ? "–" : small(j.price) + " ETH"; });
      each("price-change", function (el) { if (j.change == null) { el.textContent = "–"; el.removeAttribute("data-dir"); return; } el.textContent = (j.change > 0 ? "+" : "") + j.change.toFixed(2) + "% " + (j.changeSince === "24h" ? "24h" : "since launch"); el.setAttribute("data-dir", j.change >= 0 ? "up" : "down"); });
      each("volume-24h", function (el) { el.textContent = small(j.volume24h) + " ETH"; });
      each("trades-24h", function (el) { el.textContent = (j.trades24h || 0).toLocaleString(); });
    }).catch(function () {});
    if (!marketTimer) marketTimer = setInterval(loadMarket, 20000);
  }

  // Declarative bindings: the page marks elements, the kit keeps them truthful.
  function each(name, f) { document.querySelectorAll('[data-promis="' + name + '"]').forEach(f); }
  function bind() {
    each("connect", function (el) {
      el.textContent = P.account ? P.short(P.account) : (el.getAttribute("data-label") || "Connect wallet");
      if (!el.__promis) { el.__promis = 1; el.addEventListener("click", function (ev) { ev.preventDefault(); if (P.account) return P.disconnect(); P.connect().catch(function (e) { el.textContent = P.hasWallet() ? "Connection declined" : "No wallet in this view"; el.title = e.message; }); }); }
    });
    each("token-address", function (el) { el.textContent = P.token ? P.token.address : "Not launched yet"; });
    each("token-symbol", function (el) { el.textContent = P.token ? P.token.symbol : el.getAttribute("data-fallback") || ""; });
    each("token-link", function (el) { if (P.token) { el.href = P.explorer(P.token.address); el.removeAttribute("aria-disabled"); } else { el.setAttribute("aria-disabled", "true"); } });
    each("launched", function (el) { el.hidden = !P.token; });
    each("not-launched", function (el) { el.hidden = !!P.token; });
    each("eth-balance", function (el) { if (!P.account) { el.textContent = "–"; return; } P.ethBalance(P.account).then(function (v) { el.textContent = v + " ETH"; }).catch(function () { el.textContent = "–"; }); });
    each("token-balance", function (el) { if (!P.account || !P.token) { el.textContent = "–"; return; } P.tokenBalance(P.token.address, P.account).then(function (v) { el.textContent = v + " " + P.token.symbol; }).catch(function () { el.textContent = "–"; }); });
    if (P.token) P.curve().then(function (s) {
      each("price", function (el) { el.textContent = small(s.price) + " ETH"; });
      each("progress", function (el) { el.textContent = s.graduated ? "Graduated" : s.progress.toFixed(1) + "%"; el.style.setProperty("--progress", (s.graduated ? 100 : s.progress) + "%"); });
      each("graduated", function (el) { el.hidden = !s.graduated; });
    }).catch(function () { each("price", function (el) { el.textContent = "–"; }); each("progress", function (el) { el.textContent = "–"; }); });
    else { each("price", function (el) { el.textContent = "–"; }); each("progress", function (el) { el.textContent = "–"; }); each("graduated", function (el) { el.hidden = true; }); }
    each("buy-form", function (form) {
      if (form.__promis) return; form.__promis = 1;
      var input = form.querySelector('[name="amount"]');
      var say = function (t) { each("buy-status", function (el) { el.textContent = t; }); };
      if (input) input.addEventListener("input", function () {
        if (!P.token || !input.value) return each("quote", function (el) { el.textContent = "–"; });
        P.quoteBuy(input.value).then(function (q) { each("quote", function (el) { el.textContent = "≈ " + q.formatted + " " + P.token.symbol; }); }).catch(function () { each("quote", function (el) { el.textContent = "–"; }); });
      });
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (!P.token) return say("The token is not launched yet");
        if (!P.account) return P.connect().then(function () { say("Wallet connected. Press buy again."); }).catch(function (e) { say(e.message); });
        say("Confirm in your wallet");
        P.buy(input ? input.value : "0").then(function (hash) { say("Sent " + P.short(hash) + ". Waiting for confirmation"); return P.waitFor(hash); }).then(function () { say("Confirmed"); emit(); }).catch(function (e) { say(e && e.code === 4001 ? "Cancelled in wallet" : (e && e.message) || "Failed"); });
      });
    });
    renderPools(); bindStaking(); bindContracts(); bindCloud();
    each("swap-form", function (form) {
      if (form.__promis) return; form.__promis = 1;
      var input = form.querySelector('[name="amount"]'), sel = form.querySelector('[name="token"]');
      var say = function (t) { each("swap-status", function (el) { el.textContent = t; }); };
      var quote = function () {
        if (!input || !input.value || !sel || !sel.value) return each("swap-quote", function (el) { el.textContent = "–"; });
        P.quoteSwap(sel.value, input.value).then(function (q) { each("swap-quote", function (el) { el.textContent = q.formatted + " " + q.pool.token.symbol; }); }).catch(function (e) { each("swap-quote", function (el) { el.textContent = "–"; }); say(e.message); });
      };
      if (input) input.addEventListener("input", quote); if (sel) sel.addEventListener("change", quote);
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (!P.account) return P.connect().then(function () { say("Wallet connected. Press swap again."); }).catch(function (e) { say(e.message); });
        say("Confirm in your wallet");
        P.swap(sel ? sel.value : "", input ? input.value : "0").then(function (hash) { say("Sent " + P.short(hash) + ". Waiting for confirmation"); return P.waitFor(hash); }).then(function () { say("Swap confirmed"); emit(); }).catch(function (e) { say(e && e.code === 4001 ? "Cancelled in wallet" : (e && e.message) || "Failed"); });
      });
    });
    each("token-supply", function (el) { if (!P.token) { el.textContent = "–"; return; } P.tokenInfo(P.token.address).then(function (i) { el.textContent = i.totalSupply; }).catch(function () { el.textContent = "–"; }); });
  }
  // Token marks. The real logo for tokens the public token lists carry and for this project's own token, a clean monogram for every other one.
  var LOGO_CDN = "https://cdn.jsdelivr.net/gh/trustwallet/assets@master/blockchains/", EA = "ethereum/assets/";
  var LOGOS = { ETH: "ethereum/info", WETH: "ethereum/info", BTC: "bitcoin/info", WBTC: EA + "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", SOL: "solana/info", USDC: EA + "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", USDT: EA + "0xdAC17F958D2ee523a2206206994597C13D831ec7", DAI: EA + "0x6B175474E89094C44Da98b954EedeAC495271d0F", LINK: EA + "0x514910771AF9Ca656af840dff83E8264EcF986CA", UNI: EA + "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984", AAVE: EA + "0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9" };
  P.logoUrl = function (symbol) {
    var k = String(symbol || "").replace(/^\\$/, "").trim().toUpperCase(); if (!k) return null;
    if (P.token && k === String(P.token.symbol || "").toUpperCase()) return "assets/img/logo.svg";
    return LOGOS[k] ? LOGO_CDN + LOGOS[k] + "/logo.png" : null;
  };
  function paintLogo(el) {
    var sym = el.getAttribute("data-promis-logo");
    if (!sym) { var row = el.closest("li,tr,article,[data-row]") || el.parentElement, f = row && row.querySelector('[data-promis-field="symbol"]'); sym = f ? f.textContent : ""; }
    sym = String(sym || "").replace(/^\\$/, "").trim(); if (!sym || el.getAttribute("data-logo-for") === sym) return;
    el.setAttribute("data-logo-for", sym); el.setAttribute("role", "img"); el.setAttribute("aria-label", sym);
    var h = 0; for (var i = 0; i < sym.length; i++) h = (h * 31 + sym.charCodeAt(i)) % 360;
    el.style.backgroundImage = "none"; el.style.backgroundColor = "hsl(" + h + " 58% 44%)"; el.textContent = sym.charAt(0).toUpperCase(); el.setAttribute("data-logo", "monogram");
    var url = P.logoUrl(sym); if (!url) return;
    var im = new Image();
    im.onload = function () { if (el.getAttribute("data-logo-for") !== sym) return; el.textContent = ""; el.style.backgroundColor = "transparent"; el.style.backgroundImage = 'url("' + url + '")'; el.style.backgroundSize = "cover"; el.style.backgroundPosition = "center"; el.setAttribute("data-logo", "real"); };
    im.src = url;
  }
  P.logos = function (root) { try { var r = root || document; if (r.querySelectorAll) Array.prototype.forEach.call(r.querySelectorAll("[data-promis-logo]"), paintLogo); } catch (_) {} };
  function watchLogos() {
    P.logos(); if (!window.MutationObserver || !document.body) return;
    var due = false; new MutationObserver(function () { if (due) return; due = true; setTimeout(function () { due = false; P.logos(); }, 60); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  window.Promis = P;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { bind(); watchLogos(); }); else { bind(); watchLogos(); }
})();
`;

export const KIT_DOCS = `The project includes two fixed files you must NOT rewrite: assets/js/promis.config.js and assets/js/promis-chain.js (the Promis onchain kit for Robinhood Chain, chain id 4663).
- Token marks: any element with data-promis-logo="SYMBOL" (for example <i class="tk" data-promis-logo="ETH"></i>) is painted by the kit as that token's mark: the real logo for ETH, WETH, BTC, WBTC, USDC, USDT, DAI, LINK, UNI, AAVE and SOL, the project's own mark for its own token, and a round monogram in a colour of its own for every other symbol. Inside a kit template write the attribute empty (<i class="tk" data-promis-logo></i>) and the mark follows the row's data-promis-field="symbol". The element gets data-logo="real" or "monogram". You style its size and shape (a circle: equal width and height, border-radius 50%, display inline-grid, place-items center, a white bold letter, overflow hidden). Call Promis.logos() after you add such elements yourself in a scene. Use a mark beside every token symbol on the site.
index.html must load them, in this order, before the other scripts: <script src="assets/js/promis.config.js"></script><script src="assets/js/promis-chain.js"></script>
All wallet and chain behaviour goes through the kit. Never write your own provider code and never invent onchain numbers (price, TVL, holders, APY, volume). A number is either read through the kit or it is not shown. There is no illustrative, sample or placeholder data anywhere: no example pools, no made up TVL, volume, APR, user counts or charts. If something is not live yet, show a designed empty state that says so.
Real markets (Uniswap v3 on Robinhood Chain, read live): put <tbody data-promis="pools" data-limit="10"><template><tr><td>{pair}</td><td>{fee}</td><td>{tvl}</td><td>{price}</td><td><a href="{link}">{address}</a></td></tr></template></tbody> (any container works, not only tables) and the kit renders one row per real pool, largest first. Placeholders: {pair} {base} {token} {fee} {tvl} {price} {address} {link}. The container gets data-state="loading" | "ready" | "empty" | "error": style all four states. Rows are inserted after load, so give them their own CSS entrance animation and never put data-reveal inside the template. Also data-promis="pools-tvl" (combined TVL), data-promis="pools-count", data-promis="eth-price".
The only pool figures that exist are pair, fee tier, TVL and price. Volume, APR, APY, fees earned and utilisation need an indexer that does not exist: do not show them, not even as columns.
Real swapping (ETH to a token, through the Uniswap v3 router, with the visitor's own wallet): <form data-promis="swap-form"><input name="amount" inputmode="decimal"><select name="token"></select><button>Swap</button></form> with data-promis="swap-quote" and data-promis="swap-status". The kit fills the token list from real pools, quotes by simulating the swap on chain, and sends the transaction after the wallet confirms. State next to it that it spends real ETH.
Declarative bindings, kept truthful by the kit:
- <button data-promis="connect">Connect wallet</button> real wallet connect, shows the short address when connected
- data-promis="token-address" token contract address, or "Not launched yet"
- data-promis="token-symbol" (optional data-fallback="TICKER")
- <a data-promis="token-link"> link to the token on the block explorer
- data-promis="token-supply" total supply read from chain
- data-promis="eth-balance" and data-promis="token-balance" the connected wallet's balances
- data-promis="launched" element shown only after the token exists; data-promis="not-launched" shown only before
Live market data for the project's own token (read from its Pons bonding curve): data-promis="price" (ETH per token), data-promis="progress" (percent to graduation as text, and the CSS custom property --progress on that element for a bar), data-promis="graduated" (shown only after graduation).
Real buying on the bonding curve, with the visitor's own wallet: <form data-promis="buy-form"><input name="amount" inputmode="decimal" placeholder="0.01"> ... <button>Buy</button></form>, plus data-promis="quote" (estimated tokens for the typed amount) and data-promis="buy-status" (progress and errors). The kit sends the transaction only after the wallet confirms. Next to any buy form, state plainly that it spends real ETH on Robinhood Chain and that the quote is an estimate.
JavaScript API on window.Promis: pools() (resolves {ethUsd, tvlUsd, pools:[{pair, base, token, fee, feeText, address, price, priceText, tvlUsd, tvlText, baseAmount, tokenAmount}]}), quoteSwap(tokenAddress, eth), swap(tokenAddress, eth, slippagePercent), usd(n), curve(), quoteBuy(eth), buy(eth, slippagePercent), waitFor(hash), account, token ({address, curve, name, symbol} or null), connect(), disconnect(), on(fn), hasWallet(), ethBalance(addr), tokenBalance(token, addr), tokenInfo(token), short(addr), explorer(addr), format(wei, decimals, digits).
The token does not exist until the creator launches it from Promis. Design both states: before launch (not-launched) and after (launched).
Real staking (a tested PromisStaking contract the creator deploys from the Contracts tab in Promis; it does not exist until then): wrap the live interface in data-promis="staking-live" and a designed "not live yet" state in data-promis="staking-not-live". Bindings: data-promis="total-staked", "reward-rate" (reward tokens per day), "staking-ends" (date), "staking-apr" (only filled when staking and reward token are the same, otherwise a dash: never label or compute a yield yourself), "staked-balance" and "earned" (connected wallet), "staking-address", <a data-promis="staking-link">. Actions: <form data-promis="stake-form"><input name="amount" inputmode="decimal"><button>Stake</button></form>, <form data-promis="unstake-form"> with the same shape, <button data-promis="claim">, <button data-promis="unstake-all">, and one data-promis="stake-status" line for progress and errors. Staking takes two wallet confirmations the first time (approve, then stake). State near the form that the contract has automated tests but no independent audit. API: Promis.staking(), stake(amount), unstake(amount), claim(), exitStaking().
Live token market data (works on the published site once the token has launched; before that and in the Lab preview the lists and the chart get the attribute data-empty and the numbers show a dash, so design those states, for example with CSS [data-empty]::after or a sibling note "Live after launch"):
- Recent trades: <ul data-promis="trades" data-limit="12"><template><li><span data-promis-field="kind"></span> <span data-promis-field="wallet"></span> <span data-promis-field="eth"></span> <span data-promis-field="tokens"></span> <span data-promis-field="ago"></span> <a data-promis-link>tx</a></li></template></ul>. Each row gets data-kind="buy" or "sell" for styling. Fields: kind, wallet, eth, tokens, price, ago.
- Top holders: <ol data-promis="holders" data-limit="10"><template><li><span data-promis-field="rank"></span> <span data-promis-field="wallet"></span> <span data-promis-field="balance"></span> <span data-promis-field="share"></span></li></template></ol>, and data-promis="holder-count".
- Price chart: <div data-promis="chart"></div> with a fixed height from CSS. The kit draws an SVG line and area in currentColor (style with .promis-chart-line and .promis-chart-area). Numbers: data-promis="last-price", "price-change" (gets data-dir="up" or "down"; it says "since launch" for a token younger than a day), "volume-24h", "trades-24h".
Never hard code trades, holders, prices or a chart shape. These bindings are the only source.
${KIT_CONTRACTS_DOCS}

${KIT_MARKET_DOCS}

Backend (Promis Cloud, only present when window.PROMIS.cloud is not null; it runs on the published site, and in the Lab preview every call reports "This works on the published site", so design that state too):
- Wallet sign in for visitors (a free signature, not a transaction): <button data-promis="sign-in">, <button data-promis="sign-out">, data-promis="signed-in" / "signed-out" wrappers, data-promis="user" (short address), data-promis="cloud-status" for errors. API: Promis.signIn(), Promis.user.
- AI assistant (when PROMIS.cloud.ai exists; its name is in data-promis="ai-name"): wrap the chat in data-promis="ai-live" and a designed fallback in data-promis="ai-not-live". Markup: <div data-promis="ai-messages"><template data-from="user"><div class="..."><p data-promis-field="text"></p></div></template><template data-from="assistant"><div class="..."><p data-promis-field="text"></p></div></template></div> then <form data-promis="ai-form"><input name="message" autocomplete="off"><button>Send</button></form> and one data-promis="ai-status" line. The kit renders the conversation into ai-messages from your two templates (a waiting answer gets the attribute data-pending). Give ai-messages a fixed max height with overflow-y auto. Never write example messages into the page and never script fake answers. API: Promis.ask([{role:"user",content:"..."}]).
- Telegram: <a data-promis="telegram-link" hidden>Ask on Telegram</a> becomes a link to the project's Telegram bot on the published site when the owner has connected one, and stays hidden otherwise. Always write it with the hidden attribute and never hard code a t.me address for the bot.
- Data collections (each one listed in PROMIS.cloud.collections with its fields; use only those names and fields): a form <form data-promis="data-form" data-collection="NAME" data-done="You are on the list"><input name="FIELD">...<button>Send</button><p data-promis="data-status"></p></form> saves one entry (it asks for wallet sign in by itself when the collection needs it). A live list: <ol data-promis="data-list" data-collection="NAME" data-limit="10"><template><li><span data-promis-field="rank"></span> <span data-promis-field="wallet"></span> <span data-promis-field="FIELD"></span></li></template></ol>. Available in a row: rank, wallet, at, and the collection's fields. Never hard code rows. Games submit with Promis.submit("NAME", { score: n }) and then call Promis.refreshLists(). Scores come from the browser and can be faked: present leaderboards as fun, never as a basis for rewards.
Selling, swaps that start from a token, providing liquidity, vaults, vesting and any other custom contract have no kit support yet: present them as interface only, visibly marked "Preview", and link to the launchpad (window.PROMIS.launchpad) for selling and for trading after graduation.`;

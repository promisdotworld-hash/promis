import type { Project } from "./store";
import { STAKING, NFT, AIRDROP, VESTING } from "./contracts";
import { EXPLORER, PONS } from "./chain";

/**
 * The project as a developer receives it: the generated site plus everything a real repository carries
 * (docs, brand tokens, deploy config, metadata, changelog, contracts). All of it is derived from real project
 * state: Project DNA, versions, the linked token and contracts. Nothing is invented, and sections without data are left out.
 * Pure function, shared by the zip export and the Code view.
 */
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const one = (s: string, n = 160) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}.` : t; };
const kb = (s: string) => `${(new TextEncoder().encode(s).length / 1024).toFixed(1)} kB`;
const day = (iso: string) => iso.slice(0, 10);
const family = (f: string) => f.split(",")[0].replace(/["']/g, "").trim();

const PURPOSE: Record<string, string> = {
  "index.html": "Home page: structure and copy", "play.html": "The game page: canvas, HUD and overlays", "docs.html": "Docs and whitepaper", "404.html": "Not found page in the project's own style",
  "styles.css": "Design system, layout and motion", "game.css": "Game interface styles", "scene.js": "Signature visual (ES module, mounts into #scene)", "script.js": "Interaction, scroll choreography, reveals",
  "game.js": "Game logic", "logo.svg": "Identity mark", "promis.config.js": "Chain, token and contract addresses for the kit", "promis-chain.js": "Onchain kit: wallet, pools, swap, curve, staking", "promis-game.js": "Promis game engine: world, characters, combat, spells, quests, interface",
};

/** Adds the head tags a shipped site needs, only where the page does not already have them. */
function enrichHead(html: string, p: { title: string; description: string; theme: string; icon: string | null }): string {
  if (!/<\/head>/i.test(html)) return html;
  const has = (re: RegExp) => re.test(html), add: string[] = [];
  if (!has(/<meta[^>]+name=["']description["']/i)) add.push(`<meta name="description" content="${esc(p.description)}">`);
  if (!has(/<meta[^>]+name=["']theme-color["']/i)) add.push(`<meta name="theme-color" content="${p.theme}">`);
  if (!has(/<meta[^>]+property=["']og:title["']/i)) add.push(`<meta property="og:title" content="${esc(p.title)}">`, `<meta property="og:description" content="${esc(p.description)}">`, `<meta property="og:type" content="website">`);
  if (!has(/<meta[^>]+name=["']twitter:card["']/i)) add.push(`<meta name="twitter:card" content="summary">`);
  if (p.icon && !has(/<link[^>]+rel=["'][^"']*icon/i)) add.push(`<link rel="icon" type="image/svg+xml" href="${p.icon}">`);
  if (!has(/<link[^>]+rel=["']manifest["']/i)) add.push(`<link rel="manifest" href="site.webmanifest">`);
  return add.length ? html.replace(/<\/head>/i, `  ${add.join("\n  ")}\n</head>`) : html;
}

export function scaffold(project: Project): Record<string, string> {
  const v = project.versions.find((x) => x.n === project.current);
  if (!v) return {};
  const dna = project.dna, name = dna?.identity.name ?? project.name, slug = slugOf(name);
  const out: Record<string, string> = {};
  const src = v.files, paths = Object.keys(src);
  const logo = paths.find((k) => k.endsWith("logo.svg")) ?? null;
  const pal = dna?.creative.palette, type = dna?.creative.typography;
  const description = one(dna?.identity.description ?? project.prompt);
  const pages = paths.filter((k) => k.endsWith(".html") && !k.includes("/"));
  const kit = paths.some((k) => k.endsWith("promis-chain.js"));
  const t = project.token, st = project.contracts?.staking, game = !!src["play.html"];

  // ---- the site itself ----
  for (const [k, c] of Object.entries(src)) out[k] = k.endsWith(".html") && !k.includes("/") ? enrichHead(c, { title: k === "index.html" ? name : `${name} · ${k === "play.html" ? "Play" : k === "docs.html" ? "Docs" : k.replace(".html", "")}`, description, theme: pal?.background ?? "#000000", icon: logo }) : c;
  if (pal && !out["404.html"]) out["404.html"] = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Not found · ${esc(name)}</title>
  <meta name="robots" content="noindex">${logo ? `\n  <link rel="icon" type="image/svg+xml" href="/${logo}">` : ""}
  <link rel="stylesheet" href="/brand/tokens.css">
  <style>
    html, body { height: 100%; margin: 0; }
    body { display: grid; place-items: center; background: var(--color-background); color: var(--color-text); font-family: var(--font-body); text-align: center; padding: 2rem; }
    h1 { font-family: var(--font-display); font-size: clamp(4rem, 18vw, 12rem); line-height: 0.9; margin: 0; letter-spacing: -0.04em; }
    p { color: var(--color-muted); margin: 1.5rem 0 2rem; }
    a { color: var(--color-text); text-underline-offset: 0.3em; }
    a:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 4px; }
  </style>
</head>
<body>
  <main>
    <h1>404</h1>
    <p>This page does not exist in ${esc(name)}.</p>
    <a href="/">Back to the start</a>
  </main>
</body>
</html>
`;
  out["robots.txt"] = "User-agent: *\nAllow: /\n";
  out["site.webmanifest"] = JSON.stringify({ name, short_name: name.slice(0, 12), description, start_url: ".", display: game ? "fullscreen" : "browser", background_color: pal?.background ?? "#000000", theme_color: pal?.background ?? "#000000", icons: logo ? [{ src: logo, sizes: "any", type: "image/svg+xml" }] : [] }, null, 2) + "\n";

  // ---- repository files ----
  out["package.json"] = JSON.stringify({ name: slug, version: `0.${v.n}.0`, private: true, description, scripts: { dev: "npx serve . -l 3000", deploy: "vercel --prod" } }, null, 2) + "\n";
  out["vercel.json"] = JSON.stringify({ cleanUrls: true, trailingSlash: false, headers: [
    { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] },
    { source: "/assets/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=3600, must-revalidate" }] },
  ] }, null, 2) + "\n";
  out[".gitignore"] = "node_modules\n.vercel\n.DS_Store\n.env\n.env.*\n";
  out[".editorconfig"] = "root = true\n\n[*]\nindent_style = space\nindent_size = 2\nend_of_line = lf\ncharset = utf-8\ntrim_trailing_whitespace = true\ninsert_final_newline = true\n";

  // ---- brand ----
  if (dna && pal && type) {
    out["brand/tokens.css"] = `/* ${name} design tokens. Generated from Project DNA revision ${dna.revision}. */\n:root {\n${Object.entries(pal).map(([k, c]) => `  --color-${k}: ${c};`).join("\n")}\n  --font-display: ${type.display};\n  --font-body: ${type.body};\n}\n`;
    out["brand/palette.json"] = JSON.stringify({ name, colorMode: dna.creative.colorMode ?? null, colors: pal, typography: { display: type.display, body: type.body } }, null, 2) + "\n";
    if (logo) out["brand/logo.svg"] = src[logo];
    out["brand/BRAND.md"] = `# ${name} brand

${dna.creative.artDirection}

## Colour${dna.creative.colorMode ? ` (${dna.creative.colorMode})` : ""}

| Role | Value |
| --- | --- |
${Object.entries(pal).map(([k, c]) => `| ${k} | \`${c}\` |`).join("\n")}

The same values are in \`brand/tokens.css\` as CSS custom properties and in \`brand/palette.json\`.

## Type

- Display: ${family(type.display)} (\`${type.display}\`)
- Body: ${family(type.body)} (\`${type.body}\`)
${type.notes ? `\n${type.notes}\n` : ""}
## Voice

${dna.creative.toneOfVoice}

## Layout

${dna.creative.layoutPrinciples.map((l) => `- ${l}`).join("\n")}

## Motion

${dna.creative.motionLanguage}
${dna.creative.signature ? `\n## Signature visual (${dna.creative.signature.technique})\n\n${dna.creative.signature.concept}\n` : ""}${dna.creative.prohibited.length ? `\n## Never\n\n${dna.creative.prohibited.map((l) => `- ${l}`).join("\n")}\n` : ""}`;
  }

  // ---- docs ----
  const row = (k: string) => `| \`${k}\` | ${PURPOSE[k.split("/").pop()!] ?? ""} | ${kb(out[k] ?? "")} |`;
  const order = (a: string, b: string) => (a.includes("/") === b.includes("/") ? a.localeCompare(b) : a.includes("/") ? 1 : -1);
  const scripts = (page: string) => [...(src[page] ?? "").matchAll(/<script[^>]+src=["'](?:\.\/)?([^"']+)["'][^>]*>/gi)].map((m) => `${m[1]}${/type=["']module["']/i.test(m[0]) ? " (module)" : ""}`);
  out["docs/ARCHITECTURE.md"] = `# Architecture

${name} is plain HTML, CSS and JavaScript. There is no build step and no framework: what is in this folder is what the browser runs.

## Files

| File | Purpose | Size |
| --- | --- | --- |
${[...paths, ...(out["404.html"] && !src["404.html"] ? ["404.html"] : [])].sort(order).map(row).join("\n")}

## Pages and script order

${pages.sort(order).map((p) => `- \`${p}\`: ${scripts(p).length ? scripts(p).map((s) => `\`${s}\``).join(", then ") : "no scripts"}`).join("\n")}
${game ? "\nThe marketing site (`index.html`, `styles.css`, `scene.js`, `script.js`) and the game (`play.html`, `game.css`, `game.js`) share nothing but the brand: either side can be changed without touching the other.\n" : ""}
## Conventions

- \`<html>\` gets the class \`js\` immediately and \`is-ready\` after load. Entrance animation keys off \`is-ready\`.
- Elements with \`data-reveal\` are hidden only under \`.js\` and shown when the script adds \`is-in\`. Without JavaScript everything is visible.
- State classes: \`is-open\`, \`is-active\`, \`is-hot\`.
- \`--scroll\`, \`--px\` and \`--py\` on \`<html>\` carry page progress and pointer position to CSS.
- All motion has a \`prefers-reduced-motion\` alternative.
${dna?.technical.outOfScope.length ? `\n## Not built yet\n\n${dna.technical.outOfScope.map((l) => `- ${l}`).join("\n")}\n` : ""}`;
  out["docs/CHANGELOG.md"] = `# Changelog\n\n${[...project.versions].reverse().map((x) => `## v${x.n}${x.n === v.n ? " (this export)" : ""} · ${day(x.at)}\n\n${x.summary}\n`).join("\n")}`;
  out["docs/DEPLOY.md"] = `# Deploy

## Vercel

\`\`\`bash
npm i -g vercel
vercel --prod
\`\`\`

\`vercel.json\` turns on clean URLs (${pages.filter((p) => p !== "index.html").map((p) => `\`/${p.replace(".html", "")}\``).join(", ") || "`/`"}), basic security headers and asset caching.

## Any static host

Upload the folder as it is. Netlify, Cloudflare Pages, GitHub Pages and S3 all work. \`404.html\` is picked up automatically by most of them.

## Local

\`\`\`bash
npm run dev
\`\`\`

Use a local server rather than opening the file directly, so module scripts${kit ? " and wallet extensions" : ""} work.

## After you have a domain

Add an Open Graph image (1200 by 630) and reference it with \`og:image\` using the full URL. It is not generated, because a share image needs your real domain.
`;
  if (dna?.decisions.length) out["docs/DECISIONS.md"] = `# Decisions\n\n${[...dna.decisions].reverse().map((d) => `## ${d.decision}\n\n${day(d.at)}. ${d.rationale}\n`).join("\n")}`;
  const next = project.advice?.next ?? [];
  if (next.length) out["docs/ROADMAP.md"] = `# Next phases\n\nRecommended by Promis on ${day(project.advice!.at)} from the project's state at that time.\n\n${next.map((n, i) => `## ${i + 1}. ${n.title}\n\n${n.why}\n\n> ${n.instruction}\n`).join("\n")}`;
  if (kit) {
    const uses = pages.map((p) => [p, [...new Set([...src[p].matchAll(/data-promis=["']([\w-]+)["']/g)].map((m) => m[1]))].sort()] as const).filter(([, b]) => b.length);
    out["docs/ONCHAIN.md"] = `# Onchain

Network: Robinhood Chain mainnet, chain id 4663. Explorer: ${EXPLORER}

All wallet and chain behaviour goes through two files: \`assets/js/promis.config.js\` (addresses) and \`assets/js/promis-chain.js\` (the kit). The pages only mark elements with \`data-promis\` attributes and the kit keeps them truthful: a value is read from chain or it is not shown.

## State

| | |
| --- | --- |
| Token | ${t ? `${t.name} (${t.symbol}) \`${t.address}\`` : "Not launched"} |
| Bonding curve | ${t ? `\`${t.curve}\`` : "Created at launch"} |
| Staking | ${st ? `\`${st.address}\` (stake ${st.stakingToken.symbol}, earn ${st.rewardsToken.symbol})` : "Not deployed"} |

## Bindings in use

${uses.length ? uses.map(([p, b]) => `- \`${p}\`: ${b.map((x) => `\`${x}\``).join(", ")}`).join("\n") : "No page uses a binding yet."}

## What is real

- Wallet connect, balances, live Uniswap v3 pools (pair, fee, TVL, price), ETH to token swaps.
- The token's Pons bonding curve: price, progress to graduation, buying.${st ? "\n- Staking: stake, unstake, claim and live totals against the deployed contract." : ""}

## What is not

Selling through the site, swaps that start from a token, volume and APR figures${st ? "" : ", staking"}. Trade and sell on the launchpad: ${PONS.site}
`;
  }
  if (t) {
    out["token/token.json"] = JSON.stringify({ chainId: 4663, name: t.name, symbol: t.symbol, address: t.address, curve: t.curve, deployer: t.deployer, launchTx: t.txHash, launchedAt: t.launchedAt, supply: "1000000000", launchpad: "Pons" }, null, 2) + "\n";
    out["token/TOKEN.md"] = `# ${t.name} (${t.symbol})\n\n| | |\n| --- | --- |\n| Network | Robinhood Chain (4663) |\n| Contract | \`${t.address}\` |\n| Bonding curve | \`${t.curve}\` |\n| Supply | 1,000,000,000 (fixed) |\n| Launched | ${day(t.launchedAt)} through Pons |\n| Creator | \`${t.deployer}\` |\n| Launch transaction | ${EXPLORER}/tx/${t.txHash} |\n\nThe contract address is the only reliable identifier for this token. Names and tickers can be copied by anyone.\n`;
  }
  if (st) { // the exact source and ABI of the contract the creator deployed
    out[STAKING.sourcePath] = STAKING.source;
    out["contracts/PromisStaking.abi.json"] = JSON.stringify(STAKING.abi, null, 2) + "\n";
    out["contracts/deployment.json"] = JSON.stringify({ chainId: 4663, contract: STAKING.name, ...st, compiler: STAKING.compiler, optimizerRuns: 200, evmVersion: "paris", sourceSha256: STAKING.sourceSha256 }, null, 2) + "\n";
    out["contracts/README.md"] = `# Contracts\n\nPromisStaking at \`${st.address}\` on Robinhood Chain. Stake ${st.stakingToken.symbol}, earn ${st.rewardsToken.symbol}. Owner: \`${st.owner}\`.\n\nTo verify on the block explorer: compiler ${STAKING.compiler}, optimizer on with 200 runs, EVM version paris, metadata hash none.\n\nThe contract has automated tests. It has not been independently audited.\n`;
  }
  { // the other templates the creator deployed: exact source, ABI and where each one lives
    const c = project.contracts ?? {}, more: [typeof NFT, string, unknown][] = [];
    if (c.nft) more.push([NFT, `${c.nft.name} (${c.nft.symbol}), an NFT collection of ${c.nft.maxSupply}. Owner: \`${c.nft.owner}\`.`, c.nft]);
    if (c.airdrop) more.push([AIRDROP, `An airdrop of ${c.airdrop.token.symbol} to ${c.airdrop.recipients} wallets. Owner: \`${c.airdrop.owner}\`.`, c.airdrop]);
    for (const v of c.vesting ?? []) more.push([VESTING, `"${v.label}": ${v.token.symbol} locked for \`${v.beneficiary}\`. It cannot be cancelled.`, v]);
    if (more.length) {
      const deployments: unknown[] = [];
      for (const [t, , d] of more) { out[t.sourcePath] = t.source; out[`contracts/${t.name}.abi.json`] = JSON.stringify(t.abi, null, 2) + "\n"; deployments.push({ chainId: 4663, contract: t.name, ...(d as object), compiler: t.compiler, optimizerRuns: 200, evmVersion: "paris", sourceSha256: t.sourceSha256 }); }
      out["contracts/deployments.json"] = JSON.stringify(deployments, null, 2) + "\n";
      out["contracts/README.md"] = `${out["contracts/README.md"] ?? "# Contracts\n"}\n${more.map(([t, text, d]) => `## ${t.name} at \`${(d as { address: string }).address}\`\n\n${text}\n`).join("\n")}\nTo verify any of these on the block explorer: compiler ${NFT.compiler}, optimizer on with 200 runs, EVM version paris, metadata hash none.\n\nThe contracts have automated tests. They have not been independently audited.\n`;
    }
  }
  const hype = project.advice?.hype;
  if (dna) out["marketing/COPY.md"] = `# Copy\n\n${hype?.tagline ? `**${hype.tagline}**\n\n` : ""}## What it is\n\n${dna.identity.description}\n\n## Who it is for\n\n${dna.identity.audience}\n\n## Why it matters\n\n${dna.identity.valueProposition}\n${dna.identity.goals.length ? `\n## Goals\n\n${dna.identity.goals.map((g) => `- ${g}`).join("\n")}\n` : ""}`;
  if (hype?.posts.length) out["marketing/LAUNCH_POSTS.md"] = `# Launch posts\n\nWritten by Promis on ${day(project.advice!.at)}. Check every post against the current state before publishing.\n\n${hype.posts.map((p, i) => `## ${i + 1}. ${p.platform === "telegram" ? "Telegram" : "X"}\n\n${p.text}\n`).join("\n")}`;
  if (dna) out[".promis/project-dna.json"] = JSON.stringify(dna, null, 2) + "\n";

  // ---- readme last: it indexes everything above ----
  const tree = Object.keys(out).concat("README.md").sort(order);
  const dirs = [...new Set(tree.filter((k) => k.includes("/")).map((k) => k.split("/")[0]))];
  const DIR: Record<string, string> = { assets: "what the pages load: styles, scripts, images", brand: "palette, type and logo as reusable tokens", docs: "architecture, changelog, deploy and decisions", marketing: "copy and launch posts", token: "the launched token", contracts: "deployed contract source, ABI and addresses", ".promis": "Project DNA: import this to keep building in Promis" };
  out["README.md"] = `# ${name}

${dna?.identity.description ?? project.prompt}

Built with Promis. Version ${v.n}, ${day(v.at)}. Plain HTML, CSS and JavaScript: no build step.

## Run

\`\`\`bash
npm run dev      # http://localhost:3000
npm run deploy   # vercel --prod
\`\`\`

## Structure

${pages.sort(order).map((p) => `- \`${p}\` ${PURPOSE[p] ? PURPOSE[p].toLowerCase() : ""}`).join("\n")}
${dirs.map((d) => `- \`${d}/\` ${DIR[d] ?? ""}`).join("\n")}

Start with \`docs/ARCHITECTURE.md\`${dna ? " and `brand/BRAND.md`" : ""}.
${t ? `\n## Token\n\n${t.name} (${t.symbol}) on Robinhood Chain: \`${t.address}\`. Details in \`token/\`.\n` : kit ? "\n## Token\n\nNot launched yet. The site is ready for it: after launch only `assets/js/promis.config.js` changes.\n" : ""}${st ? `\n## Staking\n\nPromisStaking at \`${st.address}\`. Source and ABI in \`contracts/\`. Tested, not audited.\n` : ""}
## Every file

\`\`\`
${tree.join("\n")}
\`\`\`
`;
  return out;
}

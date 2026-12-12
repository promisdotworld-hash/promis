import { ProjectDNA } from "./dna";
import { titleOf } from "./title";

/**
 * DEV FALLBACK GENERATOR. Runs only when no model credentials exist, and is labeled as such everywhere.
 * It is a deterministic procedural generator: real files, real preview, no intelligence.
 */
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const pick = <T,>(arr: T[], h: number, salt: number) => arr[(h >>> salt) % arr.length];

const DIRECTIONS = [
  { art: "Swiss editorial. Strict grid, oversized numerals, hairline rules, generous margins.", palette: { background: "#F3F1EC", surface: "#E7E4DC", text: "#141412", muted: "#6B6962", accent: "#D7381E" }, display: "Georgia, 'Times New Roman', serif", body: "'Helvetica Neue', Helvetica, Arial, sans-serif", layout: "ledger" },
  { art: "Brutalist terminal. Monospace everything, hard borders, dense information, no rounding.", palette: { background: "#0C0F0A", surface: "#151A12", text: "#E6F0DC", muted: "#8A9A7B", accent: "#C8F25A" }, display: "ui-monospace, 'SF Mono', Menlo, monospace", body: "ui-monospace, 'SF Mono', Menlo, monospace", layout: "terminal" },
  { art: "Soft poster. One enormous word, warm paper, a single saturated shape, playful rhythm.", palette: { background: "#FBEFD9", surface: "#F4E2BF", text: "#2B1B12", muted: "#7C6455", accent: "#2F5DFF" }, display: "'Arial Black', Impact, sans-serif", body: "Verdana, Geneva, sans-serif", layout: "poster" },
  { art: "Nocturne gallery. Deep ink background, thin serif titles, slow reveals, museum captions.", palette: { background: "#0E1016", surface: "#171A23", text: "#ECE8DF", muted: "#9A978F", accent: "#C9A66B" }, display: "'Iowan Old Style', Palatino, Georgia, serif", body: "'Avenir Next', Avenir, 'Segoe UI', sans-serif", layout: "ledger" },
  { art: "Field manual. Olive and bone, stencil caps, numbered procedures, utilitarian diagrams.", palette: { background: "#E9E6D8", surface: "#DAD6C3", text: "#1F2318", muted: "#5F6451", accent: "#4B5D2A" }, display: "'Arial Narrow', 'Helvetica Neue', sans-serif", body: "Georgia, serif", layout: "terminal" },
];

export function nameFrom(prompt: string): string {
  /* a brief that opens with its title ("# EMERALD ADVENTURE", "Tidewatch: a small town ...") is called by it */
  const first = prompt.trimStart().split(/\r?\n/)[0] ?? "", head = /^#+\s/.test(first) ? titleOf(first, "") : /^([^:.!?\n]{2,40}):\s/.exec(first)?.[1]?.trim();
  if (head) return titleOf(head);
  const quoted = prompt.match(/["“]([^"”]{2,30})["”]/)?.[1];
  if (quoted) return quoted;
  const called = prompt.match(/\b(?:called|named)\s+([A-Z][\w-]{1,20}(?:\s[A-Z][\w-]{1,20})?)/)?.[1];
  if (called) return called;
  const stop = new Set(["build", "create", "make", "design", "a", "an", "the", "for", "with", "and", "on", "of", "to", "me", "my", "website", "site", "page", "landing", "app", "platform", "complete", "new", "next", "generation", "i", "want"]);
  const words = prompt.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !stop.has(w));
  const w = words[0] ?? "untitled";
  return w[0].toUpperCase() + w.slice(1, 14);
}

export function fallbackDna(prompt: string, feedback = ""): ProjectDNA {
  const h = hash(prompt + "|" + feedback);
  const d = pick(DIRECTIONS, h, 3);
  const name = nameFrom(prompt);
  return ProjectDNA.parse({
    schema: 1, revision: 0,
    identity: {
      name, description: prompt.slice(0, 380).padEnd(8, "."), audience: "Not inferred. The dev fallback does not interpret audience.",
      valueProposition: "Not inferred by the dev fallback.", goals: ["Present the idea on a single page"], requiredFunctionality: ["Static sections", "Responsive layout"],
    },
    creative: {
      artDirection: d.art, toneOfVoice: "Plain and direct", palette: d.palette,
      typography: { display: d.display, body: d.body, notes: "System font stacks only" },
      layoutPrinciples: [`Layout archetype: ${d.layout}`, "One idea per section", "Large negative space"],
      motionLanguage: "Short entrance fades on scroll, disabled for reduced motion", prohibited: ["Purple gradients", "Glow cards"],
    },
    technical: { kind: "landing", framework: "Static HTML, CSS, JavaScript", integrations: [], outOfScope: ["Anything dynamic. No model is connected."] },
    structure: { pages: ["index"], sections: ["Opening", "Three statements", "Detail", "Closing"] },
    decisions: [{ at: new Date().toISOString(), decision: "Art direction chosen procedurally", rationale: "Dev fallback: selected by hashing the prompt, not by interpretation." }],
  });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function fallbackFiles(dna: ProjectDNA): Record<string, string> {
  const { name, description } = dna.identity;
  const p = dna.creative.palette, t = dna.creative.typography;
  const layout = dna.creative.layoutPrinciples[0]?.split(": ")[1] ?? "ledger";
  const sentences = description.split(/(?<=[.!?])\s+/).filter(Boolean);
  const lead = esc(sentences[0] ?? description);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}</title>
<link rel="stylesheet" href="assets/css/styles.css">
</head>
<body class="l-${layout}">
<header class="top"><a class="brand" href="#"><img src="assets/img/logo.svg" alt="" width="22" height="22"> ${esc(name)}</a><nav aria-label="Primary"><a href="#statements">Statements</a><a href="#detail">Detail</a><a href="#close">Contact</a></nav></header>
<main>
<section class="open"><p class="kicker">00 / Draft generated without a model</p><h1>${esc(name)}</h1><p class="lead">${lead}</p></section>
<section id="statements" class="three">
<article data-reveal><span>01</span><h2>What it is</h2><p>${lead}</p></article>
<article data-reveal><span>02</span><h2>Who it is for</h2><p>Connect a model provider and Promis will interpret the audience instead of leaving this blank.</p></article>
<article data-reveal><span>03</span><h2>What comes next</h2><p>Describe changes in the conversation. With a model connected, edits become targeted file changes.</p></article>
</section>
<section id="detail" class="detail" data-reveal><h2>Brief</h2><p>${esc(description)}</p></section>
<section id="close" class="close" data-reveal><h2>${esc(name)}.</h2><a class="btn" href="#">Begin</a></section>
</main>
<footer><small>${esc(name)}. Procedural draft.</small></footer>
<script src="assets/js/script.js"></script>
</body>
</html>`;
  const variants: Record<string, string> = {
    ledger: `.open{border-bottom:1px solid var(--text);padding:14vh 0 6vh}h1{font-size:clamp(3.5rem,14vw,12rem);font-weight:400;letter-spacing:-.04em;line-height:.9}.three{display:grid;grid-template-columns:repeat(3,1fr);border-bottom:1px solid var(--text)}.three article{padding:2.5rem 2rem 3rem 0;border-right:1px solid color-mix(in srgb,var(--text) 25%,transparent)}.three article+article{padding-left:2rem}.three article:last-child{border:0}.three span{color:var(--accent);font-size:3rem;font-family:var(--display)}`,
    terminal: `body{text-transform:none}.open{border:2px solid var(--text);padding:2rem;margin-top:2rem}h1{font-size:clamp(2.5rem,9vw,7rem);text-transform:uppercase;letter-spacing:-.02em;line-height:1}h1::after{content:"_";color:var(--accent);animation:blink 1s steps(1) infinite}.three{display:grid;grid-template-columns:repeat(3,1fr);gap:0;margin-top:-2px}.three article{border:2px solid var(--text);padding:1.5rem;margin-right:-2px}.three span{background:var(--accent);color:var(--bg);padding:.1rem .5rem}@keyframes blink{50%{opacity:0}}`,
    poster: `.open{min-height:80vh;display:grid;align-content:end;position:relative}.open::before{content:"";position:absolute;right:4vw;top:8vh;width:min(38vw,420px);aspect-ratio:1;border-radius:50%;background:var(--accent);z-index:-1}h1{font-size:clamp(4rem,19vw,17rem);line-height:.82;letter-spacing:-.05em;text-transform:uppercase}.three{display:grid;grid-template-columns:1fr 1fr 1fr;gap:1.25rem}.three article{background:var(--surface);padding:2rem;border-radius:1.5rem}.three article:nth-child(2){transform:translateY(2rem)}.three span{font-family:var(--display);color:var(--accent);font-size:2rem}`,
  };
  const css = `:root{--bg:${p.background};--surface:${p.surface};--text:${p.text};--muted:${p.muted};--accent:${p.accent};--display:${t.display};--body:${t.body}}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);color:var(--text);font-family:var(--body);line-height:1.55;padding:0 clamp(1.25rem,5vw,5rem)}
a{color:inherit}
h1,h2{font-family:var(--display)}
h2{font-size:1.35rem;margin:.75rem 0 .5rem}
.top{display:flex;justify-content:space-between;align-items:center;padding:1.5rem 0;font-size:.9rem}
.brand{display:flex;gap:.6rem;align-items:center;text-decoration:none;font-weight:700}
.top nav{display:flex;gap:1.75rem}.top nav a{text-decoration:none;color:var(--muted)}.top nav a:hover{color:var(--text)}
.kicker{font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:1.5rem}
.lead{max-width:38rem;font-size:1.2rem;color:var(--muted);margin-top:2rem}
.three p,.detail p{color:var(--muted)}
.detail{padding:8vh 0;max-width:46rem}
.close{padding:12vh 0;display:flex;justify-content:space-between;align-items:end;gap:2rem;flex-wrap:wrap}
.close h2{font-size:clamp(2.5rem,8vw,6rem);line-height:1;margin:0}
.btn{display:inline-block;background:var(--text);color:var(--bg);padding:1rem 2.25rem;text-decoration:none;font-weight:700}
.btn:hover{background:var(--accent)}
.btn:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
footer{padding:2rem 0;color:var(--muted);border-top:1px solid color-mix(in srgb,var(--text) 20%,transparent)}
[data-reveal]{opacity:0;transform:translateY(14px);transition:opacity .7s ease,transform .7s ease}[data-reveal].in{opacity:1;transform:none}
${variants[layout] ?? variants.ledger}
@media (max-width:760px){.three{grid-template-columns:1fr!important}.three article{border-right:0!important;padding-left:0!important;transform:none!important}.top nav{display:none}}
@media (prefers-reduced-motion:reduce){[data-reveal]{opacity:1;transform:none;transition:none}h1::after{animation:none}}`;
  const js = `const io=new IntersectionObserver((es)=>{for(const e of es){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}},{threshold:.15});
document.querySelectorAll("[data-reveal]").forEach((el)=>io.observe(el));`;
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" fill="none" stroke="${p.text}" stroke-width="2"/><rect x="8" y="8" width="8" height="8" fill="${p.accent}"/></svg>`;
  return { "index.html": html, "assets/css/styles.css": css, "assets/js/script.js": js, "assets/img/logo.svg": logo };
}

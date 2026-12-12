import { contrast, type ProjectDNA } from "./dna";
import { withLoaderWait } from "./loader-wait";
import type { Finding } from "./events";

/**
 * Static quality checks on generated files. Structured criteria, bounded, zero model cost.
 * Screenshot based visual review is roadmap and is not claimed here.
 */
/* A new game is the game alone until its creator asks for a marketing site. Until then index.html is this small fixed page that opens
   play.html: nothing is generated for it, and it is never shown as a page of its own (previews and the live site show the game). */
const STUB = 'data-promis-home="play"';
export const isHomeStub = (html: string | undefined) => !!html && html.length < 1500 && html.includes(STUB);
const escHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const homeStub = (name: string) => `<!doctype html>
<html lang="en" ${STUB}>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escHtml(name)}</title>
<meta http-equiv="refresh" content="0; url=play.html"><link rel="icon" href="assets/img/logo.svg"><script>location.replace("play.html" + location.search + location.hash)</script></head>
<body><main><h1>${escHtml(name)}</h1><p><a href="play.html">Play ${escHtml(name)}</a></p></main></body>
</html>
`;
/** When the marketing site arrives after the game, the game page gets its way back to it: two small links, styled on their own. */
export const withSiteLinks = (play: string) => play.replace(/<\/body>/i, `<nav class="pg-site-links" aria-label="Site" style="position:fixed;left:12px;bottom:10px;z-index:40;display:flex;gap:12px;font:600 12px/1 system-ui,sans-serif"><a href="index.html" style="color:#fff;opacity:.72;text-decoration:none;text-shadow:0 1px 3px #000">Home</a><a href="docs.html" style="color:#fff;opacity:.72;text-decoration:none;text-shadow:0 1px 3px #000">Docs</a></nav>\n</body>`);
export function validateFiles(files: Record<string, string>, dna: ProjectDNA | null): Finding[] {
  if (isHomeStub(files["index.html"]) && files["play.html"] != null) return validateFiles({ ...files, "index.html": files["play.html"], "play.html": files["play.html"] }, dna).map((f) => (f.file === "index.html" ? { ...f, file: "play.html" } : f)).filter((f, i, a) => a.findIndex((g) => g.message === f.message && g.file === f.file) === i && !/marketing site has no link/i.test(f.message));
  const out: Finding[] = [];
  const html = files["index.html"];
  if (!html || html.trim().length < 200) return [{ severity: "error", criterion: "Structure", message: "index.html is missing or empty", file: "index.html" }];
  if (!/<!doctype html>/i.test(html)) out.push({ severity: "warn", criterion: "Structure", message: "Missing doctype", file: "index.html" });
  if (!/<\/html>\s*$/i.test(html.trim())) out.push({ severity: "error", criterion: "Structure", message: "Document is not closed. Output was likely truncated.", file: "index.html" });
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) out.push({ severity: "error", criterion: "Responsiveness", message: "Missing viewport meta tag", file: "index.html" });
  if (!/<title>[^<]{2,}<\/title>/i.test(html)) out.push({ severity: "warn", criterion: "Structure", message: "Missing page title", file: "index.html" });
  if (!/<html[^>]+lang=/i.test(html)) out.push({ severity: "warn", criterion: "Accessibility", message: "html element has no lang attribute", file: "index.html" });
  if (!/<main[\s>]/i.test(html)) out.push({ severity: "warn", criterion: "Accessibility", message: "No main landmark", file: "index.html" });
  const h1 = (html.match(/<h1[\s>]/gi) || []).length;
  if (h1 !== 1) out.push({ severity: "warn", criterion: "Visual hierarchy", message: `Expected exactly one h1, found ${h1}`, file: "index.html" });
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((t) => !/\balt=/.test(t)).length;
  if (noAlt) out.push({ severity: "warn", criterion: "Accessibility", message: `${noAlt} image(s) without alt text`, file: "index.html" });
  const pages = Object.keys(files).filter((n) => n.endsWith(".html"));
  for (const page of pages) {
    const doc = files[page];
    if (page !== "index.html") {
      if (doc.trim().length < 200) { out.push({ severity: "error", criterion: "Structure", message: `${page} is missing or empty`, file: page }); continue; }
      if (!/<\/html>\s*$/i.test(doc.trim())) out.push({ severity: "error", criterion: "Structure", message: "Document is not closed. Output was likely truncated.", file: page });
      if (!/<meta[^>]+name=["']viewport["']/i.test(doc)) out.push({ severity: "error", criterion: "Responsiveness", message: "Missing viewport meta tag", file: page });
      const n = (doc.match(/<h1[\s>]/gi) || []).length;
      if (n !== 1) out.push({ severity: "warn", criterion: "Visual hierarchy", message: `Expected exactly one h1, found ${n}`, file: page });
    }
    for (const m of doc.matchAll(/<(?:link[^>]+href|script[^>]+src)=["']([^"']+)["']/gi)) {
      const ref = m[1];
      if (/^(https?:)?\/\//.test(ref) || ref.startsWith("data:")) continue;
      const key = ref.replace(/^\.\//, "");
      if (!(key in files)) out.push({ severity: "error", criterion: "Structure", message: `Referenced file does not exist: ${ref}`, file: page });
      else if (!files[key].trim()) out.push({ severity: "error", criterion: "Structure", message: "File is empty", file: key });
    }
    // Links between pages must lead somewhere.
    for (const m of doc.matchAll(/<a\b[^>]*href=["'](?:\.\/)?([\w-]+\.html)(?:#[^"']*)?["']/gi)) if (!(m[1] in files)) out.push({ severity: "error", criterion: "Structure", message: `Link to a page that does not exist: ${m[1]}`, file: page });
  }
  // A site with several pages: every planned page exists, and the home page links to it.
  if (dna && dna.technical.kind !== "game") for (const p of dna.structure.sitemap ?? []) {
    if (!(p.file in files)) out.push({ severity: "error", criterion: "Structure", message: `The page ${p.file} is planned but was not written`, file: p.file });
    else if (!new RegExp(`href=["'](?:\\./)?${p.file.replace(".", "\\.")}`, "i").test(html)) out.push({ severity: "error", criterion: "Structure", message: `The home page has no link to ${p.file}, so that page cannot be reached. Add it to the navigation.`, file: "index.html" });
  }
  if (files["play.html"] != null && !/href=["'](?:\.\/)?play\.html/i.test(html)) out.push({ severity: "error", criterion: "Structure", message: "The marketing site has no link to play.html, so the game cannot be reached", file: "index.html" });
  // A game on the engine: the page must offer the mount and a play button, and the game file must start the engine.
  const enginePath = Object.keys(files).find((n) => n.endsWith("promis-game.js")), gamePath = Object.keys(files).find((n) => n.endsWith("/game.js") || n === "game.js");
  if (enginePath && files["play.html"] != null) {
    const play = files["play.html"], gjs = gamePath ? files[gamePath] : "";
    if (!/id=["']game["']/.test(play)) out.push({ severity: "error", criterion: "Structure", message: 'play.html has no <div id="game"></div> for the engine to draw in', file: "play.html" });
    // A game written on the Kit draws its own title screen and starts itself; only a game on the engine's templates needs the play button and createGame.
    const onKit = /import\s*\{[^}]*\bkit\b[^}]*\}\s*from\s*["']\.\/promis-game\.js["']/.test(gjs) && !/createGame\s*\(/.test(gjs);
    if (!onKit && !/data-play/.test(play)) out.push({ severity: "error", criterion: "Structure", message: "play.html has no <button data-play>, so the game cannot be started", file: "play.html" });
    if (gamePath && !/<script[^>]+type=["']module["'][^>]*game\.js|<script[^>]+game\.js[^>]+type=["']module["']/i.test(play)) out.push({ severity: "error", criterion: "Structure", message: 'play.html must load the game with <script type="module" src="assets/js/game.js"></script>', file: "play.html" });
    if (gamePath && !onKit && (!/from\s*["']\.\/promis-game\.js["']/.test(gjs) || !/createGame\s*\(/.test(gjs))) out.push({ severity: "error", criterion: "Structure", message: 'game.js must import { createGame } from "./promis-game.js" and call createGame with the game config', file: gamePath });
    /* A game that asks for its own 3D models must use them: models that are made but never loaded cost money and leave the game in plain shapes. */
    if (gamePath && onKit) {
      let ids: string[] = []; try { const m = /\/\*\s*PROMIS_3D\s*(\{[\s\S]*?\})\s*\*\//.exec(gjs); if (m) ids = ((JSON.parse(m[1]).models ?? []) as { id?: unknown }[]).map((x) => String(x.id ?? "")).filter((x) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(x)); } catch { ids = []; }
      /* a model counts as loaded when its path is written out, or when the game builds the path (a loop over ids, a helper) and names the id somewhere */
      const dynamic = /assets\/3d\/\$\{|["'`]assets\/3d\/["'`]\s*\+|assets\/3d\/["'`]\s*\+/.test(gjs), named = (id: string) => new RegExp(`["'\`]${id.replace(/-/g, "\\-")}["'\`]`).test(gjs);
      const unused = ids.filter((id) => !gjs.includes(`assets/3d/${id}.glb`) && !(dynamic && named(id)));
      /* it runs either way: a model left unused is a quality note, never a reason to call the game broken */
      if (unused.length) out.push({ severity: "warn", criterion: "Craft", message: `game.js asks for its own 3D models but never loads ${unused.length === ids.length ? "any of them" : "some of them"} (${unused.join(", ")}): load each one with kit.character({ model: "assets/3d/<id>.glb", fallback }) or kit.model("assets/3d/<id>.glb", { height, fallback }) and use it for that thing in the game instead of plain shapes`, file: gamePath });
      const shapes = (gjs.match(/new\s+(?:THREE\.)?(?:Box|Cone|Cylinder|Sphere|Capsule)Geometry/g) || []).length, loads = (gjs.match(/kit\.(?:model|character)\s*\(/g) || []).length;
      if (shapes > 12 && shapes > loads * 3) out.push({ severity: "warn", criterion: "Craft", message: `The world is built mostly from plain shapes (${shapes} boxes, cones and spheres against ${loads} models)`, file: gamePath });
    }
    { /* a stylesheet rule that sizes every canvas (canvas { ... } or #game canvas { ... }) also stretches a minimap or any other canvas the
         game makes over the whole screen: the game is hidden from the first frame. A second canvas needs its own size. */
      const css = Object.entries(files).filter(([k]) => k.endsWith(".css")).map(([, v]) => v).join("\n"), extra = (gjs.match(/createElement\(\s*["']canvas["']\s*\)|\(\s*["']canvas["']\s*,/g) || []).length;
      const broad = /(^|[}\s,])(#[\w-]+\s+)?canvas\s*\{[^}]*(width\s*:\s*100%|height\s*:\s*100%|inset\s*:\s*0)/m.test(css);
      if (gamePath && extra && broad) out.push({ severity: "error", criterion: "Structure", message: "game.css sizes every canvas to the full screen (a rule like `canvas { width: 100% }` or `#game canvas { ... }`), and game.js makes canvases of its own (a minimap, a meter): those are stretched over the game and hide it. Size only the game's view that way (the kit's own canvas, e.g. `#game > canvas:first-child`) and give each extra canvas its own class with its own small size and place.", file: Object.keys(files).find((k) => k.endsWith(".css")) }); }
    if (gamePath && /from\s*["']https?:/.test(gjs)) out.push({ severity: "error", criterion: "Structure", message: "game.js must not import other libraries: the engine provides three.js as game.THREE", file: gamePath });
    if (gamePath && gjs.trim() && (gjs.match(/[{(\[]/g) || []).length !== (gjs.match(/[})\]]/g) || []).length) out.push({ severity: "warn", criterion: "Structure", message: "Brackets in game.js do not balance. The file may be truncated.", file: gamePath });
  }
  const cssName = Object.keys(files).find((n) => n.endsWith("styles.css")) ?? Object.keys(files).find((n) => n.endsWith(".css")) ?? "styles.css";
  const css = files[cssName] ?? "";
  if (css) {
    const open = (css.match(/{/g) || []).length, close = (css.match(/}/g) || []).length;
    if (open !== close) out.push({ severity: "error", criterion: "Structure", message: "Unbalanced braces in stylesheet. Output was likely truncated.", file: cssName });
    if (!/@media/.test(css)) out.push({ severity: "warn", criterion: "Responsiveness", message: "No media queries found", file: cssName });
    if (!/prefers-reduced-motion/.test(css) && /animation|transition/.test(css)) out.push({ severity: "warn", criterion: "Motion quality", message: "Motion without a reduced motion alternative", file: cssName });
  }
  // Contract check: if the stylesheet hides content until a state class is added, some script must add that class.
  const stateClasses = [...css.matchAll(/\[data-reveal\]\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
  const allJs = Object.entries(files).filter(([n]) => n.endsWith(".js") && !n.includes("promis")).map(([, c]) => c).join("\n");
  const scriptName = Object.keys(files).find((n) => n.endsWith("script.js"));
  if (stateClasses.length && scriptName && !stateClasses.some((c) => allJs.includes(c)))
    out.push({ severity: "error", criterion: "Component consistency", message: `Content with data-reveal stays hidden: the stylesheet shows it with the class "${stateClasses[0]}" but the script never adds that class. The script must add "${stateClasses[0]}" to [data-reveal] elements as they enter the viewport.`, file: scriptName });
  for (const [name, js] of Object.entries(files)) {
    if (!name.endsWith(".js") || !js) continue;
    if (/^\s*(import|export)\s/m.test(js)) { // ES module: cannot be checked with Function, so check it is closed
      const o = (js.match(/{/g) || []).length, c = (js.match(/}/g) || []).length;
      if (Math.abs(o - c) > 2) out.push({ severity: "error", criterion: "Structure", message: "Module looks truncated (unbalanced braces)", file: name });
      continue;
    }
    try { new Function(js); } catch (e) { out.push({ severity: "error", criterion: "Structure", message: `Script does not parse: ${(e as Error).message}`, file: name }); }
  }
  if (dna) {
    const { background, text, muted } = dna.creative.palette;
    const c1 = contrast(background, text), c2 = contrast(background, muted);
    if (c1 < 4.5) out.push({ severity: "error", criterion: "Accessibility", message: `Text contrast ${c1.toFixed(1)}:1 is below 4.5:1` });
    if (c2 < 3) out.push({ severity: "warn", criterion: "Accessibility", message: `Muted text contrast ${c2.toFixed(1)}:1 is below 3:1` });
  }
  if (!out.length) out.push({ severity: "info", criterion: "Structure", message: "All static checks passed" });
  return out;
}

/**
 * Runtime inspector. Injected into a review copy of the preview so the page is judged while it actually runs in a browser:
 * script errors, content that never becomes visible, sideways overflow. It scrolls the page like a visitor and reports to the Lab.
 */
const INSPECTOR = (nonce: string, checkText: boolean) => `<script>(function(){
var errors=[];window.addEventListener("error",function(e){errors.push(String(e.message||"Script error").slice(0,160));});
window.addEventListener("unhandledrejection",function(e){errors.push(String((e.reason&&e.reason.message)||e.reason||"Unhandled rejection").slice(0,160));});
function skip(el){for(var n=el;n&&n.nodeType===1;n=n.parentElement){var c=getComputedStyle(n);if(n.hasAttribute("data-act"))return true;if(n.hidden||n.getAttribute("aria-hidden")==="true"||c.display==="none"||c.visibility==="hidden"||c.pointerEvents==="none"||/sr-only|visually-hidden/.test(n.className&&n.className.baseVal===undefined?n.className:""))return true;if(n.tagName==="DIALOG"&&!n.open)return true;}return false;}
function visible(el){var r=el.getBoundingClientRect();if(r.width<2||r.height<2)return false;var o=1;for(var n=el;n&&n.nodeType===1;n=n.parentElement){var c=getComputedStyle(n);o*=parseFloat(c.opacity);if(n!==el&&/hidden|clip/.test(c.overflow+c.overflowX+c.overflowY)){var a=n.getBoundingClientRect();if(r.bottom<=a.top+1||r.top>=a.bottom-1||r.right<=a.left+1||r.left>=a.right-1)return false;}}return o>0.08;}
function run(){
var all=${checkText}?[].slice.call(document.querySelectorAll("h1,h2,h3,p,li,blockquote,figcaption,dt,dd,td,th")).filter(function(el){return el.textContent.trim().length>3&&!skip(el);}):[];
var seen=new Set(),inView=new Set(),step=0,max=Math.min(30,Math.ceil(document.documentElement.scrollHeight/(innerHeight*0.6)));
function sample(){all.forEach(function(el){var r=el.getBoundingClientRect(),m=r.top+r.height/2;if(m>0&&m<innerHeight){inView.add(el);if(visible(el))seen.add(el);}});}
function report(left){var hidden=left.slice(0,6).map(function(el){return el.tagName.toLowerCase()+": "+el.textContent.trim().replace(/\\s+/g," ").slice(0,60);});
var data={promisReview:"${nonce}",errors:errors.slice(0,5),hidden:hidden,overflowX:document.documentElement.scrollWidth>innerWidth+4,width:innerWidth,checked:all.length};window.__promisReview=data;parent.postMessage(data,"*");}
// Second look: anything not seen during the scroll gets brought to the middle of the screen and given time to animate in.
function recheck(list,i,left){if(i>=list.length){scrollTo(0,0);return report(left);}var el=list[i];el.scrollIntoView({block:"center"});setTimeout(function(){if(!visible(el))left.push(el);recheck(list,i+1,left);},1700);}
function next(){sample();if(step++<max){scrollTo(0,step*innerHeight*0.6);setTimeout(next,520);}else{var unseen=all.filter(function(el){return inView.has(el)&&!seen.has(el);});recheck(unseen.slice(0,8),0,[]);}}
setTimeout(next,1300);}
if(document.readyState==="complete")run();else{var t=setTimeout(run,5000);addEventListener("load",function(){clearTimeout(t);run();});}
})();</script>`;

/** Inline local css and js into one document for the sandboxed preview iframe. With `inspect`, the runtime inspector is added. */
/** Pages of a project, home first. */
export const pagesOf = (files: Record<string, string>) => Object.keys(files).filter((n) => n.endsWith(".html") && !n.includes("/") && !(n === "index.html" && isHomeStub(files[n]))).sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)));

/**
 * One self contained document for the sandboxed preview. Links between the project's own pages cannot navigate inside
 * a srcdoc frame, so they are reported to the Lab (which swaps the page) with a per mount nonce.
 */
const LOCAL_IMPORT = /(\bfrom\s*|\bimport\s*)(["'])(\.{1,2}\/[^"']+\.js)\2/g;
const resolveRel = (from: string, rel: string) => { const parts = from.split("/").slice(0, -1); for (const seg of rel.split("/")) { if (seg === "..") parts.pop(); else if (seg !== ".") parts.push(seg); } return parts.join("/"); };
/** Runs in the frame: each project module becomes a blob: URL (its own imports first), then the entry is imported. */
const MODULE_BOOT = (id: string) => `(function(){var S=JSON.parse(document.getElementById(${JSON.stringify(id)}).textContent),F=S.files,U={};function res(f,r){var a=f.split("/");a.pop();r.split("/").forEach(function(s){if(s==="..")a.pop();else if(s!==".")a.push(s);});return a.join("/");}function url(p,seen){if(U[p])return U[p];var c=F[p].replace(/(\\bfrom\\s*|\\bimport\\s*)(["'])(\\.{1,2}\\/[^"']+\\.js)\\2/g,function(m,a,q,r){var t=res(p,r);if(F[t]==null||seen.indexOf(t)>=0)return m;return a+q+url(t,seen.concat(p))+q;});return U[p]=URL.createObjectURL(new Blob([c],{type:"text/javascript"}));}import(url(S.entry,[])).catch(function(e){setTimeout(function(){throw e;});});})();`;
const b64 = (t: string) => { const bytes = new TextEncoder().encode(t); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
export function composePreview(files: Record<string, string>, inspect?: { nonce: string; checkText: boolean }, page = "index.html", nav?: string, o: { construct?: boolean; /** a world already watched building: it opens as built (no animation), still with no loading screen */ instant?: boolean } = {}): string {
  if (page === "index.html" && isHomeStub(files["index.html"]) && files["play.html"] != null) page = "play.html";
  let html = files[page] ?? files["index.html"] ?? "";
  html = html.replace(/<link[^>]+href=["'](?:\.\/)?([^"']+\.css)["'][^>]*>/gi, (m, p) => (files[p] != null ? `<style>${files[p]}</style>` : m));
  /* A module and the project files it imports run from blob: URLs made inside the frame. 12 Dec 2026: they were data: URLs, and the engine
     (3.4 MB) then had a 4.5 MB address: every stack the browser keeps (each error, each warning, each frame of a trace) holds a copy of it.
     A world's frame grew past 3 GB in two seconds and every phone tab closed; a blob: address is forty characters. */
  let mods = 0;
  html = html.replace(/<script[^>]+src=["'](?:\.\/)?([^"']+\.js)["'][^>]*>\s*<\/script>/gi, (m, p) => { if (files[p] == null) return m; const mod = /type=["']module["']/i.test(m); if (!mod) return `<script>${files[p].replace(/<\/script/gi, "<\\/script")}</script>`;
    const need: Record<string, string> = {}, walk = (f: string) => { if (need[f] != null || files[f] == null) return; need[f] = files[f]; for (const r of files[f].matchAll(LOCAL_IMPORT)) walk(resolveRel(f, r[3])); }; walk(p);
    const id = `pk-mod-${mods++}`; return `<script type="application/json" id="${id}">${JSON.stringify({ entry: p, files: need }).replace(/</g, "\\u003c")}</script><script>${MODULE_BOOT(id)}</script>`; });
  html = html.replace(/(<img[^>]+src=["'])(?:\.\/)?([^"']+\.svg)(["'])/gi, (m, a, p, c) => (files[p] != null ? `${a}data:image/svg+xml;utf8,${encodeURIComponent(files[p])}${c}` : m));
  const head = (tag: string) => { html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + tag) : tag + html; };
  if (o.construct) head(`<style>:root{color-scheme:dark}html,body{background:transparent!important}</style><script>globalThis.PROMIS_CONSTRUCT=${o.instant ? "false" : "true"};globalThis.__PROMIS_NO_LOADER=true;var PROMIS_BENIGN=/pointer ?lock|ResizeObserver|play\(\) request|AbortError|NotAllowedError|user gesture|The user aborted/i;addEventListener("error",function(e){if(PROMIS_BENIGN.test(String(e.message)))return;try{parent.postMessage({type:"promis-frame-error",message:String(e.message||"the world could not start").slice(0,240)},"*")}catch(x){}});addEventListener("unhandledrejection",function(e){if(PROMIS_BENIGN.test(String(e.reason&&e.reason.message||e.reason)))return;try{parent.postMessage({type:"promis-frame-error",message:String(e.reason&&e.reason.message||e.reason||"the world could not start").slice(0,240)},"*")}catch(x){}})</script>`); /* the creator's horizon shows through until the first frame paints, never black */ /* the world itself is the progress: no loading screen over it */ /* a new world builds itself in front of the creator (engine: pkConstruction) */
  if (nav) head(`<script>document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;if(!a)return;var m=/^(?:\\.\\/)?([\\w-]+\\.html)(#.*)?$/.exec(a.getAttribute("href")||"");if(!m)return;e.preventDefault();parent.postMessage({promisNav:${JSON.stringify(nav)},page:m[1],hash:m[2]||""},"*");},true);</script>`);
  if (inspect) head(`<script>globalThis.__PROMIS_NO_LOADER=true</script>` + INSPECTOR(inspect.nonce, inspect.checkText)); else if (!o.construct) html = withLoaderWait(html); /* construct: the world paints itself over the creator's horizon, no dark wait */ // automatic checks look at the game itself, not the loading screen
  return html;
}

/* FREE MODE EYES (12 Dec 2026, the owner, after another studio's model built a better racer in 29 minutes: "ja kör").
   Before a round the game is run for real in a headless browser on the server: its title screen, the game a few seconds after play is
   pressed with the throttle held, a moment later while steering, and the same game on a phone after a tap. Every error it throws or logs
   is kept. The model gets the pictures and the errors with its own file, so it fixes what it can see instead of what it imagines.
   The browser draws in software, so the pictures are true to what is drawn but not to how fast: frame rate is not judged here. */
import type { Browser, Page, KeyInput } from "puppeteer-core";

export interface Look { shots: { label: string; mediaType: "image/jpeg"; data: string }[]; errors: string[]; ms: number }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Presses the game's own start: the first button or clickable thing whose text says play, start, race, go or begin; else a click in the middle. */
const pressPlay = async (p: Page, touch: boolean) => {
  const hit = await p.evaluate(() => { const re = /\b(play|start|race|go|begin|tap|press)\b/i, els = [...document.querySelectorAll("button, [role=button], a, div, span")] as HTMLElement[];
    const el = els.find((e) => re.test(e.textContent || "") && (e.textContent || "").length < 40 && e.offsetParent !== null); if (el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } return null; }).catch(() => null);
  const vp = p.viewport() ?? { width: 960, height: 540 }, x = hit?.x ?? vp.width / 2, y = hit?.y ?? vp.height / 2;
  if (touch) await p.touchscreen.tap(x, y).catch(() => {}); else await p.mouse.click(x, y).catch(() => {});
};
const shot = async (p: Page, label: string, out: Look["shots"]) => { try { const b = await p.screenshot({ type: "jpeg", quality: 60, encoding: "base64" }); out.push({ label, mediaType: "image/jpeg", data: String(b) }); } catch {} };

export async function lookAt(html: string, o: { launch?: () => Promise<Browser>; settle?: number } = {}): Promise<Look> {
  const t0 = Date.now(), shots: Look["shots"] = [], errors: string[] = [], settle = o.settle ?? 3500;
  const launch = o.launch ?? (await import("@/lib/shots")).launch; const browser = await launch();
  const watch = (p: Page, where: string) => { p.on("pageerror", (e) => errors.push(`${where}: ${String((e as Error)?.message ?? e).slice(0, 240)}`)); p.on("console", (m) => { if (m.type() === "error") errors.push(`${where} console: ${m.text().slice(0, 240)}`); }); };
  try {
    const d = await browser.newPage(); watch(d, "computer"); await d.setViewport({ width: 960, height: 540 });
    await d.setContent(html, { waitUntil: "domcontentloaded", timeout: 30000 }).catch((e) => errors.push(`computer: the page did not load (${String(e).slice(0, 120)})`)); await wait(settle); await shot(d, "computer, title screen", shots);
    await pressPlay(d, false); for (const k of ["KeyW", "ArrowUp"] as KeyInput[]) await d.keyboard.down(k).catch(() => {}); await wait(settle); await shot(d, "computer, 3 s after play with the throttle held", shots);
    await d.keyboard.down("ArrowLeft").catch(() => {}); await wait(1500); await d.keyboard.up("ArrowLeft").catch(() => {}); await d.keyboard.down("Space").catch(() => {}); await wait(1500); await shot(d, "computer, a few seconds later, steering left then Space", shots);
    for (const k of ["KeyW", "ArrowUp", "Space"] as KeyInput[]) await d.keyboard.up(k).catch(() => {}); await d.close().catch(() => {});
    const m = await browser.newPage(); watch(m, "phone"); await m.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await m.setContent(html, { waitUntil: "domcontentloaded", timeout: 30000 }).catch((e) => errors.push(`phone: the page did not load (${String(e).slice(0, 120)})`)); await wait(settle); await pressPlay(m, true); await wait(settle); await shot(m, "phone in landscape, after tapping play", shots); await m.close().catch(() => {});
  } finally { await browser.close().catch(() => {}); }
  return { shots, errors: [...new Set(errors)].slice(0, 20), ms: Date.now() - t0 };
}

/** What the model is told about the run, beside the pictures. */
export const lookLine = (l: Look) => `This is your current game as it really ran a moment ago in a browser (software rendering, so judge the picture, not the speed). The pictures, in order: ${l.shots.map((s, i) => `${i + 1}) ${s.label}`).join("; ")}.\n${l.errors.length ? `It threw or logged these errors, fix every one:\n- ${l.errors.join("\n- ")}` : "It threw no errors."}\nLook hard at the pictures: anything that looks empty, broken, flat, unlit, cut off, off screen or ugly, a control the phone cannot reach, text that overlaps; fix it, then make it better.`;

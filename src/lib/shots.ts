import type { Browser } from "puppeteer-core";

/**
 * Pictures of a built page, taken by a real headless browser on the server, so the model can look at what it made.
 * On Vercel the browser comes from @sparticuz/chromium. Elsewhere set PROMIS_CHROME_PATH to a Chrome or Chromium binary.
 */
export interface Shot { label: string; width: number; data: string } // base64 JPEG
export async function launch(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default, local = process.env.PROMIS_CHROME_PATH;
  if (local) return puppeteer.launch({ executablePath: local, headless: true, protocolTimeout: 240000, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }); /* software WebGL, as on the server, so a game is really played */
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, args: chromium.args });
}
export const shotsAvailable = () => !!process.env.PROMIS_CHROME_PATH || !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME;

/** Renders one HTML document at desktop and phone width and returns the page in screen sized pieces, top to bottom. */
export async function capture(html: string, opts: { desktopTiles?: number; phoneTiles?: number } = {}): Promise<Shot[]> {
  const browser = await launch();
  try { return await captureWith(browser, html, opts); } finally { await browser.close().catch(() => {}); }
}
/** The same, in a browser that is already open. */
export async function captureWith(browser: Browser, html: string, opts: { desktopTiles?: number; phoneTiles?: number } = {}): Promise<Shot[]> {
  const shots: Shot[] = [];
  {
    for (const v of [{ label: "desktop", width: 1440, height: 1000, tiles: opts.desktopTiles ?? 3 }, { label: "phone", width: 390, height: 844, tiles: opts.phoneTiles ?? 2 }]) {
      const page = await browser.newPage();
      await page.setViewport({ width: v.width, height: v.height, deviceScaleFactor: 1 });
      // Reduced motion: scroll reveals show at once and animations rest in their final state, so a still picture shows the whole design.
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await page.setContent(html, { waitUntil: "load", timeout: 20000 }).catch(() => {});
      await page.waitForNetworkIdle({ idleTime: 500, timeout: 8000 }).catch(() => {}); // fonts and libraries from their CDNs
      await new Promise((r) => setTimeout(r, 1200));
      const total = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)).catch(() => v.height);
      const tiles = Math.max(1, Math.min(v.tiles, Math.ceil(total / v.height)));
      for (let i = 0; i < tiles; i++) {
        const y = tiles === 1 ? 0 : Math.round((i * Math.max(0, total - v.height)) / (tiles - 1)); // spread over the page: top, middle, bottom
        await page.evaluate((top) => window.scrollTo(0, top), y); await new Promise((r) => setTimeout(r, 250));
        const buf = await page.screenshot({ type: "jpeg", quality: 62 });
        shots.push({ label: `${v.label}, ${tiles === 1 ? "whole page" : i === 0 ? "top" : i === tiles - 1 ? "bottom" : "middle"}`, width: v.width, data: Buffer.from(buf).toString("base64") });
      }
      await page.close();
    }
  }
  return shots;
}

/** A game page shows nothing of itself until the engine's loading screen is up: a tiny style in the head keeps the page dark from the very
 *  first paint (no flash of the start card while the engine is still downloading). The engine lifts it the moment its loading screen is
 *  on the page; if the engine never arrives the page shows itself after 9 seconds anyway. Pages that are not games are left alone. */
export const LOADER_WAIT = `<style id="pl-wait">html.pl-wait,html.pl-wait body{background:#08070c!important}html.pl-wait body>*{visibility:hidden!important}</style><script>document.documentElement.classList.add("pl-wait");setTimeout(function(){document.documentElement.classList.remove("pl-wait")},9000)</script>`;
const GAME_PAGE = /id=["']game["']|data-play|promis-game\.js|["'][^"']*\bgame\.js["']/i;
export function withLoaderWait(html: string): string {
  if (!GAME_PAGE.test(html) || html.includes('id="pl-wait"')) return html;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + LOADER_WAIT) : LOADER_WAIT + html;
}

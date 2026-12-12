/** Promis's own channels and the $PROMIS buy link (its launchpad page; NEXT_PUBLIC_PROMIS_BUY_URL overrides it). Icons: Simple Icons (CC0). */
export const SOCIAL = { discord: "https://discord.gg/ZB8xuu2g4", x: "https://x.com/PromisRH" } as const;
export const BUY_URL = (process.env.NEXT_PUBLIC_PROMIS_BUY_URL || "https://ponsfamily.com/launchpad/0xaeb60473d69b26ef599356799a21a572b7a85490").trim();
const DISCORD = "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z";
const X = "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z";
export function SocialIcon({ name, size = 16 }: { name: "discord" | "x"; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={name === "discord" ? DISCORD : X} /></svg>;
}
/** round icon buttons for the header; className picks the look (hud-pill in the header) */
export function BuyToken({ className = "btn btn-sm btn-solid" }: { className?: string }) {
  return BUY_URL ? <a href={BUY_URL} target="_blank" rel="noopener noreferrer" className={`${className} inline-flex items-center gap-1.5`}><img src="/brand/promis.png" alt="" aria-hidden width={16} height={16} className="h-4 w-4 shrink-0 rounded-full" />Buy $PROMIS</a> /* eslint-disable-line @next/next/no-img-element */ : null;
}
export function SocialLinks({ className = "", size = 15, buy = true }: { className?: string; size?: number; buy?: boolean }) {
  return (
    <>
      <a href={SOCIAL.discord} target="_blank" rel="noopener noreferrer" aria-label="Promis on Discord" title="Discord" className={className}><SocialIcon name="discord" size={size} /></a>
      <a href={SOCIAL.x} target="_blank" rel="noopener noreferrer" aria-label="Promis on X" title="X" className={className}><SocialIcon name="x" size={size - 1} /></a>
      {buy && <BuyToken />}
    </>
  );
}

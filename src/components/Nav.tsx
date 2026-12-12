import Link from "next/link";
import { Wordmark } from "./Mark";
import { WalletButton } from "./WalletButton";

/** The top of every page. On a phone only the wordmark stays up here: getting around happens in the tab bar at the bottom. */
export function Nav() {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-[var(--pad)] pb-6 pt-[calc(1.5rem+var(--sat))]">
      <Link href="/" className="pointer-events-auto" aria-label="Promis home"><Wordmark /></Link>
      <div className="pointer-events-auto hidden items-center gap-5 lg:flex">
        <Link href="/games" className="label transition-colors duration-200 hover:text-ink">Games</Link>
        <Link href="/showcase" className="label transition-colors duration-200 hover:text-ink">Showcase</Link>
        <Link href="/projects" className="label transition-colors duration-200 hover:text-ink">Projects</Link>
        <WalletButton className="label inline-flex items-center gap-2 transition-colors duration-200 hover:text-ink" />
      </div>
    </header>
  );
}

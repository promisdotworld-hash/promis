import Link from "next/link";
import { Mark } from "@/components/Mark";

/** A wrong address. Said plainly, with the two places worth going instead. */
export default function NotFound() {
  return (
    <main className="grid min-h-[100svh] place-items-center px-[var(--pad)] pb-bar pt-[calc(var(--top)+var(--sat))] text-center">
      <div className="grid place-items-center">
        <span className="bob text-dim"><Mark size={56} /></span>
        <p className="mt-8 font-mono text-xs text-faint">404</p>
        <h1 className="display mt-3 text-[clamp(2.4rem,6vw,4.5rem)]">This world does <em>not exist.</em></h1>
        <p className="mt-4 max-w-sm text-dim">Not yet, anyway. The address is wrong, or the world was taken down by its creator.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2"><Link href="/create" className="btn btn-lg btn-solid">Build it yourself</Link><Link href="/games" className="btn btn-lg btn-ghost">Play something</Link></div>
      </div>
    </main>
  );
}

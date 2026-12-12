"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount, openAuth, openBuy } from "@/lib/account";

/** Account control: sign in when signed out, credits and menu when signed in. Kept under its old name so every header picks it up. */
export function WalletButton({ className = "btn btn-sm" }: { className?: string }) {
  const { account, loaded, logout } = useAccount();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; addEventListener("mousedown", off); return () => removeEventListener("mousedown", off); }, [open]);
  if (!loaded) return <span className={`${className} opacity-0`} aria-hidden="true">Sign in</span>;
  if (!account) return <button className={className} onClick={() => openAuth(() => location.reload())}>Sign in</button>;
  return (
    <div ref={ref} className="relative">
      <button className={className} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}><span className="font-mono">{account.balance} cr</span><span className="h-1.5 w-1.5 rotate-45 bg-ink" /><span className="max-w-[9rem] truncate">{account.label}</span></button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-line bg-deep p-1.5 shadow-2xl">
          <div className="px-3 py-2"><div className="label">Balance</div><div className="mt-1 font-mono text-lg text-ink">{account.balance} credits</div></div>
          <button role="menuitem" className="tab w-full justify-start" onClick={() => { setOpen(false); openBuy(); }}>Buy credits</button>
          <a role="menuitem" className="tab w-full justify-start" href="/projects">Projects</a>
          <button role="menuitem" className="tab w-full justify-start" onClick={() => logout().then(() => location.reload())}>Sign out</button>
        </div>
      )}
    </div>
  );
}

"use client";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { WorldCard } from "@/components/world/WorldCard";
import { useCommunity } from "@/lib/useWorlds";

/** Showcase: what creators have published with Promis. Each card opens its sheet; the game itself lives on its own link. */
export default function Showcase() {
  const items = useCommunity();
  return (
    <main className="pane-in mx-auto min-h-[100svh] w-full max-w-[1400px] px-[var(--pad)] pb-bar pt-[calc(var(--top)+var(--sat)+1.25rem)] lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="h-page">Built by <em>creators.</em></h1><p className="sub mt-2 max-w-lg">Projects made with Promis and published by the people who made them. Open one, play it, or remix it into your own where its creator allows it.</p></div>
        <Link href="/create" className="btn btn-solid"><Icon name="wand" size={16} />Build yours</Link>
      </div>
      {!items && <ul className="mt-9 grid grid-cols-2 gap-x-3.5 gap-y-7 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <li key={i}><div className="skel aspect-[16/10] rounded-[var(--r-card)]" /><div className="skel mt-3 h-3 w-2/3 rounded" /></li>)}</ul>}
      {items && items.length > 0 && <ul className="mt-9 grid grid-cols-2 gap-x-3.5 gap-y-7 lg:grid-cols-3 xl:grid-cols-4">{items.map((w, i) => <li key={w.id}><WorldCard w={w} eager={i < 4} /></li>)}</ul>}
      {items?.length === 0 && (
        <div className="surface mt-9 grid place-items-center gap-3 px-6 py-20 text-center">
          <h2 className="h-sec">The shelf is empty</h2>
          <p className="sub max-w-sm">Nothing is published yet. The first game to go live shows up here, and it could be yours.</p>
          <Link href="/create" className="btn btn-solid mt-2">Build a world</Link>
        </div>
      )}
    </main>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { WORLDS, fromShowcase, type World } from "@/lib/catalog";
import { openBuy, openWorld, useAccount } from "@/lib/account";
import type { ShowcaseItem } from "@/lib/showcase";

type Hit = { key: string; group: string; title: string; sub: string; img?: string; icon?: string; run: () => void };

/** Search everything from the keyboard: worlds to play, your own projects, what creators have published, and the few actions worth a shortcut. */
export function Search() {
  const router = useRouter(); const { account } = useAccount();
  const [open, setOpen] = useState(false); const [q, setQ] = useState(""); const [sel, setSel] = useState(0);
  const [projects, setProjects] = useState<{ id: string; name: string; prompt: string }[]>([]); const [community, setCommunity] = useState<World[]>([]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { const on = () => { setOpen(true); setQ(""); setSel(0); }; addEventListener("promis:open-search", on); return () => removeEventListener("promis:open-search", on); }, []);
  useEffect(() => {
    if (!open) return;
    fetch("/api/showcase").then((r) => r.json()).then((j: { items?: ShowcaseItem[] }) => setCommunity((j.items ?? []).map(fromShowcase))).catch(() => {});
    if (account) fetch("/api/projects", { cache: "no-store" }).then((r) => r.json()).then((j) => setProjects(j.projects ?? [])).catch(() => {});
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = prev; };
  }, [open, account]);
  const close = () => setOpen(false);
  const hits = useMemo<Hit[]>(() => {
    const t = q.trim().toLowerCase(), has = (...s: (string | undefined)[]) => !t || s.some((x) => x?.toLowerCase().includes(t));
    const go = (href: string) => () => { close(); router.push(href); };
    const actions: Hit[] = [
      { key: "a-new", group: "Do", title: "Build a new world", sub: "Describe it in a sentence", icon: "wand", run: go(t ? `/create?idea=${encodeURIComponent(q.trim())}` : "/create") },
      ...(account ? [{ key: "a-credits", group: "Do", title: "Get credits", sub: `${account.balance} left`, icon: "bolt", run: () => { close(); openBuy(); } }, { key: "a-projects", group: "Do", title: "Your projects", sub: "Everything you have built", icon: "folder", run: go("/projects") }, { key: "a-me", group: "Do", title: "Your creator page", sub: "Level, quests and badges", icon: "user", run: go("/me") }] : []),
    ].filter((a) => a.key === "a-new" || has(a.title));
    const worlds = [...WORLDS, ...community].filter((w) => has(w.name, w.genre, w.tagline, ...w.tags)).slice(0, t ? 8 : 5).map((w): Hit => ({ key: `w-${w.id}`, group: "Play", title: w.name, sub: w.genre, img: w.cover || undefined, icon: "play", run: () => { close(); openWorld(w); } }));
    const mine = projects.filter((p) => has(p.name, p.prompt)).slice(0, 5).map((p): Hit => ({ key: `p-${p.id}`, group: "Your projects", title: p.name, sub: p.prompt, icon: "folder", run: go(`/lab/${p.id}`) }));
    return t ? [...worlds, ...mine, ...actions] : [...actions, ...mine, ...worlds];
  }, [q, community, projects, account, router]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);
  if (!open) return null;
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); hits[sel]?.run(); }
  };
  let group = "";
  return (
    <div className="overlay z-[90] flex items-start justify-center px-4 pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="pop w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-white/[0.03] bg-[#0c0d0e] shadow-2xl" onKeyDown={key}>
        <div className="flex items-center gap-3 border-b border-[var(--line-soft)] px-4"><Icon name="search" size={18} className="text-dim" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search worlds, projects, or type an idea" aria-label="Search" className="h-14 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-faint" /><span className="kbd">esc</span></div>
        <div ref={list} className="max-h-[52vh] overflow-y-auto p-2">
          {hits.map((h, i) => { const head = h.group !== group; group = h.group; return (
            <div key={h.key}>
              {head && <div className="px-3 pb-1.5 pt-3 text-[0.6875rem] text-faint">{h.group}</div>}
              <button type="button" data-i={i} onMouseEnter={() => setSel(i)} onClick={h.run} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${i === sel ? "bg-white/[0.07]" : ""}`}>
                {h.img ? <img src={h.img} alt="" className="h-9 w-14 shrink-0 rounded-md object-cover" /> : <span className="grid h-9 w-14 shrink-0 place-items-center rounded-md bg-white/5 text-dim"><Icon name={h.icon ?? "arrow"} size={17} /></span>}
                <span className="min-w-0 flex-1"><span className="block truncate text-sm text-ink">{h.title}</span><span className="block truncate text-xs text-dim">{h.sub}</span></span>
                {i === sel && <span className="kbd">↵</span>}
              </button>
            </div>
          ); })}
        </div>
      </div>
    </div>
  );
}

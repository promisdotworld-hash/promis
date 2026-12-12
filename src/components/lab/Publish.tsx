"use client";
import { Loading } from "@/components/Blocks";
import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import type { Project } from "./types";

interface State { available: boolean; sitesDomain: string | null; customDomains: boolean; signedIn: boolean; suggested: string; current: number; site: { slug: string; version: number; publishedAt: string; listed?: boolean; remix?: boolean; url: string | null; domain?: { name: string; addedAt: string } } | null }
interface DomainStatus { name: string; verified: boolean; configured: boolean | null; challenges: { type: string; domain: string; value: string }[]; records: { type: string; name: string; value: string }[] }
const field = "h-11 w-full rounded-xl border border-[var(--line-soft)] bg-white/[0.03] bg-void px-3.5 font-mono text-sm outline-none transition-colors duration-200 placeholder:text-faint focus:border-dim";
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex items-baseline justify-between gap-6 border-b py-3" style={{ borderColor: "var(--line-soft)" }}><span className="label">{k}</span><span className="min-w-0 break-all text-right font-mono text-xs text-ink">{children}</span></div>;
const post = async (url: string, method: string, body?: unknown) => { const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Failed"); return j; };

/** Publishing: a frozen copy of the current version goes live on its own address. Drafts in the Lab never change the live site. */
interface Stats { series: { day: string; views: number; visitors: number }[]; views: number; visitors: number; today?: { views: number; visitors: number }; pages: { page: string; views: number }[]; agentMessages: number; leaguePlayers: number }
/** Visits counted by the site itself, the showcase switches and the verification page. */
function Reach({ base, site, liveUrl, onChanged }: { base: string; site: { listed?: boolean; remix?: boolean }; liveUrl: string | null; onChanged: () => void }) {
  const [st, setSt] = useState<Stats | null>(null);
  useEffect(() => { fetch(`${base}/stats`, { cache: "no-store" }).then((r) => r.json()).then((j) => (j.series ? setSt(j) : null)).catch(() => {}); }, [base]);
  const flag = (patch: object) => fetch(`${base}/publish`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) }).then(onChanged).catch(() => {});
  const max = Math.max(1, ...(st?.series.map((x) => x.views) ?? [1]));
  const Toggle = ({ on, label, text, onClick }: { on: boolean; label: string; text: string; onClick: () => void }) => <button role="switch" aria-checked={on} onClick={onClick} className="flex w-full items-center justify-between gap-6 border-b py-4 text-left" style={{ borderColor: "var(--line-soft)" }}><span><span className="block text-sm">{label}</span><span className="mt-1 block text-xs leading-relaxed text-dim">{text}</span></span><span className="label label-ink shrink-0">{on ? "On" : "Off"}</span></button>;
  return (
    <div className="mt-12 border-t border-line pt-7">
      <div className="label">Last 30 days</div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
        <div><dt className="label">Page views</dt><dd className="mt-1.5 font-mono text-sm">{st ? st.views.toLocaleString("en-US") : "-"}</dd></div><div><dt className="label">Visitors</dt><dd className="mt-1.5 font-mono text-sm">{st ? st.visitors.toLocaleString("en-US") : "-"}</dd></div>
        <div><dt className="label">Today</dt><dd className="mt-1.5 font-mono text-sm">{st?.today ? `${st.today.views} views` : "-"}</dd></div><div><dt className="label">Agent messages</dt><dd className="mt-1.5 font-mono text-sm">{st ? st.agentMessages.toLocaleString("en-US") : "-"}</dd></div>
      </dl>
      {st && <div className="mt-6 flex h-16 items-end gap-[3px]" role="img" aria-label="Page views per day">{st.series.map((x) => <span key={x.day} title={`${x.day}: ${x.views} views, ${x.visitors} visitors`} className="flex-1 rounded-sm bg-dim" style={{ height: `${Math.max(3, (x.views / max) * 100)}%`, opacity: x.views ? 1 : 0.25 }} />)}</div>}
      {st && st.pages.length > 0 && <p className="mt-4 font-mono text-[0.6875rem] leading-relaxed text-dim">{st.pages.map((p) => `${p.page} ${p.views}`).join(" · ")}</p>}
      <p className="mt-3 text-[0.6875rem] leading-relaxed text-faint">Counted by the site itself, without cookies. A visitor is a device per day. Views from before this was added are not included.</p>
      <div className="mt-8 border-t border-line">
        <Toggle on={site.listed !== false} label="Show in the Promis showcase" text="Your published site appears in the public gallery of projects." onClick={() => flag({ listed: site.listed === false })} />
        <Toggle on={site.remix === true} label="Let others remix it" text="Anyone can copy the design and pages into a project of their own. Your token, contracts, agent and data are never copied." onClick={() => flag({ remix: site.remix !== true })} />
      </div>
      {liveUrl && <p className="mt-5 text-xs leading-relaxed text-dim">Every published project has a verification page that shows its token and contracts, checked against the chain: <a className="underline underline-offset-4 hover:text-ink" href={`${liveUrl}/verify`} target="_blank" rel="noreferrer">{liveUrl.replace(/^https?:\/\//, "")}/verify</a>. Share it with buyers.</p>}
    </div>
  );
}

export function Publish({ project, onChanged }: { project: Project; onChanged: () => void }) {
  const session = useWallet();
  const [s, setS] = useState<State | null>(null);
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState("");
  const [ds, setDs] = useState<DomainStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const base = `/api/projects/${project.id}`;
  const load = useCallback(() => fetch(`${base}/publish`, { cache: "no-store" }).then((r) => r.json()).then((j: State) => { setS(j); setSlug((v) => v || j.site?.slug || j.suggested || ""); }).catch(() => {}), [base]);
  const check = useCallback(() => fetch(`${base}/domain`, { cache: "no-store" }).then((r) => r.json()).then((j) => setDs(j.status ?? null)).catch(() => {}), [base]);
  useEffect(() => { load(); }, [load, session.address, project.current]);
  const hasDomain = !!s?.site?.domain;
  useEffect(() => { if (!hasDomain) { setDs(null); return; } check(); const id = setInterval(check, 20000); return () => clearInterval(id); }, [hasDomain, check]);

  const run = async (label: string, f: () => Promise<unknown>) => { setBusy(label); setError(null); try { await f(); await load(); onChanged(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); } };
  const version = project.versions.find((v) => v.n === project.current);
  if (!s) return <Loading />;
  if (!version) return <div className="grid h-full place-items-center p-8 text-center"><p className="max-w-sm text-sm leading-relaxed text-dim">Build the project first. Then it can go live here.</p></div>;
  if (!s.available) return <div className="grid h-full place-items-center p-8 text-center"><p className="max-w-sm text-sm leading-relaxed text-dim">Publishing is not switched on for this deployment yet. It needs a sites domain (PROMIS_SITES_DOMAIN). The zip export works today.</p></div>;

  const site = s.site, host = s.sitesDomain === "localhost" ? "localhost" : s.sitesDomain;
  const slugOk = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(slug);
  const behind = site ? project.current !== site.version : false;
  const liveUrl = site?.domain && ds?.verified && ds.configured ? `https://${site.domain.name}` : site?.url ?? null;

  return (
    <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
      <div className="label flex items-center gap-2">{site && <span className="live-dot" />}{site ? "Live" : "Publish"}</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">{site ? <>It is <em>live.</em></> : <>Put it <em>online.</em></>}</h3>
      <ReleaseCheck project={project} />

      {site ? (
        <>
          <a href={liveUrl ?? "#"} target="_blank" rel="noreferrer" className="mt-6 block break-all font-mono text-lg underline-offset-4 hover:underline">{liveUrl?.replace(/^https?:\/\//, "")}</a>
          <div className="mt-6 flex flex-wrap gap-2">
            <a className="btn btn-solid" href={liveUrl ?? "#"} target="_blank" rel="noreferrer">Open site</a>
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(liveUrl ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? "Copied" : "Copy link"}</button>
            {behind && <button className="btn" disabled={!!busy} onClick={() => run("Publishing", () => post(`${base}/publish`, "POST", {}))}>{busy === "Publishing" ? "Publishing" : `Publish version ${project.current}`}</button>}
          </div>
          <dl className="mt-8 border-t border-line">
            <Row k="Live version">v{site.version}{behind ? ` · you are editing v${project.current}` : " · up to date"}</Row>
            <Row k="Published">{new Date(site.publishedAt).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" })}</Row>
            <Row k="Promis address">{site.url?.replace(/^https?:\/\//, "")}</Row>
          </dl>
          <Reach base={base} site={site} liveUrl={liveUrl} onChanged={() => { load(); onChanged(); }} />
          <p className="mt-4 text-xs leading-relaxed text-faint">The live site is a frozen copy. Changes in the Lab stay drafts until you publish again. An update can take up to a minute to reach every visitor.</p>

          <div className="mt-10 border-t border-line pt-7">
            <div className="label">Your own domain</div>
            {!s.customDomains ? <p className="mt-3 text-xs leading-relaxed text-dim">Custom domains are not switched on for this deployment yet.</p> : site.domain ? (
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-4"><span className="font-mono text-sm">{site.domain.name}</span><span className="label flex items-center gap-2">{ds?.verified && ds.configured ? <><span className="live-dot" />Connected</> : ds ? "Waiting for DNS" : "Checking"}</span></div>
                {ds && !(ds.verified && ds.configured) && (
                  <div className="mt-5">
                    <p className="text-xs leading-relaxed text-dim">Create {ds.challenges.length ? "these records" : "this record"} where the domain is registered. The check runs by itself every 20 seconds. DNS changes can take a while to spread.</p>
                    <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--line-soft)] bg-white/[0.03]"><table className="w-full border-collapse font-mono text-xs"><thead><tr className="border-b border-line"><th className="label px-3 py-2 text-left font-normal">Type</th><th className="label px-3 py-2 text-left font-normal">Name</th><th className="label px-3 py-2 text-left font-normal">Value</th></tr></thead>
                      <tbody>{[...ds.records, ...ds.challenges.map((c) => ({ type: c.type, name: c.domain, value: c.value }))].map((r, i) => <tr key={i} className="border-b last:border-0" style={{ borderColor: "var(--line-soft)" }}><td className="px-3 py-2.5">{r.type}</td><td className="px-3 py-2.5">{r.name}</td><td className="break-all px-3 py-2.5">{r.value}</td></tr>)}</tbody></table></div>
                    {ds.challenges.length > 0 && <p className="mt-3 text-xs leading-relaxed text-faint">The TXT record proves the domain is yours, because it is already used somewhere else on the host.</p>}
                  </div>
                )}
                <div className="mt-5 flex gap-2"><button className="btn btn-sm" onClick={check}>Check now</button><button className="btn btn-sm" disabled={!!busy} onClick={() => run("Removing", () => post(`${base}/domain`, "DELETE"))}>Remove domain</button></div>
              </div>
            ) : (
              <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (domain) run("Connecting", () => post(`${base}/domain`, "POST", { domain }).then(() => setDomain(""))); }}>
                <input className={field} value={domain} onChange={(e) => setDomain(e.target.value.trim().toLowerCase())} placeholder="example.com" spellCheck={false} aria-label="Domain" />
                <button className="btn h-11" disabled={!domain || !!busy}>{busy === "Connecting" ? "Connecting" : "Connect"}</button>
                <p className="text-xs leading-relaxed text-faint sm:col-span-2">You keep the domain where it is. After connecting you get one DNS record to create, and the certificate is issued automatically.</p>
              </form>
            )}
          </div>

          {error && <p role="alert" className="mt-6 text-xs leading-relaxed text-ink">{error}</p>}
          <div className="mt-10 border-t border-line pt-6"><button className="text-xs text-dim underline underline-offset-4 hover:text-ink" disabled={!!busy} onClick={() => run("Unpublishing", () => post(`${base}/publish`, "DELETE"))}>{busy === "Unpublishing" ? "Taking it offline" : "Take the site offline"}</button></div>
        </>
      ) : (
        <>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">One click puts version {project.current} on its own address. You can connect your own domain afterwards.</p>
          <form className="mt-9" onSubmit={(e) => { e.preventDefault(); if (slugOk && s.signedIn) run("Publishing", () => post(`${base}/publish`, "POST", { slug })); }}>
            <label className="label" htmlFor="slug">Address</label>
            <div className="mt-2 flex items-center rounded-xl border border-[var(--line-soft)] bg-white/[0.03] bg-void transition-colors focus-within:border-dim">
              <input id="slug" className="h-11 min-w-0 flex-1 bg-transparent pl-3.5 text-right font-mono text-sm outline-none" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32))} spellCheck={false} autoComplete="off" />
              <span className="shrink-0 pr-3.5 font-mono text-sm text-dim">.{host}</span>
            </div>
            <p className="mt-2 text-[0.6875rem] leading-relaxed text-faint">{slug && !slugOk ? "Use 3 to 32 lowercase letters, numbers and hyphens." : "Lowercase letters, numbers and hyphens. You can change it later."}</p>
            {error && <p role="alert" className="mt-4 text-xs leading-relaxed text-ink">{error}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {s.signedIn ? <button className="btn btn-solid" disabled={!slugOk || !!busy}>{busy ? "Publishing" : "Publish"}</button> : <button type="button" className="btn btn-solid" disabled={session.busy} onClick={() => session.connect()}>{session.busy ? "Connecting" : "Sign in with wallet to publish"}</button>}
            </div>
            <p className="mt-6 text-xs leading-relaxed text-faint">Published sites are public. You are responsible for what you publish: no impersonation of real brands or people, and nothing that misleads visitors about what a transaction does. Sites that do can be taken offline.</p>
          </form>
        </>
      )}
    </div></div>
  );
}

/**
 * Release readiness, from what was measured: the play-test of this version (a bot played it in this browser) and the audit of its files.
 * Nothing here is estimated. A check that has not been measured yet says so instead of passing.
 */
function ReleaseCheck({ project }: { project: Project }) {
  const v = project.versions.find((x) => x.n === project.current), pt = v?.playtest, a = project.advice?.audit, f = a?.facts ?? {};
  if (!v || !Object.keys(v.files ?? {}).some((k) => /(^|\/)game\.js$/.test(k))) return null;
  type Row = [string, boolean | null, string];
  const rows: Row[] = [
    ["Starts and runs without script errors", pt ? pt.started && !pt.errors.length : null, pt ? (pt.errors[0] ?? (pt.started ? "started in the play-test" : "did not start")) : "waiting for the play-test"],
    ["Nobody falls out of the world or sinks", pt ? !pt.falls && pt.sink <= 0.25 : null, pt ? `${pt.falls} falls, deepest sink ${pt.sink} m in ${pt.sim} s` : "waiting for the play-test"],
    ["Smooth on this computer (30 fps or more)", pt && pt.fps ? pt.fps >= 30 : null, pt?.fps ? `${pt.fps} fps here` : "not measured yet"],
    ["Its own 3D models all load", pt ? !pt.models.failed : null, pt ? `${pt.models.wanted - pt.models.failed} of ${pt.models.wanted}` : "waiting for the play-test"],
    ["Title screen and touch controls", a ? !!f.title && !!f.touch : null, a ? `${f.title ? "title" : "no title"}, ${f.touch ? "touch" : "no touch"}` : "ask the Game Director for an audit"],
    ["Quality 60 or more", v.quality ? v.quality.score >= 60 : null, v.quality ? `${v.quality.score}/100` : "measured on the next build"],
  ];
  const ok = rows.filter((r) => r[1] === true).length;
  return (
    <div className="mt-6 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3">
      <div className="flex items-baseline justify-between"><span className="label">Ready for players</span><span className="font-mono text-sm">{ok} of {rows.length}</span></div>
      <ul className="mt-2 space-y-1 text-xs leading-relaxed">{rows.map(([t, pass, note]) => (
        <li key={t} className="flex items-baseline justify-between gap-3"><span className={pass === true ? "text-ink" : pass === false ? "text-[#c77b6b]" : "text-dim"}>{pass === true ? "Pass" : pass === false ? "Fix" : "Not yet"}: {t}</span><span className="shrink-0 text-right font-mono text-[0.6875rem] text-dim">{note}</span></li>
      ))}</ul>
      <p className="mt-2 text-[0.6875rem] leading-relaxed text-dim">Publishing puts it on the web for computers and phones. App Store, Google Play and Steam builds are not made by Promis yet.</p>
    </div>
  );
}

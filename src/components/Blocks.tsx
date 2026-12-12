/** The Promis loader: nine blocks lighting up in turn. Used wherever something is on its way. */
export function Blocks({ className = "" }: { className?: string }) {
  return <span className={`blocks ${className}`} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>;
}
/** A centred "this is loading" for a whole pane or a section. */
export function Loading({ label = "Loading", fill = true }: { label?: string; fill?: boolean }) {
  return <div role="status" className={`${fill ? "grid h-full min-h-[8rem] place-items-center" : "flex items-center gap-3 py-2"}`}><span className="flex items-center gap-3 text-sm text-dim"><Blocks className="text-ink" />{label}</span></div>;
}

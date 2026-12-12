/**
 * The Promis signature: two open orbits wound in opposite directions around a diamond nucleus.
 * The gaps never align, so the mark reads as something turning. Works at 16px and as a wordmark lockup.
 */
export function Mark({ size = 24, className = "", draw = false }: { size?: number; className?: string; draw?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <path d="M25.4 9.6A11.5 11.5 0 1 0 27.5 16" pathLength={1} style={draw ? { strokeDasharray: 1, strokeDashoffset: "var(--o1, 0)" } : undefined} />
      <path d="M10.2 20.2A6.2 6.2 0 1 0 9.8 16" pathLength={1} style={draw ? { strokeDasharray: 1, strokeDashoffset: "var(--o2, 0)" } : undefined} />
      <rect x="14.2" y="14.2" width="3.6" height="3.6" fill="currentColor" stroke="none" transform="rotate(45 16 16)" style={draw ? { opacity: "var(--o3, 1)" } : undefined} />
    </svg>
  );
}
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <Mark size={22} />
      <span className="text-[0.8125rem] font-medium tracking-[0.42em]">PROMIS</span>
    </span>
  );
}

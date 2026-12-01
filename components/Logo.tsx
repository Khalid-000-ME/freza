/** The mark: five rungs of a strike ladder, widest at spot. Inherits color. */
export function Logo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="3" y="2.6" width="18" height="2.6" rx="0.4" />
      <rect x="3" y="7.2" width="14.6" height="2.6" rx="0.4" />
      <rect x="3" y="11.8" width="11.2" height="2.6" rx="0.4" />
      <rect x="3" y="16.4" width="7.8" height="2.6" rx="0.4" />
      <rect x="3" y="21" width="4.4" height="2.6" rx="0.4" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Logo className="h-[18px] w-[18px] text-freza" />
      <span className="font-display text-[1.05rem] font-semibold tracking-tight">Freza</span>
    </span>
  );
}

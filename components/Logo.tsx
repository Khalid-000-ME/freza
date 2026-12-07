/** The mark: a white snowflake (a frozen fare) on a black tile. */
export function Logo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#000" />
      <g stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none">
        {[0, 60, 120].map((r) => (
          <g key={r} transform={`rotate(${r} 12 12)`}>
            <path d="M12 4.5v15" />
            <path d="M9.8 6.3 12 8.2l2.2-1.9M9.8 17.7 12 15.8l2.2 1.9" />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Logo className="block h-6 w-6 shrink-0 rounded-[6px] ring-1 ring-white/15" />
      <span className="text-[1.05rem] font-semibold leading-none tracking-tight">Freza</span>
    </span>
  );
}

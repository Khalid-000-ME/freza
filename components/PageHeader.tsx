import type { ReactNode } from "react";

/** The opening of every inner page: a small eyebrow, a big title, one line of lead. */
export function PageHeader({ eyebrow, title, lead, children }: { eyebrow: string; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="relative pb-4">
      <p className="label text-freza">{eyebrow}</p>
      <h1 className="mt-2 max-w-[22ch] font-display text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[1.05]">{title}</h1>
      {lead ? <p className="mt-3 max-w-[62ch] text-dim sm:text-lg">{lead}</p> : null}
      {children}
    </header>
  );
}

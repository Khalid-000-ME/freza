import type { ReactNode } from "react";

/** The opening of every inner page, in the landing page's section style. */
export function PageHeader({ eyebrow, title, lead, children }: { eyebrow: string; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="relative mx-auto max-w-[56rem] pb-6 pt-6 text-center">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-5 text-[clamp(2.25rem,5.5vw,4.25rem)] font-normal leading-[1.02] tracking-[-0.04em]">{title}</h1>
      {lead ? <p className="mx-auto mt-5 max-w-[44rem] text-[clamp(1.05rem,1.6vw,1.25rem)] text-dim">{lead}</p> : null}
      {children}
    </header>
  );
}

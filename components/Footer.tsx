import Link from "next/link";
import { BRAND } from "@/config/brand";
import { BuiltWith } from "./BuiltWith";
import { Logo } from "./Logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#flights", label: "Search fares" },
      { href: "/lock", label: "Open routes" },
      { href: "/positions", label: "My holds" },
    ],
  },
  {
    title: "Proof",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/api/resolution-log", label: "Settlements", external: true },
      { href: "/stats", label: "Traction" },
    ],
  },
  {
    title: "Code",
    links: [{ href: BRAND.repo, label: "GitHub", external: true }],
  },
];

export function Footer() {
  return (
    <footer className="mt-24 bg-navy text-white">
      <div className="shell pt-16">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <div className="flex items-center gap-2">
              <Logo className="h-5 w-5 text-white" />
              <span className="font-display text-lg font-semibold">{BRAND.name}</span>
            </div>
            <p className="mt-3 max-w-[34ch] text-sm text-white/60">{BRAND.tagline}</p>
            <BuiltWith className="mt-6 text-white/60" />
          </div>
          {COLUMNS.map((c) => (
            <div key={c.title}>
              <p className="text-xs uppercase tracking-wider text-white/40">{c.title}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {c.links.map((l) => (
                  <li key={l.href}>
                    {"external" in l && l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className="text-white/75 hover:text-white">
                        {l.label}
                      </a>
                    ) : (
                      <Link href={l.href} className="text-white/75 hover:text-white">
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-6 text-xs text-white/45">
          <span>Solana devnet · play money, no real value</span>
          <span>MIT licensed</span>
        </div>
        <p className="select-none pb-4 font-display text-[clamp(4rem,19vw,11rem)] font-bold leading-[0.8] tracking-tighter text-white/[0.06]">
          {BRAND.name}
        </p>
      </div>
    </footer>
  );
}

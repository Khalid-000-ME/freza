import Link from "next/link";
import { BRAND } from "@/config/brand";

const LINKS = [
  { href: "/how-it-works", label: "Docs" },
  { href: BRAND.repo, label: "GitHub", external: true },
  { href: "/api/resolution-log", label: "Settlements", external: true },
  { href: "/stats", label: "Traction" },
];

export function Footer() {
  return (
    <footer className="mt-24 border-t border-edge pt-10">
      <div className="shell">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
          {LINKS.map((l) =>
            l.external ? (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noreferrer"
                className="text-dim transition-colors hover:text-text"
              >
                {l.label}
              </a>
            ) : (
              <Link
                key={l.href}
                href={l.href}
                className="text-dim transition-colors hover:text-text"
              >
                {l.label}
              </Link>
            ),
          )}
          <span className="ml-auto text-faint">Solana devnet · play money</span>
        </div>

        <p className="mt-8 select-none font-display text-[clamp(4rem,19vw,11rem)] font-bold leading-[0.8] tracking-tighter text-edge">
          {BRAND.name}
        </p>
      </div>
    </footer>
  );
}

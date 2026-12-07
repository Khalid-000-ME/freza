"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Wordmark } from "./Logo";

const LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/positions", label: "My holds" },
  { href: "/stats", label: "Traction" },
  { href: "https://github.com/Khalid-000-ME/freza", label: "GitHub", external: true },
];

/** A plain white bar across the top, hairline below, one black call to action. */
export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-edge bg-surface/85 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 w-[min(1400px,calc(100%-2rem))] items-center justify-between">
        <Link href="/" aria-label="Freza home">
          <Wordmark />
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) =>
            l.external ? (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="text-[0.95rem] text-dim transition-colors hover:text-text">
                {l.label}
              </a>
            ) : (
              <Link
                key={l.href}
                href={l.href}
                className={`text-[0.95rem] transition-colors ${pathname.startsWith(l.href) ? "text-text" : "text-dim hover:text-text"}`}
              >
                {l.label}
              </Link>
            ),
          )}
          <Link href="/lock" className="btn-primary px-5 py-2.5 text-[0.95rem]">
            Freeze a fare
          </Link>
        </div>

        <button
          type="button"
          className="md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {open ? (
        <div className="border-t border-edge bg-surface p-2 md:hidden">
          {[...LINKS, { href: "/lock", label: "Freeze a fare", external: false }].map((l) => (
            <a key={l.href} href={l.href} className="block rounded-xl px-3 py-3 text-base text-dim hover:bg-surface-2 hover:text-text">
              {l.label}
            </a>
          ))}
        </div>
      ) : null}
    </header>
  );
}

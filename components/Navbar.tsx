"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Wordmark } from "./Logo";

const LINKS = [
  { href: "/lock", label: "Freeze a fare" },
  { href: "/positions", label: "My holds" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/stats", label: "Traction" },
];

/**
 * Over the hero: no bar at all, links legible on top of it.
 * Once scrolled past: a detached, inset, blurred bar that fades in.
 *
 * Pages without a hero get the bar from the start, since there is nothing for
 * the links to sit on.
 */
export function Navbar() {
  const pathname = usePathname();
  const hasHero = pathname === "/";
  const [scrolled, setScrolled] = useState(!hasHero);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!hasHero) {
      setScrolled(true);
      return;
    }
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [hasHero]);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header
      className={[
        "fixed inset-x-0 top-0 z-50 flex justify-center",
        "transition-all duration-300 ease-out",
        scrolled ? "pt-3" : "pt-6",
      ].join(" ")}
    >
      <nav
        className={[
          "flex w-[min(1100px,calc(100%-1.5rem))] items-center justify-between",
          "px-4 py-2.5 transition-all duration-300 ease-out",
          "rounded-lg border",
          scrolled
            ? "border-edge bg-surface/80 shadow-[0_1px_0_0_rgba(255,255,255,0.03)] backdrop-blur-xl"
            : "border-transparent bg-transparent",
        ].join(" ")}
      >
        <Link href="/" aria-label="Freza home">
          <Wordmark />
        </Link>

        <div className="hidden items-center gap-1 rounded-full bg-surface p-1 shadow-sm md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={[
                "rounded-full px-3 py-1.5 text-xs transition-colors",
                pathname.startsWith(l.href) ? "bg-text text-surface" : "text-dim hover:bg-surface-2 hover:text-text",
              ].join(" ")}
            >
              {l.label}
            </Link>
          ))}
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
        <div className="fixed inset-x-3 top-[4.5rem] z-50 rounded-lg border border-edge bg-surface p-2 md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="block rounded px-3 py-3 text-base text-dim hover:bg-surface-2 hover:text-text"
            >
              {l.label}
            </Link>
          ))}
        </div>
      ) : null}
    </header>
  );
}

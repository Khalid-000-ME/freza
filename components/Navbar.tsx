"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Copy, Menu, Wallet, X } from "lucide-react";
import bs58 from "bs58";
import { Wordmark } from "./Logo";

type NavLink = { href: string; label: string; external?: boolean };
type Mode = "landing" | "app" | "read";

const GITHUB: NavLink = { href: "https://github.com/Khalid-000-ME/freza", label: "GitHub", external: true };

/* What the bar offers depends on what the page is for. */
const LINKS: Record<Mode, NavLink[]> = {
  /* Selling the idea: explain it, prove it. */
  landing: [{ href: "/how-it-works", label: "How it works" }, { href: "/positions", label: "My holds" }, GITHUB],
  /* Using the product: get around it. */
  app: [{ href: "/flights", label: "Flights" }, { href: "/lock", label: "Routes" }, { href: "/positions", label: "My holds" }],
  /* Reading: the other reading pages, and a way into the product. */
  read: [{ href: "/how-it-works", label: "How it works" }, { href: "/positions", label: "My holds" }, GITHUB],
};

function modeOf(path: string): Mode {
  if (path === "/") return "landing";
  if (path.startsWith("/how-it-works")) return "read";
  return "app";
}

/** The call to action is the next useful step from this page. */
function ctaOf(path: string): NavLink {
  if (path.startsWith("/positions")) return { href: "/#flights", label: "Search flights" };
  if (path.startsWith("/flights") || path.startsWith("/lock/") || path.startsWith("/wallet") || path.startsWith("/tickets")) return { href: "/positions", label: "My holds" };
  if (path.startsWith("/lock")) return { href: "/#flights", label: "Search flights" };
  return { href: "/lock", label: "Freeze a fare" };
}

/** Where you are, shown beside the logo. */
function crumbOf(path: string, params: URLSearchParams): string | null {
  if (path.startsWith("/flights")) {
    const from = params.get("from"), to = params.get("to"), date = params.get("date");
    return from && to ? `${from} → ${to}${date ? ` · ${date.slice(5).replace("-", "/")}` : ""}` : "Flights";
  }
  if (path.startsWith("/lock/")) return "Freeze";
  if (path.startsWith("/lock")) return "Routes";
  if (path.startsWith("/positions")) return "My holds";
  if (path.startsWith("/wallet")) return "Wallet";
  if (path.startsWith("/tickets/")) return "Ticket";
  if (path.startsWith("/tickets")) return "Tickets";
  if (path.startsWith("/how-it-works")) return "How it works";
  return null;
}

/** The wallet this browser already has, without creating one. */
function useSavedWallet(path: string) {
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("freza-burner");
      setAddress(saved ? bs58.encode(bs58.decode(saved).slice(32)) : null);
    } catch {
      setAddress(null);
    }
  }, [path]);
  return address;
}

/**
 * The top bar adapts to the page: inside the hero on the landing page, a
 * product bar with your wallet on app pages, and a quiet bar that steps aside
 * while you read on the long pages.
 */
export function Navbar() {
  const pathname = usePathname();
  const params = useSearchParams();
  const mode = modeOf(pathname);
  const cta = ctaOf(pathname);
  /* Never offer the same place twice: the button wins over a plain link. */
  const links = LINKS[mode].filter((l) => l.href !== cta.href);
  const crumb = crumbOf(pathname, params);
  const wallet = useSavedWallet(pathname);

  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copyWallet() {
    if (!wallet) return;
    try {
      await navigator.clipboard.writeText(wallet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }
  useEffect(() => setOpen(false), [pathname]);

  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      setScrolled(y > 80);
      /* While reading, the bar slides away going down and comes back going up. */
      setHidden(mode === "read" && y > 200 && y > last);
      last = y;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, y / max) : 0);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [mode]);

  /* On the landing page the bar sits inside the hero until you scroll. */
  const merged = mode === "landing" && !scrolled && !open;
  const linkClass = (l: NavLink) =>
    `text-[0.95rem] transition-colors ${
      merged ? "text-white/80 hover:text-white" : !l.external && pathname.startsWith(l.href) ? "text-text" : "text-dim hover:text-text"
    }`;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,padding,transform] duration-300 ${
        merged ? "border-transparent bg-transparent pt-3 sm:pt-6" : "border-edge bg-surface/85 backdrop-blur-xl"
      } ${hidden && !open ? "-translate-y-full" : ""}`}
    >
      <nav
        className={`mx-auto flex h-16 items-center justify-between gap-4 transition-[width] duration-300 ${
          merged ? "w-[calc(100%-3.5rem)] sm:w-[calc(100%-6rem)]" : "w-[min(1400px,calc(100%-2rem))]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="Freza home"
            className={`flex shrink-0 items-center ${merged ? "rounded-full border border-white/10 bg-black/40 px-4 py-2.5 text-white backdrop-blur-md" : ""}`}
          >
            <Wordmark />
          </Link>
          {crumb && !merged ? (
            <span className="hidden min-w-0 items-center gap-3 sm:flex">
              <span className="text-faint">/</span>
              <span className="truncate font-code text-sm text-dim">{crumb}</span>
            </span>
          ) : null}
        </div>

        <div className="hidden items-center gap-6 md:flex">
          <div className={`flex items-center gap-7 ${merged ? "rounded-full border border-white/10 bg-black/40 px-6 py-2.5 backdrop-blur-md" : ""}`}>
            {links.map((l) =>
              l.external ? (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className={linkClass(l)}>
                  {l.label}
                </a>
              ) : (
                <Link key={l.href} href={l.href} className={linkClass(l)}>
                  {l.label}
                </Link>
              ),
            )}
          </div>
          {mode === "app" ? (
            <Link
              href="/wallet"
              aria-label="Wallet"
              className={`flex items-center gap-2 rounded-full border px-3.5 py-2 font-code text-xs transition-colors hover:border-edge-strong hover:text-text ${
                pathname.startsWith("/wallet") ? "border-edge-strong text-text" : "border-edge text-dim"
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              {wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : "Wallet"}
            </Link>
          ) : null}
          {mode === "app" && wallet ? (
            <button
              type="button"
              onClick={copyWallet}
              aria-label={copied ? "Address copied" : "Copy wallet address"}
              title={copied ? "Copied" : "Copy address"}
              className="-ml-4 rounded-full p-2 text-faint transition-colors hover:text-text"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          ) : null}
          <Link href={cta.href} className="btn-primary px-5 py-2.5 text-[0.95rem]">
            {cta.label}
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

      {/* Reading pages: how far down you are. */}
      {mode === "read" ? (
        <span className="absolute bottom-0 left-0 h-px bg-text/60" style={{ width: `${progress * 100}%` }} aria-hidden="true" />
      ) : null}

      {open ? (
        <div className="border-t border-edge bg-surface p-2 md:hidden">
          {[...links, ...(mode === "app" ? [{ href: "/wallet", label: "Wallet" }] : []), cta].map((l) => (
            <a key={l.href} href={l.href} className="block rounded-xl px-3 py-3 text-base text-dim hover:bg-surface-2 hover:text-text">
              {l.label}
            </a>
          ))}
        </div>
      ) : null}
    </header>
  );
}

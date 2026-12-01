/* eslint-disable @next/next/no-img-element */

/**
 * The stack this actually runs on. Marks are the official assets, committed
 * locally under public/brands so nothing depends on a third-party CDN
 * mid-demo. Each links to the part of our own docs that documents the
 * integration, not to a marketing page.
 *
 * pm-AMM publishes no logo asset (its site ships only a 16px favicon), so it
 * is set as a wordmark rather than a redrawn approximation.
 *
 * Pyth's mark is deliberately absent: Freza supports Pyth and prefers it, but
 * our key is not entitled to the feeds, so nothing currently settles from it.
 * A logo for something the app does not actually use would be a false claim.
 */
const MARKS = [
  {
    name: "Solana",
    src: "/brands/solana.svg",
    href: "/how-it-works#chain",
    className: "h-3.5",
  },
  {
    name: "CoinGecko",
    src: "/brands/coingecko.png",
    href: "/how-it-works#settlement",
    className: "h-4",
  },
];

export function BuiltWith({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-5 gap-y-3 ${className}`}>
      <span className="label">Built with</span>
      {MARKS.map((m) => (
        <a key={m.name} href={m.href} className="brand-mark inline-flex items-center" title={m.name}>
          <img src={m.src} alt={m.name} className={m.className} />
        </a>
      ))}
      <a
        href="/how-it-works#ladder"
        className="brand-mark font-mono text-xs tracking-tight text-text"
        title="pm-AMM"
      >
        pm-AMM
      </a>
    </div>
  );
}

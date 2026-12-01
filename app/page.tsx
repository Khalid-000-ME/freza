import Link from "next/link";
import { ArrowRight, Plane, Send } from "lucide-react";
import { BuiltWith } from "@/components/BuiltWith";
import { Logo } from "@/components/Logo";
import { buildLadder } from "@/lib/pricing";
import { pct } from "@/lib/format";

/** Computed by the same engine that prices a real lock, not typed in by hand. */
const FARE = buildLadder({
  spot: 96,
  sigma: 0.35,
  days: 14,
  notional: 96,
  cap: 0.25,
  rungCount: 5,
  direction: "up",
});

const TRY_LOCK = buildLadder({
  spot: 42.8,
  sigma: 0.15,
  days: 14,
  notional: 500,
  cap: 0.12,
  rungCount: 5,
  direction: "down",
});

export default function Home() {
  return (
    <>
      {/* Hero owns the top of the screen: the navbar has no bar over it. */}
      <section className="flex min-h-[88svh] items-center pt-28">
        <div className="shell">
          <Logo className="h-7 w-7 text-freza" />
          <h1 className="mt-6 max-w-[22ch] font-display text-hero font-bold leading-[0.95]">
            Freeze the price.
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-dim">
            Freeze flight rates before they go up, buy the whole on your wish.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/lock" className="btn-primary">
              Freeze a price
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/how-it-works" className="btn btn-ghost">
              How it works
            </Link>
          </div>

          <BuiltWith className="mt-12" />
        </div>
      </section>

      {/* Proof: the two real products, priced live by the engine. */}
      <section className="shell py-16" id="proof">
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/lock"
            className="card group transition-colors hover:border-edge-strong"
          >
            <Plane className="h-5 w-5 text-freza" />
            <h2 className="mt-4 font-display text-xl font-semibold">A flight you haven&apos;t booked</h2>
            <p className="mt-2 text-sm text-dim">
              Delhi to Dubai, two weeks out. The fare can move 20% while you decide.
            </p>
            <p className="mt-5 font-mono text-2xl">{pct(FARE.pctOfNotional)}</p>
            <p className="label mt-1">of the fare, to hold it</p>
          </Link>

          <Link
            href="/lock"
            className="card group transition-colors hover:border-edge-strong"
          >
            <Send className="h-5 w-5 text-freza" />
            <h2 className="mt-4 font-display text-xl font-semibold">Money you send home</h2>
            <p className="mt-2 text-sm text-dim">
              Guarantee what arrives in two weeks. Wise locks a rate for 48 hours at most.
            </p>
            <p className="mt-5 font-mono text-2xl">{pct(TRY_LOCK.pctOfNotional)}</p>
            <p className="label mt-1">on $500 sent to Türkiye</p>
          </Link>
        </div>
      </section>

      {/* One supporting section. The mechanism lives in docs, not here. */}
      <section className="shell py-16">
        <h2 className="font-display text-2xl font-semibold">Five markets, one padlock</h2>
        <p className="mt-3 max-w-[62ch] text-dim">
          Each lock is a ladder of pm-AMM binary markets, one per step of the move. A curve
          can quote a market nobody is making — which is why this works on one route on one
          date, where no options pool will ever exist.
        </p>
        <Link
          href="/how-it-works"
          className="mt-6 inline-flex items-center gap-1.5 text-sm text-freza hover:underline"
        >
          Read the mechanism
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </>
  );
}

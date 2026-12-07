import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Plane, ShieldCheck } from "lucide-react";
import { BuiltWith } from "@/components/BuiltWith";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { Logo } from "@/components/Logo";
import { BRAND } from "@/config/brand";
import { buildLadder } from "@/lib/pricing";
import { pct, usd } from "@/lib/format";

/** Computed by the same engine that prices a real lock, not typed in by hand. */
const EXAMPLE_FARE = 96;
const EXAMPLE = buildLadder({
  spot: EXAMPLE_FARE,
  sigma: 0.35,
  days: 14,
  notional: EXAMPLE_FARE,
  cap: 0.25,
  rungCount: 5,
  direction: "up",
});

const STEPS = [
  {
    icon: Plane,
    title: "Pick a route",
    body: "See today's fare for a flight you haven't booked yet.",
  },
  {
    icon: Clock,
    title: "Hold it for two weeks",
    body: `Pay a small fee — about ${pct(EXAMPLE.pctOfNotional)} of the fare.`,
  },
  {
    icon: ShieldCheck,
    title: "If it rises, we pay",
    body: "The difference, in steps, up to 25% above the fare you held.",
  },
];

export default function Home() {
  return (
    <>
      <section className="theme-light relative flex min-h-[92svh] items-center overflow-hidden bg-ink pt-28">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <Image src="/hero.jpg" alt="" fill priority sizes="100vw" quality={90} className="object-cover" />
          {/* A light wash at the top keeps the navbar readable over the deeper blues. */}
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/80 to-ink/0" />
        </div>

        <div className="shell relative z-10 flex flex-col items-center text-center">
          <Logo className="h-7 w-7 text-freza" />
          <h1 className="mt-6 max-w-[20ch] font-display text-hero font-medium leading-[0.95]">
            Freeze the fare.
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-dim">{BRAND.tagline}</p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="#flights" className="btn-primary">
              Freeze a fare
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/how-it-works" className="btn btn-ghost">
              How it works
            </Link>
          </div>

          <BuiltWith className="mt-12 justify-center" />
        </div>
      </section>

      <FlightSearch />

      {/* Proof: a real fare, priced by the engine. */}
      <section className="shell py-16" id="proof">
        <div className="card">
          <p className="label">Example: a $96 economy fare, two weeks out</p>
          <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-4">
            <div>
              <p className="font-mono text-3xl">{usd(EXAMPLE_FARE, 0)}</p>
              <p className="label mt-1">fare</p>
            </div>
            <div>
              <p className="font-mono text-3xl text-freza">{usd(EXAMPLE.quotedPremium)}</p>
              <p className="label mt-1">to hold it for 14 days</p>
            </div>
          </div>
          <p className="mt-5 text-sm text-dim">
            Fares can move 20% while you decide. If this one does, the hold pays you the rise in
            cash, so the ticket costs what it did when you froze it. Search above for real fares.
          </p>
        </div>
      </section>

      <section className="shell py-16">
        <div className="grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card">
              <Icon className="h-5 w-5 text-freza" />
              <h2 className="mt-4 font-display text-lg font-medium">{title}</h2>
              <p className="mt-1 text-sm text-dim">{body}</p>
            </div>
          ))}
        </div>
        <Link
          href="/how-it-works"
          className="mt-8 inline-flex items-center gap-1.5 text-sm text-freza hover:underline"
        >
          Five markets, one padlock — read the mechanism
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </>
  );
}

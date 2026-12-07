import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, FileSignature, Lock, RotateCcw, TrendingDown, TrendingUp } from "lucide-react";
import { BuiltWith } from "@/components/BuiltWith";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { Logo } from "@/components/Logo";
import { GrowBar, Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { ScaleIn, ScrollHero } from "@/components/motion/ScrollHero";
import { BRAND } from "@/config/brand";
import { buildLadder, payout } from "@/lib/pricing";
import { pct, usd } from "@/lib/format";

/* The live Delhi → Dubai route, priced by the same engine and volatility floor
   that price a real hold. Nothing here is typed in by hand. */
const FARE = 230;
const SIGMA = 0.75;
const RISE = buildLadder({ spot: FARE, sigma: SIGMA, days: 14, notional: FARE, cap: 0.25, rungCount: 5, direction: "up" });
const DROP = buildLadder({ spot: FARE, sigma: SIGMA, days: 14, notional: FARE, cap: 0.25, rungCount: 5, direction: "down" });
const strikes = (l: typeof RISE) => l.rungs.map((r) => r.strike);

const OUTCOMES = [200, 230, 260, 300].map((end) => ({
  end,
  move: end / FARE - 1,
  rise: payout(end, strikes(RISE), RISE.rungNotional, "up"),
  drop: payout(end, strikes(DROP), DROP.rungNotional, "down"),
}));

const STEPS = [
  { n: "01", title: "Find your flight", body: "Search a route and see every fare, the cheapest first, with its price history." },
  { n: "02", title: `Freeze it for ${usd(RISE.quotedPremium, 0)}`, body: `About ${pct(RISE.pctOfNotional, 0)} of the fare holds it for two weeks. One tap, no wallet to install.` },
  { n: "03", title: "Book when you're ready", body: "If the fare rose, the rise is paid to you in cash, in 5% steps up to 25%." },
];

const TRUST = [
  { icon: Lock, title: "Fee is the most you lose", body: "No leverage, no margin calls, no surprise bills." },
  { icon: BadgeCheck, title: "Payouts locked up front", body: "Each winning step pays 1:1 from money already on chain." },
  { icon: FileSignature, title: "Signed fare readings", body: "Every settlement fare is hashed, signed and published." },
  { icon: RotateCcw, title: "Fee back if no reading", body: "If the fare can't be read at expiry, nobody guesses: you're refunded." },
];

export default function Home() {
  const maxPay = RISE.rungNotional * RISE.rungs.length;

  return (
    <>
      <ScrollHero
        background={
          <>
            <Image src="/hero.jpg" alt="" fill priority sizes="100vw" quality={90} className="object-cover" />
            <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/80 to-ink/0" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0.35)_38%,transparent_70%)]" />
          </>
        }
      >

        <div className="shell relative z-10 flex flex-col items-center text-center">
          <span className="chip bg-surface/80 backdrop-blur">
            <Logo className="h-3.5 w-3.5 text-freza" /> Fare protection on Solana
          </span>
          <h1 className="mt-6 max-w-[16ch] font-display text-hero font-semibold leading-[0.95] tracking-tight">
            Freeze the fare. <span className="text-freza">Book on your time.</span>
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-dim">{BRAND.tagline}</p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="#flights" className="btn-primary px-6 py-3">
              Find a fare to freeze
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/how-it-works" className="btn btn-ghost bg-surface/70 backdrop-blur">
              How it works
            </Link>
          </div>

          <dl className="mt-12 grid grid-cols-3 divide-x divide-edge-strong/60 rounded-2xl bg-surface/75 px-2 py-4 shadow-sm backdrop-blur">
            {[
              [usd(RISE.quotedPremium, 0), `freezes ${usd(FARE, 0)}`],
              ["14 days", "to decide"],
              [usd(maxPay, 0), "most it pays"],
            ].map(([v, k]) => (
              <div key={k} className="whitespace-nowrap px-3 sm:px-8">
                <dt className="sr-only">{k}</dt>
                <dd className="stat text-xl sm:text-3xl">{v}</dd>
                <dd className="mt-0.5 text-xs text-dim">{k}</dd>
              </div>
            ))}
          </dl>

          <BuiltWith className="mt-10 justify-center" />
        </div>
      </ScrollHero>

      <FlightSearch />

      {/* The ladder, drawn from the engine. */}
      <section className="shell py-20" id="proof">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.15fr]">
          <Reveal>
            <p className="label text-freza">The mechanism</p>
            <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold leading-tight">
              Five steps of cover. Each one pays as the fare climbs past it.
            </h2>
            <p className="mt-4 max-w-[52ch] text-dim">
              A freeze is five small yes/no markets on pm-AMM, one per 5% step above the fare. Your fee buys a share of
              each. When the fare settles, every step it passed pays out, so the payout tracks the rise instead of
              jumping all at once.
            </p>
            <Link href="/how-it-works" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-freza hover:underline">
              Read the full mechanism <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Reveal>

          <Reveal delay={0.12} className="card p-6 sm:p-8">
            <div className="flex items-baseline justify-between">
              <p className="font-medium">New Delhi → Dubai</p>
              <p className="text-sm text-dim">
                fare held <span className="stat text-text">{usd(FARE, 0)}</span>
              </p>
            </div>
            <div className="mt-6 flex items-end gap-3">
              {RISE.rungs.map((r, i) => {
                const paidIfAbove = RISE.rungNotional * (i + 1);
                return (
                  <div key={r.strike} className="group flex flex-1 flex-col items-center gap-2">
                    <span className="text-xs font-medium tabular-nums text-freza opacity-70 transition-opacity group-hover:opacity-100">
                      +{usd(paidIfAbove, 0)}
                    </span>
                    <GrowBar
                      height={(i + 1) * 30}
                      delay={0.15 + i * 0.1}
                      className="w-full rounded-t-xl bg-gradient-to-t from-freza to-freza/40 transition-colors group-hover:to-freza/70"
                    />
                    <span className="text-xs tabular-nums text-dim">{usd(r.strike, 0)}+</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 border-t border-edge pt-4 text-xs text-faint">
              Bars show what one seat is paid if the fare ends above each step. Priced at a measured {pct(SIGMA, 0)}{" "}
              yearly swing: fee {usd(RISE.quotedPremium)}.
            </p>
          </Reveal>
        </div>
      </section>

      {/* What actually happens. */}
      <section className="shell pb-20">
        <Reveal className="card overflow-hidden p-0">
          <div className="border-b border-edge px-6 py-5 sm:px-8">
            <h2 className="font-display text-xl font-semibold">Where the fare ends, and what you get</h2>
            <p className="mt-1 text-sm text-dim">One seat on a {usd(FARE, 0)} fare. Freeze fee {usd(RISE.quotedPremium)}.</p>
          </div>
          <Stagger className="grid grid-cols-2 gap-px bg-edge sm:grid-cols-4">
            {OUTCOMES.map((o) => {
              const ticket = o.end - o.rise + RISE.quotedPremium;
              const flat = Math.abs(o.move) < 0.001;
              return (
                <StaggerItem key={o.end} className="bg-surface px-5 py-6 sm:px-8">
                  <p className="label">Fare ends</p>
                  <p className="stat mt-1 text-2xl sm:text-3xl">{usd(o.end, 0)}</p>
                  <p className={`mt-1 text-xs font-medium ${o.move > 0 ? "text-down" : o.move < 0 ? "text-up" : "text-dim"}`}>
                    {flat ? "flat" : `${o.move > 0 ? "+" : ""}${pct(o.move, 0)}`}
                  </p>
                  <p className="mt-4 text-sm text-dim">Paid to you</p>
                  <p className="stat text-xl text-freza">{usd(o.rise, 2)}</p>
                  <p className="mt-2 text-sm text-dim">Ticket really costs</p>
                  <p className="stat text-xl">{usd(ticket, 2)}</p>
                </StaggerItem>
              );
            })}
          </Stagger>
        </Reveal>
      </section>

      {/* Two sides. */}
      <section className="bg-navy py-20 text-white">
        <div className="shell">
          <Reveal>
          <p className="label text-white/60">Two sides of every route</p>
          <h2 className="mt-3 max-w-[24ch] font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold leading-tight">
            Whichever way you&apos;re worried the fare moves, there&apos;s cover.
          </h2>
          </Reveal>
          <Stagger gap={0.15} className="mt-10 grid gap-4 md:grid-cols-2">
            {[
              { icon: TrendingUp, tag: "Haven't booked yet", title: "Freeze", fee: RISE.quotedPremium, body: "Paid as the fare rises above what you froze, up to 25%." },
              { icon: TrendingDown, tag: "Already booked", title: "Drop protection", fee: DROP.quotedPremium, body: "Paid as the fare falls below what you paid, down to 25%." },
            ].map(({ icon: Icon, tag, title, fee, body }) => (
              <StaggerItem key={title} className="rounded-[24px] bg-white/[0.06] p-7 ring-1 ring-white/10">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">{tag}</span>
                  <Icon className="h-5 w-5 text-white/70" />
                </div>
                <p className="mt-6 font-display text-2xl font-semibold">{title}</p>
                <p className="mt-2 text-white/70">{body}</p>
                <p className="mt-6 text-sm text-white/60">
                  On a {usd(FARE, 0)} fare <span className="stat ml-1 text-xl text-white">{usd(fee)}</span>
                </p>
              </StaggerItem>
            ))}
          </Stagger>
          <p className="mt-6 max-w-[70ch] text-sm text-white/60">
            Selling both sides means travellers mostly pay each other: when the fare rises, drop-protection fees help pay
            the freezers, and the other way round.
          </p>
        </div>
      </section>

      {/* Steps. */}
      <section className="shell py-20">
        <Reveal>
          <h2 className="font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold">Three steps. No wallet to install.</h2>
        </Reveal>
        <Stagger className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <StaggerItem key={s.n} className="card relative overflow-hidden p-7">
              <span className="pointer-events-none absolute -bottom-6 right-2 select-none font-display text-[6rem] font-bold leading-none text-surface-2">
                {s.n}
              </span>
              <span className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-freza text-sm font-semibold text-white">
                {Number(s.n)}
              </span>
              <h3 className="relative mt-5 font-display text-lg font-semibold">{s.title}</h3>
              <p className="relative mt-1 text-sm text-dim">{s.body}</p>
            </StaggerItem>
          ))}
        </Stagger>

        <Stagger gap={0.07} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(({ icon: Icon, title, body }) => (
            <StaggerItem key={title} className="flex gap-3 rounded-[20px] bg-surface-2 p-5">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-freza" />
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="mt-0.5 text-xs text-dim">{body}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* Closing call. */}
      <section className="shell pb-8">
        <ScaleIn className="relative overflow-hidden rounded-[32px] bg-text px-8 py-14 text-center text-surface sm:px-16">
          <div className="pointer-events-none absolute inset-0 opacity-25" aria-hidden="true">
            <Image src="/hero.jpg" alt="" fill sizes="100vw" className="object-cover" />
          </div>
          <h2 className="relative font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold">
            Found the flight? Don&apos;t let the fare run.
          </h2>
          <p className="relative mx-auto mt-3 max-w-[48ch] text-surface/70">
            Freeze it now, book in two weeks, and pay what it costs today.
          </p>
          <Link href="#flights" className="btn relative mt-8 bg-surface px-6 py-3 text-text hover:bg-surface-2">
            Search fares <ArrowRight className="h-4 w-4" />
          </Link>
        </ScaleIn>
      </section>
    </>
  );
}

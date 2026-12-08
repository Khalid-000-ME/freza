import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, FileCheck2, Lock, RotateCcw } from "lucide-react";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { HeroBackground, HeroGlobe } from "@/components/HeroArt";
import { GrowBar, Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { HeroDock, ScaleIn, ScrollHero } from "@/components/motion/ScrollHero";
import { buildLadder, payout } from "@/lib/pricing";
import { pct, usd } from "@/lib/format";
import { Logo } from "@/components/Logo";

/* The live London → New York route, priced by the same engine and volatility floor
   that price a real hold. Nothing here is typed in by hand. */
const FARE = 400;
const SIGMA = 0.75;
const RISE = buildLadder({ spot: FARE, sigma: SIGMA, days: 14, notional: FARE, cap: 0.25, rungCount: 5, direction: "up" });
const DROP = buildLadder({ spot: FARE, sigma: SIGMA, days: 14, notional: FARE, cap: 0.25, rungCount: 5, direction: "down" });
const strikes = (l: typeof RISE) => l.rungs.map((r) => r.strike);

const OUTCOMES = [350, 400, 450, 520].map((end) => {
  const paid = payout(end, strikes(RISE), RISE.rungNotional, "up");
  return { end, move: end / FARE - 1, paid, ticket: end - paid + RISE.quotedPremium };
});

const tx = (sig: string) => `https://solscan.io/tx/${sig}?cluster=devnet`;
const short = (sig: string) => `${sig.slice(0, 8)}…`;

const DIFFERENCE = [
  ["If the fare rises", "you pay the new fare", "you're paid the rise"],
  ["Hold", "24–72 h, one airline", "14 days, any airline"],
  ["Who holds the money", "a company's balance sheet", "markets on Solana"],
  ["If the fare can't be read", "their call", "automatic refund"],
];

const PIPELINE = [
  { n: "01", name: "Read", tag: "signed", body: "Today's cheapest fare, hashed and signed, with the raw search archived." },
  { n: "02", name: "Price", tag: "rules", body: "Five steps of cover priced from the route's measured swings. Arithmetic, never a guess." },
  { n: "03", name: "Freeze", tag: "markets", body: "Your fee buys a share of five pm-AMM markets, one per 5% step." },
  { n: "04", name: "Settle", tag: "rules", body: "At 12:00 UTC the median fare across sources decides every step." },
  { n: "05", name: "Pay out", tag: "on chain", body: "Each winning step pays 1 mUSDC per token. No reading? Your fee back." },
];

const GUARDRAILS = [
  {
    Icon: Lock,
    meta: "Solana · pm-AMM",
    title: "Paid from the market",
    body: "Each payout is locked in a pm-AMM market the moment you buy. Freza can't run short of it, and can't hold it back.",
    link: { label: "open routes", href: "/lock" },
  },
  {
    Icon: FileCheck2,
    meta: "signed · published",
    title: "Signed fare readings",
    body: "Every fare Freza settles on is fingerprinted, signed and published with the raw search behind it. Anyone can re-check it.",
    link: { label: "settlement log", href: "/api/resolution-log" },
  },
  {
    Icon: RotateCcw,
    meta: "settle · refund",
    title: "Fee back if no reading",
    body: "If no valid fare is recorded around 12:00 UTC, nobody guesses which way it went. Every holder is refunded.",
    link: { label: "the rule", href: "/how-it-works#settlement" },
  },
];

const PROOF = [
  { step: "Open", what: "A five-step route created on pm-AMM", sig: "4eieRuNMhFfVokHFGxfMVLjduknp5JJ33CQoQkLUPjfMHTvbe5fBgTsop35c4LmtfTfsrH4PFpKT8vnG7K7WVZEi" },
  { step: "Buy · 1", what: "First step of cover, its own transaction", sig: "KFUPHUFkj6J6yLC3nYWMmomPek5ujqaTUNxvhrb1rVTW4L9m4Bi176jJuHm7nwBNJNL6eYxGEdU9GtZ6UuMej6o" },
  { step: "Buy · 5", what: "Fifth step, the last of the ladder", sig: "3vknCdX4u7xnQpK6MqMbe9jua2eToBbEXFJDDJUS2afvqYW68wfrpR4jHdcVef47xVht8LK5uXapgEUsqW6srGyE" },
  { step: "Drop side", what: "The other side of the route, opened beside it", sig: "4K2JEtKA22JPAiCc8bhHbsTPuzaEXwFM13u97dpkqz5itxoce54YumTQiasQgeQpFm5CzqjbCB9YGYBvuj6o9yQy" },
  { step: "Claim", what: "4.935306 tokens burned for 4.935306 mUSDC", sig: "45XYXC4wDparKGa7RXdxTZV5NjFa3fkf8QHzjUWYty5Y2iP18HZ9zWcr74K9KXfVZRJVb6D7rC2mxewpgAgCgzqv" },
];

const MEASURED: Array<[string, string, string]> = [
  ["Compute per step", "567k–733k CU", "measured"],
  ["Steps per hold", "5 transactions", "one each"],
  ["Size per step", "660 bytes", "of 1,232"],
];

function SectionHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead?: string }) {
  return (
    <Reveal className="mx-auto max-w-[56rem] text-center">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-5 text-[clamp(2.25rem,5.5vw,4.25rem)] font-normal leading-[1.02]">{title}</h2>
      {lead ? <p className="mx-auto mt-5 max-w-[44rem] text-[clamp(1.05rem,1.6vw,1.25rem)] text-dim">{lead}</p> : null}
    </Reveal>
  );
}

const label = "font-code text-sm font-medium uppercase tracking-wider";

export default function Home() {
  return (
    <>
      <ScrollHero background={<HeroBackground />} below={<HeroGlobe />}>
        <div className="mx-auto flex max-w-[52rem] flex-col items-center text-center">
          <h1 className="text-[clamp(2.25rem,5.5vw,4.5rem)] font-medium leading-[0.98] tracking-[-0.045em] text-white [text-shadow:0_2px_24px_rgba(0,0,0,0.85)]">
            Flight fares, frozen before they rise.
          </h1>
          <p className="mt-6 max-w-[38rem] text-[clamp(1.05rem,1.8vw,1.4rem)] leading-snug text-white/90 [text-shadow:0_1px_14px_rgba(0,0,0,0.9)]">
            Pay a small fee to hold today&apos;s fare. If it climbs, the rise is paid to you on Solana.
          </p>
          <Link href="#flights" className="btn-primary mt-8 px-8 py-4 text-lg">
            Find a fare to freeze
          </Link>
          <div className="mt-7 flex items-center gap-4 rounded-full border border-white/10 bg-black/45 px-5 py-2 backdrop-blur-md">
            <span className="font-code text-sm text-white/65">Built on</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="flex items-center gap-2">
              <img src="/brands/solana.svg" alt="" className="h-4" />
              <span className="text-[1.05rem] font-semibold tracking-[0.02em] text-white">Solana</span>
            </span>
          </div>
        </div>
      </ScrollHero>

      <HeroDock>
        <Suspense>
          <FlightSearch />
        </Suspense>
      </HeroDock>

      {/* The difference. */}
      <section className="shell py-28" id="proof">
        <SectionHead
          eyebrow="The difference"
          title="Priced by what the fare could do."
          lead="Airlines hold a fare for a day or two, on their own seats. Freza holds the route's cheapest fare for two weeks and pays out the rise."
        />
        <Stagger gap={0.15} className="mt-16 grid gap-6 lg:grid-cols-2">
          {[
            { head: "Today", dark: false, col: 1 },
            { head: "With Freza", dark: true, col: 2 },
          ].map(({ head, dark, col }) => (
            <StaggerItem key={head} className={dark ? "card-dark px-8 py-8 sm:px-12" : "card-muted px-8 py-8 sm:px-12"}>
              <div className="flex items-center justify-between">
                <p className={`${label} text-faint`}>{head}</p>
                {dark ? <Logo className="h-8 w-8" /> : null}
              </div>
              <dl className="mt-5">
                {DIFFERENCE.map((row) => (
                  <div key={row[0]} className={`flex items-baseline justify-between gap-6 border-t py-6 border-edge-strong/70`}>
                    <dt className="text-dim">{row[0]}</dt>
                    <dd className={`text-right text-[clamp(1rem,1.6vw,1.35rem)] ${dark ? "text-text" : "text-text/75"}`}>{row[col]}</dd>
                  </div>
                ))}
              </dl>
            </StaggerItem>
          ))}
        </Stagger>
        <Reveal>
          <p className="mt-10 text-center font-code text-sm text-faint">payout = steps the fare passed × fare × 5% · capped at 25%</p>
        </Reveal>
      </section>

      {/* The mechanism, one card per stage. */}
      <section className="mx-auto w-[min(1400px,calc(100%-2rem))] py-20">
        <SectionHead
          eyebrow="The mechanism"
          title="Five steps, all in the open."
          lead="Rules in code set every price. Markets on Solana hold every payout."
        />
        <Stagger className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((s, i) => (
            <StaggerItem key={s.n} className={i === 0 ? "card-dark p-8" : "card p-8"}>
              <p className={`font-code text-sm text-faint`}>{s.n}</p>
              <h3 className="mt-6 text-2xl font-medium">{s.name}</h3>
              <span className="tag mt-4">{s.tag}</span>
              <p className={`mt-5 leading-relaxed text-dim`}>{s.body}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* The ladder and outcomes. */}
      <section className="shell py-20">
        <SectionHead
          eyebrow="What you get"
          title="Where the fare ends, what you pay."
          lead={`One seat on a ${usd(FARE, 0)} London → New York fare. Freeze fee ${usd(RISE.quotedPremium)}, priced at a measured ${pct(SIGMA, 0)} yearly swing.`}
        />
        <div className="mt-16 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <Reveal className="card-muted">
            <p className={`${label} text-faint`}>Paid per step</p>
            <div className="mt-8 flex items-end gap-3">
              {RISE.rungs.map((r, i) => (
                <div key={r.strike} className="flex flex-1 flex-col items-center gap-2">
                  <span className="font-code text-xs text-freza">+{usd(RISE.rungNotional * (i + 1), 0)}</span>
                  <GrowBar height={(i + 1) * 34} delay={0.15 + i * 0.1} className="w-full rounded-t-2xl bg-text" />
                  <span className="font-code text-xs text-dim">{usd(r.strike, 0)}+</span>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={0.1} className="card-muted p-0">
            <div className={`grid grid-cols-[1fr_auto_auto] gap-x-6 px-8 pt-8 text-xs ${label} text-faint`}>
              <span>Fare ends</span>
              <span className="text-right">Paid to you</span>
              <span className="text-right">Ticket costs</span>
            </div>
            <ul className="mt-4 px-8 pb-4">
              {OUTCOMES.map((o) => (
                <li key={o.end} className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-6 border-t border-edge-strong/70 py-5">
                  <span className="text-xl">
                    {usd(o.end, 0)}{" "}
                    <span className={`font-code text-xs ${o.move > 0 ? "text-down" : o.move < 0 ? "text-up" : "text-faint"}`}>
                      {Math.abs(o.move) < 0.001 ? "flat" : `${o.move > 0 ? "+" : ""}${pct(o.move, 0)}`}
                    </span>
                  </span>
                  <span className="text-right text-xl text-freza">{usd(o.paid)}</span>
                  <span className="min-w-[6.5rem] text-right text-xl">{usd(o.ticket)}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
        <Reveal>
          <p className="mt-10 text-center text-dim">
            Already booked? Drop protection is the other side of the same route: {usd(DROP.quotedPremium)}, paid as the fare falls.
          </p>
        </Reveal>
      </section>

      {/* Guardrails. */}
      <section className="mx-auto w-[min(1400px,calc(100%-2rem))] py-20">
        <SectionHead eyebrow="Guardrails" title="Enforced on chain, not promised." lead="Three records, each one a link away." />
        <Stagger gap={0.12} className="mt-16 grid gap-6 lg:grid-cols-3">
          {GUARDRAILS.map((g) => (
            <StaggerItem key={g.title} className="card-muted flex flex-col px-9 py-9">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-edge bg-surface text-freza">
                  <g.Icon className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <span className="font-code text-sm text-faint">{g.meta}</span>
              </div>
              <h3 className="mt-8 text-[1.9rem] font-medium">{g.title}</h3>
              <p className="mt-5 flex-1 text-lg leading-relaxed text-dim">{g.body}</p>
              <a href={g.link.href} className="mono-link mt-8 inline-flex items-center gap-1">
                {g.link.label} <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* Proof. */}
      <section className="shell py-20">
        <SectionHead
          eyebrow="Proof"
          title="Real transactions, on chain."
          lead="A route opened, a hold bought one step per transaction, and a winning step claimed, each one on the explorer."
        />
        <div className="mt-16 grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
          <Reveal className="card-muted px-8 py-8 sm:px-10">
            <p className={`${label} text-faint`}>Fare hold · Solana</p>
            <ul className="mt-4">
              {PROOF.map((p) => (
                <li key={p.step} className="grid grid-cols-[6rem_1fr_auto] items-baseline gap-4 py-4">
                  <span className="font-medium">{p.step}</span>
                  <span className="text-dim">{p.what}</span>
                  <a href={tx(p.sig)} target="_blank" rel="noreferrer" className="font-code text-sm text-faint hover:text-text">
                    {short(p.sig)}
                  </a>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1} className="card-muted px-8 py-8 sm:px-10">
            <p className={`${label} text-faint`}>Measured on chain</p>
            <ul className="mt-4">
              {MEASURED.map(([k, v, note]) => (
                <li key={k} className="grid grid-cols-[1fr_auto] items-baseline gap-4 py-4">
                  <span className="text-dim">{k}</span>
                  <span className="text-right">
                    <span className="font-medium text-up">{v}</span> <span className="font-code text-xs text-faint">{note}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
        <Reveal>
          <p className="mt-10 text-center text-dim">Freza keeps a margin on each fee. The most you can ever lose is the fee you paid.</p>
        </Reveal>
      </section>

      {/* Closing call. */}
      <section className="mx-auto w-[min(1400px,calc(100%-2rem))] pb-16 pt-12">
        <ScaleIn className="inverse rounded-[48px] px-8 py-28 text-center">
          <h2 className="mx-auto max-w-[14ch] text-[clamp(2.5rem,6vw,5rem)] font-normal leading-[1.02]">
            Pay today&apos;s fare, whenever you book.
          </h2>
          <Link href="#flights" className="btn-primary mt-12 px-9 py-4 text-lg">
            Find a fare to freeze
          </Link>
        </ScaleIn>
      </section>
    </>
  );
}

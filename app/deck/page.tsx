import { Deck, Slide, Card, Stat, Formula } from "@/components/deck/Deck";
import { Arrow, Bars, BookingCurve, FareLine, LadderStairs, Node, PmAmmCurves, Sequence } from "@/components/deck/figures";
import { HeroBackground, HeroGlobe } from "@/components/HeroArt";
import { Logo } from "@/components/Logo";
import { BuiltOnSolana } from "@/components/deck/BuiltOnSolana";
import { Eye, Search, Snowflake, Ticket, TrendingDown, TrendingUp } from "lucide-react";
import { ArchitectureDiagram } from "@/components/ArchitectureDiagram";
import { buildLadder, horizonSigma } from "@/lib/pricing";
import { DESK_CUT, deskQuote } from "@/lib/desk";
import { historyFor } from "@/lib/fareHistory.cjs";

export const metadata = { title: "Technical deck" };
export const dynamic = "force-dynamic";

/* The chart: New York → Los Angeles, the most volatile saved history. */
const CHART_ROUTE = "JFK-LAX-2026-12-28-ECONOMY";
/* The ladder and desk example: London → New York, on sale now. */
const LIVE_ROUTE = "LHR-JFK-2027-02-04-ECONOMY";
const LIVE_DEPARTS = "2027-02-04";

export default function TechnicalDeck() {
  /* Real data: the cheapest fare for one departure, once a day. */
  const points = historyFor(CHART_ROUTE);
  const prices = points.map((p) => p.price);
  const sigma = Math.max(0.75, horizonSigma(prices, 14) ?? 0);
  /* The hold to draw: the 14-day window in the last 40 days where the fare rose most. */
  let holdFrom = Math.max(0, points.length - 40);
  for (let i = holdFrom; i + 14 < points.length; i++) {
    if (prices[i + 14] / prices[i] > prices[holdFrom + 14] / prices[holdFrom]) holdFrom = i;
  }
  const drawn = buildLadder({ spot: prices[holdFrom], sigma, days: 14, notional: prices[holdFrom], cap: 0.25, rungCount: 5, direction: "up" });

  /* Today's freeze on a route on sale, from the code that prices a real one. */
  const live = historyFor(LIVE_ROUTE).map((p) => p.price);
  const spot = live[live.length - 1];
  const liveSigma = Math.max(0.75, horizonSigma(live, 14) ?? 0);
  const ladder = buildLadder({ spot, sigma: liveSigma, days: 14, notional: spot, cap: 0.25, rungCount: 5, direction: "up" });

  /* A booking 7 days into that hold, with the fare up 12%: what the desk pays. */
  const now = Math.floor(Date.now() / 1000);
  const hold = { expiryTs: now + 7 * 86400, sigma: liveSigma, direction: "up" as const, rungs: ladder.rungs };
  const bookFare = Math.round(spot * 1.12);
  const quote = deskQuote(hold, ladder.rungs.map(() => ladder.rungNotional), bookFare, LIVE_DEPARTS, now);

  const slides = [
    {
      title: "Freza",
      body: (
        <div className="relative h-full">
          <HeroBackground />
          <div className="absolute inset-x-0 bottom-[-64%] mx-auto aspect-square w-[60%] opacity-90">
            <HeroGlobe />
          </div>
          <div className="relative flex h-full flex-col items-center px-16 pt-[80px] text-center">
            <div className="relative">
              <div className="absolute inset-[-40%] rounded-full bg-freza/25 blur-[60px]" aria-hidden />
              <Logo className="relative h-[130px] w-[130px] rounded-[30px] shadow-[0_0_80px_rgba(56,189,248,0.35)] ring-1 ring-white/20" />
            </div>
            <p className="mt-5 text-[40px] font-medium tracking-[-0.03em]">Freza <span className="text-dim">· technical deck</span></p>
            <h1 className="mt-4 text-[112px] font-medium leading-[0.95] tracking-[-0.05em]">Freeze the fare.</h1>
            <p className="mt-7 max-w-[46ch] text-[26px] leading-[1.45] text-dim">
              Five pm-AMM markets per freeze, a signed fare reading, paid out at booking.
            </p>
            <div className="mt-7">
              <BuiltOnSolana />
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "The problem",
      body: (
        <Slide
          title="Fares move faster than people decide."
          lede="You find a fare, you wait a day for a colleague or a visa, and it's gone. New York → Los Angeles for 28 December, the cheapest fare every day for two months:"
        >
          <div className="grid grid-cols-[1fr_330px] gap-10">
            <Card className="p-5">
              <FareLine points={points} holdFrom={holdFrom} strikes={drawn.rungs.map((r) => r.strike)} />
            </Card>
            <div className="flex flex-col justify-center gap-9">
              <Stat label="Range in 60 days" value={`$${Math.min(...prices)}–$${Math.max(...prices)}`} />
              <Stat label="14-day volatility" value={`${Math.round(sigma * 100)}%`} note="a year, measured on this route's own history" tone="freza" />
              <Stat label="The shaded hold" value={`+${Math.round((prices[holdFrom + 14] / prices[holdFrom] - 1) * 100)}%`} note="what a 14-day freeze from that day would have covered" tone="up" />
            </div>
          </div>
        </Slide>
      ),
    },
    {
      title: "Why a curve",
      body: (
        <Slide
          title="Nobody trades this fare. A curve can still make a market in it."
          lede="Options need a market in the thing they cover. There will never be an order book for one route, one date, one cabin. pm-AMM, Paradigm's AMM for prediction markets, quotes a binary outcome from reserves alone, with liquidity that tightens as expiry nears."
        >
          <div className="grid grid-cols-[1fr_640px] gap-12">
            <div className="space-y-6">
              <Formula>
                {"(y − x)·Φ(z) + L√(T−t)·φ(z) − y = 0\n"}
                {"z = (y − x) / L√(T−t)\n"}
                {"price of YES = Φ(z)"}
              </Formula>
              <ul className="space-y-3 text-[19px] leading-[1.5] text-dim">
                <li><span className="text-text">x, y</span> — the pool&apos;s YES and NO reserves; <span className="text-text">L</span> — liquidity</li>
                <li><span className="text-text">Uniform loss-versus-rebalancing</span> over the market&apos;s life, so a liquidity provider&apos;s cost is predictable to the day</li>
                <li><span className="text-text">Opens instantly</span> at a seed price we set from our model, no counterparty needed</li>
                <li><span className="text-text">Each YES pays 1 mUSDC</span> if the outcome happens, 0 if not</li>
              </ul>
            </div>
            <Card className="p-5">
              <PmAmmCurves />
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "The ladder",
      body: (
        <Slide
          title="A freeze is five binary markets, one for each step of a rise."
          lede={`Each step is its own pm-AMM market: "does the fare finish above this level?" Steps sit at the middle of each 5% band (2.5, 7.5 … 22.5% above the frozen fare), so the ladder pays, on average, exactly the rise you suffer, up to 25%.`}
        >
          <div className="grid grid-cols-[1fr_520px] gap-12">
            <Card className="p-6">
              <LadderStairs spot={spot} rungs={ladder.rungs} />
              <p className="mt-2 font-code text-[13px] text-faint">
                Chance each step pays · London → New York at ${spot}, 14 days, σ {Math.round(liveSigma * 100)}% · priced live by lib/pricing-core.cjs
              </p>
            </Card>
            <div className="flex flex-col justify-center gap-8">
              <Stat label="Cover per step" value={`$${ladder.rungNotional.toFixed(2)}`} note="5% of the fare, per seat" />
              <Stat label="Fair price of the freeze" value={`$${ladder.fairPremium.toFixed(2)}`} />
              <Stat
                label="What the traveller pays"
                value={`$${ladder.quotedPremium.toFixed(2)}`}
                note={`${(ladder.pctOfNotional * 100).toFixed(1)}% of the fare · with a 25% load and the pool's 2% fee`}
                tone="freza"
              />
            </div>
          </div>
        </Slide>
      ),
    },
    {
      title: "Pricing",
      body: (
        <Slide title="Priced on how fares actually move." className="">
          <div className="grid grid-cols-3 gap-6">
            <Card>
              <p className="text-[18px] font-medium text-dim">Each step</p>
              <Formula>{"P(fare ≥ K) = Φ(d₂)\nd₂ = [ln(S/K) + μ − σ²T/2] / σ√T"}</Formula>
              <p className="mt-4 text-[17px] leading-[1.55] text-dim">
                A digital option on a lognormal fare. <span className="text-text">σ</span> is measured per route from real
                14-day moves, never below 75%. <span className="text-text">μ</span> is the booking-curve climb inside the hold.
              </p>
            </Card>
            <Card>
              <p className="text-[18px] font-medium text-dim">The booking curve · drift</p>
              <BookingCurve />
              <p className="mt-2 text-[16px] leading-[1.5] text-dim">Flat until 21 days out, then steps at the 21/14/7/3-day fences. Freeze early.</p>
            </Card>
            <Card>
              <p className="text-[18px] font-medium text-dim">Backtest · payout ÷ fees</p>
              <div className="mt-6">
                <Bars
                  max={1.7}
                  unit="×"
                  rows={[
                    { label: "New York → LA at 35% σ", value: 1.53, tone: "down", note: "loses" },
                    { label: "New York → LA at measured 73%", value: 0.78, tone: "up" },
                  ]}
                />
              </div>
              <p className="mt-6 text-[16px] leading-[1.5] text-dim">
                Every past 14-day hold replayed on saved fare histories. A freeze costing over 15% of the fare is refused.
              </p>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "Two sides",
      body: (
        <Slide
          title="Travellers mostly pay each other."
          lede="Someone who hasn't booked fears a rise. Someone who has booked fears a drop. Freza sells both, on the same fare reading, so whichever way the fare moves the other side's fees help fund the winners."
        >
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6">
            <Card className="border-up/40">
              <div className="flex items-center gap-4"><TrendingUp className="h-14 w-14 text-up" strokeWidth={1.5} /><p className="text-[22px] font-medium text-up">Freeze protects a rise</p></div>
              <p className="mt-3 text-[30px] font-medium">Haven&apos;t booked yet</p>
              <p className="mt-2 text-[18px] text-dim">Five steps above the frozen fare. Book through Freza and the desk pays the freeze out on the spot.</p>
            </Card>
            <div className="flex flex-col items-center gap-3">
              <Node title="One fare reading" sub="settles both" tone="freza" className="text-center" />
            </div>
            <Card className="border-down/40">
              <div className="flex items-center gap-4"><TrendingDown className="h-14 w-14 text-down" strokeWidth={1.5} /><p className="text-[22px] font-medium text-down">Drop cover protects a fall</p></div>
              <p className="mt-3 text-[30px] font-medium">Already booked</p>
              <p className="mt-2 text-[18px] text-dim">Five steps below the fare paid. Nothing to book; pays at the end if the fare has fallen.</p>
            </Card>
          </div>
          <p className="mt-10 font-code text-[14px] text-faint">
            config/assets.cjs derives the drop route from the rise route, so the two can never disagree about the route or its feed.
          </p>
        </Slide>
      ),
    },
    {
      title: "Buying on chain",
      body: (
        <Slide
          title="One swap per step, because compute binds before size."
          lede="A pm-AMM swap solves the invariant on chain. Measured on Solana: 567k–733k compute units per swap, against 1.4M per transaction. So five steps need five transactions, planned by measured size and compute."
        >
          <div className="grid grid-cols-[1fr_380px] gap-10">
            <Card className="p-5">
              <Sequence
                w={1000}
                h={380}
                actors={["Browser wallet", "Freza app", "pm-AMM program"]}
                steps={[
                  { from: 0, to: 1, label: "quote: route, seats" },
                  { from: 1, to: 1, label: "price 5 steps, check ≤ 15%", note: "lib/quote.ts" },
                  { from: 1, to: 0, label: "5 transactions, 1 of 5 … 5 of 5" },
                  { from: 0, to: 2, label: "swap USDC → YES  ×5", note: "compute budget + ATA per tx", tone: "freza" },
                  { from: 2, to: 0, label: "YES tokens: the cover", tone: "up" },
                ]}
              />
            </Card>
            <div className="flex flex-col justify-center gap-8">
              <Stat label="Compute per swap" value="567k–733k" note="dearer near the 1% tail" />
              <Stat label="Bytes per step" value="660" note="of 1,232: size never binds first" />
              <Stat label="To open a route" value="0.2 SOL" note="five markets, ~0.04 SOL each" />
            </div>
          </div>
        </Slide>
      ),
    },
    {
      title: "Settlement",
      body: (
        <Slide
          title="No oracle prices one route on one date. So Freza reads it, and shows its work."
        >
          <div className="flex items-stretch">
            <Node title="Fixed query" sub={"origin · destination\ndate · cabin · 1 adult\ncheapest fare"} />
            <Arrow />
            <Node title="Raw result archived" sub="data/attestations/" />
            <Arrow />
            <Node title="SHA-256 published" sub="anyone can re-check" />
            <Arrow />
            <Node title="Ed25519 signed" sub="by the attestor key" tone="freza" />
            <Arrow />
            <Node title="Median of sources" sub="Google Flights + others" />
            <Arrow />
            <Node title="resolveMarket ×5" sub="then claim: 1 mUSDC per winning YES" tone="up" />
          </div>
          <div className="mt-10 grid grid-cols-3 gap-6">
            <Card>
              <p className="text-[22px] font-medium">12:00 UTC, ±1 hour</p>
              <p className="mt-2 text-[17px] leading-[1.55] text-dim">Every hold ends at noon UTC on its last day. Only a reading inside the hour counts.</p>
            </Card>
            <Card>
              <p className="text-[22px] font-medium">Refuses to guess</p>
              <p className="mt-2 text-[17px] leading-[1.55] text-dim">Late, unsigned, or a fingerprint that doesn&apos;t match its archive: the keeper waits and retries.</p>
            </Card>
            <Card>
              <p className="text-[22px] font-medium">Refund, not a coin flip</p>
              <p className="mt-2 text-[17px] leading-[1.55] text-dim">No valid reading 24 hours after expiry: every holder gets their fee back. One pure rule, lib/settlement.cjs, tested.</p>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "Booking",
      body: (
        <Slide
          title="Book the flight, get paid in the same transaction."
          lede="The Freza desk buys the cover at booking. The customer signs the desk's offer; the server checks it and sends it, so the desk's limits see every payout that leaves."
        >
          <Card className="p-5">
            <Sequence
              h={380}
              actors={["Customer", "Freza server", "Desk wallet", "Solana"]}
              steps={[
                { from: 0, to: 1, label: "POST /api/book  {wallet, hold}" },
                { from: 1, to: 3, label: "read cover balances + today's real fare", note: "one live search per route per day" },
                { from: 1, to: 1, label: "price · limits · record offer", note: "lib/desk.ts · lib/deskLedger.ts" },
                { from: 1, to: 0, label: "unsigned tx + nonce: cover → desk, mUSDC → customer" },
                { from: 0, to: 1, label: "POST /api/book/send  — signed by the customer", tone: "freza" },
                { from: 2, to: 1, label: "checks it is the offer, adds the desk's signature" },
                { from: 1, to: 3, label: "send · confirm · mark sent", tone: "up" },
              ]}
            />
          </Card>
        </Slide>
      ),
    },
    {
      title: "The desk",
      body: (
        <Slide title="What the desk pays, and how much risk it takes.">
          <div className="grid grid-cols-[1.1fr_1fr] gap-8">
            <div className="space-y-6">
              <Formula>
                {"payout = Σ  held_k · P(fare_T ≥ K_k | fare today, days left)\n"}
                {`         × (1 − ${DESK_CUT})`}
              </Formula>
              <Card className="p-6">
                <p className="text-[18px] font-medium text-dim">
                  Example · frozen at ${spot}, booked 7 days in at ${bookFare}
                </p>
                <table className="mt-4 w-full text-[17px] tabular-nums">
                  <tbody>
                    {quote.steps.map((s, k) => (
                      <tr key={k} className="border-t border-edge">
                        <td className="py-2 text-dim">≥ ${s.strike.toFixed(0)}</td>
                        <td className="py-2">{s.inTheMoney ? <span className="text-up">passed</span> : <span className="text-faint">not yet</span>}</td>
                        <td className="py-2 text-right">{(s.price * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-4 flex justify-between border-t border-edge pt-3 text-[19px]">
                  <span className="text-dim">Market price → paid now</span>
                  <span className="font-medium tabular-nums">
                    ${quote.market.toFixed(2)} → <span className="text-up">${quote.payout.toFixed(2)}</span>
                  </span>
                </div>
              </Card>
            </div>
            <div className="space-y-6">
              <Card>
                <p className="text-[18px] font-medium text-dim">Break-even cut · replayed on real histories</p>
                <div className="mt-6">
                  <Bars
                    max={45}
                    unit="%"
                    rows={[
                      { label: "New York → LA (not sold)", value: 39, tone: "dim" },
                      { label: "Singapore → Tokyo", value: 31.2, tone: "dim" },
                      { label: "London → New York", value: 0, tone: "dim" },
                      { label: "Routes on sale, together", value: 20.9, tone: "freza", note: "cut set at 30%" },
                    ]}
                  />
                </div>
              </Card>
              <Card>
                <p className="text-[18px] font-medium text-dim">Limits that grow with the reserve</p>
                <ul className="mt-3 space-y-2 text-[18px] text-dim">
                  <li><span className="text-text">40%</span> of the reserve paid out a day</li>
                  <li><span className="text-text">25%</span> carried on any one flight — it settles on one reading</li>
                  <li><span className="text-text">50 mUSDC</span> floor, always kept back</li>
                </ul>
              </Card>
            </div>
          </div>
        </Slide>
      ),
    },
    {
      title: "Rebalancer",
      body: (
        <Slide
          title="Every freeze pushes a price up. The rebalancer pushes it back."
          lede="Buying YES moves the curve, and nothing moves it back, so after enough freezes a route costs more than it's worth. Each hour the desk sells the cover it bought at booking, or buys the other side, until each step is back at fair value × (1 + load)."
        >
          <div className="grid grid-cols-[1fr_420px] gap-10">
            <Card>
              <p className="text-[18px] font-medium text-dim">One real run · step price</p>
              <p className="mt-2 flex gap-5 font-code text-[12px] text-faint">
                <span><span className="mr-1.5 inline-block h-2 w-4 rounded-full bg-down/50" />before</span>
                <span><span className="mr-1.5 inline-block h-2 w-4 rounded-full bg-up" />after</span>
                <span><span className="mr-1.5 inline-block h-3 w-[2px] bg-text align-middle" /> target</span>
              </p>
              <div className="mt-6 grid grid-cols-2 gap-x-10 gap-y-5">
                {[
                  ["Drop cover · step 4", 0.296, 0.129, 0.127],
                  ["Drop cover · step 3", 0.301, 0.247, 0.243],
                  ["Freeze · step 5", 0.307, 0.154, 0.16],
                  ["Freeze · step 3", 0.382, 0.317, 0.303],
                ].map(([label, a, b, t]) => (
                  <div key={label as string}>
                    <p className="text-[16px] text-dim">{label}</p>
                    <div className="relative mt-3 h-3 rounded-full bg-surface">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-down/50" style={{ width: `${(a as number) * 250}%` }} />
                      <div className="absolute inset-y-0 left-0 rounded-full bg-up" style={{ width: `${(b as number) * 250}%` }} />
                      <div className="absolute -inset-y-1 w-[2px] bg-text" style={{ left: `${(t as number) * 250}%` }} />
                    </div>
                    <p className="mt-2 font-code text-[13px] text-faint">
                      {(a as number).toFixed(3)} → {(b as number).toFixed(3)}  ({(t as number).toFixed(3)})
                    </p>
                  </div>
                ))}
              </div>
            </Card>
            <div className="flex flex-col justify-center gap-8">
              <Stat label="Per hold, per run" value="10 mUSDC" note="so every hold gets its turn" />
              <Stat label="Per day" value="60 mUSDC" />
              <Stat label="Stops buying at" value="300 mUSDC" note="of reserve, so payouts at booking come first" tone="freza" />
            </div>
          </div>
        </Slide>
      ),
    },
    {
      title: "Architecture",
      body: (
        <div className="flex h-full items-start gap-10 px-16 pb-24 pt-16">
          <div className="w-[330px] shrink-0">
            <h2 className="text-[52px] font-medium leading-[1.04] tracking-[-0.035em]">One engine, browser to chain.</h2>
            <p className="mt-6 text-[19px] leading-[1.55] text-dim">
              The pricing code that quotes a freeze also seeds its markets, values it at booking and backs 106 tests.
            </p>
          </div>
          <div className="-mt-6 overflow-hidden rounded-[24px]" style={{ zoom: 0.69 }}>
            <ArchitectureDiagram />
          </div>
        </div>
      ),
    },
    {
      title: "Roadmap",
      body: (
        <Slide title="From two routes to every route.">
          <div className="grid grid-cols-2 gap-6">
            <Card>
              <p className="text-[24px] font-medium">Any route, on demand</p>
              <p className="mt-3 text-[18px] leading-[1.55] text-dim">
                Opening a route is one row of config and one keeper command, about 0.2 SOL a ladder. Next: open a route the
                moment a traveller searches it.
              </p>
            </Card>
            <Card>
              <p className="text-[24px] font-medium">More fare sources</p>
              <p className="mt-3 text-[18px] leading-[1.55] text-dim">
                Settlement already takes the median across sources. Each new booking site is one more signed reading, and an
                open dispute window on top.
              </p>
            </Card>
            <Card>
              <p className="text-[24px] font-medium">A deeper desk</p>
              <p className="mt-3 text-[18px] leading-[1.55] text-dim">
                Its limits are shares of its reserve, so they grow as it does. Outside liquidity providers can earn the
                pm-AMM fees on every freeze.
              </p>
            </Card>
            <Card>
              <p className="text-[24px] font-medium">Inside booking flows</p>
              <p className="mt-3 text-[18px] leading-[1.55] text-dim">
                A freeze is five tokens and one quote call. Any travel app can offer it at checkout and let Freza price and
                settle it.
              </p>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "Why pm-AMM",
      body: (
        <Slide title="Four things a fare freeze needs. Only one market design has all four.">
          {(() => {
            const needs = ["No counterparty needed", "Fixed payout, quoted up front", "Liquidity deepens toward expiry", "Pool cost spread evenly to expiry"];
            const rows: [string, boolean[], string][] = [
              ["Order book", [false, true, false, false], "empty: nobody makes markets in one route on one date"],
              ["Parimutuel", [true, false, false, true], "payout unknown until the pool closes"],
              ["LMSR", [true, true, false, false], "blind to time, subsidy fixed up front"],
              ["Constant product", [true, true, false, false], "losses to the pool spike near expiry"],
              ["pm-AMM", [true, true, true, true], "built for outcomes that expire"],
            ];
            return (
              <div className="grid grid-cols-[300px_repeat(4,1fr)] items-center">
                <div />
                {needs.map((n) => (
                  <p key={n} className="px-4 pb-4 text-center text-[18px] leading-[1.3] text-dim">{n}</p>
                ))}
                {rows.map(([name, has, why]) => {
                  const win = name === "pm-AMM";
                  return (
                    <div key={name} className={`contents`}>
                      <div className={`border-t py-3.5 ${win ? "border-white/60" : "border-edge"}`}>
                        <p className={`text-[28px] font-medium tracking-[-0.02em] ${win ? "text-text" : "text-dim"}`}>{name}</p>
                        <p className={`mt-1 text-[14px] ${win ? "text-up" : "text-faint"}`}>{why}</p>
                      </div>
                      {has.map((h, k) => (
                        <div key={k} className={`flex h-full items-center justify-center border-t ${win ? "border-white/60" : "border-edge"}`}>
                          {h ? (
                            <span
                              className={`block h-7 w-7 rounded-full ${win ? "bg-up shadow-[0_0_28px_rgba(74,222,128,0.7)]" : "bg-text/40"}`}
                            />
                          ) : (
                            <span className="block h-7 w-7 rounded-full border-2 border-edge-strong" />
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </Slide>
      ),
    },
    {
      title: "pm-AMM, end to end",
      body: (
        <Slide title="One freeze, start to finish, on pm-AMM.">
          {(() => {
            const W = 1470;
            const stops: { x: number; when: string; what: string; call: string; tone: string; up: boolean }[] = [
              { x: 110, when: "before sale", what: "Open", call: "createMarket ×5", tone: "var(--text)", up: true },
              { x: 360, when: "day 0", what: "Freeze", call: "swap USDC → YES ×5", tone: "var(--freza)", up: false },
              { x: 640, when: "every hour", what: "Rebalance", call: "yesToUsdc · usdcToNo", tone: "var(--text-dim)", up: true },
              { x: 900, when: "any day", what: "Book & get paid", call: "YES → desk · mUSDC → you, one tx", tone: "var(--up)", up: false },
              { x: 1150, when: "day 14 · 12:00 UTC", what: "Settle", call: "resolveMarket ×5", tone: "var(--warn)", up: true },
              { x: 1340, when: "after", what: "Claim", call: "claimWinnings: 1 YES = 1 mUSDC", tone: "var(--warn)", up: false },
            ];
            return (
              <div className="relative mt-6" style={{ width: W, height: 520 }}>
                <div className="absolute left-0 right-0 top-[228px] h-[3px] rounded-full bg-gradient-to-r from-white/30 via-freza to-warn" />
                {stops.map((s) => (
                  <div key={s.what} className="absolute" style={{ left: s.x, top: 0, height: 460 }}>
                    <span
                      className="absolute top-[218px] block h-[23px] w-[23px] -translate-x-1/2 rounded-full border-[3px] bg-ink"
                      style={{ borderColor: s.tone, boxShadow: `0 0 24px ${s.tone}` }}
                    />
                    <div className={`absolute w-[260px] -translate-x-1/2 text-center ${s.up ? "bottom-[260px]" : "top-[268px]"}`}>
                      <p className="text-[15px] text-faint">{s.when}</p>
                      <p className="mt-1 text-[32px] font-medium tracking-[-0.02em]" style={{ color: s.tone }}>{s.what}</p>
                      <p className="mt-2 font-code text-[14px] text-dim">{s.call}</p>
                    </div>
                  </div>
                ))}
                <p className="absolute bottom-0 left-0 text-[20px] text-dim">
                  Five markets per freeze, ten per route. Every step of the product is a pm-AMM instruction.
                </p>
              </div>
            );
          })()}
        </Slide>
      ),
    },
    {
      title: "Why Solana",
      body: (
        <div className="flex h-full px-16 pb-24 pt-16">
          <div className="flex w-[440px] shrink-0 flex-col justify-between pr-12">
            <h2 className="text-[64px] font-medium leading-[1] tracking-[-0.04em]">Why it has to be Solana.</h2>
            <p className="text-[21px] leading-[1.5] text-dim">
              A freeze is heavy maths a traveller should never feel. Anywhere else, it&apos;s too slow or too expensive to be a
              checkout button.
            </p>
          </div>
          <div className="mt-24 flex flex-1 flex-col justify-center border-l border-edge pl-14">
            {[
              ["733k", "compute units", "pm-AMM's invariant solved on chain, in every swap, for a fraction of a cent.", "text-freza"],
              ["5", "transactions", "one per step, confirmed in seconds. Freezing feels like buying.", "text-text"],
              ["1", "transaction", "at booking: cover to the desk, money to you, atomically.", "text-up"],
              ["0", "wallets to install", "made in the browser. The traveller only ever sees their fare.", "text-text"],
            ].map(([n, unit, d, c]) => (
              <div key={unit} className="flex items-baseline gap-8 border-b border-edge py-4 last:border-0">
                <p className={`w-[260px] shrink-0 text-right text-[80px] font-medium leading-none tabular-nums tracking-[-0.05em] ${c}`}>{n}</p>
                <div>
                  <p className="text-[26px] font-medium">{unit}</p>
                  <p className="mt-1 text-[18px] leading-[1.45] text-dim">{d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    {
      title: "Demo",
      body: (
        <div className="relative h-full">
          <HeroBackground />
          <div className="relative flex h-full flex-col items-center justify-center px-24 text-center">
            <div className="relative">
              <div className="absolute inset-[-40%] rounded-full bg-freza/25 blur-[60px]" aria-hidden />
              <Logo className="relative h-[110px] w-[110px] rounded-[26px] shadow-[0_0_80px_rgba(56,189,248,0.35)] ring-1 ring-white/20" />
            </div>
            <h2 className="mt-8 text-[88px] font-medium leading-[0.98] tracking-[-0.045em]">Search. Freeze. Book.</h2>
            <ol className="mt-12 grid w-full max-w-[1300px] grid-cols-4 gap-5 text-left">
              {[
                [Search, "Search", "Real Google Flights results for a route and date."],
                [Snowflake, "Freeze", `Five swaps, one per step. About ${(ladder.pctOfNotional * 100).toFixed(0)}% of the fare.`],
                [Eye, "Watch", "My holds reads the cover straight from the wallet's tokens."],
                [Ticket, "Book", "The desk pays the freeze out in the same transaction."],
              ].map(([Icon, t, d]) => {
                const I = Icon as typeof Search;
                return (
                  <li key={t as string} className="rounded-[24px] border border-edge bg-black/60 p-6">
                    <I className="h-12 w-12 text-freza" strokeWidth={1.5} />
                    <p className="mt-4 text-[28px] font-medium">{t as string}</p>
                    <p className="mt-2 text-[17px] leading-[1.5] text-dim">{d as string}</p>
                  </li>
                );
              })}
            </ol>
            <a href="https://freza.luffyy.tech" target="_blank" rel="noreferrer" className="mt-12 font-code text-[26px] text-freza hover:underline">
              freza.luffyy.tech
            </a>
            <div className="mt-6">
              <BuiltOnSolana />
            </div>
          </div>
        </div>
      ),
    },
  ];

  return <Deck slides={slides} mark />;
}

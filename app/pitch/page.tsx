import { Deck, Slide, Card, Stat } from "@/components/deck/Deck";
import { FareLine } from "@/components/deck/figures";
import { HeroBackground, HeroGlobe } from "@/components/HeroArt";
import { Logo } from "@/components/Logo";
import { buildLadder, horizonSigma } from "@/lib/pricing";
import { historyFor } from "@/lib/fareHistory.cjs";

export const metadata = { title: "Pitch" };
export const dynamic = "force-dynamic";

const ROUTES = [
  { key: "JFK-LAX-2026-12-28-ECONOMY", name: "New York → Los Angeles", date: "28 Dec" },
  { key: "LHR-JFK-2027-02-04-ECONOMY", name: "London → New York", date: "4 Feb" },
  { key: "SIN-HND-2027-02-04-ECONOMY", name: "Singapore → Tokyo", date: "4 Feb" },
];

/** What a route's daily fare did: range, biggest one-day jump, biggest 14-day rise and fall. */
function moves(prices: number[]) {
  let day = 0;
  let up = 0;
  let down = 0;
  for (let i = 1; i < prices.length; i++) day = Math.max(day, Math.abs(prices[i] / prices[i - 1] - 1));
  for (let i = 0; i + 14 < prices.length; i++) {
    up = Math.max(up, prices[i + 14] / prices[i] - 1);
    down = Math.min(down, prices[i + 14] / prices[i] - 1);
  }
  return { lo: Math.min(...prices), hi: Math.max(...prices), day, up, down };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Check({ yes, children }: { yes: boolean; children: React.ReactNode }) {
  return (
    <p className={`flex items-start gap-3 text-[18px] leading-[1.45] ${yes ? "text-text" : "text-faint"}`}>
      <span className={`mt-[2px] font-code ${yes ? "text-up" : "text-down"}`}>{yes ? "✓" : "✕"}</span>
      <span>{children}</span>
    </p>
  );
}

export default function PitchDeck() {
  /* Real data: the cheapest Google Flights fare for one departure, read once a day. */
  const chart = historyFor(ROUTES[0].key);
  const chartPrices = chart.map((p) => p.price);
  const chartMoves = moves(chartPrices);
  let holdFrom = 0;
  for (let i = 0; i + 14 < chartPrices.length; i++) {
    if (chartPrices[i + 14] / chartPrices[i] > chartPrices[holdFrom + 14] / chartPrices[holdFrom]) holdFrom = i;
  }
  const routeMoves = ROUTES.map((r) => ({ ...r, ...moves(historyFor(r.key).map((p) => p.price)) }));

  /* The worked example: today's London → New York freeze, priced by the code that sells it. */
  const live = historyFor(ROUTES[1].key).map((p) => p.price);
  const spot = live[live.length - 1];
  const sigma = Math.max(0.75, horizonSigma(live, 14) ?? 0);
  const ladder = buildLadder({ spot, sigma, days: 14, notional: spot, cap: 0.25, rungCount: 5, direction: "up" });
  const payoutAt = (fare: number) => ladder.rungs.filter((r) => fare >= r.strike).length * ladder.rungNotional;
  const outcomes = [0, 0.05, 0.1, 0.2, 0.3].map((r) => Math.round(spot * (1 + r)));

  const slides = [
    {
      title: "Freza",
      body: (
        <div className="relative h-full">
          <HeroBackground />
          <div className="absolute inset-x-0 bottom-[-64%] mx-auto aspect-square w-[60%] opacity-90">
            <HeroGlobe />
          </div>
          <div className="relative flex h-full flex-col items-center px-16 pt-[96px] text-center">
            <div className="relative">
              <div className="absolute inset-[-40%] rounded-full bg-freza/25 blur-[60px]" aria-hidden />
              <Logo className="relative h-[150px] w-[150px] rounded-[34px] shadow-[0_0_80px_rgba(56,189,248,0.35)] ring-1 ring-white/20" />
            </div>
            <p className="mt-6 text-[44px] font-medium tracking-[-0.03em]">Freza</p>
            <h1 className="mt-6 text-[124px] font-medium leading-[0.95] tracking-[-0.05em]">Freeze the fare.</h1>
            <p className="mt-7 max-w-[40ch] text-[28px] leading-[1.45] text-dim">
              Book when you&apos;re ready. Get paid if it moved.
            </p>
          </div>
        </div>
      ),
    },
    {
      title: "The pain",
      body: (
        <Slide
          eyebrow="01 · The pain"
          title="You found the fare. You waited a few days. It's gone."
          lede={`The same seat on the same flight, New York → Los Angeles on ${ROUTES[0].date}. The cheapest fare on Google Flights, read every day for two months:`}
        >
          <div className="grid grid-cols-[1fr_330px] gap-10">
            <Card className="p-5">
              <FareLine points={chart} holdFrom={holdFrom} strikes={[]} h={330} />
            </Card>
            <div className="flex flex-col justify-center gap-9">
              <Stat label="Same seat, two months" value={`$${chartMoves.lo}–$${chartMoves.hi}`} />
              <Stat label="Biggest move in one day" value={pct(chartMoves.day)} tone="up" />
              <Stat label="Wait two weeks, pay" value={`+${pct(chartMoves.up)}`} note="the worst 14 days in the shaded window" tone="up" />
            </div>
          </div>
        </Slide>
      ),
    },
    {
      title: "Everywhere",
      body: (
        <Slide
          eyebrow="02 · Every route"
          title="Short hop or long haul, the price never sits still."
          lede="Every route we track, from our own daily record of Google Flights fares. Nobody can tell you which way it goes next."
        >
          <div className="grid grid-cols-3 gap-6">
            {routeMoves.map((r) => (
              <Card key={r.key} className="space-y-7">
                <div>
                  <p className="text-[24px] font-medium">{r.name}</p>
                  <p className="font-code text-[14px] text-faint">departs {r.date} · economy</p>
                </div>
                <Stat label="Lowest → highest" value={`$${r.lo}–$${r.hi}`} />
                <div className="grid grid-cols-2 gap-4">
                  <Stat label="Worst 2-wk rise" value={`+${pct(r.up)}`} tone="up" />
                  <Stat label="Worst 2-wk fall" value={pct(r.down)} tone="down" />
                </div>
              </Card>
            ))}
          </div>
        </Slide>
      ),
    },
    {
      title: "The trap",
      body: (
        <Slide eyebrow="03 · The trap" title="Every traveller is forced into a bet they never asked for.">
          <div className="grid grid-cols-2 gap-8">
            <Card className="space-y-5 p-10">
              <p className="font-code text-[13px] uppercase tracking-[0.2em] text-up">Wait to decide</p>
              <p className="text-[34px] font-medium leading-[1.15]">The fare climbs while you get leave approved, a visa or a yes from friends.</p>
              <p className="text-[19px] text-dim">You pay the rise.</p>
            </Card>
            <Card className="space-y-5 p-10">
              <p className="font-code text-[13px] uppercase tracking-[0.2em] text-down">Book right away</p>
              <p className="text-[34px] font-medium leading-[1.15]">You commit before your plans are firm, then watch the fare drop.</p>
              <p className="text-[19px] text-dim">You overpaid, and your cheap ticket can&apos;t be changed.</p>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "Today vs Freza",
      body: (
        <Slide eyebrow="04 · What exists today" title="Holding a fare today is short, narrow and closed.">
          <div className="grid grid-cols-3 gap-6">
            <Card className="space-y-4">
              <p className="text-[24px] font-medium">Airline fare hold</p>
              <Check yes={false}>A day to three days at most</Check>
              <Check yes={false}>One airline, its own site</Check>
              <Check yes={false}>Fee is gone if you don&apos;t book</Check>
              <Check yes={false}>Nothing if you already booked and it drops</Check>
            </Card>
            <Card className="space-y-4">
              <p className="text-[24px] font-medium">Travel-app price freeze</p>
              <Check yes={false}>Locked inside one app</Check>
              <Check yes={false}>Payout capped by the app&apos;s terms</Check>
              <Check yes={false}>Backed by one company&apos;s balance sheet</Check>
              <Check yes={false}>Pricing you can&apos;t see into</Check>
            </Card>
            <Card className="space-y-4 border-freza/60">
              <p className="flex items-center gap-3 text-[24px] font-medium text-freza">
                <Logo className="h-9 w-9 rounded-[10px] ring-1 ring-white/20" />
                Freza
              </p>
              <Check yes>Two weeks, any airline</Check>
              <Check yes>Paid out the moment you book</Check>
              <Check yes>Drop cover for those who already booked</Check>
              <Check yes>Open markets on chain, settled from a signed, published fare</Check>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "How it works",
      body: (
        <Slide eyebrow="05 · How it works" title="Three steps. No wallet to install.">
          <div className="grid grid-cols-3 gap-6">
            {[
              ["1", "Freeze", "Pick a flight. See the fee and exactly what you'd get back at every fare. Pay about 7% of the fare and it's frozen for 14 days."],
              ["2", "Decide in peace", "Take your time. If the fare rises, your freeze grows with it, step by step, up to 25%."],
              ["3", "Book and get paid", "Book through Freza when you're ready. Your freeze pays out in the same transaction as your booking."],
            ].map(([n, t, d]) => (
              <Card key={n} className="space-y-5 p-9">
                <p className="font-code text-[56px] leading-none text-freza">{n}</p>
                <p className="text-[32px] font-medium">{t}</p>
                <p className="text-[19px] leading-[1.5] text-dim">{d}</p>
              </Card>
            ))}
          </div>
        </Slide>
      ),
    },
    {
      title: "An example",
      body: (
        <Slide
          eyebrow="06 · An example"
          title={`London → New York at $${spot}. Freeze it for $${ladder.quotedPremium.toFixed(2)}.`}
          lede="Two weeks later, whatever the fare does, this is what comes back. Priced live by the same code that sells it."
        >
          <div className="grid grid-cols-5 gap-5">
            {outcomes.map((fare) => {
              const paid = payoutAt(fare);
              return (
                <Card key={fare} className="space-y-4 text-center">
                  <p className="font-code text-[13px] uppercase tracking-[0.2em] text-faint">Fare becomes</p>
                  <p className="text-[40px] font-medium tabular-nums">${fare}</p>
                  <p className="text-[15px] text-faint">{fare === spot ? "no change" : `+${pct(fare / spot - 1)}`}</p>
                  <div className="h-px bg-edge" />
                  <p className="font-code text-[13px] uppercase tracking-[0.2em] text-faint">You get</p>
                  <p className={`text-[40px] font-medium tabular-nums ${paid > 0 ? "text-up" : "text-dim"}`}>${paid.toFixed(0)}</p>
                </Card>
              );
            })}
          </div>
        </Slide>
      ),
    },
    {
      title: "Both sides",
      body: (
        <Slide
          eyebrow="07 · Both sides"
          title="Not booked? Cover the rise. Already booked? Cover the drop."
          lede="The traveller who's waiting fears the fare going up. The one who just paid fears it coming down. Freza sells both on the same fare, so travellers largely fund each other."
        >
          <div className="grid grid-cols-2 gap-8">
            <Card className="space-y-4 p-10">
              <p className="font-code text-[13px] uppercase tracking-[0.2em] text-up">Freeze · rise cover</p>
              <p className="text-[30px] font-medium leading-[1.2]">Pays the rise above your frozen fare, in five 5% steps.</p>
            </Card>
            <Card className="space-y-4 p-10">
              <p className="font-code text-[13px] uppercase tracking-[0.2em] text-down">Drop cover</p>
              <p className="text-[30px] font-medium leading-[1.2]">Pays the fall below what you paid, in the same five steps.</p>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "Why it's fair",
      body: (
        <Slide eyebrow="08 · Why trust it" title="Nothing hidden. Every step is on chain.">
          <div className="grid grid-cols-3 gap-6">
            {[
              ["Priced from real fares", "How much each route really moves, measured from its own fare history, plus the climb fares make in the last three weeks."],
              ["Open markets", "Each freeze is five pm-AMM prediction markets on Solana. Anyone can see the price and the pool."],
              ["A signed, published reading", "The final fare is read at noon UTC, fingerprinted and signed. If no valid reading comes, everyone gets their fee back."],
            ].map(([t, d]) => (
              <Card key={t} className="space-y-4 p-9">
                <p className="text-[28px] font-medium leading-[1.2]">{t}</p>
                <p className="text-[19px] leading-[1.5] text-dim">{d}</p>
              </Card>
            ))}
          </div>
        </Slide>
      ),
    },
    {
      title: "Where it goes",
      body: (
        <div className="relative h-full">
          <HeroBackground />
          <div className="relative flex h-full flex-col items-center justify-center px-16 text-center">
            <p className="font-code text-[13px] uppercase tracking-[0.22em] text-faint">09 · Next</p>
            <h2 className="mt-6 max-w-[22ch] text-[84px] font-medium leading-[1] tracking-[-0.045em]">
              Every route. Inside every booking flow.
            </h2>
            <p className="mt-8 max-w-[52ch] text-[24px] leading-[1.5] text-dim">
              Any route opened on demand, more fare sources, and a freeze button on the sites where people already book.
            </p>
            <p className="mt-14 text-[40px] font-medium text-freza">Freeze the fare.</p>
          </div>
        </div>
      ),
    },
  ];

  return <Deck slides={slides} label="pitch" mark />;
}

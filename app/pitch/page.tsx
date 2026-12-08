import { Deck, Slide, Card, Stat } from "@/components/deck/Deck";
import { FareLine } from "@/components/deck/figures";
import { HeroBackground, HeroGlobe } from "@/components/HeroArt";
import { Logo } from "@/components/Logo";
import { BuiltOnSolana, SolanaMark } from "@/components/deck/BuiltOnSolana";
import { BadgeCheck, Clock, LineChart, Network, TicketCheck, TrendingDown, TrendingUp } from "lucide-react";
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
            <div className="mt-8">
              <BuiltOnSolana />
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "The pain",
      body: (
        <Slide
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
          title="Short hop or long haul, the price never sits still."
          lede="Every route we track, from our own daily record of Google Flights fares. Nobody can tell you which way it goes next."
        >
          <div className="grid grid-cols-3 gap-6">
            {routeMoves.map((r) => (
              <Card key={r.key} className="space-y-7">
                <div>
                  <p className="text-[24px] font-medium">{r.name}</p>
                  <p className="text-[16px] text-faint">departs {r.date} · economy</p>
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
        <Slide title="Every traveller is forced into a bet they never asked for.">
          <div className="grid grid-cols-2 gap-8">
            <Card className="space-y-5 p-10">
              <div className="flex items-center gap-4"><Clock className="h-16 w-16 text-up" strokeWidth={1.5} /><p className="text-[22px] font-medium text-up">Wait to decide</p></div>
              <p className="text-[34px] font-medium leading-[1.15]">The fare climbs while you get leave approved, a visa or a yes from friends.</p>
              <p className="text-[19px] text-dim">You pay the rise.</p>
            </Card>
            <Card className="space-y-5 p-10">
              <div className="flex items-center gap-4"><TicketCheck className="h-16 w-16 text-down" strokeWidth={1.5} /><p className="text-[22px] font-medium text-down">Book right away</p></div>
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
        <Slide title="Holding a fare today is short, narrow and closed.">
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
            <Card className="space-y-4 !border-white/80">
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
      title: "An example",
      body: (
        <Slide
          title={`London → New York at $${spot}. Freeze it for $${ladder.quotedPremium.toFixed(2)}.`}
          lede="Two weeks later, whatever the fare does, this is what comes back. Priced live by the same code that sells it."
        >
          <div className="grid grid-cols-5 gap-5">
            {outcomes.map((fare) => {
              const paid = payoutAt(fare);
              return (
                <Card key={fare} className="space-y-4 text-center">
                  <p className="text-[17px] text-dim">Fare becomes</p>
                  <p className="text-[40px] font-medium tabular-nums">${fare}</p>
                  <p className="text-[15px] text-faint">{fare === spot ? "no change" : `+${pct(fare / spot - 1)}`}</p>
                  <div className="h-px bg-edge" />
                  <p className="text-[17px] text-dim">You get</p>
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
          title="Not booked? Cover the rise. Already booked? Cover the drop."
          lede="The traveller who's waiting fears the fare going up. The one who just paid fears it coming down. Freza sells both on the same fare, so travellers largely fund each other."
        >
          <div className="grid grid-cols-2 gap-8">
            <Card className="space-y-4 p-10">
              <div className="flex items-center gap-4"><TrendingUp className="h-16 w-16 text-up" strokeWidth={1.5} /><p className="text-[22px] font-medium text-up">Rise cover</p></div>
              <p className="text-[30px] font-medium leading-[1.2]">Pays the rise above your frozen fare, in five 5% steps.</p>
            </Card>
            <Card className="space-y-4 p-10">
              <div className="flex items-center gap-4"><TrendingDown className="h-16 w-16 text-down" strokeWidth={1.5} /><p className="text-[22px] font-medium text-down">Drop cover</p></div>
              <p className="text-[30px] font-medium leading-[1.2]">Pays the fall below what you paid, in the same five steps.</p>
            </Card>
          </div>
        </Slide>
      ),
    },
    {
      title: "Why it's fair",
      body: (
        <Slide title="Nothing hidden. Every step is on chain.">
          <div className="grid grid-cols-3 gap-6">
            {[
              ["Priced from real fares", "How much each route really moves, measured from its own fare history, plus the climb fares make in the last three weeks."],
              ["Open markets", "Each freeze is five pm-AMM prediction markets on Solana. Anyone can see the price and the pool."],
              ["A signed, published reading", "The final fare is read at noon UTC, fingerprinted and signed. If no valid reading comes, everyone gets their fee back."],
            ].map(([t, d], k) => (
              <Card key={t} className="space-y-4 p-9">
                {[<LineChart key="a" className="h-16 w-16 text-freza" strokeWidth={1.5} />, <Network key="b" className="h-16 w-16 text-freza" strokeWidth={1.5} />, <BadgeCheck key="c" className="h-16 w-16 text-freza" strokeWidth={1.5} />][k]}
                <p className="text-[28px] font-medium leading-[1.2]">{t}</p>
                <p className="text-[19px] leading-[1.5] text-dim">{d}</p>
              </Card>
            ))}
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
            <div className="relative flex justify-center">
              <div className="absolute inset-0 rounded-full bg-[#9945FF]/20 blur-[70px]" aria-hidden />
              <SolanaMark className="relative h-[190px] w-auto" />
            </div>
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
      title: "Where it goes",
      body: (
        <div className="relative h-full">
          <HeroBackground />
          <div className="relative flex h-full flex-col items-center justify-center px-16 text-center">
            <div className="relative">
              <div className="absolute inset-[-40%] rounded-full bg-freza/25 blur-[60px]" aria-hidden />
              <Logo className="relative h-[150px] w-[150px] rounded-[34px] shadow-[0_0_80px_rgba(56,189,248,0.35)] ring-1 ring-white/20" />
            </div>
            <h2 className="mt-10 text-[110px] font-medium leading-[0.95] tracking-[-0.05em]">Freeze the fare.</h2>
            <p className="mt-6 text-[30px] text-dim">Book when you&apos;re ready. Get paid if it moved.</p>
            <a href="https://freza.luffyy.tech" target="_blank" rel="noreferrer" className="mt-10 font-code text-[28px] text-freza hover:underline">
              freza.luffyy.tech
            </a>
            <div className="mt-8">
              <BuiltOnSolana />
            </div>
          </div>
        </div>
      ),
    },
  ];

  return <Deck slides={slides} label="pitch" mark />;
}

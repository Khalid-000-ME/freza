import { ASSETS } from "@/config/assets";
import { buildLadder } from "@/lib/pricing";

export const metadata = { title: "Freza — how it works" };

function Ladder() {
  const l = buildLadder({
    spot: 8000,
    sigma: 0.35,
    days: 14,
    notional: 8000,
    cap: 0.25,
    rungCount: 5,
    direction: "up",
  });
  return (
    <table className="num w-full text-sm">
      <thead className="text-dim">
        <tr>
          <th>Step</th>
          <th>Strike</th>
          <th>P(above)</th>
          <th>Cost</th>
        </tr>
      </thead>
      <tbody>
        {l.rungs.map((r) => (
          <tr key={r.index} className="border-t border-edge">
            <td>{r.index + 1}</td>
            <td>{r.strike.toFixed(2)}</td>
            <td>{(r.digital * 100).toFixed(4)}%</td>
            <td>{r.cost.toFixed(4)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-edge font-semibold">
          <td colSpan={3}>Fair premium</td>
          <td>{l.fairPremium.toFixed(4)}</td>
        </tr>
        <tr>
          <td colSpan={3}>+ 25% load, + 2% pool fee</td>
          <td>
            {l.quotedPremium.toFixed(4)} ({(l.pctOfNotional * 100).toFixed(2)}%)
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

export default function HowItWorks() {
  const excluded = ASSETS.filter((a) => !a.enabled);

  return (
    <main className="shell space-y-8 pt-28 text-sm leading-relaxed">
      <section>
        <h1 className="font-display text-2xl font-semibold">How a Freza lock is built</h1>
        <p className="mt-2 text-dim">
          A padlock on a price is a payoff: pay me the difference if the price moves against the
          person holding it. We build that payoff out of a <strong>ladder of binary markets</strong>{" "}
          on a pm-AMM curve — one market per step of the move.
        </p>
      </section>

      <section className="card" id="chain">
        <h2 className="font-display font-semibold">The one technical claim worth making</h2>
        <p className="mt-2 text-dim">
          Hegic can sell a BTC call because a liquid BTC options pool exists. No pool exists, or
          ever will, for a Delhi–Dubai economy fare on 14 January, or for a two-week lira forward
          of $500. A curve seeds either market instantly at a fair price. That is why the venue
          matters: <strong>a curve can quote a price nobody is making a market in.</strong>
        </p>
      </section>

      <section className="card" id="ladder">
        <h2 className="font-display font-semibold">The ladder, with the midpoint rule</h2>
        <p className="mt-2 text-dim">
          With cap <code>c</code> and <code>n</code> steps, step size is <code>c/n</code> and each
          step covers <code>notional · step</code>. Strikes sit at the <em>midpoint</em> of each
          step:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink p-3 font-mono text-xs text-dim">
{`step         = cap / n
rungNotional = notional · step

up:    strike[i] = S · (1 + step·(i + 0.5))    digital = P(S_T > K)
down:  strike[i] = S · (1 − step·(i + 0.5))    digital = P(S_T < K)

d2  = ( ln(S/K) − 0.5·σ²·T ) / ( σ·√T )
P(S_T > K) = Φ(d2)          P(S_T < K) = Φ(−d2)`}
        </pre>
        <p className="mt-3 text-dim">
          The <code>+ 0.5</code> is not cosmetic: midpoint strikes make the ladder an{" "}
          <strong>unbiased</strong> replication of the loss. Strikes at the step edges systematically
          overpay by half a step, which the buyer funds.
        </p>
        <div className="mt-4 overflow-x-auto">
          <Ladder />
        </div>
        <p className="mt-2 text-xs text-faint">
          Worked example: a ₹8,000-equivalent fare, 35% vol, 14 days, 25% cap, 5 steps. Computed
          live by <code>lib/pricing-core.cjs</code> — the same code the keeper and the tests use.
        </p>
      </section>

      <section className="card">
        <h2 className="font-display font-semibold">Both directions, and why the sign matters</h2>
        <p className="mt-2 text-dim">
          A fare lock protects against a price going <strong>up</strong>. A remittance lock protects
          against the amount your family receives going <strong>down</strong>. Those are opposite
          comparisons at settlement, and one misplaced <code>&gt;</code> would silently invert every
          payout in the system. So the comparison lives in exactly one function,{" "}
          <code>settlementSide()</code>, and it is unit-tested in isolation against both directions
          before anything else runs.
        </p>
        <p className="mt-2 text-dim">
          For FX we never show you a rate direction. We show what arrives: &ldquo;₺21,400
          arrives&rdquo;. Users get rate direction backwards nearly every time, and a lock you
          misunderstand is worse than no lock.
        </p>
      </section>

      <section className="card" id="settlement">
        <h2 className="font-display font-semibold">Where prices come from</h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-dim">
          <li>
            <strong>Remittance FX and crypto</strong> settle from{" "}
            <strong>CoinGecko&apos;s published rate</strong> — a public API, read over HTTPS.
            Fiat rates come from the BTC cross rather than a stablecoin proxy, so a depegged
            stablecoin cannot leak into your lock. It is an API and not an oracle, so these
            settle on our observation of it, and every observation is in the log.
          </li>
          <li>
            <strong>Pyth is supported and preferred</strong>, and switches on per asset as soon
            as a key entitled to the feeds is in place. Nothing settles from it today, which is
            why its mark is not on the landing page.
          </li>
          <li>
            <strong>Flight fares</strong> have no feed and never will — no oracle covers one route
            on one date. They settle from <strong>our own signed observation</strong>: we pin the
            exact query, archive the raw response, publish its sha256, and sign the result.{" "}
            <span className="text-warn">
              That is a trusted operator, not a trustless oracle.
            </span>{" "}
            Productionising it needs a multi-source median and a dispute window.
          </li>
        </ul>
        <p className="mt-2 text-dim">
          Either way the keeper <strong>refuses to resolve</strong> on a bad observation: a
          confidence interval wider than 0.5% of the price, a print more than 120 seconds from
          expiry, or an archive whose hash or signature does not verify. It logs the reason,
          skips, and retries. A public API publishes no confidence interval, so that guard
          cannot run for those products — the staleness guard still does, and the badge on every
          price tells you which source you are trusting.
        </p>
        <p className="mt-2 text-xs">
          <a className="text-freza underline" href="/api/resolution-log" target="_blank" rel="noreferrer">
            Every settlement we have ever made →
          </a>
        </p>
      </section>

      <section className="card">
        <h2 className="font-display font-semibold">What this is not</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-dim">
          <li>Not a held seat. Hopper holds inventory; we pay cash. You still book the flight.</li>
          <li>Not insurance, and never described as such.</li>
          <li>Not a trading interface, not leverage. The premium is the maximum loss.</li>
          <li>Not real money. Devnet, play tokens, and the banner says so on every screen.</li>
          <li>Not production-ready, and not claimed to be compliant with anything.</li>
        </ul>
      </section>

      <section className="card">
        <h2 className="font-display font-semibold">Prior art — we would rather you heard it from us</h2>
        <ul className="mt-2 space-y-2 text-dim">
          <li>
            <strong>Hopper Price Freeze</strong> — 100M travellers, $724M raised, off-chain, travel
            only, their balance sheet, and they hold the seat.
          </li>
          <li>
            <strong>jenzylove/freeze</strong> — live on Arbitrum, locks BTC/ETH prices by buying a
            call from Hegic&apos;s pool. That is why crypto is our test harness and not our pitch.
          </li>
          <li>
            <strong>Wise</strong> — locks FX free for 2–48 hours and refuses the most volatile
            pairs. We target weeks, and the pairs they refuse.
          </li>
          <li>
            <strong>Indian jewellers</strong> — give away a better, uncapped gold rate lock out of
            retail margin. You cannot compete with free, so gold is not an underlying here.
          </li>
          <li>
            <strong>Roster Finance</strong> — Stocklana 1st place, capped-loss options on tokenized
            stocks on Solana. Adjacent to our equity row; credit where it is due.
          </li>
        </ul>
        <p className="mt-2 text-dim">
          Price locking is not new. What is new is building one from a ladder of curve-seeded binary
          markets, which can quote locks on prices no options market will ever cover.
        </p>
      </section>

      {excluded.length ? (
        <section className="card">
          <h2 className="font-display font-semibold">Underlyings we rejected, and why</h2>
          <ul className="mt-2 space-y-2 text-dim">
            {excluded.map((a) => (
              <li key={a.id}>
                <strong>{a.label}</strong> — {a.note}
              </li>
            ))}
            <li>
              <strong>Gold and silver</strong> — a free, better, uncapped lock already exists from
              jewellers.
            </li>
            <li>
              <strong>Container freight, GPU rental, electricity</strong> — the premium lands above
              the sellable band (10%+ at the tenors that matter), or a fixed tariff already locks it
              for free.
            </li>
            <li>
              <strong>Steel and cement</strong> — passes both of our rules and is the biggest
              unserved pain we found, but it needs 90-day tenors and there is no feed. Roadmap.
            </li>
          </ul>
        </section>
      ) : null}
    </main>
  );
}

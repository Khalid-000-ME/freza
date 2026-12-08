import { PageHeader } from "@/components/PageHeader";
import { buildLadder } from "@/lib/pricing";

export const metadata = { title: "How it works" };

function Ladder() {
  const l = buildLadder({
    spot: 96,
    sigma: 0.75,
    days: 14,
    notional: 96,
    cap: 0.25,
    rungCount: 5,
    direction: "up",
  });
  return (
    <table className="num mt-4 w-full text-left text-sm [&_td]:py-2.5 [&_th]:pb-2">
      <thead className="label">
        <tr>
          <th>Step</th>
          <th>Pays if the fare is above</th>
          <th>Chance</th>
          <th>Cost</th>
        </tr>
      </thead>
      <tbody>
        {l.rungs.map((r) => (
          <tr key={r.index} className="border-t border-edge">
            <td>{r.index + 1}</td>
            <td className="font-mono">${r.strike.toFixed(2)}</td>
            <td className="font-mono">{(r.digital * 100).toFixed(2)}%</td>
            <td className="font-mono">${r.cost.toFixed(4)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-edge font-medium">
          <td colSpan={3}>Fair price of the hold</td>
          <td className="font-mono">${l.fairPremium.toFixed(4)}</td>
        </tr>
        <tr>
          <td colSpan={3}>With margin and the pool&apos;s 2% fee</td>
          <td className="font-mono">
            ${l.quotedPremium.toFixed(4)} ({(l.pctOfNotional * 100).toFixed(2)}%)
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

export default function HowItWorks() {
  return (
    <main className="shell pb-28 pt-28 leading-relaxed">
      <PageHeader eyebrow="The mechanism" title="How a fare is frozen" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[220px_1fr]">
      <nav aria-label="On this page" className="hidden lg:block">
        <ol className="sticky top-28 space-y-1 text-sm">
          {[
          { id: "two-sides", t: "Two sides of every route" },
          { id: "chain", t: "Why this needs a curve" },
          { id: "ladder", t: "The ladder" },
          { id: "moves", t: "How fares actually move" },
          { id: "pays", t: "What a hold pays, exactly" },
          { id: "booking", t: "Booking: paid on the spot" },
          { id: "settlement", t: "Where the fare comes from" },
          { id: "others", t: "Who else does this" },
          ].map((x, i) => (
            <li key={x.id}>
              <a href={`#${x.id}`} className="flex gap-3 rounded-xl px-3 py-2 text-dim transition-colors hover:bg-surface hover:text-text">
                <span className="tabular-nums text-faint">{String(i + 1).padStart(2, "0")}</span>
                {x.t}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="min-w-0 space-y-5 text-[0.95rem]">
      <section className="px-1">
        <p className="max-w-[65ch] text-lg text-dim">
          Freezing a fare means: if the price of this flight goes up before you buy, you are paid
          the difference. Freza builds that promise out of a <strong>ladder of binary markets</strong>{" "}
          on a pm-AMM curve — one market for each step the fare could rise.
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="two-sides">
        <p className="label text-text">01</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">Two sides of every route</h2>
        <p className="mt-2 text-dim">
          Someone who hasn&apos;t booked fears the fare rising; someone who has booked fears it falling
          after they paid. Freza sells both: a fare freeze pays as the fare climbs, drop protection
          pays as it falls. Both settle from the same signed fare reading, so whichever way the fare
          moves, the fees from the other side help pay the winners — travellers mostly cover each
          other, instead of Freza betting one way against rising fares.
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="chain">
        <p className="label text-text">02</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">Why this needs a curve</h2>
        <p className="mt-2 text-dim">
          An options market can only sell protection on something people already trade. Nobody
          trades the London–New York economy fare for 4 February, and nobody ever will. A pm-AMM curve
          can open a market on it instantly, at a fair price, with no counterparty waiting on the
          other side. That is what lets Freza quote a hold on a price no one makes a market in.
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="ladder">
        <p className="label text-text">03</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">The ladder</h2>
        <p className="mt-2 text-dim">
          The protection covers a rise of up to 25%, split into five steps of 5%. Each step is its
          own market that pays if the fare finishes above that step&apos;s level. The levels sit at
          the <em>middle</em> of each step — 2.5%, 7.5%, 12.5%, 17.5%, 22.5% above today — which
          makes the ladder pay, on average, exactly the rise you suffered.
        </p>
        <div className="mt-4 overflow-x-auto">
          <Ladder />
        </div>
        <p className="mt-2 text-xs text-faint">
          A $96 fare held for 14 days, at the 75% yearly swing measured on real routes. Computed
          live by the same code that prices a real hold.
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="moves">
        <p className="label text-text">04</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">How fares actually move</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-dim">
          <li>
            From about three months to three weeks before departure, fares jump both ways — often
            20–40% in a day — but on average go nowhere.
          </li>
          <li>
            In the last three weeks they climb, in steps at 21, 14, 7 and 3 days out, and can
            nearly double.
          </li>
          <li>
            So Freza prices each route on its own measured swings, adds the expected climb for any
            part of a hold inside the last three weeks, and won&apos;t sell a hold whose fee would
            pass 15% of the fare. In practice: freeze early.
          </li>
        </ul>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="pays">
        <p className="label text-text">05</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">What a hold pays, exactly</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-dim">
          <li>It pays in steps of 5%, so between steps it can under-pay by up to one step.</li>
          <li>It stops at 25%. A rise beyond that is not covered.</li>
          <li>The fee is the most you can lose. There is no leverage and no margin call.</li>
          <li>It pays cash. It does not hold a seat — the ticket is still bought from the airline.</li>
        </ul>
        <p className="mt-2 text-dim">
          The exact table is shown on the screen before you pay.
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="booking">
        <p className="label text-text">06</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">Booking: paid on the spot</h2>
        <p className="mt-2 text-dim">
          A freeze settles when the hold ends, but you book when the fare is right. So when you
          book through Freza, the <strong>Freza desk</strong> buys your freeze from you in the same
          transaction and pays you in mUSDC there and then. The desk keeps the cover until the
          hold ends and collects whatever it pays.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-dim">
          <li>
            <strong>What it pays.</strong> Each step at its market price today: the chance it still
            pays when the hold ends, from today&apos;s real fare, the route&apos;s swings and the days
            left — the same maths that priced your freeze. A step the fare has passed pays more as the
            end nears; one it hasn&apos;t passed yet still pays a little.
          </li>
          <li>
            <strong>The desk&apos;s cut: 30%.</strong> If the fare falls back before the hold ends,
            the cover the desk bought pays nothing. Replaying every hold on real fare histories, the
            desk breaks even at a 21% cut on the routes on sale; 30% leaves a buffer.
          </li>
          <li>
            <strong>Limits that grow with the desk.</strong> It pays out at most 40% of its reserve
            in a day, carries at most 25% of its reserve on one flight, and always keeps a floor
            back. Only payouts that actually go out count toward the daily limit.
          </li>
          <li>
            <strong>Prices that stay fair.</strong> Every freeze pushes its steps&apos; prices up. An
            hourly rebalancer sells the cover the desk holds, or buys the other side, until each step
            is back at its fair price — on a budget per hold and per day, so payouts come first.
          </li>
        </ul>
        <p className="mt-2 text-dim">
          Drop protection has nothing to book: it is for a fare you already paid, and it pays at the
          end of the hold if the fare has fallen.
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="settlement">
        <p className="label text-text">07</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">Where the fare comes from</h2>
        <p className="mt-2 text-dim">
          No oracle publishes the price of one route on one date. So Freza reads it: the operator
          runs a fixed, published query — origin, destination, date, cabin, one passenger,
          cheapest fare — archives the raw result, publishes its fingerprint, and signs
          the fare. Anyone can repeat the query and check it.
        </p>
        <p className="mt-2 text-warn">
          That is a trusted operator, not a trustless oracle. To narrow that, a fare can be read
          from several sources — Google Flights plus other booking sites, each signed and hashed —
          and the hold settles on the <strong>median</strong> across them, so no single source decides it.
          Open disputes are the next step.
        </p>
        <p className="mt-2 text-dim">
          Every hold ends at <strong>12:00 UTC</strong> on its last day. The fare is read within an
          hour of that moment, and Freza <strong>refuses to settle</strong> on a reading that is
          late, unsigned, or whose fingerprint does not match the archive — it waits and retries
          instead.
        </p>
        <p className="mt-2 text-dim">
          If no valid reading exists by noon the next day, nobody guesses which way the fare went:
          every holder is <strong>refunded the fee they paid</strong>, and the markets close.
        </p>
        <p className="mt-2 text-xs">
          <a
            className="text-text underline"
            href="/api/resolution-log"
            target="_blank"
            rel="noreferrer"
          >
            Every settlement and the fare it used →
          </a>
        </p>
      </section>

      <section className="card scroll-mt-28 p-7 sm:p-9" id="others">
        <p className="label text-text">08</p>
        <h2 className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-medium">Who else does this</h2>
        <ul className="mt-2 space-y-2 text-dim">
          <li>
            <strong>Hopper Price Freeze</strong> holds a fare for a deposit and covers a rise. It
            is off-chain, backed by Hopper&apos;s balance sheet. Freza&apos;s cover is open markets; its desk only buys it back at booking.
          </li>
          <li>
            <strong>Airline fare holds</strong> keep a fare for 24–72 hours, on that airline only.
          </li>
        </ul>
        <p className="mt-2 text-faint">
          Freezing a fare is not new. Building it from curve-priced markets, so it can cover any
          route on any date in the open, is.
        </p>
      </section>
      </div>
      </div>
    </main>
  );
}

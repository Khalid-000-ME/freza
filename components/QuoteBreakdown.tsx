"use client";

import type { Quote } from "@/lib/quote";
import { pct, price, usd } from "@/lib/format";

/** The rung ladder, shown honestly: fair value AND what the pool is quoting. */
export function QuoteBreakdown({ quote }: { quote: Quote }) {
  const load = quote.quotedPremium - quote.fairPremium;

  return (
    <div className="card">
      <h3 className="font-semibold">The ladder you are buying</h3>
      <p className="mt-1 text-xs text-slate-400">
        One pm-AMM binary market per step. You pay what the pool quotes right now, not the
        model&apos;s fair value — the difference is our margin plus the pool&apos;s 2% fee.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="num w-full text-sm">
          <thead className="text-slate-400">
            <tr>
              <th>Step</th>
              <th>Pays if {quote.direction === "up" ? "above" : "below"}</th>
              <th>Fair</th>
              <th>Pool</th>
              <th>You pay</th>
            </tr>
          </thead>
          <tbody>
            {quote.rungs.map((r) => (
              <tr key={r.index} className="border-t border-edge">
                <td>{r.index + 1}</td>
                <td>{price(r.strike)}</td>
                <td className="text-slate-400">{pct(r.fairDigital)}</td>
                <td>{pct(r.curvePrice)}</td>
                <td>{usd(r.usdcIn, 4)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-edge font-semibold">
              <td colSpan={2}>Premium</td>
              <td className="text-slate-400">{usd(quote.fairPremium, 2)}</td>
              <td />
              <td className="text-freza">{usd(quote.quotedPremium, 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Fair value {usd(quote.fairPremium, 2)} · load + fee {usd(load, 2)} · total{" "}
        {pct(quote.pctOfNotional)} of {usd(quote.notional, 0)} covered.
      </p>
    </div>
  );
}

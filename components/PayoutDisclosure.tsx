"use client";

import type { PayoutRow } from "@/lib/pricing";
import { signedPct, usd } from "@/lib/format";

/**
 * The lock pays in STEPS and STOPS at the cap. This table goes on the buy
 * screen, every time. Undisclosed basis risk is the fastest way to lose trust.
 */
export function PayoutDisclosure({
  rows,
  direction,
  capPct,
  stepPct,
  priceCurrency,
}: {
  rows: PayoutRow[];
  direction: "up" | "down";
  capPct: number;
  stepPct: number;
  priceCurrency?: string;
}) {
  const moveWord = direction === "up" ? "fare rises" : "fare falls";

  return (
    <div className="card">
      <h3 className="font-semibold">What this pays, exactly</h3>
      <p className="mt-1 text-xs text-dim">
        Cover comes in steps of {Math.abs(stepPct * 100).toFixed(0)}% of the fare. You are paid one
        step at a time as the {moveWord}, and nothing beyond {Math.abs(capPct * 100).toFixed(0)}% is
        covered. Each step pays once the fare is halfway through it, so a payout can be up to half a
        step above or below the actual move — even on average, but real either way.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="num w-full text-sm">
          <thead className="text-dim">
            <tr>
              <th>If the fare moves</th>
              <th>Steps paid</th>
              <th>Lock pays</th>
              <th>{direction === "up" ? "Extra the ticket costs" : "What you overpaid"}</th>
              <th>Payout minus that</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.movePct} className="border-t border-edge">
                <td>
                  {signedPct(r.movePct, 1)}
                  {priceCurrency ? (
                    <span className="ml-2 text-xs text-faint">
                      {r.settlementPrice.toFixed(r.settlementPrice >= 1000 ? 0 : 2)} {priceCurrency}
                    </span>
                  ) : null}
                </td>
                <td>{r.rungsPaid}</td>
                <td className="text-freza">{usd(r.payout)}</td>
                <td>{usd(r.trueLoss)}</td>
                <td className={r.gap < -1e-9 ? "text-warn" : "text-dim"}>
                  {usd(r.gap)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-faint">
        The premium is the most you can lose. There is no leverage and no margin call.
      </p>
      <p className="mt-2 text-xs text-faint">
        It settles on the fare recorded between 11:00 and 13:00 UTC on the last day. If no reading is recorded by the
        next day, nobody guesses: every holder gets their fee back.
      </p>
    </div>
  );
}

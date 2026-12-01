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
  const moveWord = direction === "up" ? "price rises" : "rate falls";

  return (
    <div className="card">
      <h3 className="font-semibold">What this pays, exactly</h3>
      <p className="mt-1 text-xs text-slate-400">
        Cover is built from steps of {signedPct(stepPct, 2)}. You are paid one step at a time as
        the {moveWord}, and nothing beyond {signedPct(capPct, 1)} is covered. Between steps the
        lock under-pays by up to one step — that gap is real and it is yours.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="num w-full text-sm">
          <thead className="text-slate-400">
            <tr>
              <th>If the {direction === "up" ? "price" : "rate"} moves</th>
              <th>Steps paid</th>
              <th>Lock pays</th>
              <th>Your loss</th>
              <th>Gap</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.movePct} className="border-t border-edge">
                <td>
                  {signedPct(r.movePct, 1)}
                  {priceCurrency ? (
                    <span className="ml-2 text-xs text-slate-500">
                      {r.settlementPrice.toFixed(r.settlementPrice >= 1000 ? 0 : 2)} {priceCurrency}
                    </span>
                  ) : null}
                </td>
                <td>{r.rungsPaid}</td>
                <td className="text-freza">{usd(r.payout)}</td>
                <td>{usd(r.trueLoss)}</td>
                <td className={r.gap < -1e-9 ? "text-amber-300" : "text-slate-400"}>
                  {usd(r.gap)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        The premium is the most you can lose. There is no leverage and no margin call.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { holdEstimate } from "@/lib/flights/decide";
import { pct, usd } from "@/lib/format";
import type { FlightOffer } from "@/lib/flights/serpapi.cjs";

const FareTicket = dynamic(() => import("@/components/FareTicket").then((m) => m.FareTicket), {
  ssr: false,
  loading: () => <div className="mx-auto h-[640px] w-full max-w-[360px] animate-pulse rounded-[2rem] bg-surface-2" />,
});

export type OpenHold = { productId: string; fare: number; expiryTs: number; market?: string } | null;
type Protects = "rise" | "drop";

const COPY: Record<Protects, { tab: string; title: string; pays: string; flat: string }> = {
  rise: {
    tab: "Haven't booked yet",
    title: "Freeze or wait?",
    pays: "Pays back the fee if the fare ends above",
    flat: "If the fare stays flat or falls, you lose the fee and nothing else — and you can still book at the lower fare.",
  },
  drop: {
    tab: "Already booked",
    title: "Protect what you paid?",
    pays: "Pays back the fee if the fare ends below",
    flat: "If the fare stays flat or rises, you lose the fee and nothing else — and you were right to book.",
  },
};

/** The protect-or-not decision, for both sides of a route, with the numbers behind it. */
export function HoldPanel(p: {
  from: string;
  to: string;
  date: string;
  cabin: string;
  travellers: number;
  cheapest: number;
  selected: FlightOffer | null;
  sigma: number;
  history: number[];
  hold: OpenHold;
  dropHold: OpenHold;
}) {
  const [protects, setProtects] = useState<Protects>("rise");
  const hold = protects === "rise" ? p.hold : p.dropHold;
  const c = COPY[protects];

  const fare = hold?.fare ?? p.cheapest;
  const e = holdEstimate(fare, p.date, p.sigma, p.history, undefined, protects);
  const n = p.travellers;

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Your situation" className="flex gap-1 rounded-full bg-surface p-1 shadow-sm">
        {(["rise", "drop"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={protects === k}
            onClick={() => setProtects(k)}
            className={`flex-1 rounded-full px-3 py-2 text-sm transition-colors ${protects === k ? "bg-text text-surface" : "text-dim hover:text-text"}`}
          >
            {COPY[k].tab}
          </button>
        ))}
      </div>

      {!e ? (
        <div className="card text-sm text-dim">This flight leaves too soon to protect the fare.</div>
      ) : (
        <>
          <FareTicket
            from={p.from}
            to={p.to}
            date={p.date}
            cabin={p.cabin}
            fare={fare}
            travellers={n}
            fee={e.fee * n}
            days={e.days}
            expiryTs={hold?.expiryTs}
            market={hold?.market}
            flight={p.selected ?? undefined}
            protects={protects}
          />

          <div className="card">
            <h3 className="font-display text-lg font-medium">{c.title}</h3>
            {protects === "drop" ? (
              <p className="mt-2 text-sm text-dim">
                You&apos;ve booked at about {usd(fare, 0)}. If the fare falls afterwards, you&apos;re paid the
                drop, in steps, down to {usd(e.capFare, 0)}.
              </p>
            ) : null}
            {p.selected && p.selected.price > fare ? (
              <p className="mt-2 rounded-xl bg-surface-2 p-3 text-xs text-dim">
                You picked a {usd(p.selected.price, 0)} flight. Protection follows the route&apos;s cheapest
                fare ({usd(fare, 0)}), not this flight&apos;s.
              </p>
            ) : null}
            <dl className="mt-3 space-y-2 text-sm">
              {[
                [`Fee now (${pct(e.feePct)})`, usd(e.fee * n)],
                [c.pays, usd(e.breakEvenFare)],
                ["Model's chance of that", pct(e.breakEvenChance, 0)],
                [`Most it can pay (fare at ${usd(e.capFare, 0)}${protects === "rise" ? "+" : " or less"})`, usd(e.maxPayout * n)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-dim">{k}</dt>
                  <dd className="font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 rounded-2xl bg-surface-2 p-4">
              <p className="text-sm font-medium">What the trip really costs you{n > 1 ? `, for ${n}` : ""}</p>
              <table className="num mt-2 w-full text-left text-sm [&_td]:py-1">
                <thead className="label">
                  <tr>
                    <th>Fare ends</th>
                    <th className="text-right">Without</th>
                    <th className="text-right">With {protects === "rise" ? "freeze" : "protection"}</th>
                  </tr>
                </thead>
                <tbody>
                  {e.totalCost.map((r) => {
                    const better = r.total < r.without;
                    return (
                      <tr key={r.move} className="border-t border-edge">
                        <td>
                          {usd(r.end, 0)}{" "}
                          <span className="text-xs text-faint">{r.move === 0 ? "flat" : `${r.move > 0 ? "+" : ""}${Math.round(r.move * 100)}%`}</span>
                        </td>
                        <td className="text-right text-dim">{usd(r.without * n, 0)}</td>
                        <td className={`text-right font-medium ${better ? "text-up" : ""}`}>{usd(r.total * n, 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-faint">
              {c.flat}{" "}
              {e.sigmaSource === "measured"
                ? `Priced on this route's own swings: ${pct(e.sigma, 0)} a year, measured from its recent fares.`
                : `Priced on a ${pct(e.sigma, 0)} yearly swing, the floor measured across real routes.`}{" "}
              {e.expectedRise > 0.001
                ? protects === "rise"
                  ? `This runs into the last three weeks before departure, when fares usually climb, so it prices in an expected ${pct(e.expectedRise, 0)} rise.`
                  : `This runs into the last three weeks, when fares usually climb, so a drop is less likely and the fee is lower.`
                : "It ends more than three weeks before departure, while fares go up and down about equally."}{" "}
              The chance is an estimate, not a forecast.
            </p>

            {e.tooSteep ? (
              <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-dim">
                Too close to departure to sell: the fee would be {pct(e.feePct, 0)} of the fare.
              </p>
            ) : hold ? (
              <Link href={`/lock/${hold.productId}`} className="btn-accent mt-4 w-full">
                {protects === "rise" ? `Freeze ${usd(fare, 0)} for ${e.days} days` : `Protect ${usd(fare, 0)} for ${e.days} days`}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-dim">
                Not open on this route yet. Track it, or pick a route marked open.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

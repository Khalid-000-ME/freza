"use client";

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

/** The freeze-or-not decision, with the numbers behind it. */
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
}) {
  const fare = p.hold?.fare ?? p.cheapest;
  const e = holdEstimate(fare, p.date, p.sigma, p.history);
  if (!e) {
    return <div className="card text-sm text-dim">This flight leaves too soon to freeze the fare.</div>;
  }
  const n = p.travellers;

  return (
    <div className="space-y-4">
      <FareTicket
        from={p.from}
        to={p.to}
        date={p.date}
        cabin={p.cabin}
        fare={fare}
        travellers={n}
        fee={e.fee * n}
        days={e.days}
        expiryTs={p.hold?.expiryTs}
        market={p.hold?.market}
        flight={p.selected ?? undefined}
      />

      <div className="card">
        <h3 className="font-display text-lg font-medium">Freeze or wait?</h3>
        {p.selected && p.selected.price > fare ? (
          <p className="mt-2 rounded-xl bg-surface-2 p-3 text-xs text-dim">
            You picked a {usd(p.selected.price, 0)} flight. A hold tracks the route&apos;s cheapest fare
            ({usd(fare, 0)}), so it pays if that fare rises, not this flight&apos;s.
          </p>
        ) : null}
        <dl className="mt-3 space-y-2 text-sm">
          {[
            [`Fee now (${pct(e.feePct)})`, usd(e.fee * n)],
            ["Pays back the fee if the fare ends above", usd(e.breakEvenFare)],
            ["Model's chance of that", pct(e.breakEvenChance, 0)],
            [`Most it can pay (fare at ${usd(e.capFare, 0)}+)`, usd(e.maxPayout * n)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-dim">{k}</dt>
              <dd className="font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-faint">
          If the fare stays flat or falls, you lose the fee and nothing else.{" "}
          {e.sigmaSource === "measured"
            ? `Priced on this route's own swings: ${pct(e.sigma, 0)} a year, measured from its recent fares.`
            : `Priced on a ${pct(e.sigma, 0)} yearly swing, the floor measured across real routes.`}{" "}
          {e.expectedRise > 0.001
            ? `This hold runs into the last three weeks before departure, when fares usually climb, so it prices in an expected ${pct(e.expectedRise, 0)} rise.`
            : "It ends more than three weeks before departure, while fares are usually flat."}{" "}
          The chance is an estimate, not a forecast.
        </p>

        {e.tooSteep ? (
          <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-dim">
            Too close to departure to freeze: fares climb fast in the last weeks, and the fee would
            be {pct(e.feePct, 0)} of the fare.
          </p>
        ) : p.hold ? (
          <Link href={`/lock/${p.hold.productId}`} className="btn-accent mt-4 w-full">
            Freeze {usd(fare, 0)} for {e.days} days
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <p className="mt-4 rounded bg-surface-2 p-3 text-sm text-dim">
            Not open for freezing yet. Track it, or pick a route marked open.
          </p>
        )}
      </div>
    </div>
  );
}

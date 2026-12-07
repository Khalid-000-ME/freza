"use client";

import { Hash } from "./Hash";
import { Logo } from "./Logo";
import { RouteMap } from "./RouteMap";
import { airport } from "@/lib/flights/airports";
import { usd } from "@/lib/format";

export type FareTicketProps = {
  from: string;
  to: string;
  /** Departure date, YYYY-MM-DD. */
  date: string;
  cabin?: string;
  /** Held fare per person, USD. */
  fare: number;
  travellers: number;
  /** Fee for all travellers, USD. */
  fee: number;
  days: number;
  expiryTs?: number;
  /** First market of an open ladder. Absent for an estimate. */
  market?: string;
  /** Which way the hold protects. */
  protects?: "rise" | "drop";
  /** The flight the traveller is looking at, for context. */
  flight?: { airline: string; segments: { flightNumber: string; departs: string; arrives: string }[] };
};

function Row({ label, value, align = "left" }: { label: string; value: React.ReactNode; align?: "left" | "right" }) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      <p className="font-display text-lg font-medium leading-tight">{value}</p>
      <p className="text-xs text-[#5b6578]">{label}</p>
    </div>
  );
}

function Tear() {
  return (
    <div className="relative my-4 border-t-2 border-dotted border-[#0a0a0a]/30">
      <span className="absolute -left-7 -top-[9px] h-4 w-4 rounded-full bg-[#0a0a0a]" />
      <span className="absolute -right-7 -top-[9px] h-4 w-4 rounded-full bg-[#0a0a0a]" />
    </div>
  );
}

/**
 * The tentative ticket: what a fare hold would look like. Deliberately NOT a
 * boarding pass — no seat, gate, passenger or barcode, because nothing is
 * booked. It holds a price.
 */
export function FareTicket(p: FareTicketProps) {
  const from = airport(p.from);
  const to = airport(p.to);

  return (
    <article className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[28px] border border-edge bg-[#0a0a0a] p-3 text-white shadow-xl">
      <header className="flex items-center justify-center gap-2 rounded-2xl bg-[#f2f2f2] py-4 text-[#0a0a0a]">
        <Logo className="h-5 w-5" />
        <span className="font-display text-xl font-medium tracking-tight">Freza</span>
      </header>

      <div className="flex items-center justify-between px-4 pt-4 text-sm">
        <span>{p.protects === "drop" ? "Drop protection" : "Fare hold"}</span>
        <span className="font-display font-medium text-white/70">
          {p.market ? (p.protects === "drop" ? "Ready to protect" : "Ready to freeze") : "Estimate only"}
        </span>
      </div>

      {from && to ? <RouteMap from={from} to={to} /> : null}

      <div className="rounded-2xl bg-[#f2f2f2] px-4 py-4 text-[#0a0a0a]">
        <div className="flex items-center gap-3">
          <Row label={from?.city ?? ""} value={p.from} />
          <div className="flex flex-1 items-center gap-2 text-xs text-[#555]">
            <span className="h-px flex-1 bg-[#0a0a0a]/15" />
            {(p.cabin ?? "ECONOMY").replace("_", " ").toLowerCase()}
            <span className="h-px flex-1 bg-[#0a0a0a]/15" />
          </div>
          <Row label={to?.city ?? ""} value={p.to} align="right" />
        </div>

        {p.flight ? (
          <div className="mt-4 flex justify-between gap-3">
            <Row label={p.flight.airline} value={p.flight.segments.map((s) => s.flightNumber).join(" + ")} />
            <Row
              label="Departs – arrives"
              value={`${p.flight.segments[0].departs.slice(11, 16)} – ${p.flight.segments[p.flight.segments.length - 1].arrives.slice(11, 16)}`}
              align="right"
            />
          </div>
        ) : null}

        <div className="mt-4 flex justify-between gap-3">
          <Row label="Flight date" value={p.date} />
          <Row
            label={p.expiryTs ? (p.protects === "drop" ? "Protected until" : "Price held until") : p.protects === "drop" ? "Protected for" : "Price held for"}
            value={p.expiryTs ? new Date(p.expiryTs * 1000).toISOString().slice(0, 10) : `${p.days} days`}
            align="right"
          />
        </div>

        <div className="mt-4 flex justify-between gap-3">
          <Row
            label={p.protects === "drop" ? `Fare protected × ${p.travellers}` : `Fare held × ${p.travellers}`}
            value={usd(p.fare * p.travellers)}
          />
          <Row label={p.protects === "drop" ? "Fee to protect" : "Fee to freeze"} value={usd(p.fee)} align="right" />
        </div>

        <Tear />

        <p className="text-center text-xs font-medium uppercase tracking-widest">Not a ticket</p>
        <p className="mt-1 text-center text-xs text-[#5b6578]">
          {p.protects === "drop"
            ? "Pays if the cheapest fare on this route and date falls below this. It doesn't change your booking."
            : "Holds the cheapest fare on this route and date, not one particular flight. No seat is booked."}
        </p>
        {p.market ? (
          <p className="mt-2 text-center">
            <Hash value={p.market} label="Market" />
          </p>
        ) : null}
      </div>
    </article>
  );
}
